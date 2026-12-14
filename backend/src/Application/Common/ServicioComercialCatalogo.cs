using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Common;

// Contrato de catálogo compartido por los consumidores comerciales.
// La propiedad tenant, variantes persistidas y locks siguen siendo responsabilidad del consumidor.
internal static class ServicioComercialCatalogo
{
    public static bool EsCompatible(Producto producto) =>
        producto.Activo && !producto.Eliminado &&
        producto.TipoInventario == TipoInventario.ServicioNoInventariable &&
        producto.Cantidad == 0 && producto.Precio > 0 && producto.Costo >= 0 &&
        !producto.MarcaId.HasValue && !producto.ModeloId.HasValue &&
        !producto.ColorId.HasValue && !producto.TallaId.HasValue &&
        string.IsNullOrWhiteSpace(producto.Marca) && string.IsNullOrWhiteSpace(producto.Modelo);
}
