using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Private QA protocol used by the existing purchase-document adapter.
/// Raw authenticated resources preserve original bytes, including PDF and images.
/// No public delivery URL or provider signature is persisted or returned to the UI.
/// </summary>
public sealed class CloudinaryCompraDocumentoPrivado
{
    public const string TipoRecurso = "raw-authenticated";
    public const string PrefijoReferencia = "private:v1:";
    private const string TipoEntrega = "authenticated";
    private const int MaxBytes = 10 * 1024 * 1024;
    private const int MaxJson = 64 * 1024;
    private readonly HttpClient _http;
    private readonly string _cloud;
    private readonly string _key;
    private readonly string _secret;

    public CloudinaryCompraDocumentoPrivado(IConfiguration config, HttpClient http)
    {
        _http = http;
        _cloud = config["Cloudinary:CloudName"] ?? "";
        _key = config["Cloudinary:ApiKey"] ?? "";
        _secret = config["Cloudinary:ApiSecret"] ?? "";
        if (config["Cloudinary:EnvironmentPrefix"] != "solqaryn_qa" ||
            !Regex.IsMatch(_cloud, @"\A[a-zA-Z0-9_-]{1,80}\z") ||
            string.IsNullOrWhiteSpace(_key) || string.IsNullOrWhiteSpace(_secret) ||
            _cloud == "CHANGE_ME" || _key == "CHANGE_ME" || _secret == "CHANGE_ME")
            throw new BusinessRuleException("El almacenamiento privado de comprobantes QA no está configurado.");
    }

    public async Task<DocumentoAlmacenado> SubirAsync(StorageTenantContext tenant, IFormFile archivo, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(archivo);
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        var extension = Extension(archivo.ContentType);
        var locator = Carpeta(tenant) + Guid.NewGuid().ToString("N") + "." + extension;
        if (archivo.Length <= 0 || archivo.Length > MaxBytes) throw ErrorProveedor();
        await using var entrada = archivo.OpenReadStream();
        using var bytes = await LeerAcotadoAsync(entrada, MaxBytes, ct);
        if (bytes.Length != archivo.Length || !FirmaValida(bytes, extension)) throw ErrorProveedor();
        var expectedHash = SHA256.HashData(bytes.GetBuffer().AsSpan(0, checked((int)bytes.Length)));
        var campos = Firmar(new() { ["public_id"] = locator, ["type"] = TipoEntrega, ["overwrite"] = "false" });
        using var form = new MultipartFormDataContent();
        foreach (var campo in campos) form.Add(new StringContent(campo.Value), campo.Key);
        using var contenido = new StreamContent(bytes);
        contenido.Headers.ContentType = new MediaTypeHeaderValue(Mime(extension));
        form.Add(contenido, "file", "comprobante." + extension);
        using var req = new HttpRequestMessage(HttpMethod.Post, Endpoint("upload")) { Content = form };
        using var response = await EnviarAsync(req, ct);
        using var json = await LeerJsonAsync(response, ct);
        var root = json.RootElement;
        if (Campo(root, "public_id") != locator || Campo(root, "type") != TipoEntrega ||
            Campo(root, "resource_type") != "raw" || !root.TryGetProperty("bytes", out var size) ||
            size.ValueKind != JsonValueKind.Number || !size.TryGetInt64(out var stored) || stored != bytes.Length)
            throw ErrorProveedor();
        var referencia = PrefijoReferencia + locator;
        try
        {
            // The upload acknowledgment alone cannot prove that the authenticated
            // resource can be read back without corruption. Do this before the
            // caller persists a database reference, never against legacy records.
            var verificacion = await DescargarAsync(tenant, referencia, ct);
            if (verificacion is null) throw ErrorProveedor();
            await using var contenidoVerificado = verificacion.Value.Contenido;
            if (verificacion.Value.ContentType != Mime(extension) ||
                !contenidoVerificado.CanSeek || contenidoVerificado.Length != bytes.Length)
                throw ErrorProveedor();
            contenidoVerificado.Position = 0;
            var actualHash = await SHA256.HashDataAsync(contenidoVerificado, ct);
            if (!CryptographicOperations.FixedTimeEquals(expectedHash, actualHash))
                throw ErrorProveedor();
        }
        catch
        {
            // Only the exact new random locator, already acknowledged above,
            // is eligible for compensation. No database reference exists yet.
            // Use a bounded independent token even when the request was aborted.
            using var limpieza = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            try { await RetirarAsync(tenant, locator, limpieza.Token); }
            catch
            {
                throw new BusinessRuleException("No se confirmó la limpieza del comprobante nuevo. Se requiere conciliación del almacenamiento.");
            }
            throw;
        }
        return new DocumentoAlmacenado(referencia, locator, TipoRecurso, Mime(extension), bytes.Length);
    }

    public async Task<(Stream Contenido, string ContentType)?> DescargarAsync(StorageTenantContext tenant, string referencia, CancellationToken ct)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        if (!referencia.StartsWith(PrefijoReferencia, StringComparison.Ordinal)) throw ErrorLocator();
        var locator = referencia[PrefijoReferencia.Length..];
        var extension = ValidarLocator(tenant, locator);
        // The raw public_id includes its extension; no image conversion is requested.
        var campos = Firmar(new()
        {
            ["public_id"] = locator, ["type"] = TipoEntrega,
            ["expires_at"] = (DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 60).ToString(CultureInfo.InvariantCulture)
        });
        var query = string.Join("&", campos.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value)));
        using var req = new HttpRequestMessage(HttpMethod.Get, Endpoint("download") + "?" + query);
        req.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
        using var response = await EnviarAsync(req, ct);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        var mime = response.Content.Headers.ContentType?.MediaType;
        if (!response.IsSuccessStatusCode || (mime != Mime(extension) && mime != "application/octet-stream")) throw ErrorProveedor();
        if (response.Content.Headers.ContentLength is long n && (n <= 0 || n > MaxBytes)) throw ErrorProveedor();
        await using var entrada = await response.Content.ReadAsStreamAsync(ct);
        var bytes = await LeerAcotadoAsync(entrada, MaxBytes, ct);
        if (!FirmaValida(bytes, extension)) { bytes.Dispose(); throw ErrorProveedor(); }
        return (bytes, Mime(extension));
    }

    public async Task RetirarAsync(StorageTenantContext tenant, string locator, CancellationToken ct)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(45));
        ct = limite.Token;
        _ = ValidarLocator(tenant, locator);
        var campos = Firmar(new() { ["public_id"] = locator, ["type"] = TipoEntrega, ["invalidate"] = "true" });
        using var req = new HttpRequestMessage(HttpMethod.Post, Endpoint("destroy"))
        { Content = new FormUrlEncodedContent(campos) };
        using var response = await EnviarAsync(req, ct);
        using var json = await LeerJsonAsync(response, ct);
        CloudinaryCompraDocumentoStorageService.ValidarAcuseRetiro(Campo(json.RootElement, "result"), false);
    }

    private static string Carpeta(StorageTenantContext tenant)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (tenant.EmpresaId <= 0 || tenant.UsuarioId <= 0) throw ErrorLocator();
        return $"solqaryn_qa/solqaryn/compras/{tenant.TenantPrefix}/privados/";
    }

    private static string ValidarLocator(StorageTenantContext tenant, string locator)
    {
        var prefix = Carpeta(tenant);
        if (!locator.StartsWith(prefix, StringComparison.Ordinal)) throw ErrorLocator();
        var suffix = locator[prefix.Length..];
        var dot = suffix.IndexOf('.');
        if (dot != 32 || !Guid.TryParseExact(suffix[..dot], "N", out var id) || suffix[..dot] != id.ToString("N"))
            throw ErrorLocator();
        var extension = suffix[(dot + 1)..];
        if (extension is not ("pdf" or "jpg" or "png" or "webp")) throw ErrorLocator();
        return extension;
    }

    private static string Extension(string tipo) => tipo.ToLowerInvariant() switch
    {
        "application/pdf" => "pdf", "image/jpeg" => "jpg", "image/png" => "png", "image/webp" => "webp",
        _ => throw new BusinessRuleException("El formato del comprobante no está permitido.")
    };

    private static string Mime(string extension) => extension switch
    {
        "pdf" => "application/pdf", "jpg" => "image/jpeg", "png" => "image/png", "webp" => "image/webp",
        _ => throw ErrorLocator()
    };

    private static bool FirmaValida(MemoryStream bytes, string extension)
    {
        var data = bytes.GetBuffer().AsSpan(0, (int)Math.Min(bytes.Length, 12));
        return extension switch
        {
            "pdf" => data.StartsWith("%PDF-"u8),
            "jpg" => data.StartsWith(new byte[] { 255, 216, 255 }),
            "png" => data.StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            "webp" => data.Length >= 12 && data[..4].SequenceEqual("RIFF"u8) && data[8..12].SequenceEqual("WEBP"u8),
            _ => false
        };
    }

    private string Endpoint(string accion) => $"https://api.cloudinary.com/v1_1/{_cloud}/raw/{accion}";

    private Dictionary<string, string> Firmar(Dictionary<string, string> campos)
    {
        campos["timestamp"] = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        var canonico = string.Join("&", campos.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + "=" + p.Value));
        campos["signature"] = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonico + _secret))).ToLowerInvariant();
        campos["api_key"] = _key;
        return campos;
    }

    private async Task<HttpResponseMessage> EnviarAsync(HttpRequestMessage req, CancellationToken ct)
    {
        try
        {
            var response = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            if ((response.RequestMessage?.RequestUri is { } actual && actual != req.RequestUri) ||
                (int)response.StatusCode is >= 300 and < 400)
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
        if (!response.IsSuccessStatusCode || response.Content.Headers.ContentLength > MaxJson) throw ErrorProveedor();
        try
        {
            await using var entrada = await response.Content.ReadAsStreamAsync(ct);
            using var bytes = await LeerAcotadoAsync(entrada, MaxJson, ct);
            var json = await JsonDocument.ParseAsync(bytes, cancellationToken: ct);
            if (json.RootElement.ValueKind != JsonValueKind.Object) { json.Dispose(); throw ErrorProveedor(); }
            return json;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw ErrorProveedor(); }
    }

    private static async Task<MemoryStream> LeerAcotadoAsync(Stream entrada, int max, CancellationToken ct)
    {
        var salida = new MemoryStream();
        try
        {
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
        catch { salida.Dispose(); throw; }
    }

    private static string? Campo(JsonElement root, string key) =>
        root.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static ForbiddenAccessException ErrorLocator() =>
        new("La referencia privada no pertenece a la empresa autorizada.");

    private static BusinessRuleException ErrorProveedor() =>
        new("No fue posible confirmar la operación de almacenamiento privado del comprobante.");
}
