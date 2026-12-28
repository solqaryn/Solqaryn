using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>Operaciones puras compartidas por la autoridad ERP y su proyección pública.</summary>
internal static class DescuentoPrecioPolicy
{
    internal static IOrderedEnumerable<Descuento> Ordenar(IEnumerable<Descuento> reglas) =>
        reglas.OrderBy(x => x.Prioridad).ThenBy(x => x.Id);

    internal static bool Vigente(Descuento regla, DateTime utc) =>
        regla.Activo && !regla.Eliminado &&
        (!regla.FechaInicio.HasValue || regla.FechaInicio.Value <= utc) &&
        (!regla.FechaFin.HasValue || regla.FechaFin.Value >= utc);

    internal static bool IncluyeProducto(Descuento regla, int productoId, int? categoriaId) =>
        (regla.Productos.Count == 0 && regla.Categorias.Count == 0) ||
        regla.Productos.Any(x => x.ProductoId == productoId) ||
        (categoriaId.HasValue && regla.Categorias.Any(x => x.CategoriaId == categoriaId.Value));

    internal static decimal Importe(Descuento regla, decimal baseElegible, int precision)
    {
        var monto = PrecisionMonetaria.Redondear(
            regla.Tipo == TipoDescuento.Porcentaje ? baseElegible * regla.Valor / 100m : regla.Valor, precision);
        return regla.MontoMaximoDescuento.HasValue && monto > regla.MontoMaximoDescuento.Value
            ? PrecisionMonetaria.Redondear(regla.MontoMaximoDescuento.Value, precision) : monto;
    }
}
