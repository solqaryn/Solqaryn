using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Adaptador de entrega autenticada, exclusivo de QA. No entrega URLs del
/// proveedor ni locators al navegador. Ningún fallback a imágenes públicas.
/// </summary>
public sealed class CloudinaryRegistroGaleriaStorage : IRegistroGaleriaStorage
{
    private const int MaxBytesAlmacenados = 4 * 1024 * 1024;
    private const int MaxRespuestaJson = 64 * 1024;
    private const string TipoEntrega = "authenticated";
    private static readonly HttpClient Cliente = new(new SocketsHttpHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(45)
    };
    private readonly HttpClient _http;
    private readonly string _cloud;
    private readonly string _key;
    private readonly string _secret;

    public CloudinaryRegistroGaleriaStorage(IConfiguration config) : this(config, Cliente) { }

    // Permite verificar el protocolo con un transporte de prueba, sin secretos
    // ni tráfico remoto. La composición de QA utiliza el constructor anterior.
    public CloudinaryRegistroGaleriaStorage(IConfiguration config, HttpClient http)
    {
        _http = http;
        _cloud = config["Cloudinary:CloudName"] ?? "";
        _key = config["Cloudinary:ApiKey"] ?? "";
        _secret = config["Cloudinary:ApiSecret"] ?? "";
        if (config["Cloudinary:EnvironmentPrefix"] != "solqaryn_qa" ||
            !Regex.IsMatch(_cloud, @"\A[a-zA-Z0-9_-]{1,80}\z") ||
            string.IsNullOrWhiteSpace(_key) || string.IsNullOrWhiteSpace(_secret) ||
            _cloud == "CHANGE_ME" || _key == "CHANGE_ME" || _secret == "CHANGE_ME")
            throw new BusinessRuleException("El almacenamiento privado de registros QA no está configurado.");
    }

    public async Task<string> SubirAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId,
        IFormFile archivo, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        tenant.ExigirEscritura();
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        var locator = Locator(tenant, clave, imagenId);
        using var segura = await ImagenUploadSecurity.ProcesarGaleriaRegistroAsync(archivo, ct);
        if (segura.Contenido.Length > MaxBytesAlmacenados)
            throw new BusinessRuleException("La fotografía optimizada supera el límite de almacenamiento.");
        var campos = Firmar(new() { ["public_id"] = locator, ["type"] = TipoEntrega, ["overwrite"] = "false" });
        using var form = new MultipartFormDataContent();
        foreach (var campo in campos) form.Add(new StringContent(campo.Value), campo.Key);
        using var imagen = new StreamContent(segura.Contenido);
        imagen.Headers.ContentType = new MediaTypeHeaderValue(segura.ContentType);
        form.Add(imagen, "file", segura.NombreArchivo);
        using var req = new HttpRequestMessage(HttpMethod.Post, Endpoint("upload")) { Content = form };
        using var response = await EnviarAsync(req, ct);
        using var json = await LeerJsonAsync(response, ct);
        var root = json.RootElement;
        if (Campo(root, "public_id") != locator || Campo(root, "type") != TipoEntrega ||
            Campo(root, "resource_type") != "image" || Campo(root, "format") != Formato(segura.ContentType))
            throw ErrorProveedor();
        return segura.ContentType;
    }

    public async Task<RegistroImagenContenido?> DescargarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string imagenId, string contentType, CancellationToken ct)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        var locator = Locator(tenant, clave, imagenId);
        var campos = Firmar(new()
        {
            ["public_id"] = locator, ["type"] = TipoEntrega, ["format"] = Formato(contentType),
            ["expires_at"] = (DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 60).ToString(System.Globalization.CultureInfo.InvariantCulture)
        });
        var query = string.Join("&", campos.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value)));
        using var req = new HttpRequestMessage(HttpMethod.Get, Endpoint("download") + "?" + query);
        req.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
        using var response = await EnviarAsync(req, ct);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        if (!response.IsSuccessStatusCode || response.Content.Headers.ContentType?.MediaType != contentType)
            throw ErrorProveedor();
        using var bytes = await LeerAcotadoAsync(response.Content, MaxBytesAlmacenados, ct);
        var archivo = new FormFile(bytes, 0, bytes.Length, "foto", "foto." + Formato(contentType))
        {
            Headers = new HeaderDictionary(), ContentType = contentType
        };
        using var segura = await ImagenUploadSecurity.ProcesarGaleriaRegistroAsync(archivo, ct);
        if (segura.ContentType != contentType || segura.Contenido.Length > MaxBytesAlmacenados)
            throw ErrorProveedor();
        return new RegistroImagenContenido(new MemoryStream(segura.Contenido.ToArray(), writable: false), segura.ContentType);
    }

    public async Task RetirarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        tenant.ExigirEscritura();
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        var locator = Locator(tenant, clave, imagenId);
        var campos = Firmar(new() { ["public_id"] = locator, ["type"] = TipoEntrega, ["invalidate"] = "true" });
        using var req = new HttpRequestMessage(HttpMethod.Post, Endpoint("destroy"))
        { Content = new FormUrlEncodedContent(campos) };
        using var response = await EnviarAsync(req, ct);
        using var json = await LeerJsonAsync(response, ct);
        if (Campo(json.RootElement, "result") is not ("ok" or "not found"))
            throw ErrorProveedor();
    }

    private static string Locator(StorageTenantContext tenant, RegistroGaleriaClave clave, string id)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (tenant.EmpresaId <= 0 || !clave.EsValida || !Guid.TryParseExact(id, "N", out var guid) || id != guid.ToString("N"))
            throw new ForbiddenAccessException("El identificador privado de fotografía no es válido.");
        return $"solqaryn_qa/solqaryn/{tenant.ConstruirPrefijo(clave.SegmentoPrivado)}/{id}";
    }

    private static string Formato(string contentType) => contentType switch
    {
        "image/jpeg" => "jpg", "image/png" => "png", "image/webp" => "webp",
        _ => throw new BusinessRuleException("Formato de fotografía no permitido.")
    };

    private string Endpoint(string accion) => $"https://api.cloudinary.com/v1_1/{_cloud}/image/{accion}";

    private Dictionary<string, string> Firmar(Dictionary<string, string> campos)
    {
        campos["timestamp"] = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(System.Globalization.CultureInfo.InvariantCulture);
        var canonico = string.Join("&", campos.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + "=" + p.Value));
        // Cloudinary firma los parámetros ordenados, sin api_key, file,
        // cloud_name ni resource_type. SHA-256, sin registrar la cadena firmada.
        campos["signature"] = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonico + _secret))).ToLowerInvariant();
        campos["api_key"] = _key;
        return campos;
    }

    private async Task<HttpResponseMessage> EnviarAsync(HttpRequestMessage req, CancellationToken ct)
    {
        try
        {
            var response = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            if (response.RequestMessage?.RequestUri is { } actual &&
                actual != req.RequestUri)
            {
                response.Dispose();
                throw ErrorProveedor();
            }
            if ((int)response.StatusCode is >= 300 and < 400)
            {
                response.Dispose();
                throw ErrorProveedor();
            }
            return response;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw ErrorProveedor(); }
    }

    private static async Task<JsonDocument> LeerJsonAsync(HttpResponseMessage response, CancellationToken ct)
    {
        if (!response.IsSuccessStatusCode) throw ErrorProveedor();
        try
        {
            using var bytes = await LeerAcotadoAsync(response.Content, MaxRespuestaJson, ct);
            return await JsonDocument.ParseAsync(bytes, cancellationToken: ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw ErrorProveedor(); }
    }

    private static string? Campo(JsonElement root, string key) =>
        root.ValueKind == JsonValueKind.Object && root.TryGetProperty(key, out var v) &&
        v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static async Task<MemoryStream> LeerAcotadoAsync(HttpContent content, int max, CancellationToken ct)
    {
        if (content.Headers.ContentLength is long n && (n <= 0 || n > max)) throw ErrorProveedor();
        var salida = new MemoryStream();
        try
        {
            await using var entrada = await content.ReadAsStreamAsync(ct);
            var buffer = new byte[8192];
            int leidos;
            while ((leidos = await entrada.ReadAsync(buffer.AsMemory(), ct)) > 0)
            {
                if (salida.Length + leidos > max) throw ErrorProveedor();
                await salida.WriteAsync(buffer.AsMemory(0, leidos), ct);
            }
            if (salida.Length == 0) throw ErrorProveedor();
            salida.Position = 0;
            return salida;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { salida.Dispose(); throw; }
        catch { salida.Dispose(); throw ErrorProveedor(); }
    }

    private static BusinessRuleException ErrorProveedor() =>
        new("No fue posible verificar la operación de almacenamiento privado del registro.");
}
