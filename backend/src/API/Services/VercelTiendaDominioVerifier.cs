using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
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
        if (cfg.GetValue<bool>("TiendaPublicacion:QaEdgeProofEnabled"))
            return await VerificarQaEdgeAsync(dominio, desafio, ct);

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

    // CA pública + DNS exacto + prueba criptográfica del único proyecto público QA.
    // El modo es explícito y falla cerrado: nunca cae al token anterior.
    public const string QaPublicProject = "prj_z69NAWydOeWL05OAss4KqBfo9r7i";
    private static readonly string[] QaIngressIpv4 = ["216.198.79.1", "64.29.17.1"];
    private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);
    private static readonly Regex PublicHost = new("^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);

    private async Task<bool> VerificarQaEdgeAsync(string dominio, string desafio, CancellationToken ct)
    {
        var key = cfg["TiendaPublicacion:QaEdgeProofKey"];
        var hosts = (cfg["TiendaPublicacion:QaEdgeProofHosts"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (key is null || key.Length != 64 || !Hex64.IsMatch(key) || dominio.Length > 253 || !PublicHost.IsMatch(dominio) ||
            !hosts.Contains(dominio, StringComparer.Ordinal) || string.IsNullOrEmpty(desafio))
            return false;

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(TimeSpan.FromSeconds(18));
        var cancel = budget.Token;
        try
        {
            var txt = "_solqaryn-verificacion." + dominio;
            using var dns = await ConsultarAsync("https://cloudflare-dns.com/dns-query?type=TXT&name=" + Uri.EscapeDataString(txt), null, cancel);
            if (dns is null || !CoincideTxt(dns.RootElement, txt, desafio)) return false;
            var nombre = Uri.EscapeDataString(dominio);
            using var a = await ConsultarAsync("https://cloudflare-dns.com/dns-query?type=A&name=" + nombre, null, cancel);
            using var aaaa = await ConsultarAsync("https://cloudflare-dns.com/dns-query?type=AAAA&name=" + nombre, null, cancel);
            if (a is null || aaaa is null || !CoincideIngresoQa(a.RootElement, aaaa.RootElement, dominio)) return false;
            // Conectar exclusivamente a las IP de ingreso aprobadas; jamás resolver
            // ni abrir sockets contra direcciones arbitrarias entregadas por un tenant.
            var resultados = await Task.WhenAll(QaIngressIpv4.Select(ip => ProbarIngresoQaAsync(ip, dominio, key, cancel)));
            return resultados.All(x => x);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
            ex is HttpRequestException or JsonException or InvalidOperationException or IOException
                or SocketException or System.Security.Authentication.AuthenticationException or OperationCanceledException)
        {
            log.LogWarning("No se pudo acreditar el ingreso público QA ({Tipo}).", ex.GetType().Name);
            return false;
        }
    }

    public static bool CoincideIngresoQa(JsonElement a, JsonElement aaaa, string dominio)
    {
        static bool EstadoOk(JsonElement e) => e.TryGetProperty("Status", out var v) && v.TryGetInt32(out var n) && n == 0;
        if (!EstadoOk(a) || !EstadoOk(aaaa) || !a.TryGetProperty("Answer", out var answer) || answer.ValueKind != JsonValueKind.Array)
            return false;
        var valores = new HashSet<string>(StringComparer.Ordinal);
        foreach (var fila in answer.EnumerateArray())
        {
            if (!fila.TryGetProperty("type", out var tipo) || !tipo.TryGetInt32(out var n) || n != 1 ||
                !(Igual(fila, "name", dominio) || Igual(fila, "name", dominio + ".")) ||
                !fila.TryGetProperty("data", out var dato) || dato.ValueKind != JsonValueKind.String)
                return false;
            valores.Add(dato.GetString()!);
        }
        if (!valores.SetEquals(QaIngressIpv4)) return false;
        return !aaaa.TryGetProperty("Answer", out var v6) ||
            (v6.ValueKind == JsonValueKind.Array && v6.GetArrayLength() == 0);
    }

    public static bool CoincideFirmaQa(string key, string dominio, string nonce, string firma)
    {
        if (key.Length != 64 || nonce.Length != 64 || firma.Length != 64 || !Hex64.IsMatch(key) || !Hex64.IsMatch(nonce) || !Hex64.IsMatch(firma)) return false;
        var mensaje = Encoding.UTF8.GetBytes("SOLQARYN-QA-DOMAIN-V1\n" + QaPublicProject + "\n" + dominio + "\n" + nonce);
        var esperada = HMACSHA256.HashData(Convert.FromHexString(key), mensaje);
        return CryptographicOperations.FixedTimeEquals(esperada, Convert.FromHexString(firma));
    }

    private static async Task<bool> ProbarIngresoQaAsync(string ip, string dominio, string key, CancellationToken ct)
    {
        var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        using var handler = new SocketsHttpHandler
        {
            UseProxy = false, AllowAutoRedirect = false, ConnectTimeout = TimeSpan.FromSeconds(5),
            MaxResponseHeadersLength = 16,
            ConnectCallback = async (_, cancel) =>
            {
                var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
                try
                {
                    await socket.ConnectAsync(IPAddress.Parse(ip), 443, cancel);
                    return new NetworkStream(socket, ownsSocket: true);
                }
                catch { socket.Dispose(); throw; }
            }
        };
        using var http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(9), MaxResponseContentBufferSize = 256 };
        var url = new UriBuilder("https", dominio) { Path = "/.well-known/solqaryn-verificacion", Query = "nonce=" + nonce }.Uri;
        using var response = await http.GetAsync(url, ct);
        if (response.StatusCode != HttpStatusCode.OK) return false;
        var firma = await response.Content.ReadAsStringAsync(ct);
        return CoincideFirmaQa(key, dominio, nonce, firma);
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
