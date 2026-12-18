using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Application.Services;

/// <summary>Distribuye el costo exacto de una salida física en líneas de la venta sin modificar sus precios.</summary>
public static class DistribucionCosteoVenta
{
    public static decimal Aplicar(ResultadoCosteoInventario resultado, IReadOnlyList<VentaDetalle> lineas)
    {
        ArgumentNullException.ThrowIfNull(resultado);
        ArgumentNullException.ThrowIfNull(lineas);
        if (lineas.Count == 0 || lineas.Any(l => l.Cantidad <= 0) ||
            lineas.Sum(l => (long)l.Cantidad) != resultado.Cantidad)
            throw new BusinessRuleException("Las líneas de venta no cubren la cantidad valorada.");

        var propuestas = new List<(VentaDetalle Linea, decimal Costo)>();
        var indice = 0;
        var disponibles = resultado.Asignaciones[0].Cantidad;
        decimal totalExacto = 0m, totalAplicado = 0m;
        foreach (var linea in lineas)
        {
            var porAsignar = linea.Cantidad;
            while (porAsignar > 0)
            {
                if (indice >= resultado.Asignaciones.Count)
                    throw new BusinessRuleException("No se pudo distribuir el costo de la salida.");
                var toma = Math.Min(porAsignar, disponibles);
                totalExacto += toma * resultado.Asignaciones[indice].CostoUnitario;
                disponibles -= toma;
                porAsignar -= toma;
                if (disponibles == 0 && ++indice < resultado.Asignaciones.Count)
                    disponibles = resultado.Asignaciones[indice].Cantidad;
            }

            var acumulado = FiscalCheckoutSnapshot.Moneda(totalExacto);
            propuestas.Add((linea, acumulado - totalAplicado));
            totalAplicado = acumulado;
        }
        if (totalExacto != resultado.CostoTotal || indice != resultado.Asignaciones.Count)
            throw new BusinessRuleException("No coincide el costo distribuido con la salida confirmada.");

        foreach (var (linea, costo) in propuestas)
        {
            // Compatibilidad de presentación: la utilidad usa el costo distribuido, no
            // la multiplicación posterior del promedio unitario redondeado.
            linea.CostoUnitarioSnapshot = FiscalCheckoutSnapshot.Moneda(costo / linea.Cantidad);
            linea.UtilidadBruta = linea.Subtotal - costo;
        }
        return totalAplicado;
    }
}
