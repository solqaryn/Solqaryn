// AUTH-04: delegated Microsoft Graph send-only transport; no mailbox reads.
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;
using MimeKit;
using Solqaryn.Application.Security;

namespace Solqaryn.Infrastructure.Services;

internal sealed class GraphCorreoRecuperacion(IConfiguration cfg, HttpClient http, TimeProvider reloj)
    : ITransporteCorreoRecuperacion
{
    private static readonly Uri Token = new("https://login.microsoftonline.com/consumers/oauth2/v2.0/token");
    private static readonly Uri Envio = new("https://graph.microsoft.com/v1.0/me/sendMail");
    private const string Solicitud = "https://graph.microsoft.com/Mail.Send offline_access";
    private static readonly HashSet<string> PermisosEnvio = new(StringComparer.OrdinalIgnoreCase)
    { "Mail.Send", "SMTP.Send", "https://graph.microsoft.com/Mail.Send", "https://outlook.office.com/SMTP.Send",
      "https://graph.microsoft.com/SMTP.Send" };

    internal static HttpClient CrearCliente() => new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false
    })
    {
        Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 65536
    };

    private static bool DireccionValida(string? s) =>
        s is {Length: >= 3 and <= 254} && !s.Any(char.IsControl) &&
        MailboxAddress.TryParse(s, out var m) &&
        string.Equals(m.Address, s, StringComparison.Ordinal) && string.IsNullOrEmpty(m.Name);

    private static bool AlcanceValido(string? scope)
    {
        var lista = (scope ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return lista.Length > 0 && lista.All(PermisosEnvio.Contains) &&
            lista.Any(s => s.Equals("Mail.Send", StringComparison.OrdinalIgnoreCase) ||
                s.Equals("https://graph.microsoft.com/Mail.Send", StringComparison.OrdinalIgnoreCase));
    }

    public async Task<TransicionCorreoSeguridad> EntregarAsync(string destino, string texto, string messageId,
        Func<CancellationToken, Task<bool>> revalidar, DateTime leaseHastaUtc, CancellationToken ct)
    {
        var fase = FaseEnvioSeguridad.NoIniciado;
        TransicionCorreoSeguridad Resultado(bool transitorio) =>
            EvaluadorEnvioCorreoSeguridad.Clasificar(fase, transitorio, false);
        var ahora = reloj.GetUtcNow().UtcDateTime;
        var usuario = cfg["GraphSeguridad:Usuario"]?.Trim();
        var cliente = cfg["GraphSeguridad:OAuth2ClientId"]?.Trim();
        var refresh = cfg["GraphSeguridad:OAuth2RefreshToken"];
        if (leaseHastaUtc.Kind != DateTimeKind.Utc || leaseHastaUtc <= ahora ||
            leaseHastaUtc - ahora > TimeSpan.FromMinutes(2) ||
            !Regex.IsMatch(messageId ?? "", @"\A[a-f0-9]{64}\z", RegexOptions.CultureInvariant) ||
            string.IsNullOrWhiteSpace(texto) || texto.Length > 2048 ||
            !DireccionValida(destino) || !DireccionValida(usuario) ||
            (CanalCorreoEnsayoQa.Configurado(cfg)&&!string.Equals(destino,usuario,StringComparison.OrdinalIgnoreCase)) ||
            !Guid.TryParseExact(cliente, "D", out _) || string.IsNullOrWhiteSpace(refresh) ||
            refresh.Length > 16384 || refresh.Any(char.IsControl) ||
            string.Equals(usuario, cfg["Smtp:CorreoRemitente"] ?? cfg["Smtp:UsuarioSmtp"], StringComparison.OrdinalIgnoreCase))
            return Resultado(false);

        try
        {
            using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromSeconds(Math.Min(30, (leaseHastaUtc - ahora).TotalSeconds)));
            fase = FaseEnvioSeguridad.Autenticando;
            using var intercambio = new HttpRequestMessage(HttpMethod.Post, Token)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["client_id"] = cliente!, ["grant_type"] = "refresh_token",
                    ["refresh_token"] = refresh, ["scope"] = Solicitud
                })
            };
            using var credencial = await http.SendAsync(intercambio, limite.Token);
            if (credencial.StatusCode != HttpStatusCode.OK)
                return Resultado((int)credencial.StatusCode is 408 or 429 or >= 500);
            using var respuesta = JsonDocument.Parse(await credencial.Content.ReadAsStreamAsync(limite.Token));
            var raiz = respuesta.RootElement;
            if (!raiz.TryGetProperty("scope", out var scope) || !AlcanceValido(scope.GetString()) ||
                !raiz.TryGetProperty("token_type", out var tipo) || !string.Equals(tipo.GetString(), "Bearer", StringComparison.OrdinalIgnoreCase) ||
                !raiz.TryGetProperty("access_token", out var acceso) || acceso.GetString() is not {Length: > 0} token ||
                token.Length > 16384 || token.Any(char.IsControl))
                return Resultado(false);
            fase = FaseEnvioSeguridad.Preparado;
            using var mensaje = new HttpRequestMessage(HttpMethod.Post, Envio)
            {
                Content = JsonContent.Create(new
                {
                    message = new
                    {
                        subject = "Recuperación de acceso",
                        body = new {contentType = "Text", content = texto},
                        from = new {emailAddress = new {address = usuario, name = "SOLQARYN Seguridad"}},
                        toRecipients = new[] {new {emailAddress = new {address = destino}}},
                        internetMessageHeaders = new[] {new {name = "x-solqaryn-dispatch-id", value = messageId}}
                    },
                    saveToSentItems = false
                })
            };
            mensaje.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            // Opaque diagnostic correlation only, not evidence of provider idempotency.
            mensaje.Headers.Add("client-request-id", Guid.NewGuid().ToString("D"));
            if (!await revalidar(limite.Token) || reloj.GetUtcNow().UtcDateTime >= leaseHastaUtc)
                return Resultado(false);
            limite.Token.ThrowIfCancellationRequested();
            fase = FaseEnvioSeguridad.Transmitiendo;
            using var envio = await http.SendAsync(mensaje, limite.Token);
            if (envio.StatusCode == HttpStatusCode.Accepted)
                return new(ResultadoEnvioSeguridad.AceptacionGraph, false, false, true);
            // Explicit rejection has no successful acceptance. Conservatively never
            // automatically repeat ANY Graph POST, including throttling/5xx.
            if ((int)envio.StatusCode is 400 or 401 or 403 or 404 or 413 or 422 or 429)
                return new(ResultadoEnvioSeguridad.RechazoDefinitivo, true, false, false);
            return Resultado(false);
        }
        catch (Exception ex)
        {
            // No provider body, address, proof, token or exception reaches logs.
            // After the POST begins there is no safe automatic retry.
            return Resultado(ex is HttpRequestException or IOException or OperationCanceledException);
        }
    }
}
