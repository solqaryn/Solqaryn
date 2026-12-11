using System.Security.Cryptography;
using System.Text;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Solqaryn.Infrastructure.Services;

public class CloudinaryCompraDocumentoStorageService : ICompraDocumentoStorageService
{
    private const string BaseFolder = "solqaryn/compras";
    private const long MaxDownloadBytes = 10 * 1024 * 1024;
    private const string TenantAuditMarker = "TENANT_STORAGE_AUDIT";
    private readonly Cloudinary _cloudinary;
    private readonly string _cloudName;
    private readonly string _folder;
    private readonly string? _environmentPrefix;
    private readonly IHttpContextAccessor? _httpContextAccessor;
    private readonly IUsuarioScopeService? _usuarioScopeService;
    private readonly ILogger<CloudinaryCompraDocumentoStorageService>? _logger;

    public CloudinaryCompraDocumentoStorageService(
        IConfiguration configuration,
        IHttpContextAccessor? httpContextAccessor = null,
        IUsuarioScopeService? usuarioScopeService = null,
        ILogger<CloudinaryCompraDocumentoStorageService>? logger = null)
    {
        var cloudName = configuration["Cloudinary:CloudName"];
        var apiKey = configuration["Cloudinary:ApiKey"];
        var apiSecret = configuration["Cloudinary:ApiSecret"];

        if (string.IsNullOrWhiteSpace(cloudName) ||
            string.IsNullOrWhiteSpace(apiKey) ||
            string.IsNullOrWhiteSpace(apiSecret) ||
            cloudName == "CHANGE_ME" ||
            apiKey == "CHANGE_ME" ||
            apiSecret == "CHANGE_ME")
        {
            throw new BusinessRuleException(
                "Cloudinary no está configurado para almacenar comprobantes de compras.");
        }

        _cloudName = cloudName.Trim();
        _cloudinary = new Cloudinary(new Account(_cloudName, apiKey, apiSecret));
        _cloudinary.Api.Secure = true;
        _folder = CloudinaryFolderResolver.Resolve(configuration, BaseFolder);
        _environmentPrefix = CloudinaryFolderResolver.GetEnvironmentPrefix(configuration);
        _httpContextAccessor = httpContextAccessor;
        _usuarioScopeService = usuarioScopeService;
        _logger = logger;
    }

    public async Task<DocumentoAlmacenado> UploadAsync(IFormFile archivo)
    {
        var tenant = await ResolverTenantActualAsync();
        return await UploadAsync(tenant, archivo, RequestAborted);
    }

    public async Task<DocumentoAlmacenado> UploadAsync(
        StorageTenantContext tenant, IFormFile archivo,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(archivo);
        cancellationToken.ThrowIfCancellationRequested();
        var reserva = PrepararCarga(tenant, Guid.NewGuid().ToString("N"), archivo.ContentType);
        var uploaded = await UploadReservedAsync(tenant, archivo, reserva, cancellationToken);
        // Preserve cancellation cleanup for the legacy, non-durable overload.
        return await CompraDocumentoUploadCompletion.CompleteAsync(
            uploaded,
            asset => DeleteAsync(tenant, asset.PublicId, asset.ResourceType, CancellationToken.None),
            cancellationToken);
    }

    public CompraDocumentoReservaCarga PrepararCarga(
        StorageTenantContext tenant, string operacionId, string contentType) =>
        CompraDocumentoUploadReservationPolicy.Create(
            tenant, _cloudName, TenantFolder(tenant).Trim('/'), operacionId, contentType).Reserva;

    // An observation never grants permission to delete, restore, or retry an upload.
    public async Task<CompraDocumentoObservacionProveedor> ObservarReservaCargaAsync(
        StorageTenantContext tenant, int compraId, CompraDocumentoReservaCarga reserva,
        string? huellaObjeto, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(reserva);
        cancellationToken.ThrowIfCancellationRequested();
        if (compraId <= 0 || huellaObjeto is not null && !CompraDocumentoReservaCarga.EsHuella(huellaObjeto))
            throw new BusinessRuleException("La identidad de evidencia no es válida.");
        var folder = TenantFolder(tenant).Trim('/');
        var expected = CompraDocumentoUploadReservationPolicy.CreateForResource(
            tenant, _cloudName, folder, reserva.OperacionId, reserva.ResourceType);
        if (expected.Reserva != reserva)
            throw new BusinessRuleException("La reserva no pertenece al contexto de almacenamiento vigente.");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromSeconds(15));
        try
        {
            var parameters = new GetResourceParams(expected.PublicId)
            {
                ResourceType = CompraDocumentoDeletionPolicy.ResolveResourceType(reserva.ResourceType),
                Type = "upload"
            };
            var result = await _cloudinary.GetResourceAsync(parameters, deadline.Token);
            deadline.Token.ThrowIfCancellationRequested();
            return result is null ? CompraDocumentoObservacionProveedor.NoConcluyente :
                CompraDocumentoUploadReservationPolicy.ClassifyObservation(
                    (int)result.StatusCode, result.Error is not null, result.JsonObj,
                    _cloudName, folder, expected.PublicId, reserva.ResourceType,
                    tenant.EmpresaId, compraId, huellaObjeto);
        }
        catch
        {
            // Timeout, 404, authorization, transport and malformed replies are
            // inconclusive; caller cancellation is not converted into evidence.
            cancellationToken.ThrowIfCancellationRequested();
            return CompraDocumentoObservacionProveedor.NoConcluyente;
        }
    }

    public async Task<DocumentoAlmacenado> UploadReservedAsync(
        StorageTenantContext tenant, IFormFile archivo, CompraDocumentoReservaCarga reserva,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(archivo);
        ArgumentNullException.ThrowIfNull(reserva);
        cancellationToken.ThrowIfCancellationRequested();
        reserva.Exigir(reserva.OperacionId, archivo.ContentType);
        var folder = TenantFolder(tenant).Trim('/');
        var expected = CompraDocumentoUploadReservationPolicy.Create(
            tenant, _cloudName, folder, reserva.OperacionId, archivo.ContentType);
        if (expected.Reserva != reserva)
            throw new BusinessRuleException("La reserva no pertenece al contexto de almacenamiento vigente.");

        RegistrarPermitido(tenant, "upload", "TENANT_SCOPE_VERIFIED");
        var uploaded = await UploadInternalAsync(
            archivo, expected.PublicId, reserva.ResourceType, cancellationToken);
        try
        {
            CompraDocumentoUploadReservationPolicy.RequireReservedLocator(
                uploaded, _cloudName, folder, expected.PublicId, reserva.ResourceType);
        }
        catch (BusinessRuleException)
        {
            // An unexpected response must never authorize compensation of another object.
            RegistrarDenegado(tenant, "upload", "PROVIDER_LOCATOR_MISMATCH");
            throw;
        }
        // Hand the confirmed locator to the durable upload owner; even cancellation
        // after provider I/O must pass through its ACK and compensation audit.
        return uploaded;
    }

    private async Task<DocumentoAlmacenado> UploadInternalAsync(
        IFormFile archivo, string publicId, string resourceType,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        try
        {
            await using var stream = archivo.OpenReadStream();
            var parametros = CompraDocumentoUploadReservationPolicy.CreateUploadParameters(
                publicId, archivo.ContentType, archivo.FileName, stream);
            RawUploadResult resultado;
            if (parametros is ImageUploadParams imagen)
                resultado = await _cloudinary.UploadAsync(imagen);
            else
                resultado = await _cloudinary.UploadAsync(parametros);
            if (resultado is null || resultado.Error is not null ||
                resultado.SecureUrl is null || resultado.ResourceType != resourceType)
                throw new BusinessRuleException("Cloudinary no confirmó el comprobante reservado.");

            // Overwrite=false can return an existing object, not a new upload.
            // Neither that response nor a malformed response authorizes deletion.
            CompraDocumentoUploadReservationPolicy.RequireNewResponseJson(resultado.JsonObj);
            return new DocumentoAlmacenado(
                resultado.SecureUrl.ToString(), resultado.PublicId, resourceType,
                archivo.ContentType, archivo.Length);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (BusinessRuleException)
        {
            throw;
        }
        catch
        {
            throw new BusinessRuleException(
                "No se pudo confirmar la carga del comprobante en Cloudinary.");
        }
    }

    public async Task DeleteAsync(string publicId, string resourceType)
    {
        if (!CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
        {
            throw new BusinessRuleException(
                "El entorno de dev no puede eliminar un comprobante que pertenece a Producción.");
        }

        var tenant = await ResolverTenantActualAsync();
        await DeleteAsync(tenant, publicId, resourceType, RequestAborted);
    }

    public async Task DeleteAsync(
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

        ExigirLocatorTenant(tenant, publicId, esUrl: false, operation: "delete");
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "delete", "TENANT_LOCATOR_VERIFIED");
        await DeleteInternalAsync(publicId, resourceType);
    }

    public async Task DeleteConfirmedAsync(
        StorageTenantContext tenant,
        DocumentoAlmacenado asset,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(asset);
        try
        {
            CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
                asset, _cloudName, TenantFolder(tenant).Trim('/'));
        }
        catch (BusinessRuleException)
        {
            RegistrarDenegado(tenant, "delete", "PERSISTED_LOCATOR_MISMATCH");
            throw new BusinessRuleException("La identidad persistida del comprobante no coincide con su localizador.");
        }

        // Keep the existing tenant/environment, cancellation and provider confirmation gates.
        await DeleteAsync(tenant, asset.PublicId, asset.ResourceType, cancellationToken);
    }

    private async Task DeleteInternalAsync(string publicId, string resourceType)
    {
        if (!CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
        {
            throw new BusinessRuleException(
                "El entorno de dev no puede eliminar un comprobante que pertenece a Producción.");
        }

        var parametros = new DeletionParams(publicId)
        {
            ResourceType = CompraDocumentoDeletionPolicy.ResolveResourceType(resourceType),
            Invalidate = true
        };

        var resultado = await _cloudinary.DestroyAsync(parametros);
        CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(resultado);
    }

    public async Task<(Stream Contenido, string ContentType)?> DownloadAsync(string url)
    {
        var tenant = await ResolverTenantActualAsync();
        return await DownloadAsync(tenant, url, RequestAborted);
    }

    public Task<(Stream Contenido, string ContentType)?> DownloadAsync(
        StorageTenantContext tenant,
        string url,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (string.IsNullOrWhiteSpace(url))
            throw new ArgumentException("La URL de almacenamiento es obligatoria.", nameof(url));

        ExigirLocatorTenant(tenant, url, esUrl: true, operation: "download");
        cancellationToken.ThrowIfCancellationRequested();
        // El prefijo tenant no identifica por sí solo un comprobante persistido.
        RegistrarDenegado(tenant, "download", "PERSISTED_IDENTITY_REQUIRED");
        throw new BusinessRuleException("La descarga requiere la identidad persistida del comprobante.");
    }

    public Task<(Stream Contenido, string ContentType)?> DownloadConfirmedAsync(
        StorageTenantContext tenant,
        DocumentoAlmacenado asset,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(asset);
        ExigirLocatorTenant(tenant, asset.Url, esUrl: true, operation: "download");
        try
        {
            CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
                asset, _cloudName, TenantFolder(tenant).Trim('/'));
        }
        catch (BusinessRuleException)
        {
            RegistrarDenegado(tenant, "download", "PERSISTED_LOCATOR_MISMATCH");
            throw new BusinessRuleException("La identidad persistida del comprobante no coincide con su localizador.");
        }
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "download", "PERSISTED_LOCATOR_VERIFIED");
        return DownloadInternalAsync(asset, cancellationToken);
    }

    private async Task<(Stream Contenido, string ContentType)?> DownloadInternalAsync(
        DocumentoAlmacenado asset,
        CancellationToken cancellationToken)
    {
        if (!EsUrlCloudinaryPermitida(asset.Url))
            return null;

        using var handler = new HttpClientHandler { AllowAutoRedirect = false };
        using var httpClient = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(30) };
        try
        {
            return await CompraDocumentoDownloadPolicy.DownloadAsync(
                httpClient, asset, MaxDownloadBytes, cancellationToken);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch
        {
            return null;
        }
    }

    private CancellationToken RequestAborted =>
        _httpContextAccessor?.HttpContext?.RequestAborted ?? default;

    private Task<StorageTenantContext> ResolverTenantActualAsync() =>
        StorageTenantContextResolver.ResolverRequeridoAsync(
            _httpContextAccessor,
            _usuarioScopeService,
            RequestAborted);

    private string TenantFolder(StorageTenantContext tenant) =>
        $"{_folder.TrimEnd('/')}/{tenant.TenantPrefix}";

    private void ExigirLocatorTenant(
        StorageTenantContext tenant,
        string locator,
        bool esUrl,
        string operation)
    {
        var tenantFolder = TenantFolder(tenant).Trim('/');
        if (!esUrl)
        {
            if (!CloudinaryFolderResolver.HasCanonicalTenantPublicId(locator, tenantFolder))
            {
                Denegar(
                    tenant,
                    operation,
                    "TENANT_LOCATOR_MISMATCH",
                    "El comprobante solicitado no pertenece al contexto tenant verificado.");
            }

            return;
        }

        if (!EsUrlCloudinaryPermitida(locator))
        {
            Denegar(
                tenant,
                operation,
                "LOCATOR_ORIGIN_INVALID",
                "La URL del comprobante no pertenece al origen Cloudinary configurado.");
        }

        var uri = new Uri(locator, UriKind.Absolute);
        if (!CloudinaryFolderResolver.HasCanonicalTenantPath(uri, tenantFolder))
        {
            Denegar(
                tenant,
                operation,
                "TENANT_LOCATOR_MISMATCH",
                "El comprobante solicitado no pertenece al contexto tenant verificado.");
        }
    }

    private bool EsUrlCloudinaryPermitida(string url) =>
        CompraDocumentoUploadLocatorPolicy.IsAllowedDeliveryUrl(url, _cloudName);

    private void RegistrarPermitido(
        StorageTenantContext tenant,
        string operation,
        string reasonCode)
    {
        _logger?.LogInformation(
            "{AuditMarker} operation={Operation} outcome={Outcome} reason={ReasonCode} tenant_ref={TenantRef}",
            TenantAuditMarker,
            operation,
            "SCOPE_ALLOW",
            reasonCode,
            TenantReference(tenant));
    }

    private void RegistrarDenegado(
        StorageTenantContext tenant,
        string operation,
        string reasonCode)
    {
        _logger?.LogWarning(
            "{AuditMarker} operation={Operation} outcome={Outcome} reason={ReasonCode} tenant_ref={TenantRef}",
            TenantAuditMarker,
            operation,
            "DENY_SAFE",
            reasonCode,
            TenantReference(tenant));
    }

    private void Denegar(
        StorageTenantContext tenant,
        string operation,
        string reasonCode,
        string safeMessage)
    {
        RegistrarDenegado(tenant, operation, reasonCode);
        throw new BusinessRuleException(safeMessage);
    }

    private static string TenantReference(StorageTenantContext tenant)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"empresa:{tenant.EmpresaId}"));
        return Convert.ToHexString(bytes.AsSpan(0, 6));
    }
}

 
/// <summary>Verifies a bounded response against the persisted receipt format.
/// Caller must already have authorized the exact provider locator and disabled redirects. </summary>
public static class CompraDocumentoDownloadPolicy
{
    public static async Task<(Stream Contenido, string ContentType)?> DownloadAsync(
        HttpClient client, DocumentoAlmacenado asset, long limit, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(client);
        ArgumentNullException.ThrowIfNull(asset);
        cancellationToken.ThrowIfCancellationRequested();

        // Raw PDFs are delivered unmodified; images can be re-encoded by the
        // provider, so validate the format and bound the output, not the old
        // upload byte count. Reject inconsistent persisted metadata before I/O.
        var expected = asset.ContentType?.ToLowerInvariant();
        if (asset.SizeBytes <= 0 || asset.SizeBytes > limit ||
            (expected, asset.ResourceType) is not (("application/pdf", "raw") or
                ("image/jpeg", "image") or ("image/png", "image") or ("image/webp", "image")))
            return null;

        var bodyLimit = expected == "application/pdf" ? asset.SizeBytes : limit;
        var downloaded = await BoundedHttpDownloadBuffer.DownloadAsync(
            client, asset.Url, bodyLimit, cancellationToken);
        if (downloaded is null) return null;

        var (stream, mediaType) = downloaded.Value;
        var transferred = false;
        try
        {
            // A valid locator and HTTP 200 are not proof that the response
            // is a receipt. Never relay an unexpected active media type.
            if (!string.Equals(mediaType, expected, StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(mediaType, "application/octet-stream", StringComparison.OrdinalIgnoreCase))
                return null;

            if (expected == "application/pdf" && stream.Length != asset.SizeBytes)
                return null;

            var header = new byte[12];
            var total = 0;
            while (total < header.Length)
            {
                var read = await stream.ReadAsync(header.AsMemory(total), cancellationToken);
                if (read == 0) break;
                total += read;
            }

            cancellationToken.ThrowIfCancellationRequested();
            if (!HasExpectedSignature(expected, header, total)) return null;
            stream.Position = 0;
            transferred = true;
            // Use the validated persisted type, never provider-controlled text.
            return (stream, expected);
        }
        finally
        {
            if (!transferred) await stream.DisposeAsync();
        }
    }

    private static bool HasExpectedSignature(string expected, byte[] header, int count) => expected switch
    {
        "application/pdf" => count >= 5 && header.AsSpan(0, 5).SequenceEqual("%PDF-"u8),
        "image/jpeg" => count >= 3 && header[0] == 0xff && header[1] == 0xd8 && header[2] == 0xff,
        "image/png" => count >= 8 && header.AsSpan(0, 8).SequenceEqual(
            new byte[] { 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a }),
        "image/webp" => count >= 12 && header.AsSpan(0, 4).SequenceEqual("RIFF"u8) &&
            header.AsSpan(8, 4).SequenceEqual("WEBP"u8),
        _ => false
    };
}

/// <summary>Fail-closed contract for the provider's purchase-document deletion response.</summary>
public static class CompraDocumentoDeletionPolicy
{
    public static ResourceType ResolveResourceType(string? resourceType)
    {
        if (string.Equals(resourceType, "raw", StringComparison.OrdinalIgnoreCase))
            return ResourceType.Raw;
        if (string.Equals(resourceType, "image", StringComparison.OrdinalIgnoreCase))
            return ResourceType.Image;

        throw new BusinessRuleException("El tipo de recurso del comprobante no está permitido.");
    }

    public static void RequireConfirmedDeletion(DeletionResult? result)
    {
        // "not found" does not establish that the expected resource type was deleted.
        // Never turn an ambiguous response into a successful compensation.
        if (result is null || result.Error is not null ||
            !string.Equals(result.Result, "ok", StringComparison.Ordinal))
        {
            throw new BusinessRuleException("No se pudo confirmar el retiro del comprobante de Cloudinary.");
        }
    }
}

/// <summary>Validates the provider's returned delivery and destructive locators before persistence.</summary>
public static class CompraDocumentoUploadLocatorPolicy
{
    public static void RequireConfirmedLocator(
        DocumentoAlmacenado asset, string cloudName, string tenantFolder)
    {
        if (!IsAllowedDeliveryUrl(asset.Url, cloudName) ||
            !CloudinaryFolderResolver.HasCanonicalTenantPublicId(asset.PublicId, tenantFolder) ||
            !Uri.TryCreate(asset.Url, UriKind.Absolute, out var uri) ||
            !CloudinaryFolderResolver.HasCanonicalTenantPath(uri, tenantFolder))
            throw InvalidLocator();

        var segments = uri.AbsolutePath.Split('/');
        if (asset.ResourceType is not ("raw" or "image") ||
            !string.Equals(segments[2], asset.ResourceType, StringComparison.Ordinal))
            throw InvalidLocator();

        var start = 4;
        if (segments[start].Length > 1 && segments[start][0] == 'v' &&
            segments[start].Skip(1).All(char.IsAsciiDigit))
            start++;

        var delivered = string.Join("/", segments.Skip(start).Select(segment => Uri.UnescapeDataString(segment)));
        // Raw public IDs include the file extension; image delivery appends a format
        // to the public ID, which itself may contain periods.
        if (asset.ResourceType == "image")
        {
            var dot = delivered.LastIndexOf('.');
            if (dot <= delivered.LastIndexOf('/') || dot == delivered.Length - 1 ||
                !delivered[(dot + 1)..].All(char.IsAsciiLetterOrDigit))
                throw InvalidLocator();
            delivered = delivered[..dot];
        }

        if (!string.Equals(delivered, asset.PublicId, StringComparison.Ordinal))
            throw InvalidLocator();
    }

    private static BusinessRuleException InvalidLocator() =>
        new("Cloudinary devolvió un identificador de comprobante que no coincide con el contexto autorizado.");

    internal static bool IsAllowedDeliveryUrl(string url, string cloudName)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(uri.Host, "res.cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            !uri.IsDefaultPort ||
            !string.IsNullOrEmpty(uri.UserInfo))
        {
            return false;
        }

        var segments = uri.AbsolutePath
            .Split('/', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return segments.Length >= 3 &&
               string.Equals(Uri.UnescapeDataString(segments[0]), cloudName, StringComparison.Ordinal) &&
               (string.Equals(segments[1], "image", StringComparison.Ordinal) ||
                string.Equals(segments[1], "raw", StringComparison.Ordinal)) &&
               string.Equals(segments[2], "upload", StringComparison.Ordinal);
    }
}


// Policy for a server-generated, tenant/environment-bound destination.
public static class CompraDocumentoUploadReservationPolicy
{
    public static (CompraDocumentoReservaCarga Reserva, string PublicId) Create(
        StorageTenantContext tenant, string cloudName, string tenantFolder,
        string operacionId, string contentType) =>
        CreateForResource(tenant, cloudName, tenantFolder, operacionId,
            CompraDocumentoReservaCarga.TipoRecurso(contentType));

    public static (CompraDocumentoReservaCarga Reserva, string PublicId) CreateForResource(
        StorageTenantContext tenant, string cloudName, string tenantFolder,
        string operacionId, string resourceType)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (!CompraDocumentoReservaCarga.EsOperacionCanonica(operacionId) ||
            resourceType is not ("raw" or "image") ||
            string.IsNullOrWhiteSpace(cloudName) ||
            !tenantFolder.EndsWith("/" + tenant.TenantPrefix, StringComparison.Ordinal))
            throw new BusinessRuleException("No se pudo determinar el destino autorizado.");
        var publicId = tenantFolder + "/comprobante-" + operacionId +
            (resourceType == "raw" ? ".pdf" : "");
        if (!CloudinaryFolderResolver.HasCanonicalTenantPublicId(publicId, tenantFolder))
            throw new BusinessRuleException("El destino del comprobante no es válido.");
        var digest = Convert.ToHexString(SHA256.HashData(
            System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
            {
                version = 1, cloudName, empresaId = tenant.EmpresaId,
                usuarioId = tenant.UsuarioId, publicId, resourceType
            })));
        return (new CompraDocumentoReservaCarga(operacionId, resourceType, digest), publicId);
    }

    public static bool IsExactObservation(
        int status, bool hasError, Newtonsoft.Json.Linq.JToken? json,
        string cloudName, string folder, string expectedPublicId, string expectedResourceType)
    {
        if (status != 200 || hasError || json is not Newtonsoft.Json.Linq.JObject response)
            return false;
        string? ReadString(string name) =>
            response.TryGetValue(name, StringComparison.Ordinal, out var value) &&
            value.Type == Newtonsoft.Json.Linq.JTokenType.String ? (string?)value : null;
        var publicId = ReadString("public_id");
        var resourceType = ReadString("resource_type");
        var url = ReadString("secure_url");
        if (publicId != expectedPublicId || resourceType != expectedResourceType ||
            ReadString("type") != "upload" || string.IsNullOrWhiteSpace(ReadString("asset_id")) ||
            string.IsNullOrWhiteSpace(url))
            return false;
        try
        {
            RequireReservedLocator(new DocumentoAlmacenado(url!, publicId!, resourceType!, "", 0),
                cloudName, folder, expectedPublicId, expectedResourceType);
            return true;
        }
        catch (BusinessRuleException)
        {
            return false;
        }
    }

    // An exact URL/public ID/type match with the ACK is not evidence of byte
    // identity or immutable asset identity. Keep the distinction explicit.
    public static CompraDocumentoObservacionProveedor ClassifyObservation(
        int status, bool hasError, Newtonsoft.Json.Linq.JToken? json,
        string cloudName, string folder, string expectedPublicId, string expectedResourceType,
        int empresaId, int compraId, string? huellaObjeto)
    {
        if (empresaId <= 0 || compraId <= 0 ||
            huellaObjeto is not null && !CompraDocumentoReservaCarga.EsHuella(huellaObjeto) ||
            !IsExactObservation(status, hasError, json, cloudName, folder, expectedPublicId, expectedResourceType))
            return CompraDocumentoObservacionProveedor.NoConcluyente;
        if (huellaObjeto is null)
            return CompraDocumentoObservacionProveedor.DestinoObservado;
        var url = (string)((Newtonsoft.Json.Linq.JObject)json!)["secure_url"]!;
        return CompraDocumentoReservaCarga.CalcularHuellaObjeto(empresaId, compraId,
            url, expectedPublicId, expectedResourceType) == huellaObjeto
            ? CompraDocumentoObservacionProveedor.LocalizadorCoincideAck
            : CompraDocumentoObservacionProveedor.DestinoObservadoAckDistinto;
    }

    public static RawUploadParams CreateUploadParameters(
        string publicId, string contentType, string fileName, Stream stream)
    {
        RawUploadParams parameters = CompraDocumentoReservaCarga.TipoRecurso(contentType) == "raw"
            ? new RawUploadParams()
            : new ImageUploadParams();
        parameters.File = new FileDescription(fileName, stream);
        parameters.PublicId = publicId;
        parameters.UseFilename = false;
        parameters.UniqueFilename = false;
        parameters.Overwrite = false;
        return parameters;
    }

    public static void RequireNewResponseJson(Newtonsoft.Json.Linq.JToken? json)
    {
        if (json is not Newtonsoft.Json.Linq.JObject response ||
            (response.TryGetValue("existing", StringComparison.Ordinal, out var existing) &&
             (existing.Type != Newtonsoft.Json.Linq.JTokenType.Boolean || (bool)existing)))
            throw new BusinessRuleException("El proveedor no confirmó la creación de un objeto nuevo.");
    }

    public static void RequireReservedLocator(
        DocumentoAlmacenado asset, string cloudName, string folder,
        string expectedPublicId, string expectedResourceType)
    {
        CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(asset, cloudName, folder);
        if (!string.Equals(asset.PublicId, expectedPublicId, StringComparison.Ordinal) ||
            !string.Equals(asset.ResourceType, expectedResourceType, StringComparison.Ordinal))
            throw new BusinessRuleException("El proveedor devolvió un destino distinto del reservado.");
    }
}
