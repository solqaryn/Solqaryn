using Microsoft.AspNetCore.Http;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

/// <summary>
/// Storage privado de sucursales. La infraestructura debe usar IDs generados por
/// el servidor y un namespace de ambiente/empresa/sucursal exclusivo. Nunca
/// aceptar URLs, PublicId o carpetas procedentes de clientes.
/// </summary>
public interface ISucursalGaleriaStorage
{
    // Sanitizar/decode/re-encode antes de subir. El recurso debe ser de entrega
    // autenticada, no público. No devolver una URL de Cloudinary al consumidor.
    // El ID se conoce antes de iniciar la carga para permitir compensación.
    Task<string> SubirAsync(StorageTenantContext tenant, int sucursalId, string imagenId,
        IFormFile archivo, CancellationToken cancellationToken);

    // Descarga autenticada server-side, sin redirección del cliente al proveedor.
    // Validar el locator derivado, formato, límite de bytes y scope de empresa.
    Task<SucursalImagenContenido?> DescargarAsync(StorageTenantContext tenant, int sucursalId,
        string imagenId, string contentType, CancellationToken cancellationToken);

    // Idempotente. Sólo completar si el proveedor confirmó eliminación o ausencia
    // del objeto exacto; cualquier otro resultado debe propagar error.
    Task RetirarAsync(StorageTenantContext tenant, int sucursalId, string imagenId,
        CancellationToken cancellationToken);
}
