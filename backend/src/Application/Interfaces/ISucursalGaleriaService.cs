using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface ISucursalGaleriaService
{
    Task<SucursalGaleriaDto?> ObtenerAsync(StorageTenantContext tenant, int sucursalId, CancellationToken cancellationToken);
    Task<SucursalGaleriaDto?> GuardarAsync(StorageTenantContext tenant, int sucursalId,
        ActualizarSucursalGaleriaDto dto, CancellationToken cancellationToken);
    Task<SucursalImagenContenido?> ObtenerImagenAsync(StorageTenantContext tenant, int sucursalId,
        string imagenId, CancellationToken cancellationToken);
}
