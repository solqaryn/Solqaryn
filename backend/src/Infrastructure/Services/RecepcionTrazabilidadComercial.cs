using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>El servicio solo se habilita después de preparar las tablas en QA.
/// No es autoridad para cambiar el ámbito ni abre transacciones fuera de recepción.</summary>
public sealed class RecepcionTrazabilidadComercial(AppDbContext db, ITrazabilidadInventarioRepository catalogo)
    : IRecepcionTrazabilidadComercial
{
    private async Task<int> EmpresaAsync(RecepcionCompra recepcion)
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La trazabilidad de recepción requiere empresa y transacción autorizadas.");
        if (!await db.Set<RecepcionCompra>().AnyAsync(r => r.Id == recepcion.Id && EF.Property<int?>(r, "EmpresaId") == empresa))
            throw new ForbiddenAccessException("La recepción no está disponible en esta empresa.");
        return empresa;
    }

    private static Dictionary<int, DetalleRecepcionTrazableInputDto> Selecciones(
        RecepcionCompra recepcion, ConfirmarRecepcionTrazableDto? solicitud)
    {
        var entradas = solicitud?.Detalles ?? [];
        var ids = recepcion.Detalles.Select(d => d.Id).ToHashSet();
        var result = new Dictionary<int, DetalleRecepcionTrazableInputDto>();
        foreach (var d in entradas)
            if (d is null || !ids.Contains(d.RecepcionCompraDetalleId) || !result.TryAdd(d.RecepcionCompraDetalleId, d))
                throw new BusinessRuleException("Cada selección debe apuntar a un detalle distinto de esta recepción.");
        return result;
    }

    public async Task<IReadOnlyList<EntradaRecepcionTrazable>> ValidarYBloquearEntradaAsync(
        RecepcionCompra recepcion, ConfirmarRecepcionTrazableDto? solicitud)
    {
        var empresa = await EmpresaAsync(recepcion);
        var seleccion = Selecciones(recepcion, solicitud);
        var result = new List<EntradaRecepcionTrazable>();
        foreach (var detalle in recepcion.Detalles.OrderBy(d => d.ProductoVarianteId).ThenBy(d => d.Id))
        {
            seleccion.TryGetValue(detalle.Id, out var s);
            if (detalle.CantidadAceptada <= 0)
            {
                if (s is not null) throw new BusinessRuleException("No se asignan identificadores a unidades no aceptadas.");
                continue;
            }
            if (detalle.ProductoVarianteId is not int varianteId)
            {
                if (s is not null) throw new BusinessRuleException("La partida trazable requiere variante de producto.");
                continue;
            }
            var variante = await db.Set<ProductoVariante>()
                .FromSqlInterpolated($"SELECT p.* FROM ProductoVariantes p WHERE p.Id = {varianteId} AND p.EmpresaId = {empresa} FOR UPDATE")
                .SingleOrDefaultAsync() ?? throw new BusinessRuleException("Variante no disponible en la empresa.");
            if (!variante.RequiereTrazabilidad)
            {
                if (s is not null) throw new BusinessRuleException("La variante no exige trazabilidad.");
                continue;
            }
            if (s is null || detalle.CantidadAceptada != decimal.Truncate(detalle.CantidadAceptada) ||
                detalle.CantidadAceptada > int.MaxValue)
                throw new BusinessRuleException("Identifique todas las unidades aceptadas que requieren trazabilidad.");
            try
            {
                var partidas = AsignacionTrazabilidadComercial.Crear(variante.ControlaLote, variante.ControlaNumeroSerie,
                    (int)detalle.CantidadAceptada, s.Partidas.Select(p =>
                        p is null ? throw new InvalidOperationException("Partida vacía.") : new PartidaTrazableComercial(p.LoteId, p.SerieId, p.Cantidad)));
                result.Add(new(detalle.Id, varianteId, detalle.AlmacenId, detalle.UbicacionAlmacenId, partidas));
            }
            catch (InvalidOperationException ex)
            {
                throw new BusinessRuleException(ex.Message);
            }
        }

        // Catálogos tenant-aware ya existentes adquieren sus bloqueos con la empresa dentro del SQL.
        foreach (var loteId in result.SelectMany(x => x.Asignacion.Partidas).Where(p => p.LoteId.HasValue)
                     .Select(p => p.LoteId!.Value).Distinct().Order())
        {
            var lote = await catalogo.GetLoteByIdAsync(loteId, true);
            if (lote is null || !lote.Activo || lote.EstaVencido(DateTime.UtcNow) ||
                result.Any(e => e.Asignacion.Partidas.Any(p => p.LoteId == loteId) && e.ProductoVarianteId != lote.ProductoVarianteId))
                throw new BusinessRuleException("Lote no disponible para las partidas seleccionadas.");
        }

        var series = result.SelectMany(x => x.Asignacion.Partidas).Where(p => p.SerieId.HasValue).Select(p => p.SerieId!.Value).ToList();
        if (series.Distinct().Count() != series.Count)
            throw new BusinessRuleException("Una serie no puede repetirse en dos detalles de la recepción.");
        foreach (var serieId in series.Order())
        {
            var partida = result.Single(e => e.Asignacion.Partidas.Any(p => p.SerieId == serieId));
            var identidad = partida.Asignacion.Partidas.Single(p => p.SerieId == serieId);
            var serie = await catalogo.GetSerieByIdAsync(serieId, true);
            if (serie is null || serie.ProductoVarianteId != partida.ProductoVarianteId ||
                serie.LoteInventarioId != identidad.LoteId || serie.Estado != EstadoSerieInventario.Disponible)
                throw new BusinessRuleException("Serie no disponible para el lote y variante seleccionados.");
            if (await db.PartidasTrazabilidadComercial.AnyAsync(p => p.SerieInventarioId == serieId &&
                    !db.TransicionesTrazabilidadComercial.Any(e => e.PartidaTrazabilidadComercialId == p.Id && e.Etapa == EtapaCustodiaComercial.AnulacionEntrada)))
                throw new BusinessRuleException("La serie ya tiene entrada registrada.");
        }
        return result;
    }

    public async Task VerificarReintentoAsync(RecepcionCompra recepcion, ConfirmarRecepcionTrazableDto? solicitud)
    {
        await EmpresaAsync(recepcion);
        var solicitadas = Selecciones(recepcion, solicitud);
        if (solicitud is null) return; // Consulta idempotente del documento; no vuelve a escribir.
        var existentes = await PartidasAsync(recepcion, false);
        if (existentes.GroupBy(p => p.RecepcionCompraDetalleId).Count() != solicitadas.Count)
            throw new BusinessRuleException("La recepción confirmada ya tiene otra selección de trazabilidad.");
        foreach (var grupo in existentes.GroupBy(x => x.RecepcionCompraDetalleId))
        {
            var filas = grupo.Select(x => new PartidaTrazableComercial(x.LoteInventarioId, x.SerieInventarioId, x.CantidadInicial));
            if (!solicitadas.TryGetValue(grupo.Key, out var s) ||
                !filas.OrderBy(p => p.LoteId).ThenBy(p => p.SerieId)
                    .SequenceEqual(s.Partidas.Select(p => new PartidaTrazableComercial(p.LoteId,p.SerieId,p.Cantidad))
                        .OrderBy(p => p.LoteId).ThenBy(p => p.SerieId)))
                throw new BusinessRuleException("La recepción confirmada ya tiene otra selección de trazabilidad.");
        }
    }

    public async Task RegistrarEntradaAsync(RecepcionCompra recepcion, IReadOnlyList<EntradaRecepcionTrazable> entradas)
    {
        var empresa = await EmpresaAsync(recepcion);
        foreach (var e in entradas)
        {
            var mov = await MovimientoAsync(recepcion.Id, e.DetalleId, empresa, "confirmar");
            if (mov.ProductoVarianteId != e.ProductoVarianteId || mov.AlmacenId != e.AlmacenId ||
                mov.UbicacionAlmacenId != e.UbicacionId || mov.Cantidad != e.Asignacion.Partidas.Sum(p => p.Cantidad))
                throw new BusinessRuleException("Las partidas no coinciden con la entrada física de Kardex.");
            foreach (var x in e.Asignacion.Partidas)
            {
                var partida = new PartidaTrazabilidadComercial(new(empresa,e.ProductoVarianteId,e.AlmacenId,e.UbicacionId,x.LoteId,x.SerieId),
                    e.DetalleId,x.Cantidad);
                db.PartidasTrazabilidadComercial.Add(partida);
                await db.SaveChangesAsync();
                db.TransicionesTrazabilidadComercial.Add(new(empresa,partida.Id,
                    new(EtapaCustodiaComercial.Entrada,e.DetalleId,x.Cantidad),mov.Id));
            }
        }
    }

    public async Task ValidarYBloquearAnulacionAsync(RecepcionCompra recepcion)
    {
        await EmpresaAsync(recepcion);
        var partidas = await PartidasAsync(recepcion, true);
        foreach (var p in partidas)
        {
            var cantidad = await db.TransicionesTrazabilidadComercial.CountAsync(e => e.PartidaTrazabilidadComercialId == p.Id);
            if (cantidad != 1)
                throw new BusinessRuleException("La partida tiene transiciones posteriores y no puede anularse.");
        }
    }

    public async Task RegistrarAnulacionAsync(RecepcionCompra recepcion)
    {
        var empresa = await EmpresaAsync(recepcion);
        foreach (var p in await PartidasAsync(recepcion, false))
        {
            var mov = await MovimientoAsync(recepcion.Id,p.RecepcionCompraDetalleId,empresa,"anular");
            if (mov.ProductoVarianteId != p.ProductoVarianteId || mov.AlmacenId != p.AlmacenId ||
                mov.UbicacionAlmacenId != p.UbicacionAlmacenId)
                throw new BusinessRuleException("La anulación física no coincide con la partida original.");
            db.TransicionesTrazabilidadComercial.Add(new(empresa,p.Id,
                new(EtapaCustodiaComercial.AnulacionEntrada,p.RecepcionCompraDetalleId,p.CantidadInicial),mov.Id));
        }
    }

    private Task<MovimientoInventario> MovimientoAsync(int recepcionId, int detalleId, int empresa, string accion)
    {
        var clave = $"recepcion:{recepcionId}:{accion}:{detalleId}";
        return db.MovimientosInventario.AsNoTracking().SingleAsync(m => m.RecepcionCompraId == recepcionId &&
            m.CorrelationId == clave && EF.Property<int?>(m, "EmpresaId") == empresa);
    }

    private async Task<IReadOnlyList<PartidaTrazabilidadComercial>> PartidasAsync(RecepcionCompra recepcion, bool bloquear)
    {
        var empresa = await EmpresaAsync(recepcion);
        if (bloquear)
            return await db.PartidasTrazabilidadComercial.FromSqlInterpolated(
                $"SELECT p.* FROM PartidasTrazabilidadComercial p JOIN RecepcionCompraDetalles d ON d.Id = p.RecepcionCompraDetalleId WHERE p.EmpresaId = {empresa} AND d.RecepcionCompraId = {recepcion.Id} ORDER BY p.Id FOR UPDATE")
                .ToListAsync();
        var detalles = recepcion.Detalles.Select(d => d.Id).ToArray();
        return await db.PartidasTrazabilidadComercial.AsNoTracking()
            .Where(p => p.EmpresaId == empresa && detalles.Contains(p.RecepcionCompraDetalleId)).OrderBy(p => p.Id).ToListAsync();
    }
}
