using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Interfaces;

public record DocumentoAlmacenado(
    string Url,
    string PublicId,
    string ResourceType,
    string ContentType,
    long SizeBytes);

// Identidad reproducible, calculada sin E/S antes de registrar la intención.
public sealed record CompraDocumentoReservaCarga(
    string OperacionId, string ResourceType, string HuellaDestino)
{
    public static bool EsOperacionCanonica(string? value) =>
        Guid.TryParseExact(value, "N", out var id) && id != Guid.Empty &&
        id.ToString("N") == value;

    public static bool EsHuella(string? value) =>
        value is { Length: 64 } &&
        value.All(c => (c >= '0' && c <= '9') || (c >= 'A' && c <= 'F'));

    public static string TipoRecurso(string? contentType) =>
        contentType?.ToLowerInvariant() switch
        {
            "application/pdf" => "raw",
            "image/jpeg" or "image/png" or "image/webp" => "image",
            _ => throw new BusinessRuleException("El tipo de comprobante no está permitido.")
        };

    // Keep the historical JSON field names/order of the upload ACK digest.
    public static string CalcularHuellaObjeto(int empresaId, int compraId,
        string url, string publicId, string resourceType) =>
        Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
            {
                empresaId, compraId, Url = url, PublicId = publicId, ResourceType = resourceType
            })));

    public void Exigir(string operation, string? contentType)
    {
        if (!EsOperacionCanonica(operation) || OperacionId != operation ||
            ResourceType != TipoRecurso(contentType) || !EsHuella(HuellaDestino))
            throw new BusinessRuleException("La reserva de carga no coincide con la operación autorizada.");
    }
}

public enum CompraDocumentoObservacionProveedor
{
    NoConsultado,
    NoConcluyente,
    DestinoObservado,
    LocalizadorCoincideAck,
    DestinoObservadoAckDistinto
}

// SQL stage is historical; remote observation is point-in-time, not proof of original creation.
public sealed record CompraDocumentoObservacionCarga(
    CompraDocumentoEvidenciaSql Etapa, CompraDocumentoObservacionProveedor Proveedor,
    CompraDocumentoObservacionLocal Local = CompraDocumentoObservacionLocal.NoConsultada);

public interface ICompraDocumentoStorageService
{
    // La preparación es local y no crea ni modifica objetos del proveedor.
    CompraDocumentoReservaCarga PrepararCarga(
        StorageTenantContext tenant, string operacionId, string contentType) =>
        throw new NotSupportedException("El storage debe implementar la reserva de destino.");

    // Read only, only for a verified durable reservation. No absence or mutation authority.
    Task<CompraDocumentoObservacionProveedor> ObservarReservaCargaAsync(
        StorageTenantContext tenant, int compraId, CompraDocumentoReservaCarga reserva,
        string? huellaObjeto, CancellationToken cancellationToken = default) =>
        Task.FromResult(CompraDocumentoObservacionProveedor.NoConcluyente);

    // A confirmed reserved response must be handed to its audited caller even
    // if request cancellation occurred during provider I/O. The caller owns
    // durable ACK/compensation; the adapter must not silently delete that object.
    Task<DocumentoAlmacenado> UploadReservedAsync(
        StorageTenantContext tenant, IFormFile archivo, CompraDocumentoReservaCarga reserva,
        CancellationToken cancellationToken = default) =>
        Task.FromException<DocumentoAlmacenado>(
            new NotSupportedException("El storage debe implementar la carga con destino reservado."));

    /// Contrato legacy. Los consumidores tenant-owned deben migrar al overload
    /// que exige <see cref="StorageTenantContext"/>.
    Task<DocumentoAlmacenado> UploadAsync(IFormFile archivo);

    /// Contrato legacy. Los consumidores tenant-owned deben migrar al overload
    /// que exige <see cref="StorageTenantContext"/>.
    Task DeleteAsync(string publicId, string resourceType);

    /// Contrato legacy. Los consumidores tenant-owned deben migrar al overload
    /// que exige <see cref="StorageTenantContext"/>.
    Task<(Stream Contenido, string ContentType)?> DownloadAsync(string url);

    /// <summary>
    /// Upload tenant-aware de un documento privado. El default falla cerrado
    /// hasta que la implementación de infraestructura valide y materialice el
    /// scope tenant explícito.
    /// </summary>
    Task<DocumentoAlmacenado> UploadAsync(
        StorageTenantContext tenant,
        IFormFile archivo,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(archivo);

        return Task.FromException<DocumentoAlmacenado>(
            new NotSupportedException(
                "El storage de documentos de compra debe implementar explícitamente el contrato tenant-aware antes de usarse."));
    }

    /// <summary>
    /// Borrado tenant-aware de documentos privados. El publicId por sí solo no
    /// constituye autoridad de acceso.
    /// </summary>
    Task DeleteAsync(
        StorageTenantContext tenant,
        string publicId,
        string resourceType,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (string.IsNullOrWhiteSpace(publicId))
            throw new ArgumentException("El publicId es obligatorio.", nameof(publicId));
        if (string.IsNullOrWhiteSpace(resourceType))
            throw new ArgumentException("El resourceType es obligatorio.", nameof(resourceType));

        return Task.FromException(
            new NotSupportedException(
                "El storage de documentos de compra debe implementar explícitamente el borrado tenant-aware antes de usarse."));
    }

    /// <summary>
    /// Retiro de un comprobante persistido: el proveedor debe comprobar que
    /// URL, PublicId y ResourceType identifican el mismo recurso del tenant.
    /// No delegar por defecto al borrado de compensación de cargas.
    /// </summary>
    Task DeleteConfirmedAsync(
        StorageTenantContext tenant,
        DocumentoAlmacenado asset,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(asset);
        return Task.FromException(
            new NotSupportedException("El storage debe verificar la identidad persistida antes del retiro."));
    }

    /// <summary>
    /// Descarga por identidad persistida completa; ninguna implementación puede
    /// delegarla al contrato que solo recibe una URL.
    /// </summary>
    Task<(Stream Contenido, string ContentType)?> DownloadConfirmedAsync(
        StorageTenantContext tenant,
        DocumentoAlmacenado asset,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(asset);
        return Task.FromException<(Stream Contenido, string ContentType)?>(
            new NotSupportedException("El storage debe verificar la identidad persistida del comprobante."));
    }

    /// <summary>
    /// Descarga tenant-aware de documentos privados. El default falla cerrado
    /// hasta que infraestructura valide ownership y scope contra el tenant.
    /// </summary>
    Task<(Stream Contenido, string ContentType)?> DownloadAsync(
        StorageTenantContext tenant,
        string url,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (string.IsNullOrWhiteSpace(url))
            throw new ArgumentException("La URL de almacenamiento es obligatoria.", nameof(url));

        return Task.FromException<(Stream Contenido, string ContentType)?>(
            new NotSupportedException(
                "El storage de documentos de compra debe implementar explícitamente la descarga tenant-aware antes de usarse."));
    }
}
