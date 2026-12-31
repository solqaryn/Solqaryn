using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class GraphCorreoRecuperacionTests
{
    private const string Remitente = "seguridad@example.invalid";
    private const string Destino = "persona@example.invalid";
    private const string Id = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private sealed class Proveedor : HttpMessageHandler
    {
        public string Scope = "Mail.Send SMTP.Send";
        public HttpStatusCode TokenStatus = HttpStatusCode.OK, EnvioStatus = HttpStatusCode.Accepted;
        public bool ExcepcionEnvio;
        public int Tokens, Envios;
        public string? Formulario, Cuerpo, Autorizacion;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
        {
            Assert.Equal(HttpMethod.Post, req.Method);
            if (req.RequestUri!.AbsoluteUri == "https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
            {
                Tokens++;
                Formulario = await req.Content!.ReadAsStringAsync(ct);
                Assert.Null(req.Headers.Authorization);
                return new(TokenStatus)
                {
                    Content = new StringContent(JsonSerializer.Serialize(new
                    { scope = Scope, token_type = "Bearer", access_token = "fixture-access" }), Encoding.UTF8, "application/json")
                };
            }
            Assert.Equal("https://graph.microsoft.com/v1.0/me/sendMail", req.RequestUri.AbsoluteUri);
            Envios++;
            Autorizacion = req.Headers.Authorization?.ToString();
            Cuerpo = await req.Content!.ReadAsStringAsync(ct);
            if (ExcepcionEnvio) throw new HttpRequestException("fixture");
            return new(EnvioStatus);
        }
    }
    private static GraphCorreoRecuperacion Crear(HttpClient http, bool dedicado = true, bool igual = false, bool ensayo = false)
    {
        var cfg = new Dictionary<string, string?> { ["Smtp:CorreoRemitente"] = "facturas@example.invalid" };
        if (dedicado)
        {
            cfg["GraphSeguridad:Usuario"] = igual ? cfg["Smtp:CorreoRemitente"] : Remitente;
            cfg["GraphSeguridad:OAuth2ClientId"] = "11111111-1111-1111-1111-111111111111";
            cfg["GraphSeguridad:OAuth2RefreshToken"] = "fixture-refresh";
        }
        if(ensayo)cfg["EnsayoCorreoQa:Activo"]="true";
        return new(new ConfigurationBuilder().AddInMemoryCollection(cfg).Build(), http, TimeProvider.System);
    }
    private static Task<TransicionCorreoSeguridad> Enviar(GraphCorreoRecuperacion t, bool vigente = true) =>
        t.EntregarAsync(Destino, "Enlace de prueba: https://empresa.example.invalid/cuenta#recuperar=fixture",
            Id, _ => Task.FromResult(vigente), DateTime.UtcNow.AddMinutes(1), CancellationToken.None);

    [Fact]
    public async Task EnviaSoloUnaVezConPermisoDeEnvioYContenidoMinimo()
    {
        var p = new Proveedor(); using var http = new HttpClient(p); var r = await Enviar(Crear(http));
        Assert.Equal(ResultadoEnvioSeguridad.AceptacionGraph, r.Resultado);
        Assert.True(r.AceptadoPorServidor); Assert.False(r.PuedeReintentar);
        Assert.Equal(1, p.Tokens); Assert.Equal(1, p.Envios);
        Assert.Contains("grant_type=refresh_token", p.Formulario!);
        Assert.Contains("Mail.Send", p.Formulario!); Assert.DoesNotContain("Mail.Read", p.Formulario!);
        Assert.Equal("Bearer fixture-access", p.Autorizacion);
        using var j = JsonDocument.Parse(p.Cuerpo!); var m = j.RootElement.GetProperty("message");
        Assert.Equal(Remitente, m.GetProperty("from").GetProperty("emailAddress").GetProperty("address").GetString());
        Assert.Equal(Destino, m.GetProperty("toRecipients")[0].GetProperty("emailAddress").GetProperty("address").GetString());
        Assert.Equal("Text", m.GetProperty("body").GetProperty("contentType").GetString());
        Assert.Contains("#recuperar=fixture", m.GetProperty("body").GetProperty("content").GetString()!);
        Assert.Equal(Id, m.GetProperty("internetMessageHeaders")[0].GetProperty("value").GetString());
        Assert.False(j.RootElement.GetProperty("saveToSentItems").GetBoolean());
        Assert.False(m.TryGetProperty("attachments", out _)); Assert.False(m.TryGetProperty("replyTo", out _));
    }
    [Theory, InlineData("https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/SMTP.Send"),
     InlineData("https://graph.microsoft.com/Mail.Send https://outlook.office.com/SMTP.Send")]
    public async Task AlcanceDelegadoDeEnvioUriExactaPermiteSoloUnPost(string scope)
    {
        var p = new Proveedor {Scope = scope}; using var http = new HttpClient(p);
        var r = await Crear(http, ensayo:true).EntregarAsync(Remitente,"fixture",Id,_=>Task.FromResult(true),DateTime.UtcNow.AddMinutes(1),CancellationToken.None);
        Assert.Equal(ResultadoEnvioSeguridad.AceptacionGraph,r.Resultado);
        Assert.True(r.AceptadoPorServidor); Assert.False(r.PuedeReintentar);
        Assert.Equal(1,p.Tokens); Assert.Equal(1,p.Envios);
        Assert.DoesNotContain("Mail.Read",p.Formulario!);
    }
    [Theory, InlineData("Mail.Send Mail.Read"), InlineData("Mail.Send Mail.ReadWrite"),
     InlineData("Mail.Send User.Read"), InlineData("SMTP.Send"), InlineData("Mail.Send https://example.invalid/SMTP.Send"),
     InlineData("https://graph.microsoft.com/SMTP.Send"),
     InlineData("https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/SMTP.Send https://graph.microsoft.com/Mail.Read"),
     InlineData("https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/SMTP.Send https://graph.microsoft.com/Mail.ReadWrite"),
     InlineData("https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/SMTP.Send https://graph.microsoft.com/User.Read"),
     InlineData("Mail.Send https://graph.microsoft.com.ejemplo.invalid/SMTP.Send")]
    public async Task RechazaPermisosNoAutorizadosSinTransmitir(string scope)
    {
        var p = new Proveedor {Scope = scope}; using var http = new HttpClient(p); var r = await Enviar(Crear(http));
        Assert.False(r.AceptadoPorServidor); Assert.False(r.PuedeReintentar); Assert.Equal(0, p.Envios);
    }
    [Fact]
    public async Task RevocacionDespuesDelTokenCancelaAntesDeGraph()
    {
        var p = new Proveedor(); using var http = new HttpClient(p); var r = await Enviar(Crear(http), false);
        Assert.False(r.AceptadoPorServidor); Assert.Equal(1, p.Tokens); Assert.Equal(0, p.Envios);
    }
    [Theory, InlineData(false,false), InlineData(true,true)]
    public async Task SinConfiguracionDedicadaNoConecta(bool dedicado, bool igual)
    {
        var p = new Proveedor(); using var http = new HttpClient(p);
        Assert.False((await Enviar(Crear(http,dedicado,igual))).AceptadoPorServidor);
        Assert.Equal(0,p.Tokens); Assert.Equal(0,p.Envios);
    }
    [Theory, InlineData(HttpStatusCode.BadRequest), InlineData(HttpStatusCode.Unauthorized),
     InlineData(HttpStatusCode.Forbidden), InlineData(HttpStatusCode.TooManyRequests), InlineData(HttpStatusCode.InternalServerError)]
    public async Task GraphNoReintentaDespuesDeIniciarPost(HttpStatusCode estado)
    {
        var p=new Proveedor{EnvioStatus=estado}; using var http=new HttpClient(p);var r=await Enviar(Crear(http));
        Assert.False(r.PuedeReintentar); Assert.False(r.AceptadoPorServidor); Assert.Equal(1,p.Envios);
        Assert.Equal(estado==HttpStatusCode.InternalServerError?ResultadoEnvioSeguridad.EntregaIncierta:ResultadoEnvioSeguridad.RechazoDefinitivo,r.Resultado);
    }
    [Fact]
    public async Task InterrupcionRespuestaNoDuplica()
    {
        var p=new Proveedor{ExcepcionEnvio=true};using var http=new HttpClient(p);var r=await Enviar(Crear(http));
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Envios);
    }
    [Fact]
    public async Task EnsayoSoloPermiteBuzonDedicado()
    {
        var p=new Proveedor(); using var http=new HttpClient(p); var t=Crear(http,ensayo:true);
        Assert.False((await Enviar(t)).AceptadoPorServidor);
        Assert.Equal(0,p.Tokens); Assert.Equal(0,p.Envios);
        var r=await t.EntregarAsync(Remitente,"fixture",Id,_=>Task.FromResult(true),DateTime.UtcNow.AddMinutes(1),CancellationToken.None);
        Assert.True(r.AceptadoPorServidor);Assert.Equal(1,p.Tokens);Assert.Equal(1,p.Envios);
    }
    [Fact]
    public async Task TokenTemporalReintentaSoloAntesDeTransmitir()
    {
        var p=new Proveedor{TokenStatus=HttpStatusCode.ServiceUnavailable};using var http=new HttpClient(p);var r=await Enviar(Crear(http));
        Assert.True(r.PuedeReintentar);Assert.True(r.FalloCierto);Assert.Equal(0,p.Envios);
    }
}
