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

public class CloudinaryImageStorageService : IImageStorageService
{
    private readonly Cloudinary _cloudinary;
    private readonly string _cloudName;
    private readonly string _folder;
    private readonly string? _environmentPrefix;
    private readonly IHttpContextAccessor? _httpContextAccessor;
    private readonly IUsuarioScopeService? _usuarioScopeService;
    private readonly ILogger<CloudinaryImageStorageService>? _logger;
    private const string BaseFolder = "solqaryn/productos";
    private const string TenantAuditMarker = "TENANT_STORAGE_AUDIT";

    public CloudinaryImageStorageService(
        IConfiguration configuration,
        IHttpContextAccessor? httpContextAccessor = null,
        IUsuarioScopeService? usuarioScopeService = null,
        ILogger<CloudinaryImageStorageService>? logger = null)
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
                "Cloudinary no está configurado. Revisa Cloudinary:CloudName, Cloudinary:ApiKey y Cloudinary:ApiSecret.");
        }

        _cloudName = cloudName.Trim();
        var account = new Account(_cloudName, apiKey, apiSecret);
        _cloudinary = new Cloudinary(account);
        _cloudinary.Api.Secure = true;
        _folder = CloudinaryFolderResolver.Resolve(configuration, BaseFolder);
        _environmentPrefix = CloudinaryFolderResolver.GetEnvironmentPrefix(configuration);
        _httpContextAccessor = httpContextAccessor;
        _usuarioScopeService = usuarioScopeService;
        _logger = logger;
    }

    public async Task<(string Url, string PublicId)> UploadAsync(IFormFile file)
    {
        var tenant = await ResolverTenantActualAsync();
        return await UploadAsync(tenant, file, RequestAborted);
    }

    public async Task<(string Url, string PublicId)> UploadAsync(
        StorageTenantContext tenant,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(file);
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "upload", "TENANT_SCOPE_VERIFIED");
        var folder = TenantFolder(tenant).Trim('/');
        var uploaded = await UploadInternalAsync(file, folder, cancellationToken);
        try
        {
            ProductImageProviderConfirmation.RequireConfirmedLocator(
                uploaded.Url, uploaded.PublicId, _cloudName, folder);
        }
        catch (BusinessRuleException)
        {
            RegistrarDenegado(tenant, "upload", "PROVIDER_LOCATOR_MISMATCH");
            throw;
        }

        return await ProductImageProviderConfirmation.CompleteUploadAsync(
            uploaded,
            id => DeleteAsync(tenant, id, CancellationToken.None),
            cancellationToken);
    }

    private async Task<(string Url, string PublicId)> UploadInternalAsync(
        IFormFile file,
        string folder,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        try
        {
            using var segura = await ImagenUploadSecurity.ProcesarAsync(file);
            cancellationToken.ThrowIfCancellationRequested();

            var uploadParams = new ImageUploadParams
            {
                File = new FileDescription(segura.NombreArchivo, segura.Contenido),
                Folder = folder,
                UseFilename = false,
                UniqueFilename = true,
                Overwrite = false,
                Transformation = new Transformation().Width(800).Height(800).Crop("limit").Quality("auto")
            };

            var result = await _cloudinary.UploadAsync(uploadParams);

            if (result is null || result.Error is not null || result.SecureUrl is null || string.IsNullOrWhiteSpace(result.PublicId))
                throw new BusinessRuleException("No se pudo guardar la imagen del producto.");

            return (result.SecureUrl.ToString(), result.PublicId);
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
            // No se devuelve al cliente el mensaje técnico del proveedor externo,
            // evitando filtrar detalles de configuración o infraestructura.
            throw new BusinessRuleException(
                "No se pudo guardar la imagen del producto. Intenta nuevamente.");
        }
    }

    public async Task DeleteAsync(string publicId)
    {
        if (!CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
        {
            throw new BusinessRuleException(
                "El entorno de dev no puede eliminar una imagen que pertenece a Producción.");
        }

        var tenant = await ResolverTenantActualAsync();
        await DeleteAsync(tenant, publicId, RequestAborted);
    }

    public void ValidateDeletion(StorageTenantContext tenant, string url, string publicId)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ExigirLocatorTenant(tenant, publicId, esUrl: false, operation: "delete");
        if (!CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
            throw new BusinessRuleException("El entorno no puede eliminar esta imagen.");
        ProductImageProviderConfirmation.RequireConfirmedLocator(
            url, publicId, _cloudName, TenantFolder(tenant).Trim('/'));
    }

    public async Task DeleteAsync(
        StorageTenantContext tenant,
        string publicId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (string.IsNullOrWhiteSpace(publicId))
            throw new ArgumentException("El publicId es obligatorio.", nameof(publicId));

        ExigirLocatorTenant(tenant, publicId, esUrl: false, operation: "delete");
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "delete", "TENANT_LOCATOR_VERIFIED");
        await DeleteInternalAsync(publicId);
    }

    private async Task DeleteInternalAsync(string publicId)
    {
        if (!CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
        {
            throw new BusinessRuleException(
                "El entorno de dev no puede eliminar una imagen que pertenece a Producción.");
        }

        try
        {
            var deleteParams = new DeletionParams(publicId) { ResourceType = ResourceType.Image };
            var result = await _cloudinary.DestroyAsync(deleteParams);
            ProductImageProviderConfirmation.RequireConfirmedDeletion(result);
        }
        catch (BusinessRuleException)
        {
            throw;
        }
        catch
        {
            throw new BusinessRuleException("No se pudo confirmar el retiro de la imagen de Cloudinary.");
        }
    }

    public Task<(Stream Contenido, string ContentType)?> DownloadAsync(string url)
    {
        if (string.IsNullOrWhiteSpace(url))
            throw new ArgumentException("La URL de almacenamiento es obligatoria.", nameof(url));

        // Este contrato se usa únicamente cuando el llamador ya comprobó ownership
        // contra una entidad cargada desde el repositorio tenant-scoped (por ejemplo,
        // Producto -> ProductoImagen). Permite imágenes válidas previas a la carpeta
        // /empresas/{id}/ sin aceptar orígenes, cuentas o folders arbitrarios.
        ExigirLocatorProductoAdministrado(url);
        RequestAborted.ThrowIfCancellationRequested();
        return DownloadInternalAsync(url, RequestAborted);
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
        RegistrarPermitido(tenant, "download", "TENANT_LOCATOR_VERIFIED");
        return DownloadInternalAsync(url, cancellationToken);
    }

    private static async Task<(Stream Contenido, string ContentType)?> DownloadInternalAsync(
        string url,
        CancellationToken cancellationToken)
    {
        // La respuesta de Cloudinary se materializa antes de liberar HttpClient/HttpResponseMessage.
        // Devolver directamente response.Content.ReadAsStreamAsync() dejaba al controlador con
        // un stream cuya conexión podía cerrarse al salir de este método.
        // El origen y el locator fueron autorizados antes del I/O; no seguir
        // redirecciones a otro recurso u origen sin esa misma autorizacion.
        using var handler = new HttpClientHandler { AllowAutoRedirect = false };
        using var httpClient = new HttpClient(handler);
        try
        {
            return await BoundedHttpDownloadBuffer.DownloadAsync(
                httpClient, url, ImagenUploadSecurity.MaximoBytes, cancellationToken);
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

    private void ExigirLocatorProductoAdministrado(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(uri.Host, "res.cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            !uri.IsDefaultPort ||
            !string.IsNullOrEmpty(uri.UserInfo))
        {
            throw new BusinessRuleException(
                "La URL de la imagen no pertenece al almacenamiento administrado por SOLQARYN.");
        }

        var segments = uri!.AbsolutePath
            .Split('/', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (segments.Length < 4 ||
            !string.Equals(Uri.UnescapeDataString(segments[0]), _cloudName, StringComparison.Ordinal) ||
            !string.Equals(segments[1], "image", StringComparison.Ordinal) ||
            !string.Equals(segments[2], "upload", StringComparison.Ordinal))
        {
            throw new BusinessRuleException(
                "La URL de la imagen no pertenece a la cuenta Cloudinary configurada.");
        }

        var configuredFolder = _folder.Trim('/');
        if (!CloudinaryFolderResolver.HasCanonicalTenantPath(uri, configuredFolder))
        {
            throw new BusinessRuleException(
                "La URL de la imagen no pertenece al folder administrado de productos.");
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
                    "El recurso solicitado no pertenece al contexto tenant verificado.");
            }

            return;
        }

        if (!Uri.TryCreate(locator, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(uri.Host, "res.cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            !uri.IsDefaultPort ||
            !string.IsNullOrEmpty(uri.UserInfo))
        {
            Denegar(
                tenant,
                operation,
                "LOCATOR_ORIGIN_INVALID",
                "La URL de almacenamiento no es un locator seguro para este tenant.");
        }

        var segments = uri!.AbsolutePath
            .Split('/', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (segments.Length < 4 ||
            !string.Equals(Uri.UnescapeDataString(segments[0]), _cloudName, StringComparison.Ordinal) ||
            !string.Equals(segments[1], "image", StringComparison.Ordinal) ||
            !string.Equals(segments[2], "upload", StringComparison.Ordinal))
        {
            Denegar(
                tenant,
                operation,
                "CLOUD_ACCOUNT_MISMATCH",
                "La URL de almacenamiento no pertenece al origen Cloudinary configurado.");
        }

        if (!CloudinaryFolderResolver.HasCanonicalTenantPath(uri, tenantFolder) &&
            !(operation == "download" && EsImagenDeProductoDevRegistrada(tenant, uri)))
        {
            Denegar(
                tenant,
                operation,
                "TENANT_LOCATOR_MISMATCH",
                "El recurso solicitado no pertenece al contexto tenant verificado.");
        }
    }

    // Los assets ya registrados de DEV pueden tener un segmento de aplicacion distinto
    // al actual. El acceso permanece limitado al cloud, ambiente, modulo y tenant,
    // y exclusivamente a DESCARGAS con ownership previamente comprobado en base de datos.
    // Upload y delete siguen exigiendo el directorio canonico exacto.
    private bool EsImagenDeProductoDevRegistrada(StorageTenantContext tenant, Uri uri)
    {
        if (!string.Equals(_environmentPrefix, "solqaryn_dev", StringComparison.Ordinal) ||
            !string.IsNullOrEmpty(uri.Query) ||
            !string.IsNullOrEmpty(uri.Fragment) ||
            uri.AbsolutePath.Contains('%') ||
            uri.AbsolutePath.Contains('\\'))
            return false;

        var segmentos = uri.AbsolutePath
            .Split('/', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        // /{cloud}/image/upload/v{version}/solqaryn_dev/{origen}/productos/empresas/{empresa}/{archivo}
        // Solo se admite esta forma exacta; nunca un prefijo de otra empresa/entorno.
        if (segmentos.Length != 10 ||
            segmentos[3].Length < 2 ||
            segmentos[3][0] != 'v' ||
            !segmentos[3].AsSpan(1).ToString().All(c => c >= '0' && c <= '9') ||
            !string.Equals(segmentos[4], _environmentPrefix, StringComparison.Ordinal) ||
            string.IsNullOrWhiteSpace(segmentos[5]) ||
            segmentos[5] is "." or ".." ||
            !string.Equals(segmentos[6], "productos", StringComparison.Ordinal) ||
            !string.Equals(segmentos[7], "empresas", StringComparison.Ordinal) ||
            !string.Equals(segmentos[8], tenant.EmpresaId.ToString(System.Globalization.CultureInfo.InvariantCulture), StringComparison.Ordinal))
            return false;

        var archivo = segmentos[9];
        return archivo.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ||
               archivo.EndsWith(".jpeg", StringComparison.OrdinalIgnoreCase) ||
               archivo.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ||
               archivo.EndsWith(".webp", StringComparison.OrdinalIgnoreCase);
    }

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

/// <summary>Fail-closed confirmation of product-image provider effects.</summary>
public static class ProductImageProviderConfirmation
{
    public static void RequireConfirmedLocator(string url, string publicId, string cloudName, string tenantFolder)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(uri.Host, "res.cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            !uri.IsDefaultPort || !string.IsNullOrEmpty(uri.UserInfo) ||
            !CloudinaryFolderResolver.HasCanonicalTenantPublicId(publicId, tenantFolder) ||
            !CloudinaryFolderResolver.HasCanonicalTenantPath(uri, tenantFolder))
            throw InvalidLocator();

        var segments = uri.AbsolutePath.Split('/');
        if (!string.Equals(Uri.UnescapeDataString(segments[1]), cloudName, StringComparison.Ordinal) ||
            segments[2] != "image" || segments[3] != "upload")
            throw InvalidLocator();

        var start = 4;
        if (segments[start].Length > 1 && segments[start][0] == 'v' &&
            segments[start].Skip(1).All(char.IsAsciiDigit))
            start++;

        var delivered = string.Join("/", segments.Skip(start).Select(segment => Uri.UnescapeDataString(segment)));
        var dot = delivered.LastIndexOf('.');
        if (dot <= delivered.LastIndexOf('/') || dot == delivered.Length - 1 ||
            !delivered[(dot + 1)..].All(char.IsAsciiLetterOrDigit) ||
            !string.Equals(delivered[..dot], publicId, StringComparison.Ordinal))
            throw InvalidLocator();
    }

    public static async Task<(string Url, string PublicId)> CompleteUploadAsync(
        (string Url, string PublicId) confirmed,
        Func<string, Task> compensateConfirmed,
        CancellationToken cancellationToken)
    {
        if (cancellationToken.IsCancellationRequested)
        {
            // Only a validated locator reaches compensation; a failed/ambiguous
            // deletion must not be reported as successful cancellation.
            await compensateConfirmed(confirmed.PublicId);
            cancellationToken.ThrowIfCancellationRequested();
        }

        return confirmed;
    }

    public static void RequireConfirmedDeletion(DeletionResult? result)
    {
        if (result is null || result.Error is not null ||
            !string.Equals(result.Result, "ok", StringComparison.Ordinal))
            throw new BusinessRuleException("No se pudo confirmar el retiro de la imagen de Cloudinary.");
    }

    private static BusinessRuleException InvalidLocator() =>
        new("Cloudinary devolvió una imagen que no coincide con el contexto autorizado.");
}
