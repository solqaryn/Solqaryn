using System.Security.Cryptography;
using System.Text;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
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

    private string PlataformaLogoFolder => $"{_folder.TrimEnd('/')}/plataforma/logo";

    private async Task ExigirAutoridadLogoPlataformaAsync()
    {
        var http = _httpContextAccessor?.HttpContext;
        if (http?.User.Identity?.IsAuthenticated != true ||
            http.User.FindFirst("sesionPlataforma")?.Value != "true" ||
            http.User.HasClaim(c => c.Type == "empresaEntrada" || c.Type == "revisionPlataforma") ||
            _usuarioScopeService is null ||
            !await _usuarioScopeService.TienePermisoPlataformaAsync(
                ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, RequestAborted))
            throw new ForbiddenAccessException("Se requiere autorización del ámbito de plataforma para gestionar su logo.");
    }

    public bool EsLogoPlataformaAdministrado(string publicId)
    {
        var prefijo = $"{PlataformaLogoFolder}/";
        if (string.IsNullOrWhiteSpace(publicId) ||
            !publicId.StartsWith(prefijo, StringComparison.Ordinal) ||
            !CloudinaryFolderResolver.CanDelete(_environmentPrefix, publicId))
            return false;
        var archivo = publicId[prefijo.Length..];
        return archivo.Length > 0 && archivo.All(c =>
            (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
            (c >= '0' && c <= '9') || c == '_' || c == '-');
    }

    public async Task<(string Url, string PublicId)> UploadPlataformaLogoAsync(IFormFile file)
    {
        await ExigirAutoridadLogoPlataformaAsync();
        var resultado = await UploadInternalAsync(file, PlataformaLogoFolder, RequestAborted);
        if (!EsLogoPlataformaAdministrado(resultado.PublicId))
            throw new BusinessRuleException("El proveedor no confirmó el almacenamiento del logo en el ámbito de plataforma.");
        return resultado;
    }

    public async Task DeletePlataformaLogoAsync(string publicId)
    {
        await ExigirAutoridadLogoPlataformaAsync();
        if (!EsLogoPlataformaAdministrado(publicId))
            throw new ForbiddenAccessException("El recurso no pertenece al almacenamiento de logo de plataforma.");
        await DeleteInternalAsync(publicId);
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
        tenant.ExigirEscritura();
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(file);
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "upload", "TENANT_SCOPE_VERIFIED");
        return await UploadInternalAsync(file, TenantFolder(tenant), cancellationToken);
    }

    public async Task<(string Url, string PublicId)> UploadCategoriaGaleriaAsync(
        StorageTenantContext tenant,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        tenant.ExigirEscritura();
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(file);
        cancellationToken.ThrowIfCancellationRequested();
        RegistrarPermitido(tenant, "upload", "TENANT_SCOPE_VERIFIED");
        return await UploadInternalAsync(file, TenantFolder(tenant), cancellationToken, esGaleriaCategoria: true);
    }

    private async Task<(string Url, string PublicId)> UploadInternalAsync(
        IFormFile file,
        string folder,
        CancellationToken cancellationToken,
        bool esGaleriaCategoria = false)
    {
        cancellationToken.ThrowIfCancellationRequested();

        try
        {
            using var segura = esGaleriaCategoria
                ? await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(file, cancellationToken)
                : await ImagenUploadSecurity.ProcesarAsync(file, cancellationToken);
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

            if (result.Error is not null || result.SecureUrl is null || string.IsNullOrWhiteSpace(result.PublicId))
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

    public async Task DeleteAsync(
        StorageTenantContext tenant,
        string publicId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        tenant.ExigirEscritura();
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

        var deleteParams = new DeletionParams(publicId) { Invalidate = true };
        var resultado = await _cloudinary.DestroyAsync(deleteParams);
        var eliminado = ValidarResultadoEliminacion(resultado?.Result, resultado is null || resultado.Error is not null);
        // El identificador completo no debe aparecer en los logs. El hash permite
        // correlacionar una prueba QA con el acuse real del proveedor.
        var referencia = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(publicId)));
        _logger?.LogInformation(
            "CLOUDINARY_DELETE_RECEIPT outcome={Outcome} locator_ref={LocatorRef}",
            eliminado ? "DELETED" : "ALREADY_ABSENT", referencia);
    }

    public static bool ValidarResultadoEliminacion(string? resultado, bool errorProveedor)
    {
        if (!errorProveedor)
        {
            if (string.Equals(resultado, "ok", StringComparison.Ordinal))
                return true;
            if (string.Equals(resultado, "not found", StringComparison.Ordinal))
                return false; // Operación idempotente; no prueba un borrado nuevo.
        }

        throw new BusinessRuleException("Cloudinary no confirmó la eliminación de la imagen.");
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
        using var handler=new HttpClientHandler { AllowAutoRedirect=false };
        using var httpClient = new HttpClient(handler) { Timeout=TimeSpan.FromSeconds(30) };
        try
        {
            using var response = await httpClient.GetAsync(
                url,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);
            if (!response.IsSuccessStatusCode) return null;

            var contentType = response.Content.Headers.ContentType?.MediaType ?? "application/octet-stream";
            const long max=15L*1024*1024;
            if(response.Content.Headers.ContentLength is long size&&size>max)return null;
            var memory = new MemoryStream();
            try{
                await using var input=await response.Content.ReadAsStreamAsync(cancellationToken);
                var buffer=new byte[64*1024];long count=0;
                while(true){int n=await input.ReadAsync(buffer.AsMemory(),cancellationToken);if(n==0)break;count+=n;if(count>max){memory.Dispose();return null;}await memory.WriteAsync(buffer.AsMemory(0,n),cancellationToken);}
                if(count==0){memory.Dispose();return null;}
                memory.Position=0;return(memory,contentType);
            }catch{memory.Dispose();throw;}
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
        var decodedPath = Uri.UnescapeDataString(uri.AbsolutePath);
        var marker = $"/{configuredFolder}/";
        if (!decodedPath.Contains(marker, StringComparison.Ordinal))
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
            var normalizado = locator.Trim().Trim('/');
            if (!normalizado.StartsWith($"{tenantFolder}/", StringComparison.Ordinal))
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

        var marker = $"/{tenantFolder}/";
        if (!uri.AbsolutePath.Contains(marker, StringComparison.Ordinal) &&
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
