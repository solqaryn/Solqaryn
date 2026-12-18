using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>
/// Aplica la valoración a una salida nueva del orquestador, dentro de su
/// transacción. No abre ni confirma transacciones y no altera el saldo físico.
/// El orquestador debe persistir la salida en esa misma transacción y no invocar
/// este puerto para materializar movimientos históricos.
/// </summary>
public sealed class CosteoSalidaMovimientoRepository(AppDbContext db)
{
    public async Task<ResultadoCosteoInventario> RegistrarSalidaAsync(
        int movimientoId, CancellationToken cancellationToken = default)
    {
        var empresaId = db.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada para valorar inventario.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("El movimiento y su valoración requieren la misma transacción.");

        // El bloqueo institucional de empresa/política precede al del movimiento y sus capas.
        var politica = await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresaId, tracking: true);
        var movimiento = await BloquearMovimientoAsync(empresaId, movimientoId, cancellationToken);

        if (movimiento.Tipo != TipoMovimientoInventario.Salida ||
            movimiento.ProductoVarianteId is not int varianteId || movimiento.AlmacenId is not int almacenId ||
            movimiento.Cantidad <= 0 || (long)movimiento.StockAnterior - movimiento.StockNuevo != movimiento.Cantidad ||
            movimiento.StockNuevo < 0 || string.IsNullOrWhiteSpace(movimiento.CorrelationId))
            throw new BusinessRuleException("La salida no tiene una huella física válida para valorarla.");

        // El lock de movimiento serializa los reintentos y permite conservar el método
        // ya aplicado incluso si la política de la empresa se modificó después.
        var existentes = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .Where(a => a.MovimientoInventarioId == movimientoId)
            .ToListAsync(cancellationToken);
        if (existentes.Count > 0)
            return PlanificadorCosteoInventario.ReconstruirReversion(movimientoId, varianteId, movimiento.Cantidad, existentes);

        var fecha = DateTime.SpecifyKind(movimiento.Fecha, DateTimeKind.Utc);
        if (politica is null || politica.VigenteDesdeUtc > fecha)
            throw new BusinessRuleException("La salida no tiene política de costeo vigente acreditada para su fecha.");

        CapaCostoInventario[] capas = [];
        CostoEstandarInventario? estandar = null;
        decimal? promedio = null;
        if (politica.Metodo == MetodoCosteoInventario.FIFO)
        {
            capas = (await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                SELECT c.* FROM `CapasCostoInventario` c
                INNER JOIN `ProductoVariantes` v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresaId}
                WHERE c.ProductoVarianteId = {varianteId} AND c.AlmacenId = {almacenId}
                  AND c.UbicacionAlmacenId <=> {movimiento.UbicacionAlmacenId}
                  AND c.CantidadRestante > 0 AND c.FechaOrigenUtc <= {fecha}
                ORDER BY c.FechaOrigenUtc, c.Id FOR UPDATE
                """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken)).ToArray();
            if (capas.Sum(c => (long)c.CantidadRestante) != movimiento.StockAnterior)
                throw new BusinessRuleException("El saldo de las capas FIFO no concilia con el saldo anterior de la salida.");
        }
        else if (politica.Metodo == MetodoCosteoInventario.Estandar)
        {
            estandar = await ObtenerEstandarAsync(empresaId, varianteId, fecha, cancellationToken);
        }
        else if (politica.Metodo == MetodoCosteoInventario.PromedioPonderado)
        {
            promedio = await ObtenerPromedioFisicoAsync(empresaId, movimiento, cancellationToken);
        }

        var resultado = PlanificadorCosteoInventario.ValorarSalida(politica.Metodo, varianteId, almacenId,
            movimiento.UbicacionAlmacenId, movimiento.Cantidad, movimiento.StockAnterior, fecha, promedio, estandar, capas);
        var porId = capas.ToDictionary(c => c.Id);
        foreach (var asignacion in resultado.Asignaciones)
        {
            if (asignacion.CapaCostoInventarioId is int capaId)
                porId[capaId].Consumir(asignacion.Cantidad);
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                movimiento.Id, varianteId, resultado.Metodo, asignacion.Cantidad, asignacion.CostoUnitario,
                movimiento.CorrelationId, asignacion.CapaCostoInventarioId));
        }
        // La precisión histórica de esta columna se conserva. El total exacto
        // no se reconstruye multiplicando este promedio redondeado.
        movimiento.CostoUnitario = decimal.Round(resultado.CostoUnitarioPromedio, 2, MidpointRounding.AwayFromZero);
        await db.SaveChangesAsync(cancellationToken);
        return resultado;
    }


    /// <summary>Materializa la entrada de una compra nueva en la misma transacción del proveedor.</summary>
    public Task<ResultadoCosteoInventario> RegistrarEntradaCompraAsync(
        int movimientoId, CancellationToken cancellationToken = default)
        => RegistrarEntradaAdquisicionAsync(movimientoId, null, recepcion: false, cancellationToken);

    public Task<ResultadoCosteoInventario> RegistrarEntradaCompraAsync(
        int movimientoId, decimal costoRealDocumento, CancellationToken cancellationToken = default)
        => RegistrarEntradaAdquisicionAsync(movimientoId, costoRealDocumento, recepcion: false, cancellationToken);

    public Task<ResultadoCosteoInventario> RegistrarEntradaRecepcionAsync(
        int movimientoId, decimal costoRealDocumento, CancellationToken cancellationToken = default)
        => RegistrarEntradaAdquisicionAsync(movimientoId, costoRealDocumento, recepcion: true, cancellationToken);

    private async Task<ResultadoCosteoInventario> RegistrarEntradaAdquisicionAsync(
        int movimientoId, decimal? costoRealDocumento, bool recepcion, CancellationToken cancellationToken)
    {
        var empresaId = db.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada para valorar la compra.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La compra y su valoración requieren la misma transacción.");

        var politica = await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresaId, tracking: true);
        var entrada = await BloquearMovimientoAsync(empresaId, movimientoId, cancellationToken);

        var origenValido = recepcion
            ? entrada.Causa == CausaMovimientoInventario.RecepcionCompra && entrada.RecepcionCompraId is > 0 && entrada.CompraId is null
            : entrada.Causa == CausaMovimientoInventario.Compra && entrada.CompraId is > 0 && entrada.RecepcionCompraId is null;
        if (entrada.Tipo != TipoMovimientoInventario.Entrada || !origenValido ||
            entrada.ProductoVarianteId is not int varianteId || entrada.AlmacenId is not int almacenId ||
            entrada.Cantidad <= 0 || entrada.StockAnterior < 0 ||
            (long)entrada.StockAnterior + entrada.Cantidad != entrada.StockNuevo ||
            (costoRealDocumento ?? entrada.CostoUnitario) is not decimal real || real < 0m ||
            decimal.Round(real, 4) != real || string.IsNullOrWhiteSpace(entrada.CorrelationId))
            throw new BusinessRuleException("La entrada no identifica una compra física válida con costo real.");

        var existentes = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .Where(a => a.MovimientoInventarioId == movimientoId).ToListAsync(cancellationToken);
        if (existentes.Count > 0)
            return PlanificadorCosteoInventario.ReconstruirReversion(movimientoId, varianteId, entrada.Cantidad, existentes);

        var fecha = DateTime.SpecifyKind(entrada.Fecha, DateTimeKind.Utc);
        if (politica is null || politica.VigenteDesdeUtc > fecha)
            throw new BusinessRuleException("La entrada no tiene política de costeo vigente acreditada para su fecha.");

        int? capaId = null;
        var precio = real;
        switch (politica.Metodo)
        {
            case MetodoCosteoInventario.FIFO:
                var actuales = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                    SELECT c.* FROM `CapasCostoInventario` c
                    INNER JOIN `ProductoVariantes` v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresaId}
                    WHERE c.ProductoVarianteId = {varianteId} AND c.AlmacenId = {almacenId}
                      AND c.UbicacionAlmacenId <=> {entrada.UbicacionAlmacenId}
                      AND (c.CantidadRestante > 0 OR c.MovimientoInventarioOrigenId = {movimientoId})
                    ORDER BY c.FechaOrigenUtc, c.Id FOR UPDATE
                    """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken);
                if (actuales.Any(c => c.MovimientoInventarioOrigenId == movimientoId || c.FechaOrigenUtc > fecha) ||
                    actuales.Sum(c => (long)c.CantidadRestante) != entrada.StockAnterior)
                    throw new BusinessRuleException("No se acreditó el saldo FIFO inicial; no se puede inventar una capa histórica.");
                var capa = CapaCostoInventario.CrearDesdeMovimiento(varianteId, almacenId,
                    entrada.UbicacionAlmacenId, movimientoId, entrada.Cantidad, real, fecha, entrada.CorrelationId);
                db.Set<CapaCostoInventario>().Add(capa);
                await db.SaveChangesAsync(cancellationToken);
                capaId = capa.Id;
                break;

            case MetodoCosteoInventario.Estandar:
                var estandar = await ObtenerEstandarAsync(empresaId, varianteId, fecha, cancellationToken)
                    ?? throw new BusinessRuleException("No hay costo estándar vigente para la compra.");
                precio = estandar.CostoUnitario;
                db.Set<VariacionCostoEstandarInventario>().Add(VariacionCostoEstandarInventario.Crear(
                    movimientoId, varianteId, estandar.Id, entrada.Cantidad, real, precio, entrada.CorrelationId));
                break;

            case MetodoCosteoInventario.PromedioPonderado:
                // La entrada conserva su propio costo de adquisición. El saldo promedio
                // se actualiza en la operación de compra sobre la existencia bloqueada.
                break;

            default:
                throw new BusinessRuleException("El método de costeo de la entrada no es válido.");
        }

        db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
            movimientoId, varianteId, politica.Metodo, entrada.Cantidad, precio, entrada.CorrelationId, capaId));
        await db.SaveChangesAsync(cancellationToken);
        return ResultadoCosteoInventario.Crear(politica.Metodo, entrada.Cantidad,
            new[] { AsignacionCostoInventario.Crear(entrada.Cantidad, precio, capaId) });
    }

    private async Task<decimal> ObtenerPromedioFisicoAsync(int empresa, MovimientoInventario salida,
        CancellationToken cancellationToken)
    {
        // La fila física ya se bloqueó en el orquestador. La última existencia en cero
        // es un límite comprobable; nunca se reconstruye una apertura con el costo de catálogo.
        var huella = db.MovimientosInventario.AsNoTracking().Where(m =>
            EF.Property<int?>(m, "EmpresaId") == empresa && m.ProductoVarianteId == salida.ProductoVarianteId
            && m.AlmacenId == salida.AlmacenId && m.UbicacionAlmacenId == salida.UbicacionAlmacenId && m.Id < salida.Id);
        var apertura = await huella.Where(m => m.StockAnterior == 0).MaxAsync(m => (int?)m.Id, cancellationToken)
            ?? throw new BusinessRuleException("No hay apertura valorada para acreditar el promedio de esta existencia.");
        var movimientos = await huella.Where(m => m.Id >= apertura).OrderBy(m => m.Id)
            .Select(m => new { m.Id, m.Tipo, m.Cantidad, m.StockAnterior, m.StockNuevo }).ToListAsync(cancellationToken);
        var ids = movimientos.Select(m => m.Id).ToArray();
        var importes = await db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
            .Where(a => ids.Contains(a.MovimientoInventarioId))
            .GroupBy(a => a.MovimientoInventarioId)
            .Select(g => new { Id = g.Key, Cantidad = g.Sum(a => a.Cantidad), Importe = g.Sum(a => a.Cantidad * a.CostoUnitario) })
            .ToDictionaryAsync(a => a.Id, cancellationToken);
        int saldo = 0;
        decimal valor = 0m;
        foreach (var m in movimientos)
        {
            var signo = m.Tipo == TipoMovimientoInventario.Entrada ? 1 : m.Tipo == TipoMovimientoInventario.Salida ? -1 : 0;
            if (signo == 0 || m.StockAnterior != saldo || m.StockNuevo < 0 ||
                (long)m.StockNuevo - saldo != signo * (long)m.Cantidad ||
                !importes.TryGetValue(m.Id, out var costo) || costo.Cantidad != m.Cantidad)
                throw new BusinessRuleException("Hay movimientos sin valoración o sin conciliación física; no se puede calcular el promedio.");
            saldo = m.StockNuevo;
            valor += signo * costo.Importe;
        }
        if (saldo <= 0 || saldo != salida.StockAnterior || valor < 0m)
            throw new BusinessRuleException("El saldo valorado no coincide con la existencia anterior a la salida.");
        return decimal.Round(valor / saldo, 4, MidpointRounding.AwayFromZero);
    }

    public Task<ResultadoCosteoInventario> RegistrarAnulacionRecepcionAsync(
        int anulacionId, string correlacionOriginal, CancellationToken cancellationToken = default) =>
        RegistrarAnulacionEntradaAsync(anulacionId, correlacionOriginal, recepcion: true, cancellationToken);

    public Task<ResultadoCosteoInventario> RegistrarAnulacionCompraAsync(
        int anulacionId, string correlacionOriginal, CancellationToken cancellationToken = default) =>
        RegistrarAnulacionEntradaAsync(anulacionId, correlacionOriginal, recepcion: false, cancellationToken);

    private async Task<ResultadoCosteoInventario> RegistrarAnulacionEntradaAsync(
        int anulacionId, string correlacionOriginal, bool recepcion, CancellationToken cancellationToken)
    {
        var empresa = db.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Se requiere empresa autorizada.");
        if (db.Database.CurrentTransaction is null || string.IsNullOrWhiteSpace(correlacionOriginal))
            throw new InvalidOperationException("La anulación exige transacción y correlación original.");
        var anulacion = await BloquearMovimientoAsync(empresa, anulacionId, cancellationToken);
        var causaEntrada = recepcion ? CausaMovimientoInventario.RecepcionCompra : CausaMovimientoInventario.Compra;
        var causaAnular = recepcion ? CausaMovimientoInventario.AnulacionRecepcionCompra : CausaMovimientoInventario.AnulacionCompra;
        var documento = recepcion ? anulacion.RecepcionCompraId : anulacion.CompraId;
        if (anulacion.Tipo != TipoMovimientoInventario.Salida || anulacion.Causa != causaAnular
            || documento is not > 0 || anulacion.ProductoVarianteId is not int variante
            || anulacion.AlmacenId is not int almacen || anulacion.Cantidad <= 0 || anulacion.StockNuevo < 0
            || (long)anulacion.StockAnterior - anulacion.StockNuevo != anulacion.Cantidad)
            throw new BusinessRuleException("La anulación no tiene una huella física de recepción válida.");
        var huella = db.MovimientosInventario.AsNoTracking().Where(m =>
            EF.Property<int?>(m, "EmpresaId") == empresa && (recepcion ? m.RecepcionCompraId == documento : m.CompraId == documento) &&
            m.ProductoVarianteId == variante && m.AlmacenId == almacen && m.UbicacionAlmacenId == anulacion.UbicacionAlmacenId);
        var originales = await huella.Where(m => m.Tipo == TipoMovimientoInventario.Entrada &&
            m.Causa == causaEntrada && m.CorrelationId == correlacionOriginal &&
            m.Id < anulacion.Id && m.Cantidad == anulacion.Cantidad).Select(m => m.Id).Take(2).ToListAsync(cancellationToken);
        if (originales.Count != 1)
            throw new BusinessRuleException("No se identificó una única entrada original para anular.");
        var original = await BloquearMovimientoAsync(empresa, originales[0], cancellationToken);
        var historial = db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking();
        var asignaciones = await historial.Where(a => a.MovimientoInventarioId == original.Id).ToListAsync(cancellationToken);
        var resultado = PlanificadorCosteoInventario.ReconstruirReversion(original.Id, variante, original.Cantidad, asignaciones);
        var reversas = huella.Where(m => m.Causa == causaAnular).Select(m => m.Id);
        var anteriores = await historial.Where(a => reversas.Contains(a.MovimientoInventarioId)).ToListAsync(cancellationToken);
        if (anteriores.Any(a => a.MovimientoInventarioId != anulacion.Id))
            throw new BusinessRuleException("La recepción ya tiene otra anulación valorada en esta existencia.");
        if (anteriores.Count != 0)
        {
            var anterior = PlanificadorCosteoInventario.ReconstruirReversion(anulacion.Id, variante, anulacion.Cantidad, anteriores);
            if (anterior.Metodo != resultado.Metodo || !anterior.Asignaciones.SequenceEqual(resultado.Asignaciones))
                throw new BusinessRuleException("La anulación registrada no concilia con la entrada original.");
            return anterior;
        }
        var variaciones = db.Set<VariacionCostoEstandarInventario>();
        if (resultado.Metodo == MetodoCosteoInventario.Estandar)
        {
            var variacion = await variaciones.AsNoTracking().SingleOrDefaultAsync(x =>
                x.MovimientoInventarioId == original.Id && x.ProductoVarianteId == variante, cancellationToken)
                ?? throw new BusinessRuleException("Falta la variación estándar de la entrada original.");
            variaciones.Add(variacion.Revertir(anulacion.Id, anulacion.CorrelationId));
        }
        foreach (var asignacion in resultado.Asignaciones)
        {
            if (asignacion.CapaCostoInventarioId is int capaId)
            {
                var capas = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                    SELECT c.* FROM `CapasCostoInventario` c
                    INNER JOIN `ProductoVariantes` v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresa}
                    WHERE c.Id = {capaId} AND c.MovimientoInventarioOrigenId = {original.Id}
                      AND c.ProductoVarianteId = {variante} AND c.AlmacenId = {almacen}
                      AND c.UbicacionAlmacenId <=> {original.UbicacionAlmacenId} FOR UPDATE
                    """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken);
                var capa = capas.SingleOrDefault() ?? throw new BusinessRuleException("Falta la capa FIFO de la entrada.");
                if (capa.CantidadRestante != asignacion.Cantidad || capa.CostoUnitario != asignacion.CostoUnitario)
                    throw new BusinessRuleException("La capa FIFO original no está íntegra para anularla.");
                capa.Consumir(asignacion.Cantidad);
            }
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                anulacion.Id, variante, resultado.Metodo, asignacion.Cantidad, asignacion.CostoUnitario,
                anulacion.CorrelationId, asignacion.CapaCostoInventarioId));
        }
        anulacion.CostoUnitario = decimal.Round(resultado.CostoUnitarioPromedio, 2, MidpointRounding.AwayFromZero);
        await db.SaveChangesAsync(cancellationToken);
        return resultado;
    }

    private async Task<CostoEstandarInventario?> ObtenerEstandarAsync(int empresaId, int varianteId,
        DateTime fecha, CancellationToken cancellationToken)
    {
        var vigentes = await db.Set<CostoEstandarInventario>().FromSqlInterpolated($"""
            SELECT c.* FROM `CostosEstandarInventario` c
            INNER JOIN `ProductoVariantes` v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresaId}
            WHERE c.ProductoVarianteId = {varianteId} AND c.VigenteDesdeUtc <= {fecha}
              AND (c.VigenteHastaUtc IS NULL OR c.VigenteHastaUtc > {fecha}) FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken);
        if (vigentes.Count > 1)
            throw new BusinessRuleException("Hay más de un costo estándar para la fecha del movimiento.");
        return vigentes.SingleOrDefault();
    }

    /// <summary>Revierte una salida de venta a partir de sus asignaciones persistidas.</summary>
    public Task<ResultadoCosteoInventario> RegistrarAnulacionVentaAsync(
        int originalId, int anulacionId, CancellationToken cancellationToken = default) =>
        RegistrarReversionSalidaAsync(originalId, anulacionId, esDevolucionProveedor: false, cancellationToken);

    public Task<ResultadoCosteoInventario> RegistrarAnulacionDevolucionProveedorAsync(
        int originalId, int anulacionId, CancellationToken cancellationToken = default) =>
        RegistrarReversionSalidaAsync(originalId, anulacionId, esDevolucionProveedor: true, cancellationToken);

    private async Task<ResultadoCosteoInventario> RegistrarReversionSalidaAsync(
        int originalId, int anulacionId, bool esDevolucionProveedor, CancellationToken cancellationToken)
    {
        var empresaId = db.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada para revertir el costo.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La anulación y la reversión de costo requieren la misma transacción.");
        if (originalId <= 0 || anulacionId <= 0 || originalId == anulacionId)
            throw new BusinessRuleException("La anulación debe identificar un movimiento original distinto.");

        // Mantener el orden de bloqueo de salida aunque la reversión no utilice la política.
        // La autoridad de costo de la anulación son sólo las asignaciones originales.
        _ = await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresaId, tracking: true);
        var original = await BloquearMovimientoAsync(empresaId, originalId, cancellationToken);
        var anulacion = await BloquearMovimientoAsync(empresaId, anulacionId, cancellationToken);

        var causaSalida = esDevolucionProveedor ? CausaMovimientoInventario.DevolucionProveedor : CausaMovimientoInventario.Venta;
        var causaAnulacion = esDevolucionProveedor ? CausaMovimientoInventario.AnulacionDevolucionProveedor : CausaMovimientoInventario.AnulacionVenta;
        var documento = esDevolucionProveedor ? original.DevolucionProveedorId : original.VentaId;
        var documentoAnulacion = esDevolucionProveedor ? anulacion.DevolucionProveedorId : anulacion.VentaId;
        if (original.Tipo != TipoMovimientoInventario.Salida || original.Causa != causaSalida ||
            anulacion.Tipo != TipoMovimientoInventario.Entrada || anulacion.Causa != causaAnulacion ||
            documento is not > 0 || documentoAnulacion != documento ||
            original.ProductoVarianteId is not int varianteId || anulacion.ProductoVarianteId != varianteId ||
            original.AlmacenId is not int almacenId || anulacion.AlmacenId != almacenId ||
            original.UbicacionAlmacenId != anulacion.UbicacionAlmacenId || original.Cantidad != anulacion.Cantidad ||
            anulacion.Cantidad <= 0 || (long)anulacion.StockNuevo - anulacion.StockAnterior != anulacion.Cantidad ||
            anulacion.Fecha < original.Fecha || string.IsNullOrWhiteSpace(anulacion.CorrelationId))
            throw new BusinessRuleException("El movimiento de anulación no corresponde a la misma salida original.");

        var huella = db.MovimientosInventario.Where(m =>
            EF.Property<int?>(m, "EmpresaId") == empresaId && m.ProductoVarianteId == varianteId &&
            m.AlmacenId == almacenId && m.UbicacionAlmacenId == original.UbicacionAlmacenId);
        if (esDevolucionProveedor)
        {
            var prefijo = $"devolucion-proveedor:{documento}:";
            var origenPrefijo = prefijo + "confirmar:";
            if (!original.CorrelationId.StartsWith(origenPrefijo, StringComparison.Ordinal))
                throw new BusinessRuleException("La devolución no tiene correlación de origen válida.");
            var detalle = original.CorrelationId[origenPrefijo.Length..];
            if (!int.TryParse(detalle, System.Globalization.NumberStyles.None,
                System.Globalization.CultureInfo.InvariantCulture, out var detalleId) || detalleId <= 0 ||
                anulacion.CorrelationId != prefijo + "anular:" + detalle)
                throw new BusinessRuleException("La anulación de costo no corresponde al detalle original de devolución.");
            huella = huella.Where(m => m.DevolucionProveedorId == documento &&
                (m.CorrelationId == original.CorrelationId || m.CorrelationId == anulacion.CorrelationId));
        }
        else
            huella = huella.Where(m => m.VentaId == documento);

        var salidas = await huella.CountAsync(m => m.Tipo == TipoMovimientoInventario.Salida &&
            m.Causa == causaSalida, cancellationToken);
        if (salidas != 1)
            throw new BusinessRuleException("No se puede identificar una única salida original del documento.");

        var historial = db.Set<AsignacionCostoMovimientoInventario>().AsNoTracking();
        var originales = await historial.Where(a => a.MovimientoInventarioId == originalId).ToListAsync(cancellationToken);
        var resultado = PlanificadorCosteoInventario.ReconstruirReversion(originalId, varianteId, original.Cantidad, originales);
        var anulaciones = huella.Where(m => m.Tipo == TipoMovimientoInventario.Entrada &&
            m.Causa == causaAnulacion).Select(m => m.Id);
        var yaRevertidas = await historial.Where(a => anulaciones.Contains(a.MovimientoInventarioId)).ToListAsync(cancellationToken);
        if (yaRevertidas.Any(a => a.MovimientoInventarioId != anulacionId))
            throw new BusinessRuleException("La salida ya tiene otro movimiento de anulación valorado.");
        if (yaRevertidas.Count > 0)
        {
            var anterior = PlanificadorCosteoInventario.ReconstruirReversion(anulacionId, varianteId, anulacion.Cantidad, yaRevertidas);
            if (anterior.Metodo != resultado.Metodo ||
                !anterior.Asignaciones.OrderBy(a => a.CapaCostoInventarioId).SequenceEqual(resultado.Asignaciones.OrderBy(a => a.CapaCostoInventarioId)))
                throw new BusinessRuleException("La anulación registrada no coincide con las asignaciones originales.");
            return anterior;
        }

        if (resultado.Metodo == MetodoCosteoInventario.FIFO)
        {
            var buscadas = resultado.Asignaciones.Select(a => a.CapaCostoInventarioId!.Value).ToHashSet();
            if (buscadas.Count != resultado.Asignaciones.Count)
                throw new BusinessRuleException("Las asignaciones originales repiten una capa FIFO.");
            // Bloquear en orden estable por ID. Cada lectura conserva el ámbito de empresa y clave física.
            foreach (var capaId in buscadas.Order())
            {
                var encontradas = await db.Set<CapaCostoInventario>().FromSqlInterpolated($"""
                    SELECT c.* FROM `CapasCostoInventario` c
                    INNER JOIN `ProductoVariantes` v ON v.Id = c.ProductoVarianteId AND v.EmpresaId = {empresaId}
                    WHERE c.Id = {capaId} AND c.ProductoVarianteId = {varianteId} AND c.AlmacenId = {almacenId}
                      AND c.UbicacionAlmacenId <=> {original.UbicacionAlmacenId}
                    FOR UPDATE
                    """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken);
                var capa = encontradas.SingleOrDefault()
                    ?? throw new BusinessRuleException("No se encontró la capa original de la salida.");
                var asignacion = resultado.Asignaciones.Single(a => a.CapaCostoInventarioId == capaId);
                if (capa.CostoUnitario != asignacion.CostoUnitario)
                    throw new BusinessRuleException("La capa original no coincide con el costo conservado de la salida.");
                capa.Restaurar(asignacion.Cantidad);
            }
        }

        foreach (var asignacion in resultado.Asignaciones)
            db.Set<AsignacionCostoMovimientoInventario>().Add(AsignacionCostoMovimientoInventario.Crear(
                anulacionId, varianteId, resultado.Metodo, asignacion.Cantidad, asignacion.CostoUnitario,
                anulacion.CorrelationId, asignacion.CapaCostoInventarioId));

        anulacion.CostoUnitario = decimal.Round(resultado.CostoUnitarioPromedio, 2, MidpointRounding.AwayFromZero);
        await db.SaveChangesAsync(cancellationToken);
        return resultado;
    }

    private async Task<MovimientoInventario> BloquearMovimientoAsync(int empresaId, int movimientoId,
        CancellationToken cancellationToken)
    {
        var candidatos = await db.MovimientosInventario.FromSqlInterpolated($"""
            SELECT m.* FROM `MovimientosInventario` m
            INNER JOIN `ProductoVariantes` v ON v.Id = m.ProductoVarianteId AND v.EmpresaId = {empresaId}
            INNER JOIN `Almacenes` a ON a.Id = m.AlmacenId
            INNER JOIN `Sucursales` s ON s.Id = a.SucursalId AND s.EmpresaId = {empresaId}
            WHERE m.Id = {movimientoId} AND m.EmpresaId = {empresaId}
              AND (m.UbicacionAlmacenId IS NULL OR EXISTS (
                  SELECT 1 FROM `UbicacionesAlmacen` u
                  WHERE u.Id = m.UbicacionAlmacenId AND u.AlmacenId = a.Id))
            FOR UPDATE
            """).IgnoreQueryFilters().AsTracking().ToListAsync(cancellationToken);
        return candidatos.SingleOrDefault()
            ?? throw new ForbiddenAccessException("El movimiento no pertenece a la empresa autorizada.");
    }
}
