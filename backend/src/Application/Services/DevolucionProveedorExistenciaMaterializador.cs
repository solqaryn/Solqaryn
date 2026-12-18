using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

public sealed record DevolucionProveedorLineaFisica(
    int DetalleId,
    int RecepcionDetalleId,
    InventarioDemandaExistencia Demanda,
    decimal CostoUnitario);

public sealed record DevolucionProveedorTransicionFisica(
    DevolucionProveedorLineaFisica Linea,
    int StockAnterior,
    int StockNuevo);

/// <summary>
/// Opera sobre ExistenciaVariante bajo la transacción que posee el servicio
/// llamador. Cada línea conserva su identidad para Kardex y trazabilidad,
/// aun cuando dos líneas afecten la misma clave física.
/// </summary>
public sealed class DevolucionProveedorExistenciaMaterializador(IExistenciaVarianteConcurrencyService existencias)
{
    public static IReadOnlyList<DevolucionProveedorLineaFisica> Preparar(DevolucionProveedor devolucion)
    {
        ArgumentNullException.ThrowIfNull(devolucion);
        if (devolucion.Id <= 0 || devolucion.Detalles.Count == 0)
            throw new BusinessRuleException("La devolución debe tener un documento y sus detalles persistidos.");

        var lineas = new List<DevolucionProveedorLineaFisica>();
        var ids = new HashSet<int>();
        var origenes = new HashSet<int>();
        foreach (var detalle in devolucion.Detalles)
        {
            if (detalle.Id <= 0 || detalle.DevolucionProveedorId != devolucion.Id ||
                detalle.RecepcionCompraDetalleId <= 0 || !ids.Add(detalle.Id) ||
                !origenes.Add(detalle.RecepcionCompraDetalleId))
                throw new BusinessRuleException("El detalle de devolución o su origen no es válido o está duplicado.");
            if (detalle.ProductoId <= 0 || detalle.ProductoVarianteId is null or <= 0 ||
                detalle.AlmacenId <= 0 || detalle.UbicacionAlmacenId is <= 0)
                throw new BusinessRuleException("La devolución requiere producto, variante y almacén de origen exactos.");
            if (detalle.Cantidad <= 0 || detalle.Cantidad > int.MaxValue ||
                detalle.Cantidad != decimal.Truncate(detalle.Cantidad))
                throw new BusinessRuleException("La cantidad devuelta debe expresarse en unidades enteras de inventario.");
            if (detalle.CostoUnitarioSnapshot < 0)
                throw new BusinessRuleException("El costo original de la línea no es válido.");

            lineas.Add(new(detalle.Id, detalle.RecepcionCompraDetalleId,
                new(detalle.ProductoId, detalle.ProductoVarianteId.Value, detalle.AlmacenId,
                    detalle.UbicacionAlmacenId, decimal.ToInt32(detalle.Cantidad)),
                detalle.CostoUnitarioSnapshot));
        }
        return lineas.OrderBy(l => l.Demanda.ProductoVarianteId)
            .ThenBy(l => l.Demanda.AlmacenId)
            .ThenBy(l => l.Demanda.UbicacionAlmacenId)
            .ThenBy(l => l.DetalleId)
            .ToArray();
    }

    public Task<InventarioExistenciaLockSet> BloquearAsync(
        IReadOnlyList<DevolucionProveedorLineaFisica> lineas, bool anular) =>
        anular
            ? existencias.BloquearExistenciasParaReversionAsync(lineas.Select(l => l.Demanda))
            : existencias.BloquearYValidarExistenciasAsync(lineas.Select(l => l.Demanda), esDeduccion: true);

    /// <summary>
    /// El llamador acredita el origen y, si es reversión, el movimiento físico
    /// exacto antes de invocar el cambio. No se crea ni reactiva una existencia.
    /// </summary>
    public async Task<IReadOnlyList<DevolucionProveedorTransicionFisica>> AplicarAsync(
        IReadOnlyList<DevolucionProveedorLineaFisica> lineas, InventarioExistenciaLockSet bloqueos, bool anular)
    {
        // Preparar todas las transiciones primero, incluso las que comparten
        // clave. Así una condición inválida no ocasiona una escritura parcial.
        var saldos = bloqueos.Existencias.ToDictionary(x => x.Key, x => x.Value.StockFisico);
        var transiciones = new List<DevolucionProveedorTransicionFisica>(lineas.Count);
        foreach (var linea in lineas)
        {
            var clave = linea.Demanda.Clave;
            if (!saldos.TryGetValue(clave, out var actual))
                throw new InvalidOperationException("Falta el bloqueo de la existencia exacta.");
            var siguiente = (long)actual + (anular ? linea.Demanda.Cantidad : -linea.Demanda.Cantidad);
            if (siguiente < 0 || siguiente > int.MaxValue ||
                (!anular && siguiente < bloqueos.Existencias[clave].StockReservado))
                throw new BusinessRuleException("El saldo físico disponible no permite aplicar la devolución.");
            saldos[clave] = (int)siguiente;
            transiciones.Add(new(linea, actual, (int)siguiente));
        }

        foreach (var transicion in transiciones)
            await existencias.AjustarStockFisicoPesimistaAsync(transicion.Linea.Demanda.Clave,
                transicion.StockAnterior, transicion.StockNuevo);

        return transiciones;
    }
}
