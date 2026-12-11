using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging.Abstractions;
using SkiaSharp;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;

namespace Solqaryn.API.Configuration;

/// <summary>Temporary, explicitly armed QA-only certification of the existing profile adapter.
/// No HTTP endpoint, database context, real user, or business identifier is accepted.</summary>
public static class QaPerfilProviderProbe
{
    private const string Activation = "lote23-perfil-v1";
    private const string Cloud = "riyrzmob";
    private const string Prefix = "solqaryn_qa";
    private const string Folder = Prefix + "/solqaryn/perfiles/";
    private static int _started;

    public static bool Autorizado(bool isRender, string? contractEnvironment, string environment,
        IConfiguration config, string? commit, DateTimeOffset now)
    {
        var value = config["Diagnostics:CloudinaryCertificationOnStartup"];
        if (!isRender || contractEnvironment != "Staging" || environment != "Staging" ||
            config["AllowedHosts"] != "solqaryn.onrender.com" ||
            config["AppSettings:BackendPublicUrl"] != "https://solqaryn.onrender.com" ||
            config["Cloudinary:CloudName"] != Cloud || config["Cloudinary:EnvironmentPrefix"] != Prefix ||
            !string.Equals(config["Database:ApplyMigrationsOnStartup"], "false", StringComparison.OrdinalIgnoreCase) ||
            commit is null || commit.Length != 40 || !commit.All(Uri.IsHexDigit) || value is null)
            return false;
        var parts = value.Split(':');
        return parts.Length == 3 && parts[0] == Activation && parts[1] == commit &&
            long.TryParse(parts[2], NumberStyles.None, CultureInfo.InvariantCulture, out var expires) &&
            expires > now.ToUnixTimeSeconds() && expires - now.ToUnixTimeSeconds() <= 900;
    }

    public static async Task RunAsync(IConfiguration config, HttpClient client, ILogger logger)
    {
        if (Interlocked.Exchange(ref _started, 1) != 0) return;
        var stage = "binding";
        try
        {
            RequireBinding(config);
            var storage = new CloudinaryPerfilImagenStorageService(config,
                NullLogger<CloudinaryPerfilImagenStorageService>.Instance);
            await VerificarAsync(config, storage, client, s => stage = s);
            logger.LogInformation("QA_LOTE23_REAL_PHOTO_PROVIDER=PASS binding=QA adapter=PROFILE delivery=PASS admin_readback=PASS cleanup=PASS business_writes=0");
        }
        catch
        {
            // Provider responses, credentials, signed URLs and locators must not appear in logs.
            logger.LogError("QA_LOTE23_REAL_PHOTO_PROVIDER=FAIL stage={Stage} certification=DENIED business_writes=0", stage);
        }
    }

    private static void RequireBinding(IConfiguration config)
    {
        var key = config["Cloudinary:ApiKey"];
        var secret = config["Cloudinary:ApiSecret"];
        Require(config["Cloudinary:CloudName"] == Cloud &&
            config["Cloudinary:EnvironmentPrefix"] == Prefix &&
            !string.IsNullOrWhiteSpace(key) && !string.IsNullOrWhiteSpace(secret) &&
            key != "CHANGE_ME" && secret != "CHANGE_ME");
    }

    public static bool EsLocatorPropio(string? id) =>
        id is not null && id.Length <= 250 && id.StartsWith(Folder, StringComparison.Ordinal) &&
        Regex.IsMatch(id[Folder.Length..], @"\A[A-Za-z0-9_-]+\z", RegexOptions.CultureInvariant);

    private static Uri Delivery(string url, string id)
    {
        Require(Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri is not null &&
            uri.Scheme == Uri.UriSchemeHttps && uri.Host == "res.cloudinary.com" &&
            uri.IsDefaultPort && uri.UserInfo.Length == 0 && uri.Query.Length == 0 &&
            uri.Fragment.Length == 0);
        var path = Uri.UnescapeDataString(uri!.AbsolutePath);
        Require(path.StartsWith("/" + Cloud + "/image/upload/", StringComparison.Ordinal) &&
            new[] { ".jpg", ".jpeg", ".png", ".webp" }.Any(ext =>
                path.EndsWith("/" + id + ext, StringComparison.Ordinal)));
        return uri;
    }

    public static async Task VerificarAsync(IConfiguration config, IPerfilImagenStorageService storage,
        HttpClient client, Action<string>? stage = null)
    {
        RequireBinding(config);
        // Generate a valid, synthetic image with the already installed image library.
        using var bitmap = new SKBitmap(32, 32);
        bitmap.Erase(SKColors.SteelBlue);
        using var image = SKImage.FromBitmap(bitmap);
        using var encoded = image.Encode(SKEncodedImageFormat.Png, 100);
        using var source = new MemoryStream(encoded.ToArray());
        var photo = new FormFile(source, 0, source.Length, "foto", "qa-synthetic.png")
        { Headers = new HeaderDictionary(), ContentType = "image/png" };
        string? locator = null;
        try
        {
            stage?.Invoke("upload");
            var uploaded = await storage.UploadAsync(photo);
            // Never delete an unacknowledged or foreign asset. A lost upload acknowledgement
            // remains an explicit failure, not a claimed clean result.
            Require(EsLocatorPropio(uploaded.PublicId));
            locator = uploaded.PublicId;
            var delivery = Delivery(uploaded.Url, locator);
            stage?.Invoke("admin_readback");
            Require(await ExisteAsync(config, client, locator));
            stage?.Invoke("delivery");
            using var response = await client.GetAsync(delivery);
            Require(response.StatusCode == HttpStatusCode.OK &&
                response.RequestMessage?.RequestUri == delivery &&
                response.Content.Headers.ContentType?.MediaType is "image/png" or "image/jpeg" or "image/webp");
            var bytes = await response.Content.ReadAsByteArrayAsync();
            Require(bytes.Length > 0 && bytes.Length <= 5 * 1024 * 1024);
            using var delivered = new MemoryStream(bytes);
            using var codec = SKCodec.Create(delivered);
            Require(codec is not null && codec.Info.Width > 0 && codec.Info.Height > 0 &&
                codec.Info.Width <= 4096 && codec.Info.Height <= 4096);
        }
        finally
        {
            if (locator is not null)
            {
                stage?.Invoke("cleanup");
                await storage.DeleteAsync(locator);
                // DeleteAsync is best effort; the admin API must independently confirm
                // that the resource is gone. CDN invalidation is not assumed synchronous.
                Require(!await ExisteAsync(config, client, locator));
            }
        }
        stage?.Invoke("complete");
    }

    private static async Task<bool> ExisteAsync(IConfiguration config, HttpClient client, string locator)
    {
        Require(EsLocatorPropio(locator));
        var uri = new Uri($"https://api.cloudinary.com/v1_1/{Cloud}/resources/image/upload/{Uri.EscapeDataString(locator)}");
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
            Convert.ToBase64String(Encoding.UTF8.GetBytes(
                $"{config["Cloudinary:ApiKey"]}:{config["Cloudinary:ApiSecret"]}")));
        using var response = await client.SendAsync(request);
        Require(response.RequestMessage?.RequestUri == uri);
        if (response.StatusCode == HttpStatusCode.NotFound) return false;
        Require(response.StatusCode == HttpStatusCode.OK);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync());
        var root = doc.RootElement;
        Require(root.GetProperty("public_id").GetString() == locator &&
            root.GetProperty("resource_type").GetString() == "image" &&
            root.GetProperty("type").GetString() == "upload");
        return true;
    }

    private static void Require(bool value)
    {
        if (!value) throw new InvalidOperationException("QA profile provider evidence is incomplete.");
    }
}
