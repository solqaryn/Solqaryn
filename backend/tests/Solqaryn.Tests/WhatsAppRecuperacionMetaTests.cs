using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class WhatsAppRecuperacionMetaTests
{
    private const string Destino="+12025550101";
    private const string Id="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private sealed class Proveedor:HttpMessageHandler
    {
        public int Llamadas;
        public string? Url,Auth,Cuerpo;
        public HttpStatusCode Estado=HttpStatusCode.OK;
        public bool Caida;
        public string Entrada="12025550101",WaId="12025550101",Mensaje="wamid.fixture";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken ct)
        {
            Assert.Equal(HttpMethod.Post,req.Method);Llamadas++;
            Url=req.RequestUri!.AbsoluteUri;Auth=req.Headers.Authorization?.ToString();
            Cuerpo=await req.Content!.ReadAsStringAsync(ct);
            if(Caida)throw new HttpRequestException("fixture");
            return new(Estado){Content=new StringContent(JsonSerializer.Serialize(new
            {messaging_product="whatsapp",contacts=new[]{new{input=Entrada,wa_id=WaId}},messages=new[]{new{id=Mensaje}}}),Encoding.UTF8,"application/json")};
        }
    }
    private static IConfigurationRoot Config(bool global=false)
    {
        var raiz=global?"RecuperacionWhatsApp:Plataforma:":"RecuperacionWhatsApp:Empresas:42:";
        var d=new Dictionary<string,string?>
        {
            ["RecuperacionWhatsApp:TrabajadorHabilitado"]="true",
            ["RecuperacionWhatsApp:CanalHabilitado"]="true",
            ["RecuperacionWhatsApp:Modo"]="SandboxQa",
            [raiz+"Habilitado"]="true",[raiz+"SandboxAcreditado"]="true",[raiz+"PlantillaAprobada"]="true",
            [raiz+"Categoria"]="AUTHENTICATION",[raiz+"Boton"]="COPY_CODE",
            [raiz+"VersionApi"]="v27.0",[raiz+"PhoneNumberId"]="12345678901234",
            [raiz+"Plantilla"]="fixture_otp",[raiz+"Idioma"]="es_ES",
            [raiz+"Token"]="fixture-token-000000",[raiz+"DestinosQa:0"]=Destino,
            [raiz+"TtlSegundos"]="60",[raiz+"CaducidadMinutos"]="5"
        };
        return new ConfigurationBuilder().AddInMemoryCollection(d).Build();
    }
    private static Task<TransicionCorreoSeguridad> Enviar(WhatsAppRecuperacionMeta t,int empresa=42,bool personal=false,
        string destino=Destino,string otp="012345",bool vigente=true,int vence=600)=>
        t.EntregarAsync(new(empresa,personal),destino,otp,Id,_=>Task.FromResult(vigente),
            DateTime.UtcNow.AddSeconds(Math.Min(50,vence)),DateTime.UtcNow.AddSeconds(vence+1),CancellationToken.None);

    [Fact]
    public async Task Plantilla_OTP_exacta_no_enlace_dos_parametros_y_aceptacion_no_recepcion()
    {
        var p=new Proveedor();using var http=new HttpClient(p);
        var r=await Enviar(new(Config(),http,TimeProvider.System));
        Assert.Equal(ResultadoEnvioSeguridad.AceptacionWhatsApp,r.Resultado);
        Assert.True(r.AceptadoPorServidor);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Llamadas);
        Assert.Equal("https://graph.facebook.com/v27.0/12345678901234/messages",p.Url);
        Assert.Equal("Bearer fixture-token-000000",p.Auth);
        using var j=JsonDocument.Parse(p.Cuerpo!);var root=j.RootElement;
        Assert.Equal("whatsapp",root.GetProperty("messaging_product").GetString());
        Assert.Equal("individual",root.GetProperty("recipient_type").GetString());
        Assert.Equal("12025550101",root.GetProperty("to").GetString());
        Assert.Equal("template",root.GetProperty("type").GetString());
        var t=root.GetProperty("template");
        Assert.Equal("fixture_otp",t.GetProperty("name").GetString());
        Assert.Equal("es_ES",t.GetProperty("language").GetProperty("code").GetString());
        var c=t.GetProperty("components");
        Assert.Equal(2,c.GetArrayLength());
        Assert.Equal("body",c[0].GetProperty("type").GetString());
        Assert.Equal("button",c[1].GetProperty("type").GetString());
        Assert.Equal("url",c[1].GetProperty("sub_type").GetString());Assert.Equal("0",c[1].GetProperty("index").GetString());
        Assert.All(c.EnumerateArray(),x=>Assert.Equal("012345",x.GetProperty("parameters")[0].GetProperty("text").GetString()));
        Assert.DoesNotContain("https:",p.Cuerpo!);Assert.DoesNotContain(Id,p.Cuerpo!);
    }
    [Theory,InlineData(43,false,false),InlineData(0,true,false),InlineData(0,false,true),InlineData(42,true,true)]
    public async Task No_fallback_de_ambito(int empresa,bool personal,bool global)
    {
        var p=new Proveedor();using var http=new HttpClient(p);
        var r=await Enviar(new(Config(global),http,TimeProvider.System),empresa,personal);
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Fact]
    public async Task Plataforma_solo_personal_autorizado()
    {
        var p=new Proveedor();using var http=new HttpClient(p);
        var r=await Enviar(new(Config(true),http,TimeProvider.System),0,true);
        Assert.True(r.AceptadoPorServidor);Assert.Equal(1,p.Llamadas);
    }
    [Theory,InlineData("Modo","Live"),InlineData("CanalHabilitado","false"),
     InlineData("Empresas:42:SandboxAcreditado","false"),InlineData("Empresas:42:PlantillaAprobada","false"),
     InlineData("Empresas:42:Categoria","MARKETING"),InlineData("Empresas:42:Boton","ONE_TAP"),
     InlineData("Empresas:42:PhoneNumberId","123456/other"),InlineData("Empresas:42:VersionApi","https://example.invalid"),
     InlineData("Empresas:42:TtlSegundos","900"),InlineData("Empresas:42:CaducidadMinutos","10")]
    public async Task Configuracion_invalida_bloquea_sin_red(string clave,string valor)
    {
        var c=Config();c["RecuperacionWhatsApp:"+clave]=valor;var p=new Proveedor();using var http=new HttpClient(p);
        var r=await Enviar(new(c,http,TimeProvider.System));
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Theory,InlineData("+12025550102","012345",600),InlineData("12025550101","012345",600),
     InlineData(Destino,"12abc4",600),InlineData(Destino,"1234567",600),InlineData(Destino,"012345",300)]
    public async Task Destino_OTP_caducidad_no_acreditados_no_envian(string destino,string otp,int vence)
    {
        var p=new Proveedor();using var http=new HttpClient(p);
        Assert.False((await Enviar(new(Config(),http,TimeProvider.System),destino:destino,otp:otp,vence:vence)).AceptadoPorServidor);
        Assert.Equal(0,p.Llamadas);
    }
    [Fact]
    public async Task Revocacion_y_cambio_de_configuracion_invalida_lease()
    {
        var p=new Proveedor();using var http=new HttpClient(p);var c=Config();var t=new WhatsAppRecuperacionMeta(c,http,TimeProvider.System);
        Assert.False((await Enviar(t,vigente:false)).AceptadoPorServidor);
        var r=await t.EntregarAsync(new(42,false),Destino,"012345",Id,_=>
        {
            c["RecuperacionWhatsApp:Empresas:42:DestinosQa:0"]="+12025550102";return Task.FromResult(true);
        },DateTime.UtcNow.AddSeconds(50),DateTime.UtcNow.AddMinutes(10),CancellationToken.None);
        Assert.False(r.AceptadoPorServidor);Assert.Equal(0,p.Llamadas);
    }
    [Theory,InlineData(HttpStatusCode.BadRequest),InlineData(HttpStatusCode.Forbidden),
     InlineData(HttpStatusCode.TooManyRequests),InlineData(HttpStatusCode.InternalServerError),
     InlineData(HttpStatusCode.TemporaryRedirect)]
    public async Task Rechazo_o_ACK_incierto_no_repite_POST(HttpStatusCode estado)
    {
        var p=new Proveedor{Estado=estado};using var http=new HttpClient(p);var r=await Enviar(new(Config(),http,TimeProvider.System));
        Assert.False(r.AceptadoPorServidor);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Llamadas);
    }
    [Theory,InlineData("12025550102","wamid.fixture"),InlineData("12025550101",""),InlineData("12025550101","invalid")]
    public async Task Aceptacion_ambigua_no_se_atribuye_al_destino(string wa,string mensaje)
    {
        var p=new Proveedor{WaId=wa,Mensaje=mensaje};using var http=new HttpClient(p);var r=await Enviar(new(Config(),http,TimeProvider.System));
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Llamadas);
    }
    [Fact]
    public async Task Corte_de_red_no_reenvia()
    {
        var p=new Proveedor{Caida=true};using var http=new HttpClient(p);var r=await Enviar(new(Config(),http,TimeProvider.System));
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);Assert.Equal(1,p.Llamadas);
    }
    [Fact]
    public void Grants_separados_y_solo_columnas_de_outbox()
    {
        var g=QaWhatsAppRecuperacionGrants.Para("solqaryn_qa","solqaryn_qa_recovery_wa","172.29.20.12");
        Assert.NotEmpty(g);Assert.All(g,x=>Assert.EndsWith("TO 'solqaryn_qa_recovery_wa'@'172.29.20.12'",x));
        Assert.DoesNotContain(g,x=>x.Contains("PasswordHash",StringComparison.Ordinal)||x.Contains("Productos",StringComparison.Ordinal)||x.Contains("GRANT ALL",StringComparison.Ordinal));
        Assert.Equal(2,g.Count(x=>x.StartsWith("GRANT UPDATE (",StringComparison.Ordinal)));
        Assert.Throws<ArgumentException>(()=>QaWhatsAppRecuperacionGrants.Para("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.11"));
        Assert.Throws<ArgumentException>(()=>QaWhatsAppRecuperacionGrants.Para("solqaryn","solqaryn_qa_recovery_wa","172.29.20.12"));
    }

}
