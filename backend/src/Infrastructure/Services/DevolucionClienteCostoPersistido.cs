using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Captura costo exacto de la salida y persiste su devolución por tramos.
/// Requiere que el llamador ya tenga bloqueada la venta y la posición física,
/// dentro de la transacción que confirma el documento.
/// </summary>
public sealed class DevolucionClienteCostoPersistido(AppDbContext db)
{
    public sealed record PlanCosto(
        MovimientoInventario Salida,
        IReadOnlyList<DevolucionClientePlanificadorReingreso.Tramo> Tramos)
    {
        public decimal Total => Tramos.Sum(t => t.CostoTotal);
    }

    public async Task<PlanCosto> PrepararAsync(Venta venta, DevolucionClienteDetalle detalle, int cantidadSegmento)
    {
        var empresa = EmpresaEnTransaccion();
        if (cantidadSegmento <= 0 || cantidadSegmento > detalle.Cantidad)
            throw new BusinessRuleException("La cantidad del segmento supera el detalle de devolución.");
        var original = venta.Detalles.SingleOrDefault(x => x.Id == detalle.VentaDetalleId);
        if (original is null || original.VentaId != venta.Id || original.ProductoId != detalle.ProductoId ||
            original.ProductoVarianteId != detalle.ProductoVarianteId ||
            original.ProductoVarianteId is not > 0 || original.AlmacenId is not > 0)
            throw new BusinessRuleException("No se encontró una línea de venta con ubicación y variante verificables.");

        var salidas = await db.Set<MovimientoInventario>().AsNoTracking().Where(m =>
                EF.Property<int?>(m, "EmpresaId") == empresa && m.VentaId == venta.Id &&
                m.Causa == CausaMovimientoInventario.Venta && m.Tipo == TipoMovimientoInventario.Salida &&
                m.ProductoId == original.ProductoId && m.ProductoVarianteId == original.ProductoVarianteId &&
                m.AlmacenId == original.AlmacenId && m.UbicacionAlmacenId == original.UbicacionAlmacenId)
            .Take(2).ToListAsync();
        if (salidas.Count != 1)
            throw new BusinessRuleException("El Kardex no acredita una única salida física en la ubicación de origen.");
        var salida = salidas[0];

        var activos = await db.Set<ReingresoFisicoDevolucionCliente>().AsNoTracking()
            .Where(x => x.EmpresaId == empresa && x.MovimientoSalidaId == salida.Id &&
                x.MovimientoReversionId == null)
            .GroupBy(x => x.AsignacionCostoSalidaId)
            .Select(g => new { Id = g.Key, Cantidad = g.Sum(x => x.Cantidad) })
            .ToDictionaryAsync(x => x.Id, x => x.Cantidad);
        var asignaciones = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .Where(a => a.MovimientoInventarioId == salida.Id &&
                a.ProductoVarianteId == original.ProductoVarianteId)
            .OrderBy(a => a.Id).ToListAsync();
        if (asignaciones.Sum(x => (long)x.Cantidad) != salida.Cantidad ||
            asignaciones.Select(x => x.Metodo).Distinct().Count() != 1 ||
            activos.Keys.Except(asignaciones.Select(x => x.Id)).Any())
            throw new BusinessRuleException("No se puede conciliar el costo persistido de la salida original.");

        return new(salida, DevolucionClientePlanificadorReingreso.Planear(
            asignaciones.Select(a => new DevolucionClientePlanificadorReingreso.Origen(
                a.Id, a.Metodo, a.CapaCostoInventarioId, a.Cantidad,
                activos.GetValueOrDefault(a.Id), a.CostoUnitario)).ToArray(), cantidadSegmento));
    }

    /// <summary>
    /// Para FIFO trazable consume del costo que llegó con la partida elegida,
    /// no necesariamente el primer tramo de toda la salida. Cada capa debe
    /// enlazar la misma recepción por su movimiento raíz; no se infiere por precio.
    /// </summary>
    public async Task<PlanCosto> AjustarAPartidasAsync(PlanCosto original,
        IReadOnlyList<DevolucionClienteCustodiaTrazable.Tramo> traza)
    {
        var empresa = EmpresaEnTransaccion();
        if (traza.Count == 0) return original;
        var salida = original.Salida;
        var variante = salida.ProductoVarianteId
            ?? throw new BusinessRuleException("La salida trazable no tiene variante.");
        var asignaciones = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking().Where(a =>
            a.MovimientoInventarioId == salida.Id && a.ProductoVarianteId == variante).OrderBy(a => a.Id).ToListAsync();
        if (asignaciones.Count == 0 || asignaciones.Sum(x => (long)x.Cantidad) != salida.Cantidad ||
            asignaciones.Select(a => a.Metodo).Distinct().Count() != 1 ||
            traza.Sum(t => (long)t.Evento.Cantidad) != original.Tramos.Sum(t => (long)t.Cantidad))
            throw new BusinessRuleException("La cantidad trazable no coincide con el costo de la salida.");
        if (asignaciones[0].Metodo != MetodoCosteoInventario.FIFO)
        {
            if (asignaciones.Select(x => x.CostoUnitario).Distinct().Count() != 1)
                throw new BusinessRuleException("El costo no FIFO de la salida trazable tiene tramos con distinto valor.");
            return original;
        }

        var activos = await db.Set<ReingresoFisicoDevolucionCliente>().AsNoTracking().Where(h =>
            h.EmpresaId == empresa && h.MovimientoSalidaId == salida.Id && h.MovimientoReversionId == null)
            .GroupBy(h => h.AsignacionCostoSalidaId).Select(g => new { Id=g.Key, Cantidad=g.Sum(h => h.Cantidad) })
            .ToDictionaryAsync(x => x.Id, x => x.Cantidad);
        var capas = new Dictionary<int, CapaCostoInventario>();
        async Task<CapaCostoInventario> Capa(int id)
        {
            if (capas.TryGetValue(id, out var cache)) return cache;
            var x = await db.Set<CapaCostoInventario>().AsNoTracking().SingleOrDefaultAsync(c =>
                c.Id == id && c.ProductoVarianteId == variante);
            if (x is null)
                throw new BusinessRuleException("No se puede comprobar la procedencia de una capa FIFO.");
            capas.Add(id, x);
            return x;
        }

        var raizPorAsignacion = new Dictionary<int, int>();
        foreach (var a in asignaciones)
        {
            var id = a.CapaCostoInventarioId
                ?? throw new BusinessRuleException("La salida FIFO no identifica su capa original.");
            var visitadas = new HashSet<int>();
            var c = await Capa(id);
            while (c.CapaCostoOrigenId is int padre)
            {
                if (!visitadas.Add(c.Id) || visitadas.Count > 128)
                    throw new BusinessRuleException("El historial de la capa FIFO no es válido.");
                c = await Capa(padre);
            }
            if (c.MovimientoInventarioOrigenId is int raiz)
                raizPorAsignacion.Add(a.Id, raiz);
        }
        var plan = new List<DevolucionClientePlanificadorReingreso.Tramo>();
        foreach (var t in traza.OrderBy(t => t.Partida.Id))
        {
            var id = t.Partida.Id;
            var entradas = await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().Where(e =>
                e.EmpresaId == empresa && e.PartidaTrazabilidadComercialId == id &&
                e.Etapa == Solqaryn.Domain.Common.EtapaCustodiaComercial.Entrada)
                .Select(e => e.MovimientoInventarioId).ToListAsync();
            if (entradas.Count != 1 || entradas[0] is not int movimientoRaiz ||
                !await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                    m.Id == movimientoRaiz && EF.Property<int?>(m, "EmpresaId") == empresa &&
                    m.ProductoVarianteId == variante && m.Tipo == TipoMovimientoInventario.Entrada))
                throw new BusinessRuleException("La partida no acredita una entrada propia identificable para el costo FIFO.");

            var elegibles = asignaciones.Where(a => raizPorAsignacion.GetValueOrDefault(a.Id) == movimientoRaiz).Select(a =>
                new DevolucionClientePlanificadorReingreso.Origen(a.Id, a.Metodo, a.CapaCostoInventarioId,
                    a.Cantidad, activos.GetValueOrDefault(a.Id), a.CostoUnitario)).ToArray();
            foreach (var tramo in DevolucionClientePlanificadorReingreso.Planear(elegibles, t.Evento.Cantidad))
            {
                activos[tramo.AsignacionId] = activos.GetValueOrDefault(tramo.AsignacionId) + tramo.Cantidad;
                plan.Add(tramo);
            }
        }

        var consolidados = plan.GroupBy(t => t.AsignacionId).Select(g =>
            g.First() with { Cantidad = g.Sum(x => x.Cantidad) }).ToArray();
        return new(salida, consolidados);
    }

    public async Task RegistrarAsync(DevolucionClienteDetalle detalle, PlanCosto plan,
        MovimientoInventario entrada, bool cuarentena)
    {
        var empresa = EmpresaEnTransaccion();
        if (entrada.Id <= 0 || entrada.DevolucionClienteId != detalle.DevolucionClienteId ||
            entrada.Causa != CausaMovimientoInventario.DevolucionCliente ||
            entrada.Tipo != TipoMovimientoInventario.Entrada ||
            entrada.AlmacenId is not > 0 || entrada.ProductoVarianteId is not > 0 ||
            entrada.ProductoVarianteId != detalle.ProductoVarianteId ||
            entrada.ProductoId != detalle.ProductoId ||
            entrada.Cantidad <= 0 || entrada.Cantidad > detalle.Cantidad || plan.Tramos.Sum(x => (long)x.Cantidad) != entrada.Cantidad)
            throw new BusinessRuleException("La entrada persistida no coincide con el detalle ni con el costo planificado.");

        foreach (var t in plan.Tramos)
        {
            CapaCostoInventario? nueva = null;
            if (t.CapaId is int id)
            {
                var padres = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                    SELECT c.* FROM CapasCostoInventario c
                    INNER JOIN ProductoVariantes v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresa}
                    WHERE c.Id = {id} AND c.ProductoVarianteId = {entrada.ProductoVarianteId}
                      AND c.AlmacenId = {plan.Salida.AlmacenId}
                      AND c.UbicacionAlmacenId <=> {plan.Salida.UbicacionAlmacenId}
                    FOR UPDATE
                    """).IgnoreQueryFilters().AsTracking().ToListAsync();
                var padre = padres.SingleOrDefault();
                if (padre is null || padre.CostoUnitario != t.CostoUnitario)
                    throw new BusinessRuleException("La capa original no coincide con la asignación de la salida.");
                nueva = CapaCostoInventario.CrearDesdeMovimiento(entrada.ProductoVarianteId.Value,
                    entrada.AlmacenId.Value, entrada.UbicacionAlmacenId, entrada.Id,
                    t.Cantidad, t.CostoUnitario,
                    padre.FechaOrigenUtc.Kind == DateTimeKind.Unspecified
                        ? DateTime.SpecifyKind(padre.FechaOrigenUtc, DateTimeKind.Utc) : padre.FechaOrigenUtc,
                    $"{entrada.CorrelationId}:capa:{t.AsignacionId}", padre.Id);
                db.Set<CapaCostoInventario>().Add(nueva);
                await db.SaveChangesAsync();
            }
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                entrada.Id, entrada.ProductoVarianteId.Value, t.Metodo, t.Cantidad, t.CostoUnitario,
                entrada.CorrelationId, nueva?.Id));
            db.Set<ReingresoFisicoDevolucionCliente>().Add(ReingresoFisicoDevolucionCliente.Crear(
                empresa, detalle.Id, plan.Salida.Id, t.AsignacionId, entrada.Id,
                entrada.ProductoVarianteId.Value, entrada.AlmacenId.Value, entrada.UbicacionAlmacenId,
                cuarentena, t.Metodo, t.CapaId, nueva?.Id, t.Cantidad, t.CostoUnitario));
        }
        await db.SaveChangesAsync();
    }

    public sealed record ReversionCosto(MovimientoInventario Entrada,
        IReadOnlyList<ReingresoFisicoDevolucionCliente> Huellas,
        IReadOnlyDictionary<int, CapaCostoInventario> Capas)
    {
        public decimal Total => Huellas.Sum(h => h.Cantidad * h.CostoUnitarioOriginal);
    }

    /// <summary>
    /// Llamar después de bloquear la misma posición y antes de escribir
    /// Kardex. El saldo disponible por sí solo no prueba custodia. Para costo
    /// no FIFO se falla cerrado cuando una salida posterior impide distinguir
    /// las unidades de este reingreso de otras unidades fungibles.
    /// </summary>
    public async Task<ReversionCosto> PrepararReversionAsync(DevolucionClienteDetalle detalle,
        int movimientoEntradaId, int reservadoActual)
    {
        var empresa = EmpresaEnTransaccion();
        if (reservadoActual != 0)
            throw new BusinessRuleException("Libera las reservas de la posición antes de revertir la devolución.");

        var huellas = await db.Set<ReingresoFisicoDevolucionCliente>()
            .Where(x => x.EmpresaId == empresa && x.DevolucionDetalleId == detalle.Id &&
                x.MovimientoEntradaId == movimientoEntradaId)
            .OrderBy(x => x.Id).ToListAsync();
        var cantidadSegmento = huellas.Sum(h => (long)h.Cantidad);
        if (cantidadSegmento <= 0 || cantidadSegmento > detalle.Cantidad || huellas.Any(h => h.Revertido))
            throw new BusinessRuleException("No se acredita un único reingreso vigente para el detalle.");

        var entrada = await db.Set<MovimientoInventario>().AsNoTracking().SingleOrDefaultAsync(m =>
            EF.Property<int?>(m, "EmpresaId") == empresa && m.Id == movimientoEntradaId &&
            m.DevolucionClienteId == detalle.DevolucionClienteId &&
            m.Causa == CausaMovimientoInventario.DevolucionCliente &&
            m.Tipo == TipoMovimientoInventario.Entrada);
        if (entrada is null || entrada.AlmacenId is not > 0 || entrada.ProductoVarianteId is not > 0 ||
            entrada.ProductoId != detalle.ProductoId || entrada.ProductoVarianteId != detalle.ProductoVarianteId ||
            entrada.Cantidad != cantidadSegmento || huellas.Any(h => h.ProductoVarianteId != entrada.ProductoVarianteId ||
                h.AlmacenDestinoId != entrada.AlmacenId || h.UbicacionDestinoId != entrada.UbicacionAlmacenId))
            throw new BusinessRuleException("La huella del detalle no coincide con su entrada en Kardex.");

        if (huellas.Any(h => h.MetodoOriginal != MetodoCosteoInventario.FIFO) &&
            await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                EF.Property<int?>(m, "EmpresaId") == empresa &&
                m.Id > entrada.Id && m.ProductoVarianteId == entrada.ProductoVarianteId &&
                m.AlmacenId == entrada.AlmacenId && m.UbicacionAlmacenId == entrada.UbicacionAlmacenId &&
                m.StockNuevo < m.StockAnterior))
            throw new BusinessRuleException("Hay salidas posteriores y no se puede acreditar que el reingreso permanezca en esa posición.");

        var capas = new Dictionary<int, CapaCostoInventario>();
        foreach (var h in huellas.Where(h => h.CapaCostoReingresoId.HasValue).OrderBy(h => h.CapaCostoReingresoId))
        {
            var lista = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                SELECT c.* FROM CapasCostoInventario c
                INNER JOIN ProductoVariantes v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresa}
                WHERE c.Id = {h.CapaCostoReingresoId} AND c.ProductoVarianteId = {h.ProductoVarianteId}
                  AND c.AlmacenId = {h.AlmacenDestinoId} AND c.UbicacionAlmacenId <=> {h.UbicacionDestinoId}
                FOR UPDATE
                """).IgnoreQueryFilters().AsTracking().ToListAsync();
            var capa = lista.SingleOrDefault();
            if (capa is null || capa.MovimientoInventarioOrigenId != entrada.Id ||
                capa.CapaCostoOrigenId != h.CapaCostoOriginalId ||
                capa.CantidadOriginal != h.Cantidad || capa.CantidadRestante != h.Cantidad ||
                capa.CostoUnitario != h.CostoUnitarioOriginal || !capas.TryAdd(capa.Id, capa))
                throw new BusinessRuleException("La capa retornada ya no conserva todas las unidades originales.");
        }

        return new(entrada, huellas, capas);
    }

    public async Task RegistrarReversionAsync(ReversionCosto plan, MovimientoInventario salida)
    {
        var empresa = EmpresaEnTransaccion();
        var entrada = plan.Entrada;
        if (salida.Id <= 0 || salida.Id == entrada.Id ||
            salida.Tipo != TipoMovimientoInventario.Salida ||
            salida.Causa != CausaMovimientoInventario.AnulacionDevolucionCliente ||
            salida.DevolucionClienteId != entrada.DevolucionClienteId ||
            salida.ProductoId != entrada.ProductoId ||
            salida.ProductoVarianteId != entrada.ProductoVarianteId ||
            salida.AlmacenId != entrada.AlmacenId || salida.UbicacionAlmacenId != entrada.UbicacionAlmacenId ||
            salida.Cantidad != entrada.Cantidad ||
            plan.Huellas.Any(h => h.EmpresaId != empresa || h.Revertido))
            throw new BusinessRuleException("La reversión no coincide con la entrada original.");

        foreach (var h in plan.Huellas)
        {
            if (h.CapaCostoReingresoId is int id)
                plan.Capas[id].Consumir(h.Cantidad);
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                salida.Id, h.ProductoVarianteId, h.MetodoOriginal, h.Cantidad, h.CostoUnitarioOriginal,
                salida.CorrelationId, h.CapaCostoReingresoId));
            h.RegistrarReversion(salida.Id);
        }
        await db.SaveChangesAsync();
    }

    private int EmpresaEnTransaccion()
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("El costo de la devolución requiere transacción y empresa privada autorizadas.");
        return empresa;
    }
}
