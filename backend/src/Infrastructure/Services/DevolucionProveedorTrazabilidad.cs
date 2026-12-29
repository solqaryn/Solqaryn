using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class DevolucionProveedorTrazabilidad(AppDbContext db) : IDevolucionProveedorTrazabilidad
{
    private int Empresa()
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La devolución trazable requiere una empresa verificada y una transacción.");
        return empresa;
    }

    public async Task<IReadOnlyList<DevolucionProveedorCambioTraza>> PrepararAsync(
        IReadOnlyList<DevolucionProveedorLineaFisica> lineas,
        ConfirmarDevolucionProveedorTrazableDto? seleccion,
        IReadOnlyDictionary<int, MovimientoInventario>? salidasOriginales = null)
    {
        var empresa = Empresa();
        bool anular = salidasOriginales is not null;
        var solicitadas = Selecciones(seleccion);
        if (anular && solicitadas.Count != 0 || solicitadas.Keys.Any(id => !lineas.Any(l => l.DetalleId == id)))
            throw new BusinessRuleException("La selección no pertenece a los detalles de esta devolución.");

        var cambios = new List<DevolucionProveedorCambioTraza>();
        foreach (var linea in lineas.OrderBy(x => x.RecepcionDetalleId))
        {
            var d = linea.Demanda;
            var variante = await db.Set<ProductoVariante>().FromSqlInterpolated(
                $"SELECT v.* FROM ProductoVariantes v WHERE v.Id={d.ProductoVarianteId} AND v.EmpresaId={empresa} FOR UPDATE")
                .SingleOrDefaultAsync();
            if (variante is null || variante.ProductoId != d.ProductoId)
                throw new BusinessRuleException("La variante devuelta no pertenece a la empresa y al producto de origen.");

            var partidas = await db.PartidasTrazabilidadComercial.FromSqlInterpolated($"""
                SELECT p.* FROM PartidasTrazabilidadComercial p
                WHERE p.EmpresaId={empresa} AND p.RecepcionCompraDetalleId={linea.RecepcionDetalleId}
                ORDER BY p.Id FOR UPDATE
                """).ToListAsync();
            solicitadas.TryGetValue(linea.DetalleId, out var elegidas);
            if (partidas.Count == 0)
            {
                if (variante.RequiereTrazabilidad || elegidas is not null)
                    throw new BusinessRuleException("La recepción no acredita partidas para esa devolución trazable.");
                continue;
            }

            var disponibles = new List<(PartidaTrazabilidadComercial Partida, CustodiaTrazableComercial Custodia, int Original)>();
            foreach (var p in partidas)
            {
                if (p.ProductoVarianteId != d.ProductoVarianteId || p.AlmacenId != d.AlmacenId ||
                    p.UbicacionAlmacenId != d.UbicacionAlmacenId)
                    throw new BusinessRuleException("La partida no coincide con la clave física de la recepción.");
                var eventos = await db.TransicionesTrazabilidadComercial.FromSqlInterpolated($"""
                    SELECT e.* FROM TransicionesTrazabilidadComercial e
                    WHERE e.EmpresaId={empresa} AND e.PartidaTrazabilidadComercialId={p.Id}
                    ORDER BY e.Id FOR UPDATE
                    """).ToListAsync();
                var c = new CustodiaTrazableComercial(p.Identidad, p.RecepcionCompraDetalleId, p.CantidadInicial);
                if (eventos.Count == 0 || eventos[0].Evento != c.Historial[0])
                    throw new BusinessRuleException("La partida no tiene acreditada su entrada original.");
                foreach (var e in eventos.Skip(1))
                    Aplicar(c, p.Identidad, e.Evento);
                var original = !anular ? 0 : eventos
                    .Where(e => e.Etapa == EtapaCustodiaComercial.DevolucionProveedor
                        && e.DetalleOrigenId == linea.DetalleId
                        && e.MovimientoInventarioId == salidasOriginales![linea.DetalleId].Id)
                    .Select(e => e.Cantidad).SingleOrDefault();
                if(await UbicacionCustodiaSerie.CoincideAsync(db,p,d.AlmacenId,d.UbicacionAlmacenId))
                    disponibles.Add((p, c, original));
            }

            if (anular)
                elegidas = disponibles.Where(x => x.Original > 0).ToDictionary(x => x.Partida.Id, x => x.Original);
            else if (elegidas is null)
            {
                var posibles = disponibles.Where(x => x.Custodia.Disponible > 0).ToArray();
                if (posibles.Length == 1 && posibles[0].Custodia.Disponible >= d.Cantidad)
                    elegidas = new() { [posibles[0].Partida.Id] = d.Cantidad };
                else if (posibles.Sum(x => (long)x.Custodia.Disponible) == d.Cantidad)
                    elegidas = posibles.ToDictionary(x => x.Partida.Id, x => x.Custodia.Disponible);
                else
                    throw new BusinessRuleException("Selecciona los lotes o series a devolver: no se puede inferir la partida.");
            }

            if (elegidas.Values.Sum(c => (long)c) != d.Cantidad ||
                elegidas.Keys.Any(id => !disponibles.Any(x => x.Partida.Id == id)))
                throw new BusinessRuleException("Las partidas de la recepción no cubren exactamente la devolución.");
            foreach (var x in disponibles.Where(x => elegidas.ContainsKey(x.Partida.Id)))
            {
                var evento = new EventoCustodiaComercial(
                    anular ? EtapaCustodiaComercial.AnulacionDevolucionProveedor : EtapaCustodiaComercial.DevolucionProveedor,
                    linea.DetalleId, elegidas[x.Partida.Id], DetalleSalidaOriginalId: anular ? linea.DetalleId : null);
                if (!Aplicar(x.Custodia, x.Partida.Identidad, evento))
                    throw new BusinessRuleException("La partida ya contiene esta transición de devolución.");
                cambios.Add(new(x.Partida.Id, linea.DetalleId, x.Partida.Identidad, evento));
            }
        }
        return cambios;
    }

    public async Task GuardarAsync(IReadOnlyList<DevolucionProveedorCambioTraza> cambios,
        IReadOnlyDictionary<int, MovimientoInventario> movimientosPorDetalle)
    {
        var empresa = Empresa();
        foreach (var c in cambios.OrderBy(x => x.PartidaId))
        {
            if (c.Identidad.EmpresaId != empresa || !movimientosPorDetalle.TryGetValue(c.DetalleId, out var m) ||
                m.Id <= 0 || m.DevolucionProveedorId is not > 0 ||
                m.ProductoVarianteId != c.Identidad.VarianteId || m.AlmacenId != c.Identidad.AlmacenId ||
                m.UbicacionAlmacenId != c.Identidad.UbicacionId)
                throw new BusinessRuleException("El movimiento físico no coincide con la partida de la devolución.");
            if (c.Identidad.SerieId is int serieId)
            {
                var varianteId = c.Identidad.VarianteId;
                var serie = await db.Set<SerieInventario>().FromSqlInterpolated($"""
                    SELECT s.* FROM SeriesInventario s
                    WHERE s.Id={serieId} AND s.ProductoVarianteId={varianteId}
                      AND EXISTS (SELECT 1 FROM ProductoVariantes v WHERE v.Id={varianteId} AND v.EmpresaId={empresa})
                    FOR UPDATE
                    """).SingleOrDefaultAsync();
                if (serie is null || serie.LoteInventarioId != c.Identidad.LoteId)
                    throw new BusinessRuleException("La serie no coincide con la identidad de la partida.");
                try
                {
                    if (c.Evento.Etapa == EtapaCustodiaComercial.DevolucionProveedor) serie.DevolverAProveedor();
                    else serie.ReingresarPorAnulacionDeDevolucionProveedor();
                }
                catch (InvalidOperationException e)
                {
                    throw new BusinessRuleException(e.Message);
                }
            }
            db.TransicionesTrazabilidadComercial.Add(new(empresa, c.PartidaId, c.Evento, m.Id));
        }
    }

    public async Task VerificarReintentoAsync(IReadOnlyDictionary<int, MovimientoInventario> originales,
        ConfirmarDevolucionProveedorTrazableDto? seleccion)
    {
        var empresa = Empresa();
        if (seleccion is null || seleccion.Detalles.Count == 0)
            return;
        var solicitado = Selecciones(seleccion);
        if (solicitado.Keys.Any(id => !originales.ContainsKey(id)))
            throw new BusinessRuleException("El reintento no corresponde a los detalles previamente devueltos.");
        foreach (var original in originales)
        {
            var movimientoId = original.Value.Id;
            var previo = await db.TransicionesTrazabilidadComercial
                .Where(e => e.EmpresaId == empresa && e.MovimientoInventarioId == movimientoId &&
                    e.Etapa == EtapaCustodiaComercial.DevolucionProveedor && e.DetalleOrigenId == original.Key)
                .ToDictionaryAsync(e => e.PartidaTrazabilidadComercialId, e => e.Cantidad);
            solicitado.TryGetValue(original.Key, out var actual);
            if (actual is null && previo.Count != 0 || actual is not null &&
                (actual.Count != previo.Count || actual.Any(x => !previo.TryGetValue(x.Key, out var v) || v != x.Value)))
                throw new BusinessRuleException("El reintento no puede cambiar los lotes o las series de la devolución.");
        }
    }

    private static Dictionary<int, Dictionary<int, int>> Selecciones(ConfirmarDevolucionProveedorTrazableDto? dto)
    {
        var resultado = new Dictionary<int, Dictionary<int, int>>();
        if (dto is not null && dto.Detalles is null)
            throw new BusinessRuleException("La lista de detalles de trazabilidad no es válida.");
        foreach (var linea in dto?.Detalles ?? [])
        {
            if (linea is null || linea.DetalleDevolucionProveedorId <= 0 || linea.Partidas is null || linea.Partidas.Count == 0)
                throw new BusinessRuleException("El detalle de trazabilidad no es válido.");
            var partidas = new Dictionary<int, int>();
            foreach (var p in linea.Partidas)
                if (p is null || p.PartidaId <= 0 || p.Cantidad <= 0 || !partidas.TryAdd(p.PartidaId, p.Cantidad))
                    throw new BusinessRuleException("La partida seleccionada no es válida o está repetida.");
            if (!resultado.TryAdd(linea.DetalleDevolucionProveedorId, partidas))
                throw new BusinessRuleException("El detalle de trazabilidad está repetido.");
        }
        return resultado;
    }

    private static bool Aplicar(CustodiaTrazableComercial custodia, IdentidadCustodiaComercial identidad, EventoCustodiaComercial evento)
    {
        try { return custodia.Aplicar(identidad, evento); }
        catch (InvalidOperationException e) { throw new BusinessRuleException(e.Message); }
    }
}
