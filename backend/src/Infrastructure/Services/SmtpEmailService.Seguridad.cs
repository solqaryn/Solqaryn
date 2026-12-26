// AUTH04: single-attempt security transport. Test seam internal; default uses MailKit TLS/OAuth2.
// Hacer partial la clase original; reutilizar sus helpers de TLS/OAuth2.
// Propuesta: SmtpSeguridad es configuración de infraestructura (secreto externo),
// la autoridad, consentimiento, política y canal habilitado son datos normalizados.
using MailKit;
using MailKitSmtpClient = MailKit.Net.Smtp.SmtpClient;
using MimeKit;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;
using System.Text.RegularExpressions;

namespace Solqaryn.Infrastructure.Services;

internal interface ISesionSmtpSeguridad : IDisposable
{
    bool Segura {get;}
    bool Autenticada {get;}
    Task ConectarAsync(CancellationToken ct);
    Task EnviarAsync(MimeMessage mensaje,CancellationToken ct);
    Task DesconectarAsync(CancellationToken ct);
}

public sealed partial class SmtpEmailService
{
    private sealed class SesionMailKitSeguridad(ConfiguracionSmtp config):ISesionSmtpSeguridad
    {
        private readonly MailKitSmtpClient cliente=CrearCliente(config);
        public bool Segura=>cliente.IsSecure;
        public bool Autenticada=>cliente.IsAuthenticated;
        public Task ConectarAsync(CancellationToken ct)=>ConectarYAutenticarAsync(cliente,config,ct);
        public async Task EnviarAsync(MimeMessage m,CancellationToken ct)=>_ = await cliente.SendAsync(m,ct);
        public Task DesconectarAsync(CancellationToken ct)=>cliente.DisconnectAsync(true,ct);
        public void Dispose()=>cliente.Dispose();
    }

    // Sólo llamar desde el trabajador QA acreditado, nunca HTTP público ni
    // mediante el servicio comercial con reintentos automáticos.
    internal async Task<TransicionCorreoSeguridad> EnviarSeguridadUnaVezAsync(
        string destino, string textoSeguro, string idEstable,
        Func<CancellationToken, Task<bool>> revalidar,
        DateTime hastaUtc, CancellationToken ct,Func<ISesionSmtpSeguridad>? sesionPrueba=null)
    {
        var fase = FaseEnvioSeguridad.NoIniciado;
        var reloj = DateTime.UtcNow;
        // SMTP ordinario no demuestra idempotencia aunque el Message-ID sea estable.
        TransicionCorreoSeguridad Resultado(bool transitorio) =>
            EvaluadorEnvioCorreoSeguridad.Clasificar(fase, transitorio, false);
        if (hastaUtc.Kind != DateTimeKind.Utc ||
            hastaUtc <= reloj || hastaUtc - reloj > TimeSpan.FromMinutes(2) ||
            !Regex.IsMatch(idEstable ?? "", @"\A[a-f0-9]{64}\z", RegexOptions.CultureInvariant) ||
            string.IsNullOrWhiteSpace(textoSeguro) || textoSeguro.Length > 2048 ||
            destino is null || destino.Length > 254 || destino.Any(char.IsControl) ||
            !MailboxAddress.TryParse(destino, out var direccion) ||
            !string.Equals(direccion.Address, destino, StringComparison.Ordinal) ||
            !string.IsNullOrEmpty(direccion.Name))
            return Resultado(false);

        // No fallback a Smtp:* comercial, ni remitente de usuario/empresa.
        var c = new ConfiguracionSmtp(
            Host: _configuration["SmtpSeguridad:Host"]?.Trim() ?? "",
            Puerto: _configuration.GetValue<int?>("SmtpSeguridad:Port") ?? 587,
            Usuario: _configuration["SmtpSeguridad:UsuarioSmtp"]?.Trim() ?? "",
            OAuth2ClientId: _configuration["SmtpSeguridad:OAuth2ClientId"]?.Trim() ?? "",
            OAuth2RefreshToken: _configuration["SmtpSeguridad:OAuth2RefreshToken"]?.Trim() ?? "",
            UsarSsl: true, RequiereAutenticacion: true,
            CorreoRemitente: _configuration["SmtpSeguridad:CorreoRemitente"]?.Trim() ?? "",
            NombreRemitente: "SOLQARYN Seguridad", CorreoRespuesta: null,
            TimeoutSegundos: 30, MaximoIntentos: 1, RetryBaseDelayMilliseconds: 500);
        var validacion = ValidarConfiguracion(c);
        if (validacion.Error is not null || validacion.Remitente is null || c.Puerto is not (465 or 587) ||
            !EsOutlook(c.Host)||string.Equals(validacion.Remitente.Address,_configuration["Smtp:CorreoRemitente"]??_configuration["Smtp:UsuarioSmtp"],StringComparison.OrdinalIgnoreCase))
            return Resultado(false);

        try
        {
            using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromSeconds(Math.Min(30, (hastaUtc - reloj).TotalSeconds)));
            using var mensaje = new MimeMessage
            {
                Subject = "Recuperación de acceso",
                // Opaque, keyed identifier not a challenge, owner or token.
                MessageId = idEstable + "@seguridad.solqaryn.invalid",
                Body = new TextPart("plain") { Text = textoSeguro }
            };
            mensaje.From.Add(new MailboxAddress(c.NombreRemitente, validacion.Remitente.Address));
            mensaje.To.Add(direccion);
            mensaje.Headers.Add("X-Auto-Response-Suppress", "All");
            // No HTML, attachment, Reply-To, tracking pixel, recipient in logs.
            using var cliente = sesionPrueba?.Invoke()??new SesionMailKitSeguridad(c);
            fase = FaseEnvioSeguridad.Conectando;
            await cliente.ConectarAsync(limite.Token);
            if (!cliente.Segura || !cliente.Autenticada) return Resultado(false);
            fase = FaseEnvioSeguridad.Preparado;
            // Revalidación inmediata sin una transacción abierta durante SMTP.
            if (!await revalidar(limite.Token) || DateTime.UtcNow >= hastaUtc)
                return Resultado(false);
            limite.Token.ThrowIfCancellationRequested();
            fase = FaseEnvioSeguridad.Transmitiendo;
            await cliente.EnviarAsync(mensaje, limite.Token);
            fase = FaseEnvioSeguridad.Aceptado;
            // Aceptación SMTP definitiva aunque QUIT falle. No probar recepción aquí.
            try { await cliente.DesconectarAsync(limite.Token); }
            catch { /* No exponer excepción ni reenviar. */ }
            return Resultado(false);
        }
        catch (Exception ex)
        {
            // No pasar ex o provider response a logs/outbox. Un fallo en SendAsync
            // se considera incierto conservadoramente, incluso si parece transitorio.
            return Resultado(EsErrorTransitorio(ex) || ex is OperationCanceledException);
        }
    }
}
