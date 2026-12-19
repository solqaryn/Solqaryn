using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>Calcula el techo de una nota vinculada sin usar precios, descuentos o impuestos actuales.</summary>
public static class LimiteNotaCreditoDevolucion
{
    public static decimal DesdeSnapshot(Factura factura, DevolucionCliente devolucion)
    {
        ArgumentNullException.ThrowIfNull(factura);
        ArgumentNullException.ThrowIfNull(devolucion);
        if (!devolucion.EstaConfirmada || devolucion.FacturaId != factura.Id ||
            devolucion.VentaId != factura.VentaId || factura.Venta is null)
            throw new BusinessRuleException("La devolución confirmada debe corresponder a la factura de origen.");

        decimal limite = 0m;
        var usadas = new HashSet<int>();
        foreach (var group in devolucion.Detalles.GroupBy(d => d.VentaDetalleId))
        {
            var venta = factura.Venta.Detalles.SingleOrDefault(d => d.Id == group.Key)
                ?? throw new BusinessRuleException("No se localizó el detalle de venta original.");
            var igualesVenta = factura.Venta.Detalles.Count(d =>
                d.ProductoId == venta.ProductoId && d.ProductoVarianteId == venta.ProductoVarianteId);
            var lineas = factura.Detalles.Where(d =>
                d.ProductoId == venta.ProductoId && d.ProductoVarianteId == venta.ProductoVarianteId).ToArray();
            if (igualesVenta != 1 || lineas.Length != 1 || !usadas.Add(lineas[0].Id))
                throw new BusinessRuleException("El detalle original es ambiguo. No se calculará crédito por inferencia.");
            var linea = lineas[0];
            var devueltas = group.Sum(d => d.Cantidad);
            if (linea.Cantidad <= 0 || linea.Cantidad != venta.Cantidad || devueltas <= 0 ||
                devueltas > linea.Cantidad || linea.TotalLinea < 0m)
                throw new BusinessRuleException("El snapshot de factura no respalda las cantidades devueltas.");
            // TotalLinea incluye los descuentos y los impuestos pactados de ese documento.
            // No reembolsar envío ni recalcular impuestos del catálogo vigente.
            limite += decimal.Round(linea.TotalLinea * devueltas / linea.Cantidad, 2, MidpointRounding.AwayFromZero);
        }
        return limite;
    }
}
