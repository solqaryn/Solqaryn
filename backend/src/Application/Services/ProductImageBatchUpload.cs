using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Application.Services;

/// <summary>
/// Stages confirmed new tenant-owned images before the first persistence attempt.
/// It never compensates an ambiguous database commit or a preexisting locator.
/// </summary>
public static class ProductImageBatchUpload
{
    public static async Task<IReadOnlyList<(string Url, string PublicId)>> StageAsync(
        IImageStorageService storage, StorageTenantContext tenant,
        IEnumerable<IFormFile> files, CancellationToken cancellationToken)
    {
        var confirmed = new List<(string Url, string PublicId)>();
        try
        {
            foreach (var file in files)
            {
                cancellationToken.ThrowIfCancellationRequested();
                confirmed.Add(await storage.UploadAsync(tenant, file, cancellationToken));
            }

            cancellationToken.ThrowIfCancellationRequested();
            return confirmed;
        }
        catch
        {
            await CompensateAsync(storage, tenant, confirmed);
            throw;
        }
    }

    public static async Task CompensateAsync(
        IImageStorageService storage, StorageTenantContext tenant,
        IReadOnlyList<(string Url, string PublicId)> confirmed)
    {
        var failed = false;
        foreach (var (_, publicId) in confirmed)
        {
            try
            {
                // The original request may have disconnected. Cleanup must not
                // inherit that token and must retain the exact verified tenant.
                await storage.DeleteAsync(tenant, publicId, CancellationToken.None);
            }
            catch
            {
                failed = true;
            }
        }

        if (failed)
            throw new BusinessRuleException("No se pudo confirmar la compensación de todas las imágenes nuevas.");
    }
}
