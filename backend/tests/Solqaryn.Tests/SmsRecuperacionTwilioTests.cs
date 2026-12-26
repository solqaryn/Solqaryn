using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;
public sealed class SmsRecuperacionTwilioTests
{
    const string Destino="+12025550101";
    const string Cuenta="ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",Servicio="VAbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",Llave="SKcccccccccccccccccccccccccccccccc";
    const string Id="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private sealed class Proveedor:HttpMessageHandler
    {
        public int Llamadas;
        public string? Url,Auth,Cuerpo;
        public HttpStatusCode Estado=HttpStatusCode.Created;
        public bool Caida;
        public string To=Destino,Channel="sms",Status="pending",Account=Cuenta,Service=Servicio,CanalIntento="SMS";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken ct)
        {
            Llamadas++;Assert.Equal(HttpMethod.Post,req.Method);
            Url=req.RequestUri!.AbsoluteUri;Auth=req.Headers.Authorization?.ToString();
            Cuerpo=await req.Content!.ReadAsStringAsync(ct);
            if(Caida)throw new HttpRequestException("fixture");
            return new(Estado){Content=new StringContent(JsonSerializer.Serialize(new
            {account_sid=Account,service_sid=Service,to=To,channel=Channel,status=Status,sid="VEdddddddddddddddddddddddddddddddd",
                send_code_attempts=new[]{new{channel=CanalIntento,attempt_sid="VLeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"}}}),Encoding.UTF8,"application/json")};
        }
    }
    private static IConfigurationRoot Config(bool global=false)
    {
        var ruta=global?"RecuperacionSms:Plataforma:":"RecuperacionSms:Empresas:42:";
        var d=new Dictionary<string,string?>{
            ["RecuperacionSms:Modo"]="SandboxQa",["RecuperacionSms:TrabajadorHabilitado"]="true",["RecuperacionSms:CanalHabilitado"]="true",
            [ruta+"Habilitado"]="true",[ruta+"SandboxAcreditado"]="true",[ruta+"CostoCeroAcreditado"]="true",
            [ruta+"CodigoPropioAcreditado"]="true",[ruta+"SmsExclusivoAcreditado"]="true",[ruta+"Proveedor"]="TwilioVerify",
            [ruta+"AccountSid"]=Cuenta,[ruta+"ServiceSid"]=Servicio,[ruta+"ApiKeySid"]=Llave,[ruta+"ApiKeySecret"]="fixture-token-000000",
            [ruta+"VigenciaSegundos"]="120",[ruta+"Idioma"]="es",[ruta+"DestinosQa:0"]=Destino};
        return new ConfigurationBuilder().AddInMemoryCollection(d).Build();
    }
    private static Task<TransicionCorreoSeguridad> Enviar(SmsRecuperacionTwilio t,int empresa=42,bool personal=false,
        string destino=Destino,string otp="012345",Func<CancellationToken,Task<bool>>? revalidar=null,int vence=600)=>
        t.EntregarAsync(new(empresa,personal),destino,otp,Id,revalidar??(_=>Task.FromResult(true)),
            DateTime.UtcNow.AddSeconds(Math.Min(50,vence)),DateTime.UtcNow.AddSeconds(vence+1),CancellationToken.None);
    [Fact]
    public async Task Envia_exclusivamente_OTP_existente_sin_verificar_en_proveedor()
    {
        var p=new Proveedor();using var h=new HttpClient(p);var r=await Enviar(new(Config(),h,TimeProvider.System));
        Assert.Equal(ResultadoEnvioSeguridad.AceptacionSms,r.Resultado);Assert.True(r.AceptadoPorServidor);Assert.False(r.PuedeReintentar);
        Assert.Equal(1,p.Llamadas);Assert.Equal("https://verify.twilio.com/v2/Services/"+Servicio+"/Verifications",p.Url);
        Assert.Equal("Basic "+Convert.ToBase64String(Encoding.UTF8.GetBytes(Llave+":fixture-token-000000")),p.Auth);
        Assert.Equal("To=%2B12025550101&Channel=sms&CustomCode=012345&Locale=es",p.Cuerpo);
        Assert.DoesNotContain(Id,p.Cuerpo!);
    }
    [Theory,InlineData(43,false,false),InlineData(0,true,false),InlineData(0,false,true),InlineData(42,true,true)]
    public async Task No_fallback(int empresa,bool personal,bool global)
    {
        var p=new Proveedor();using var h=new HttpClient(p);var r=await Enviar(new(Config(global),h,TimeProvider.System),empresa,personal);
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Theory,InlineData("Modo","Live"),InlineData("CanalHabilitado","false"),InlineData("Empresas:42:CostoCeroAcreditado","false"),
     InlineData("Empresas:42:SandboxAcreditado","false"),InlineData("Empresas:42:CodigoPropioAcreditado","false"),
     InlineData("Empresas:42:SmsExclusivoAcreditado","false"),InlineData("Empresas:42:ServiceSid","https://example.invalid"),
     InlineData("Empresas:42:ApiKeySid","ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"),InlineData("Empresas:42:VigenciaSegundos","600")]
    public async Task Configuracion_invalida_no_transmite(string k,string v)
    {
        var c=Config();c["RecuperacionSms:"+k]=v;var p=new Proveedor();using var h=new HttpClient(p);
        Assert.False((await Enviar(new(c,h,TimeProvider.System))).AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Theory,InlineData("+12025550102","012345",600),InlineData(Destino,"12345",600),InlineData(Destino,"１２３４５６",600),InlineData(Destino,"012345",60)]
    public async Task Destino_otp_caducidad_no_acreditados(string destino,string otp,int vence)
    {
        var p=new Proveedor();using var h=new HttpClient(p);
        Assert.False((await Enviar(new(Config(),h,TimeProvider.System),destino:destino,otp:otp,vence:vence)).AceptadoPorServidor);
        Assert.Equal(0,p.Llamadas);
    }
    [Fact]
    public async Task Revocacion_previo_a_transmitir_no_envia()
    {
        var c=Config();var p=new Proveedor();using var h=new HttpClient(p);
        var r=await Enviar(new(c,h,TimeProvider.System),revalidar:_=>{c["RecuperacionSms:Empresas:42:CostoCeroAcreditado"]="false";return Task.FromResult(true);});
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Theory,InlineData("recipient"),InlineData("account"),InlineData("service"),InlineData("rcs"),InlineData("attempt"),InlineData("status"),InlineData("timeout"),InlineData("server")]
    public async Task Respuesta_incierta_no_reintenta(string modo)
    {
        var p=new Proveedor();switch(modo){case "recipient":p.To="+12025550102";break;case "account":p.Account="bad";break;
        case "service":p.Service="bad";break;case "rcs":p.Channel="rcs";break;case "attempt":p.CanalIntento="RCS";break;
        case "status":p.Status="approved";break;case "timeout":p.Caida=true;break;case "server":p.Estado=HttpStatusCode.InternalServerError;break;}
        using var h=new HttpClient(p);var r=await Enviar(new(Config(),h,TimeProvider.System));
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Llamadas);
    }
    [Fact]
    public void Grants_exclusivos_del_principal_sms()
    {
        Assert.NotEmpty(QaSmsRecuperacionGrants.Para("solqaryn_qa","solqaryn_qa_recovery_sms","172.29.20.13"));
        Assert.Throws<ArgumentException>(()=>QaSmsRecuperacionGrants.Para("solqaryn_qa","solqaryn_qa_recovery_wa","172.29.20.13"));
        Assert.Throws<ArgumentException>(()=>QaSmsRecuperacionGrants.Para("solqaryn_qa","solqaryn_qa_recovery_sms","172.29.20.12"));
    }
}
