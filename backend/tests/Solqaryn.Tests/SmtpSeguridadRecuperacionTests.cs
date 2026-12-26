using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using MimeKit;
using Solqaryn.Application.Security;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;
public sealed class SmtpSeguridadRecuperacionTests
{
    private sealed class Sesion : ISesionSmtpSeguridad
    {
        public bool Segura {get;set;}=true;
        public bool Autenticada {get;set;}=true;
        public int Conexiones,Envios,Cierres;
        public Exception? ConexionError,DataError,QuitError;
        public string? Remitente,Destino,Id,Texto,Tipo;
        public Task ConectarAsync(CancellationToken ct){Conexiones++;return ConexionError is null?Task.CompletedTask:Task.FromException(ConexionError);}
        public Task EnviarAsync(MimeMessage m,CancellationToken ct)
        {
            Envios++;Remitente=m.From.Mailboxes.Single().Address;Destino=m.To.Mailboxes.Single().Address;
            Id=m.MessageId;Texto=m.TextBody;Tipo=m.Body!.ContentType.MimeType;
            Assert.False(m.Attachments.Any());Assert.Empty(m.ReplyTo);Assert.Null(m.HtmlBody);
            return DataError is null?Task.CompletedTask:Task.FromException(DataError);
        }
        public Task DesconectarAsync(CancellationToken ct){Cierres++;return QuitError is null?Task.CompletedTask:Task.FromException(QuitError);}
        public void Dispose(){}
    }
    private static SmtpEmailService Crear(bool seguridad=true,bool igual=false)
    {
        var valores=new Dictionary<string,string?>{{"Smtp:CorreoRemitente","facturas@example.invalid"}};
        if(seguridad)
        {
            valores["SmtpSeguridad:Host"]="smtp-mail.outlook.com";valores["SmtpSeguridad:Port"]="587";
            valores["SmtpSeguridad:UsuarioSmtp"]="seguridad@example.invalid";
            valores["SmtpSeguridad:OAuth2ClientId"]="fixture-client";valores["SmtpSeguridad:OAuth2RefreshToken"]="fixture-refresh";
            valores["SmtpSeguridad:CorreoRemitente"]=igual?"facturas@example.invalid":"seguridad@example.invalid";
        }
        return new(new ConfigurationBuilder().AddInMemoryCollection(valores).Build(),NullLogger<SmtpEmailService>.Instance);
    }
    private static Task<TransicionCorreoSeguridad> Enviar(SmtpEmailService servicio,Sesion s,bool vigente=true)=>
        servicio.EnviarSeguridadUnaVezAsync("destino@example.invalid",
            "Enlace de prueba: https://empresa.example.invalid/cuenta#recuperar=fixture",new string('a',64),
            _=>Task.FromResult(vigente),DateTime.UtcNow.AddMinutes(1),CancellationToken.None,()=>s);
    [Fact]
    public async Task Aceptado_QUIT_falla_no_reenvia_y_mime_minimo_sin_tracking()
    {
        var s=new Sesion{QuitError=new IOException("fixture")};var r=await Enviar(Crear(),s);
        Assert.True(r.AceptadoPorServidor);Assert.False(r.PuedeReintentar);
        Assert.Equal(1,s.Envios);Assert.Equal(1,s.Cierres);
        Assert.Equal("seguridad@example.invalid",s.Remitente);Assert.Equal("destino@example.invalid",s.Destino);
        Assert.Equal(new string('a',64)+"@seguridad.solqaryn.invalid",s.Id);Assert.Equal("text/plain",s.Tipo);
        Assert.Contains("#recuperar=fixture",s.Texto!);Assert.DoesNotContain("?",s.Texto!);
    }
    [Fact]
    public async Task Data_ack_incierto_no_reenvia()
    {
        var s=new Sesion{DataError=new IOException("fixture")};var r=await Enviar(Crear(),s);
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);
        Assert.Equal(1,s.Envios);Assert.Equal(0,s.Cierres);
    }
    [Fact]
    public async Task Conexion_temporal_cierta_permite_reintento_del_lease_sin_enviar()
    {
        var s=new Sesion{ConexionError=new TimeoutException()};var r=await Enviar(Crear(),s);
        Assert.Equal(ResultadoEnvioSeguridad.FalloCiertoReintentable,r.Resultado);
        Assert.True(r.PuedeReintentar);Assert.Equal(0,s.Envios);
    }
    [Theory,InlineData(false,true,true),InlineData(true,false,true),InlineData(true,true,false)]
    public async Task Rechaza_tls_auth_o_revocacion(bool tls,bool auth,bool vigente)
    {
        var s=new Sesion{Segura=tls,Autenticada=auth};var r=await Enviar(Crear(),s,vigente);
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,s.Envios);
    }
    [Theory,InlineData(false,false),InlineData(true,true)]
    public async Task No_reutiliza_remitente_comercial(bool dedicado,bool igual)
    {
        var s=new Sesion();var r=await Enviar(Crear(dedicado,igual),s);
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,s.Conexiones);
    }
}
