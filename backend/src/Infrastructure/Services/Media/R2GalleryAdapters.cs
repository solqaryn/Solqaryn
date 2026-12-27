using Microsoft.AspNetCore.Http;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services.Media;

internal sealed class R2SucursalGaleriaStorage(R2PrivateGalleryStorage storage) : ISucursalGaleriaStorage
{
    public Task<string> SubirAsync(StorageTenantContext tenant, int sucursalId, string imagenId, IFormFile archivo, CancellationToken ct)
    {
        tenant.ExigirEscritura();
        return R2GalleryOperations.UploadAsync(storage, R2TenantMediaKey.Sucursal(tenant, sucursalId, imagenId),
            archivo, ImagenUploadSecurity.ProcesarGaleriaSucursalAsync, ct);
    }

    public async Task<SucursalImagenContenido?> DescargarAsync(StorageTenantContext tenant, int sucursalId,
        string imagenId, string contentType, CancellationToken ct)
    {
        var foto = await R2GalleryOperations.DownloadAsync(storage, R2TenantMediaKey.Sucursal(tenant, sucursalId, imagenId),
            contentType, ImagenUploadSecurity.ProcesarGaleriaSucursalAsync, ct);
        return foto is null ? null : new SucursalImagenContenido(foto, contentType);
    }

    public Task RetirarAsync(StorageTenantContext tenant, int sucursalId, string imagenId, CancellationToken ct)
    {
        tenant.ExigirEscritura();
        return storage.DeleteAsync(R2TenantMediaKey.Sucursal(tenant, sucursalId, imagenId), ct);
    }
}

internal sealed class R2RegistroGaleriaStorage(R2PrivateGalleryStorage storage) : IRegistroGaleriaStorage
{
    public Task<string> SubirAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId,
        IFormFile archivo, CancellationToken ct)
    {
        tenant.ExigirEscritura();
        return R2GalleryOperations.UploadAsync(storage, R2TenantMediaKey.Registro(tenant, clave, imagenId),
            archivo, ImagenUploadSecurity.ProcesarGaleriaRegistroAsync, ct);
    }

    public async Task<RegistroImagenContenido?> DescargarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string imagenId, string contentType, CancellationToken ct)
    {
        var foto = await R2GalleryOperations.DownloadAsync(storage, R2TenantMediaKey.Registro(tenant, clave, imagenId),
            contentType, ImagenUploadSecurity.ProcesarGaleriaRegistroAsync, ct);
        return foto is null ? null : new RegistroImagenContenido(foto, contentType);
    }

    public Task RetirarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId, CancellationToken ct)
    {
        tenant.ExigirEscritura();
        return storage.DeleteAsync(R2TenantMediaKey.Registro(tenant, clave, imagenId), ct);
    }
}

internal static class R2GalleryOperations
{
    private const int MaxBytes = 4 * 1024 * 1024;

    internal static async Task<string> UploadAsync(R2PrivateGalleryStorage storage, R2TenantMediaKey key,
        IFormFile archivo, Func<IFormFile, CancellationToken, Task<ImagenUploadSecurity.ImagenSanitizada>> sanitize, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(45));
        using var safe = await sanitize(archivo, timeout.Token);
        if (safe.Contenido.Length > MaxBytes) throw Error();
        await storage.PutVerifiedAsync(key, safe.Contenido, safe.ContentType, timeout.Token);
        return safe.ContentType;
    }

    internal static async Task<MemoryStream?> DownloadAsync(R2PrivateGalleryStorage storage, R2TenantMediaKey key,
        string contentType, Func<IFormFile, CancellationToken, Task<ImagenUploadSecurity.ImagenSanitizada>> sanitize, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(45));
        using var original = await storage.GetVerifiedAsync(key, contentType, timeout.Token);
        if (original is null) return null;
        var extension = contentType switch
        {
            "image/jpeg" => "jpg",
            "image/png" => "png",
            "image/webp" => "webp",
            _ => throw Error()
        };
        var file = new FormFile(original, 0, original.Length, "foto", "foto." + extension)
        { Headers = new HeaderDictionary(), ContentType = contentType };
        using var safe = await sanitize(file, timeout.Token);
        if (safe.ContentType != contentType || safe.Contenido.Length > MaxBytes) throw Error();
        return new MemoryStream(safe.Contenido.ToArray(), writable: false);
    }

    private static BusinessRuleException Error() => new("No se pudo verificar la fotografía privada.");
}
