using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>Persistencia exclusiva de galerías privadas de sucursales.</summary>
public interface ISucursalGaleriaRepository
{
    // Revalidar la empresa autorizada y la sucursal no eliminada en cada consulta.
    Task<SucursalGaleria?> ObtenerAsync(StorageTenantContext tenant, int sucursalId, CancellationToken cancellationToken);

    // Debe verificar propietario y sucursal dentro de la transacción, comparar
    // la versión esperada (vacía sólo para alta) y guardar galería y auditoría
    // estricta del cambio conjuntamente. No modificar ni reasignar el owner.
    // false significa rechazo definitivo y ninguna confirmación; un resultado
    // incierto de la transacción debe propagar excepción, nunca devolver false.
    Task<bool> IntentarGuardarAsync(StorageTenantContext tenant, SucursalGaleria galeria,
        string versionEsperada, int cantidadAnterior, int cantidadNueva, CancellationToken cancellationToken);

    // Quitar sólo las marcas de retirada confirmadas, nunca imágenes activas.
    // La operación debe ser atómica, con lock/concurrencia y revalidación de
    // propietario. No puede sobrescribir el orden ni una versión más reciente.
    // true acredita la persistencia de las confirmaciones para esa versión.
    Task<bool> ConfirmarRetirosAsync(StorageTenantContext tenant, int sucursalId, string version,
        IReadOnlyCollection<string> imagenesRetiradas, CancellationToken cancellationToken);
}
