using System.Net.Http.Headers;
using System.Net.Security;
using System.Net.Sockets;
using System.Text.Json;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Services;

/// <summary>Consulta solo destinos de confianza; nunca abre un socket a un host del inquilino.</summary>
public sealed class VercelTiendaDominioVerifier(HttpClient client, IConfiguration cfg, ILogger<VercelTiendaDominioVerifier> log)
    : ITiendaDominioVerifier
{
    public async Task<bool> VerificarAsync(string dominio, string desafio, CancellationToken ct)
    {
        var token = cfg["TiendaPublicacion:VercelToken"];
        var proyecto = cfg["TiendaPublicacion:VercelProjectId"];
        var equipo = cfg["TiendaPublicacion:VercelTeamId"];
        var rama = cfg["TiendaPublicacion:VercelGitBranch"];
        var ingreso = cfg["TiendaPublicacion:VercelTlsIngress"];
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(proyecto) ||
            string.IsNullOrWhiteSpace(equipo) || string.IsNullOrWhiteSpace(rama) || string.IsNullOrWhiteSpace(ingreso) ||
            !(ingreso == "cname.vercel-dns.com" || ingreso.EndsWith(".vercel-dns.com", StringComparison.Ordinal)))
            return false;

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(TimeSpan.FromSeconds(12));
        var cancel = budget.Token;
        try
        {
            var txt = "_solqaryn-verificacion." + dominio;
            using var dns = await ConsultarAsync(
                "https://cloudflare-dns.com/dns-query?type=TXT&name=" + Uri.EscapeDataString(txt), null, cancel);
            if (dns is null || !CoincideTxt(dns.RootElement, txt, desafio)) return false;

            var d = Uri.EscapeDataString(dominio);
            var p = Uri.EscapeDataString(proyecto);
            var t = Uri.EscapeDataString(equipo);
            using var asociado = await ConsultarAsync($"https://api.vercel.com/v9/projects/{p}/domains/{d}?teamId={t}", token, cancel);
            if (asociado is null || !Verdadero(asociado.RootElement, "verified") ||
                !Igual(asociado.RootElement, "name", dominio) ||
                !Igual(asociado.RootElement, "projectId", proyecto) ||
                !Igual(asociado.RootElement, "gitBranch", rama) ||
                (asociado.RootElement.TryGetProperty("redirect", out var destino) && destino.ValueKind != JsonValueKind.Null))
                return false;

            using var config = await ConsultarAsync(
                $"https://api.vercel.com/v6/domains/{d}/config?projectIdOrName={p}&teamId={t}", token, cancel);
            if (config is null || !config.RootElement.TryGetProperty("misconfigured", out var misconfigured) ||
                misconfigured.ValueKind != JsonValueKind.False ||
                !(Igual(config.RootElement, "configuredBy", "A") || Igual(config.RootElement, "configuredBy", "CNAME")))
                return false;

            // El destino TCP es exclusivamente el borde configurado de Vercel.
            // SNI y validación del nombre usan el dominio reclamado. No se deshabilita ninguna verificación TLS.
            using var socket = new TcpClient();
            await socket.ConnectAsync(ingreso, 443, cancel);
            using var ssl = new SslStream(socket.GetStream());
            await ssl.AuthenticateAsClientAsync(new SslClientAuthenticationOptions { TargetHost = dominio }, cancel);
            return ssl.IsAuthenticated && ssl.IsEncrypted && ssl.RemoteCertificate is not null;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
            ex is HttpRequestException or JsonException or InvalidOperationException or IOException
                or SocketException or System.Security.Authentication.AuthenticationException or OperationCanceledException)
        {
            log.LogWarning("El proveedor no pudo acreditar el dominio de una tienda ({Tipo}).", ex.GetType().Name);
            return false;
        }
    }

    private async Task<JsonDocument?> ConsultarAsync(string url, string? token, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(token is null ? "application/dns-json" : "application/json"));
        if (token is not null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode) return null;
        return await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
    }

    private static bool CoincideTxt(JsonElement e, string nombre, string valor) =>
        e.TryGetProperty("Status", out var status) && status.TryGetInt32(out var dnsStatus) && dnsStatus == 0 &&
        e.TryGetProperty("Answer", out var answer) && answer.ValueKind == JsonValueKind.Array &&
        answer.EnumerateArray().Any(x => x.TryGetProperty("type", out var type) && type.TryGetInt32(out var n) && n == 16 &&
            (Igual(x, "name", nombre + ".") || Igual(x, "name", nombre)) &&
            (Igual(x, "data", valor) || Igual(x, "data", "\"" + valor + "\"")));

    private static bool Verdadero(JsonElement e, string key) =>
        e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.True;
    private static bool Igual(JsonElement e, string key, string expected) =>
        e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String &&
        string.Equals(v.GetString(), expected, StringComparison.Ordinal);
}
