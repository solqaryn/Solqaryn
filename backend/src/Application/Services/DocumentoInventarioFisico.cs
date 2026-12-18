using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Application.Services;

/// <summary>Plan físico común para confirmar o revertir un documento directo sin inventar ubicaciones.</summary>
internal static class DocumentoInventarioFisico
{
    public static IReadOnlyList<InventarioDemandaExistencia> Resolver(
        IEnumerable<(int ProductoId, int? VarianteId, int? AlmacenId, int? UbicacionId, int Cantidad)> lineas)
    {
        var filas = lineas.ToArray();
        if (filas.Length == 0 || filas.Any(x => x.ProductoId <= 0 || x.VarianteId is not > 0 ||
            x.AlmacenId is not > 0 || x.UbicacionId is <= 0 || x.Cantidad <= 0))
            throw new BusinessRuleException("Cada línea de inventario requiere una variante, almacén y cantidad válidos.");
        return filas.GroupBy(x => (x.ProductoId, x.VarianteId, x.AlmacenId, x.UbicacionId))
            .OrderBy(g => g.Key.VarianteId).ThenBy(g => g.Key.AlmacenId).ThenBy(g => g.Key.UbicacionId)
            .Select(g => new InventarioDemandaExistencia(g.Key.ProductoId, g.Key.VarianteId!.Value,
                g.Key.AlmacenId!.Value, g.Key.UbicacionId, g.Sum(x => x.Cantidad)))
            .ToArray();
    }
}
