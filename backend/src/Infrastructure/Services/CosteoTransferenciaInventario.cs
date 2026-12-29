using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Valora únicamente movimientos físicos nuevos de transferencia en su transacción.
/// La asignación persistida de despacho es la autoridad del costo en tránsito.
/// No reconstruye traslados históricos sin valoración ni modifica existencias.</summary>
public sealed class CosteoTransferenciaInventario(
    AppDbContext db,
    ICosteoSalidaPedidoConfirmado? costeoDirecto = null,
    Func<ICosteoSalidaPedidoConfirmado?>? resolverCosteo = null) : ITransferenciaCosteo
{
    private int Empresa()
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("El costo de transferencia exige empresa y transacción autorizadas.");
        return empresa;
    }

    private IQueryable<MovimientoInventario> Movimientos(int empresa, int transferenciaId) =>
        db.MovimientosInventario.Where(m => EF.Property<int?>(m, "EmpresaId") == empresa &&
            m.TransferenciaInventarioId == transferenciaId);

    public async Task<bool> PrepararAsync(TransferenciaInventario transferencia, bool cierre)
    {
        var empresa = Empresa();
        var activo = (resolverCosteo is null ? costeoDirecto : resolverCosteo()) is not null;
        // El costo ya acreditado del despacho no puede perderse cuando cambia la activación.
        var despachos = Movimientos(empresa, transferencia.Id).Where(m =>
            m.Causa == CausaMovimientoInventario.TransferenciaDespacho).Select(m => m.Id);
        var tieneDespachoValorado = cierre && await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .AnyAsync(a => despachos.Contains(a.MovimientoInventarioId));
        if (!activo && !tieneDespachoValorado)
        {
            if (!cierre)
            {
                foreach (var d in transferencia.Detalles.Where(d => d.CantidadDespachada > 0))
                {
                    var movimientos = db.MovimientosInventario.AsNoTracking().Where(m =>
                        EF.Property<int?>(m, "EmpresaId") == empresa && m.ProductoVarianteId == d.ProductoVarianteId &&
                        m.AlmacenId == transferencia.AlmacenOrigenId && m.UbicacionAlmacenId == d.UbicacionOrigenId);
                    var ultimaApertura = await movimientos.Where(m => m.StockAnterior == 0).MaxAsync(m => (int?)m.Id);
                    if (ultimaApertura.HasValue)
                    {
                        var ids = movimientos.Where(m => m.Id >= ultimaApertura.Value).Select(m => m.Id);
                        if (await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking().AnyAsync(x => ids.Contains(x.MovimientoInventarioId)))
                            throw new BusinessRuleException("La existencia tiene costo acreditado y requiere la operación de traslado valorado habilitada.");
                    }
                }
            }
            return false;
        }
        var detalles = transferencia.Detalles.Where(d => d.CantidadDespachada > 0).ToArray();
        if (detalles.Length == 0 ||
            detalles.GroupBy(d => (d.ProductoVarianteId, d.UbicacionOrigenId)).Any(g => g.Count() > 1) ||
            detalles.GroupBy(d => (d.ProductoVarianteId, d.UbicacionDestinoId)).Any(g => g.Count() > 1))
            throw new BusinessRuleException("El costo exige un detalle inequívoco por posición de origen y destino.");
        if (await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true) is null)
            throw new BusinessRuleException("La empresa no tiene política de costeo vigente para la transferencia.");
        if (cierre && !tieneDespachoValorado)
            throw new BusinessRuleException("El despacho histórico no tiene costo acreditado; requiere conciliación, no reconstrucción.");
        return true;
    }

    public async Task DespacharAsync(TransferenciaInventario transferencia)
    {
        var empresa = Empresa();
        await db.SaveChangesAsync();
        var repo = new CosteoSalidaMovimientoRepository(db);
        foreach (var d in transferencia.Detalles.Where(d => d.CantidadDespachada > 0)
            .OrderBy(d => d.ProductoVarianteId).ThenBy(d => d.UbicacionOrigenId))
        {
            var m = await MovimientoAsync(empresa, transferencia, d, CausaMovimientoInventario.TransferenciaDespacho, true);
            if (m.Tipo != TipoMovimientoInventario.Salida || m.Cantidad != d.CantidadDespachada)
                throw new BusinessRuleException("El Kardex de despacho no coincide con el detalle de traslado.");
            await repo.RegistrarSalidaAsync(m.Id);
        }
    }

    public async Task CompletarAsync(TransferenciaInventario transferencia, bool cancelar)
    {
        var empresa = Empresa();
        var politica = await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true)
            ?? throw new BusinessRuleException("La transferencia no tiene política de costeo vigente.");
        if (!cancelar && transferencia.Detalles.Any(d => d.CantidadRecibida != d.CantidadDespachada ||
            d.CantidadFaltante != 0 || d.CantidadDanada != 0 || d.CantidadSobrante != 0))
            throw new BusinessRuleException("La discrepancia de un traslado valorado exige acreditar la disposición y su costo.");
        await db.SaveChangesAsync();
        foreach (var d in transferencia.Detalles.Where(d => d.CantidadDespachada > 0)
            .OrderBy(d => d.ProductoVarianteId).ThenBy(d => cancelar ? d.UbicacionOrigenId : d.UbicacionDestinoId))
        {
            var salida = await MovimientoAsync(empresa, transferencia, d, CausaMovimientoInventario.TransferenciaDespacho, true);
            var entrada = await MovimientoAsync(empresa, transferencia, d,
                cancelar ? CausaMovimientoInventario.TransferenciaCancelacion : CausaMovimientoInventario.TransferenciaRecepcion, cancelar);
            if (salida.Tipo != TipoMovimientoInventario.Salida || entrada.Tipo != TipoMovimientoInventario.Entrada ||
                salida.Cantidad != d.CantidadDespachada || entrada.Cantidad != salida.Cantidad ||
                entrada.StockAnterior < 0 || (long)entrada.StockAnterior + entrada.Cantidad != entrada.StockNuevo ||
                entrada.Id <= salida.Id || entrada.Fecha < salida.Fecha || string.IsNullOrWhiteSpace(entrada.CorrelationId))
                throw new BusinessRuleException("Los movimientos de cierre no acreditan la misma cantidad despachada.");
            if (await db.Set<AsignacionCostoMovimientoInventario>().AnyAsync(a => a.MovimientoInventarioId == entrada.Id))
                throw new BusinessRuleException("El costo del cierre ya existe; no debe registrarse dos veces.");
            var originales = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
                .Where(a => a.MovimientoInventarioId == salida.Id).OrderBy(a => a.Id).ToListAsync();
            if (originales.Count == 0 || originales.Sum(x => (long)x.Cantidad) != salida.Cantidad ||
                originales.Any(x => x.ProductoVarianteId != d.ProductoVarianteId || x.Metodo != politica.Metodo ||
                    x.CorrelationId != salida.CorrelationId || x.Cantidad <= 0 || x.CostoUnitario < 0))
                throw new BusinessRuleException("El costo persistido del despacho no concilia con la política y la cantidad del cierre.");
            var fecha = DateTime.SpecifyKind(entrada.Fecha, DateTimeKind.Utc);
            if (politica.VigenteDesdeUtc > fecha)
                throw new BusinessRuleException("La política de costeo no es vigente al cierre.");

            if (politica.Metodo == MetodoCosteoInventario.FIFO)
                await CerrarFifoAsync(empresa, salida, entrada, originales, cancelar, fecha);
            else
            {
                if (originales.Count != 1 || originales[0].CapaCostoInventarioId.HasValue)
                    throw new BusinessRuleException("El despacho no registra una asignación de costo no FIFO válida.");
                if (politica.Metodo == MetodoCosteoInventario.PromedioPonderado)
                    await ConciliarPromedioAnteriorAsync(empresa, entrada);
                db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                    entrada.Id, d.ProductoVarianteId, politica.Metodo, entrada.Cantidad,
                    originales[0].CostoUnitario, entrada.CorrelationId));
            }
            entrada.CostoUnitario = decimal.Round(originales.Sum(a => a.Cantidad * a.CostoUnitario) / entrada.Cantidad,
                2, MidpointRounding.AwayFromZero);
            await db.SaveChangesAsync();
        }
    }

    private async Task<MovimientoInventario> MovimientoAsync(int empresa, TransferenciaInventario t,
        TransferenciaInventarioDetalle d, CausaMovimientoInventario causa, bool origen)
    {
        var almacen = origen ? t.AlmacenOrigenId : t.AlmacenDestinoId;
        var ubicacion = origen ? d.UbicacionOrigenId : d.UbicacionDestinoId;
        var ids = await Movimientos(empresa, t.Id).AsNoTracking().Where(m =>
            m.Causa == causa && m.ProductoVarianteId == d.ProductoVarianteId &&
            m.AlmacenId == almacen && m.UbicacionAlmacenId == ubicacion).Select(m => m.Id).Take(2).ToListAsync();
        if (ids.Count != 1) throw new BusinessRuleException("No existe un movimiento inequívoco para costear el detalle de transferencia.");
        var id = ids[0];
        return await db.MovimientosInventario.FromSqlInterpolated(
            $"SELECT m.* FROM MovimientosInventario m WHERE m.Id={id} AND m.EmpresaId={empresa} FOR UPDATE")
            .AsTracking().SingleAsync();
    }

    private async Task CerrarFifoAsync(int empresa, MovimientoInventario salida, MovimientoInventario entrada,
        IReadOnlyList<AsignacionCostoMovimientoInventario> originales, bool cancelar, DateTime fecha)
    {
        var variante = entrada.ProductoVarianteId!.Value;
        var almacen = entrada.AlmacenId!.Value;
        var destino = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
            SELECT c.* FROM CapasCostoInventario c
            INNER JOIN ProductoVariantes v ON v.Id=c.ProductoVarianteId AND v.EmpresaId={empresa}
            WHERE c.ProductoVarianteId={variante} AND c.AlmacenId={almacen}
              AND c.UbicacionAlmacenId <=> {entrada.UbicacionAlmacenId}
              AND (c.CantidadRestante>0 OR c.MovimientoInventarioOrigenId={entrada.Id})
            ORDER BY c.FechaOrigenUtc,c.Id FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync();
        if (destino.Any(c => c.MovimientoInventarioOrigenId == entrada.Id || c.FechaOrigenUtc > fecha) ||
            destino.Sum(c => (long)c.CantidadRestante) != entrada.StockAnterior)
            throw new BusinessRuleException("El saldo de las capas FIFO del cierre no coincide con la existencia anterior.");
        if (originales.Any(a => a.CapaCostoInventarioId is not > 0) ||
            originales.Select(a => a.CapaCostoInventarioId).Distinct().Count() != originales.Count)
            throw new BusinessRuleException("La salida FIFO no identifica capas de origen únicas.");
        foreach (var a in originales.OrderBy(a => a.CapaCostoInventarioId))
        {
            var id = a.CapaCostoInventarioId!.Value;
            var source = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                SELECT c.* FROM CapasCostoInventario c
                INNER JOIN ProductoVariantes v ON v.Id=c.ProductoVarianteId AND v.EmpresaId={empresa}
                WHERE c.Id={id} AND c.ProductoVarianteId={variante}
                  AND c.AlmacenId={salida.AlmacenId}
                  AND c.UbicacionAlmacenId <=> {salida.UbicacionAlmacenId} FOR UPDATE
                """).IgnoreQueryFilters().AsTracking().SingleOrDefaultAsync();
            if (source is null || source.CostoUnitario != a.CostoUnitario || source.FechaOrigenUtc > salida.Fecha ||
                a.Cantidad > source.CantidadOriginal)
                throw new BusinessRuleException("La capa FIFO acreditada del despacho no coincide con su origen.");
            int capaId;
            if (cancelar)
            {
                // La reversión recupera la misma capa, no inventa una adquisición.
                if (source.CantidadRestante + (long)a.Cantidad > source.CantidadOriginal)
                    throw new BusinessRuleException("La cancelación superaría la cantidad original de la capa FIFO.");
                source.Restaurar(a.Cantidad);
                capaId = source.Id;
            }
            else
            {
                var capa = CapaCostoInventario.CrearDesdeMovimiento(variante, almacen, entrada.UbicacionAlmacenId,
                    entrada.Id, a.Cantidad, a.CostoUnitario, DateTime.SpecifyKind(source.FechaOrigenUtc, DateTimeKind.Utc),
                    entrada.CorrelationId, source.Id);
                db.Set<CapaCostoInventario>().Add(capa);
                await db.SaveChangesAsync();
                capaId = capa.Id;
            }
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                entrada.Id, variante, MetodoCosteoInventario.FIFO, a.Cantidad, a.CostoUnitario, entrada.CorrelationId, capaId));
        }
    }

    private async Task ConciliarPromedioAnteriorAsync(int empresa, MovimientoInventario entrada)
    {
        if (entrada.StockAnterior == 0) return;
        var huella = db.MovimientosInventario.AsNoTracking().Where(m =>
            EF.Property<int?>(m, "EmpresaId") == empresa && m.ProductoVarianteId == entrada.ProductoVarianteId &&
            m.AlmacenId == entrada.AlmacenId && m.UbicacionAlmacenId == entrada.UbicacionAlmacenId && m.Id < entrada.Id);
        var apertura = await huella.Where(m => m.StockAnterior == 0).MaxAsync(m => (int?)m.Id)
            ?? throw new BusinessRuleException("No hay apertura con costo acreditado en el destino del traslado.");
        var movimientos = await huella.Where(m => m.Id >= apertura).OrderBy(m => m.Id).ToListAsync();
        var ids = movimientos.Select(m => m.Id).ToArray();
        var importes = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .Where(a => ids.Contains(a.MovimientoInventarioId)).GroupBy(a => a.MovimientoInventarioId)
            .Select(g => new { Id = g.Key, Cantidad = g.Sum(a => a.Cantidad), Importe = g.Sum(a => a.Cantidad * a.CostoUnitario) })
            .ToDictionaryAsync(x => x.Id);
        int saldo = 0; decimal valor = 0;
        foreach (var m in movimientos)
        {
            var signo = m.Tipo == TipoMovimientoInventario.Entrada ? 1 : m.Tipo == TipoMovimientoInventario.Salida ? -1 : 0;
            if (signo == 0 || m.StockAnterior != saldo || m.StockNuevo < 0 ||
                (long)m.StockNuevo - saldo != signo * (long)m.Cantidad ||
                !importes.TryGetValue(m.Id, out var costo) || costo.Cantidad != m.Cantidad)
                throw new BusinessRuleException("El saldo promedio anterior no tiene una valoración completa.");
            saldo = m.StockNuevo; valor += signo * costo.Importe;
        }
        if (saldo != entrada.StockAnterior || valor < 0)
            throw new BusinessRuleException("El costo promedio anterior no concilia con el saldo físico.");
    }
}
