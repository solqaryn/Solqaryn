using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;

namespace Solqaryn.API.Configuration;

/// <summary>
/// Temporary QA-only storage certification using the already configured runtime
/// credentials. No HTTP route, business row or user-supplied identifier exists.
/// The explicit activation binds the exact deployment SHA and expires.
/// </summary>
public static class QaCompraDocumentoProviderProbe
{
    private const string Activation = "lote21-private-v1";
    private const string Cloud = "riyrzmob";
    private const string Prefix = "solqaryn_qa";
    private const int SyntheticCompany = int.MaxValue;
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
        using var budget = new CancellationTokenSource(TimeSpan.FromSeconds(120));
        // Do not propagate a probe failure into application startup, or log an
        // exception that might contain a signed URL or provider response.
        var stage = "binding";
        try
        {
            await VerificarAsync(config, client, budget.Token, value => stage = value);
            logger.LogInformation("QA_LOTE21_REAL_PROVIDER=PASS binding=QA pdf=PASS png=PASS anonymous=DENIED tenant=DENIED cleanup=PASS business_writes=0");
        }
        catch
        {
            logger.LogError("QA_LOTE21_REAL_PROVIDER=FAIL stage={Stage} certification=DENIED business_writes=0", stage);
        }
    }

    public static async Task VerificarAsync(IConfiguration config, HttpClient client,
        CancellationToken ct, Action<string>? stage = null)
    {
        var key = config["Cloudinary:ApiKey"];
        var secret = config["Cloudinary:ApiSecret"];
        Require(config["Cloudinary:CloudName"] == Cloud && config["Cloudinary:EnvironmentPrefix"] == Prefix &&
            !string.IsNullOrWhiteSpace(key) && !string.IsNullOrWhiteSpace(secret) &&
            key != "CHANGE_ME" && secret != "CHANGE_ME");
        stage?.Invoke("ping");
        using (var ping = new HttpRequestMessage(HttpMethod.Get, $"https://api.cloudinary.com/v1_1/{Cloud}/ping"))
        {
            ping.Headers.Authorization = new AuthenticationHeaderValue("Basic",
                Convert.ToBase64String(Encoding.UTF8.GetBytes($"{key}:{secret}")));
            using var reply = await client.SendAsync(ping, HttpCompletionOption.ResponseHeadersRead, ct);
            Require(reply.StatusCode == HttpStatusCode.OK &&
                (reply.RequestMessage?.RequestUri is null || reply.RequestMessage.RequestUri == ping.RequestUri));
        }

        var adapter = new CloudinaryCompraDocumentoPrivado(config, client);
        // These are isolated synthetic probe scopes, not memberships or
        // identities of actual business users. Nothing is written to MySQL.
        var tenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(int.MaxValue, SyntheticCompany, 1, "QA", true));
        var other = StorageTenantContext.Desde(new UsuarioTenantScopeActual(int.MaxValue - 1, SyntheticCompany - 1, 1, "QA", true));
        foreach (var (extension, mime, payload) in new[]
        {
            ("pdf", "application/pdf", Pdf()),
            ("png", "image/png", Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZK0sAAAAASUVORK5CYII="))
        })
        {
            string? locator = null;
            var retired = false;
            try
            {
                stage?.Invoke(extension + "_upload");
                using var input = new MemoryStream(payload);
                var file = new FormFile(input, 0, payload.Length, "archivo", "qa-synthetic." + extension)
                { Headers = new HeaderDictionary(), ContentType = mime };
                var stored = await adapter.SubirAsync(tenant, file, ct);
                locator = stored.PublicId;
                Require(locator.StartsWith($"{Prefix}/solqaryn/compras/empresas/{SyntheticCompany}/privados/", StringComparison.Ordinal) &&
                    stored.ResourceType == CloudinaryCompraDocumentoPrivado.TipoRecurso &&
                    stored.Url == CloudinaryCompraDocumentoPrivado.PrefijoReferencia + locator &&
                    stored.SizeBytes == payload.Length && stored.ContentType == mime);
                stage?.Invoke(extension + "_readback");
                var download = await adapter.DescargarAsync(tenant, stored.Url, ct);
                Require(download.HasValue);
                if (download is { } result)
                {
                    await using var stream = result.Contenido;
                    Require(result.ContentType == mime && stream.CanSeek && stream.Length == payload.Length);
                    var expected = SHA256.HashData(payload);
                    var actual = await SHA256.HashDataAsync(stream, ct);
                    Require(CryptographicOperations.FixedTimeEquals(expected, actual));
                }
                stage?.Invoke(extension + "_isolation");
                await DeniedAsync(() => adapter.DescargarAsync(other, stored.Url, ct));
                await DeniedAsync(() => adapter.RetirarAsync(other, locator, ct));

                stage?.Invoke(extension + "_anonymous");
                var path = string.Join("/", locator.Split('/').Select(Uri.EscapeDataString));
                foreach (var type in new[] { "authenticated", "upload" })
                {
                    using var request = new HttpRequestMessage(HttpMethod.Get,
                        $"https://res.cloudinary.com/{Cloud}/raw/{type}/{path}");
                    request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
                    using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
                    Require(response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.NotFound);
                }

                stage?.Invoke(extension + "_cleanup");
                await adapter.RetirarAsync(tenant, locator, ct);
                retired = true;
                var after = await adapter.DescargarAsync(tenant, stored.Url, ct);
                if (after.HasValue) await after.Value.Contenido.DisposeAsync();
                Require(!after.HasValue);
            }
            finally
            {
                // Never delete any pre-existing locator or business record.
                // Only a locator returned by the acknowledged new upload.
                if (locator is not null && !retired)
                {
                    using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(15));
                    await adapter.RetirarAsync(tenant, locator, cleanup.Token);
                }
            }
        }
        stage?.Invoke("complete");
    }

    private static async Task DeniedAsync(Func<Task> operation)
    {
        try { await operation(); }
        catch (ForbiddenAccessException) { return; }
        throw new InvalidOperationException("QA provider isolation check failed.");
    }

    private static void Require(bool value)
    {
        if (!value) throw new InvalidOperationException("QA provider evidence is incomplete.");
    }

    private static byte[] Pdf()
    {
        var body = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        foreach (var obj in new[]
        {
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> /Contents 4 0 R >>",
            "<< /Length 0 >>\nstream\nendstream"
        })
        {
            offsets.Add(body.Length);
            body.Append(offsets.Count - 1).Append(" 0 obj\n").Append(obj).Append("\nendobj\n");
        }
        var xref = body.Length;
        body.Append("xref\n0 5\n0000000000 65535 f \n");
        foreach (var offset in offsets.Skip(1))
            body.Append(offset.ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n \n");
        body.Append("trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n")
            .Append(xref.ToString(CultureInfo.InvariantCulture)).Append("\n%%EOF\n");
        return Encoding.ASCII.GetBytes(body.ToString());
    }
}
