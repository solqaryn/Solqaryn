using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Vincula cada parte devuelta con la salida original, su lote o serie y
/// la nueva entrada exacta de Kardex. Cuarentena no aumenta el saldo de la
/// partida vendible; su custodia queda en el movimiento de su propia posición.</summary>
public sealed class DevolucionClienteCustodiaTrazable(AppDbContext db)
{
    public sealed record Tramo(PartidaTrazabilidadComercial Partida,
        EventoCustodiaComercial Evento, SerieInventario? Serie, bool Cuarentena);

    public async Task<IReadOnlyList<OpcionPartidaDevolucionDto>> OpcionesAsync(MovimientoInventario salida)
    {
        var empresa = Empresa();
        var originales = await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().Where(e =>
            e.EmpresaId == empresa && e.MovimientoInventarioId == salida.Id &&
            e.Etapa == EtapaCustodiaComercial.Salida).OrderBy(e => e.PartidaTrazabilidadComercialId).ToListAsync();
        var opciones = new List<OpcionPartidaDevolucionDto>();
        foreach (var origen in originales)
        {
            var p = await BloquearPartidaAsync(empresa, origen.PartidaTrazabilidadComercialId);
            if (p.ProductoVarianteId != salida.ProductoVarianteId || !await UbicacionCustodiaSerie.CoincideAsync(db,p,salida.AlmacenId,salida.UbicacionAlmacenId,origen.Id))
                throw new BusinessRuleException("La partida original no coincide con el producto y ubicación de la salida.");
            var (_, custodia) = await LeerCustodiaAsync(empresa, p);
            var restante = custodia.CantidadReingresableDeSalida(origen.DetalleOrigenId);
            if (restante <= 0) continue;
            var lote = await db.Set<LoteInventario>().AsNoTracking().Where(x =>
                x.Id == p.LoteInventarioId && x.ProductoVarianteId == p.ProductoVarianteId)
                .Select(x => x.Codigo).SingleOrDefaultAsync();
            var serie = await db.Set<SerieInventario>().AsNoTracking().Where(x =>
                x.Id == p.SerieInventarioId && x.ProductoVarianteId == p.ProductoVarianteId)
                .Select(x => x.NumeroSerie).SingleOrDefaultAsync();
            opciones.Add(new(p.Id, lote, serie, restante));
        }
        return opciones;
    }

    public async Task<IReadOnlyList<Tramo>> PrepararEntradaAsync(MovimientoInventario salida, int detalleId,
        IReadOnlyList<PartidaDevolucionClienteDto> seleccion, int cantidad, bool cuarentena, bool exigeTraza)
    {
        var empresa = Empresa();
        var originales = await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().Where(e =>
            e.EmpresaId == empresa && e.MovimientoInventarioId == salida.Id &&
            e.Etapa == EtapaCustodiaComercial.Salida).ToListAsync();
        if (!exigeTraza && originales.Count == 0 && seleccion.Count == 0)
            return [];
        if (seleccion.Count == 0 || seleccion.Any(s => s.PartidaSalidaId <= 0 || s.Cantidad <= 0)
            || seleccion.Select(s => s.PartidaSalidaId).Distinct().Count() != seleccion.Count
            || seleccion.Sum(s => (long)s.Cantidad) != cantidad
            || originales.Sum(e => (long)e.Cantidad) != salida.Cantidad
            || originales.Select(e => e.PartidaTrazabilidadComercialId).Distinct().Count() != originales.Count)
            throw new BusinessRuleException("Selecciona los lotes o series exactos de una salida trazable conciliada.");

        var resultado = new List<Tramo>();
        foreach (var s in seleccion.OrderBy(x => x.PartidaSalidaId))
        {
            var origen = originales.SingleOrDefault(x => x.PartidaTrazabilidadComercialId == s.PartidaSalidaId);
            if (origen is null)
                throw new BusinessRuleException("El lote o serie seleccionado no pertenece a esta salida.");
            var partida = await BloquearPartidaAsync(empresa, s.PartidaSalidaId);
            if (partida.ProductoVarianteId != salida.ProductoVarianteId || !await UbicacionCustodiaSerie.CoincideAsync(db,partida,salida.AlmacenId,salida.UbicacionAlmacenId,origen.Id))
                throw new BusinessRuleException("La ubicación o variante de la partida no coincide con la salida.");
            var (_, custodia) = await LeerCustodiaAsync(empresa, partida);
            var transicion = new EventoCustodiaComercial(cuarentena ? EtapaCustodiaComercial.DevolucionClienteCuarentena :
                EtapaCustodiaComercial.DevolucionClienteApta, detalleId, s.Cantidad,
                DetalleSalidaOriginalId: origen.DetalleOrigenId);
            if (!custodia.Aplicar(partida.Identidad, transicion))
                throw new BusinessRuleException("Esta parte de la devolución ya está registrada.");
            resultado.Add(new(partida, transicion, await BloquearSerieAsync(empresa, partida), cuarentena));
        }
        return resultado;
    }

    public async Task<IReadOnlyList<Tramo>> PrepararAnulacionAsync(int entradaId, int detalleId)
    {
        var empresa = Empresa();
        var fuentes = await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().Where(e =>
            e.EmpresaId == empresa && e.MovimientoInventarioId == entradaId && e.DetalleOrigenId == detalleId &&
            (e.Etapa == EtapaCustodiaComercial.DevolucionClienteApta ||
             e.Etapa == EtapaCustodiaComercial.DevolucionClienteCuarentena)).OrderBy(e => e.PartidaTrazabilidadComercialId).ToListAsync();
        var plan = new List<Tramo>();
        foreach (var f in fuentes)
        {
            var partida = await BloquearPartidaAsync(empresa, f.PartidaTrazabilidadComercialId);
            var (historial, custodia) = await LeerCustodiaAsync(empresa, partida);
            var cuarentena = f.Etapa == EtapaCustodiaComercial.DevolucionClienteCuarentena;
            if (!cuarentena && historial.Any(e => e.Id > f.Id &&
                (e.Etapa == EtapaCustodiaComercial.Salida ||
                 e.Etapa == EtapaCustodiaComercial.DevolucionProveedor ||
                 e.Etapa == EtapaCustodiaComercial.Reserva || e.Etapa == EtapaCustodiaComercial.DespachoTransferencia)))
                throw new BusinessRuleException("El lote tuvo movimientos posteriores; no se acredita la custodia de las unidades devueltas.");
            var evento = new EventoCustodiaComercial(cuarentena ? EtapaCustodiaComercial.AnulacionDevolucionClienteCuarentena :
                EtapaCustodiaComercial.AnulacionDevolucionClienteApta, detalleId, f.Cantidad,
                DetalleSalidaOriginalId: f.DetalleSalidaOriginalId);
            if (!custodia.Aplicar(partida.Identidad, evento))
                throw new BusinessRuleException("Esta parte de la devolución ya se anuló.");
            plan.Add(new(partida, evento, await BloquearSerieAsync(empresa, partida), cuarentena));
        }
        return plan;
    }

    public async Task PersistirAsync(IReadOnlyList<Tramo> tramos, MovimientoInventario kardex, bool anular)
    {
        var empresa = Empresa();
        if (tramos.Count == 0) return;
        if (kardex.Id <= 0 || tramos.Sum(t => (long)t.Evento.Cantidad) != kardex.Cantidad ||
            tramos.Any(t => t.Partida.EmpresaId != empresa || t.Partida.ProductoVarianteId != kardex.ProductoVarianteId))
            throw new BusinessRuleException("La transición trazable no cuadra con el movimiento de devolución.");
        foreach (var t in tramos)
        {
            if(!t.Cuarentena && !await UbicacionCustodiaSerie.CoincideAsync(db,t.Partida,kardex.AlmacenId,kardex.UbicacionAlmacenId))
                throw new BusinessRuleException("La ubicación vigente no corresponde al movimiento de devolución.");
            if (t.Serie is not null)
            {
                if (anular) t.Serie.RevertirReingresoPorDevolucionCliente(t.Cuarentena);
                else t.Serie.ReingresarPorDevolucionCliente(t.Cuarentena);
            }
            db.Add(new TransicionTrazabilidadComercial(empresa, t.Partida.Id, t.Evento, kardex.Id));
        }
        await db.SaveChangesAsync();
    }

    private async Task<PartidaTrazabilidadComercial> BloquearPartidaAsync(int empresa, int id)
    {
        var filas = await db.Set<PartidaTrazabilidadComercial>().FromSqlInterpolated($"""
            SELECT p.* FROM PartidasTrazabilidadComercial p WHERE p.EmpresaId={empresa} AND p.Id={id} FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync();
        return filas.SingleOrDefault() ?? throw new BusinessRuleException("La partida original no pertenece a esta empresa.");
    }

    private async Task<SerieInventario?> BloquearSerieAsync(int empresa, PartidaTrazabilidadComercial partida)
    {
        if (partida.SerieInventarioId is not int id) return null;
        var filas = await db.Set<SerieInventario>().FromSqlInterpolated($"""
            SELECT s.* FROM SeriesInventario s
            INNER JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId AND v.EmpresaId={empresa}
            WHERE s.Id={id} AND s.ProductoVarianteId={partida.ProductoVarianteId}
              AND s.LoteInventarioId <=> {partida.LoteInventarioId}
            FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync();
        return filas.SingleOrDefault() ?? throw new BusinessRuleException("La serie original no pertenece a la partida.");
    }

    private async Task<(IReadOnlyList<TransicionTrazabilidadComercial>, CustodiaTrazableComercial)> LeerCustodiaAsync(
        int empresa, PartidaTrazabilidadComercial partida)
    {
        var historia = await db.Set<TransicionTrazabilidadComercial>().FromSqlInterpolated($"""
            SELECT e.* FROM TransicionesTrazabilidadComercial e
            WHERE e.EmpresaId={empresa} AND e.PartidaTrazabilidadComercialId={partida.Id}
            ORDER BY e.Id FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync();
        var custodia = new CustodiaTrazableComercial(partida.Identidad, partida.RecepcionCompraDetalleId, partida.CantidadInicial);
        if (historia.Count == 0 || historia[0].Evento != custodia.Historial[0])
            throw new BusinessRuleException("La partida no tiene su entrada original acreditada.");
        foreach (var e in historia.Skip(1)) custodia.Aplicar(partida.Identidad, e.Evento);
        return (historia, custodia);
    }

    private int Empresa()
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("La custodia requiere transacción y empresa autorizada.");
        return empresa;
    }
}
