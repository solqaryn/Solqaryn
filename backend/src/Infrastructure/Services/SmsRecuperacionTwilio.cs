// AUTH-06: QA-only transport for an existing SOLQARYN challenge. Never verify with the provider.
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;

namespace Solqaryn.Infrastructure.Services;

internal sealed record ConfiguracionSmsSeguridad(string Cuenta,string Servicio,string Llave,string Secreto,
    int VigenciaSegundos,string Idioma,IReadOnlySet<string> Destinos)
{
    public override string ToString()=>"Configuración SMS privada (redactada).";
    internal static bool Sid(string? s,string prefijo)=>s is not null&&
        Regex.IsMatch(s,@"\A"+prefijo+@"[0-9a-fA-F]{32}\z",RegexOptions.CultureInvariant);
    private static bool Telefono(string? s)=>s is not null&&Regex.IsMatch(s,@"\A\+[1-9][0-9]{7,14}\z",RegexOptions.CultureInvariant);
    internal static ConfiguracionSmsSeguridad? Resolver(IConfiguration cfg,AmbitoEntregaSms ambito)
    {
        if(ambito.EmpresaEntrada<0||ambito.EmpresaEntrada==0&&!ambito.Personal||
            cfg["RecuperacionSms:Modo"]!="SandboxQa"||
            !cfg.GetValue<bool>("RecuperacionSms:TrabajadorHabilitado")||
            !cfg.GetValue<bool>("RecuperacionSms:CanalHabilitado"))return null;
        var ruta=ambito.EmpresaEntrada==0?"RecuperacionSms:Plataforma":
            "RecuperacionSms:Empresas:"+ambito.EmpresaEntrada.ToString(System.Globalization.CultureInfo.InvariantCulture);
        var c=cfg.GetSection(ruta);
        if(!c.GetValue<bool>("Habilitado")||!c.GetValue<bool>("SandboxAcreditado")||
            !c.GetValue<bool>("CostoCeroAcreditado")||!c.GetValue<bool>("CodigoPropioAcreditado")||
            !c.GetValue<bool>("SmsExclusivoAcreditado")||c["Proveedor"]!="TwilioVerify")return null;
        var cuenta=c["AccountSid"]??"";var servicio=c["ServiceSid"]??"";var llave=c["ApiKeySid"]??"";
        var secreto=c["ApiKeySecret"]??"";var idioma=c["Idioma"]??"";
        int vigencia=c.GetValue<int>("VigenciaSegundos");
        var destinos=c.GetSection("DestinosQa").GetChildren().Select(x=>x.Value??"").ToHashSet(StringComparer.Ordinal);
        if(!Sid(cuenta,"AC")||!Sid(servicio,"VA")||!Sid(llave,"SK")||
            secreto.Length is <16 or >256||secreto.Any(x=>char.IsWhiteSpace(x)||char.IsControl(x))||
            !Regex.IsMatch(idioma,@"\A[a-z]{2}(-[A-Z]{2})?\z",RegexOptions.CultureInvariant)||
            vigencia is <30 or >590||destinos.Count is <1 or >5||destinos.Any(x=>!Telefono(x)))return null;
        return new(cuenta,servicio,llave,secreto,vigencia,idioma,destinos);
    }
}
internal sealed class SmsRecuperacionTwilio(IConfiguration cfg,HttpClient http,TimeProvider reloj):ITransporteSmsRecuperacion
{
    internal static HttpClient CrearCliente()=>new(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false})
        {Timeout=TimeSpan.FromSeconds(30),MaxResponseContentBufferSize=65536};

    public async Task<TransicionCorreoSeguridad> EntregarAsync(AmbitoEntregaSms ambito,string destino,string otp,string messageId,
        Func<CancellationToken,Task<bool>> revalidar,DateTime leaseHastaUtc,DateTime desafioExpiraUtc,CancellationToken ct)
    {
        var fase=FaseEnvioSeguridad.NoIniciado;
        TransicionCorreoSeguridad Resultado(bool t)=>EvaluadorEnvioCorreoSeguridad.Clasificar(fase,t,false);
        var ahora=reloj.GetUtcNow().UtcDateTime;
        if(leaseHastaUtc.Kind!=DateTimeKind.Utc||desafioExpiraUtc.Kind!=DateTimeKind.Utc||
            desafioExpiraUtc<leaseHastaUtc||leaseHastaUtc<=ahora||leaseHastaUtc-ahora>TimeSpan.FromMinutes(2)||
            otp is not {Length:6}||!otp.All(x=>x is >= '0' and <= '9')||
            !Regex.IsMatch(messageId??"",@"\A[a-f0-9]{64}\z",RegexOptions.CultureInvariant))return Resultado(false);
        var c=ConfiguracionSmsSeguridad.Resolver(cfg,ambito);
        if(c is null||!c.Destinos.Contains(destino)||!TiempoUtil(c,ahora,desafioExpiraUtc))return Resultado(false);
        try
        {
            using var limite=CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromSeconds(Math.Min(30,(leaseHastaUtc-ahora).TotalSeconds)));
            using var req=new HttpRequestMessage(HttpMethod.Post,new Uri("https://verify.twilio.com/v2/Services/"+c.Servicio+"/Verifications"))
            {
                Content=new FormUrlEncodedContent(new Dictionary<string,string>{{"To",destino},{"Channel","sms"},{"CustomCode",otp},{"Locale",c.Idioma}})
            };
            req.Headers.Authorization=new AuthenticationHeaderValue("Basic",
                Convert.ToBase64String(Encoding.UTF8.GetBytes(c.Llave+":"+c.Secreto)));
            fase=FaseEnvioSeguridad.Preparado;
            if(!await revalidar(limite.Token)||reloj.GetUtcNow().UtcDateTime>=leaseHastaUtc)return Resultado(false);
            var vigente=ConfiguracionSmsSeguridad.Resolver(cfg,ambito);
            if(vigente is null||vigente.Cuenta!=c.Cuenta||vigente.Servicio!=c.Servicio||vigente.Llave!=c.Llave||
                vigente.Secreto!=c.Secreto||vigente.VigenciaSegundos!=c.VigenciaSegundos||vigente.Idioma!=c.Idioma||
                !vigente.Destinos.Contains(destino)||!TiempoUtil(vigente,reloj.GetUtcNow().UtcDateTime,desafioExpiraUtc))return Resultado(false);
            limite.Token.ThrowIfCancellationRequested();
            fase=FaseEnvioSeguridad.Transmitiendo;
            using var resp=await http.SendAsync(req,limite.Token);
            if(resp.StatusCode==HttpStatusCode.Created)
            {
                using var json=JsonDocument.Parse(await resp.Content.ReadAsStreamAsync(limite.Token));
                var r=json.RootElement;
                string? Campo(string n)=>r.TryGetProperty(n,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
                if(Campo("account_sid")==c.Cuenta&&Campo("service_sid")==c.Servicio&&Campo("to")==destino&&
                    Campo("channel")=="sms"&&Campo("status")=="pending"&&ConfiguracionSmsSeguridad.Sid(Campo("sid"),"VE")&&
                    r.TryGetProperty("send_code_attempts",out var intentos)&&intentos.ValueKind==JsonValueKind.Array&&intentos.GetArrayLength()==1&&
                    intentos[0].TryGetProperty("channel",out var canal)&&canal.GetString()=="SMS"&&
                    intentos[0].TryGetProperty("attempt_sid",out var intento)&&ConfiguracionSmsSeguridad.Sid(intento.GetString(),"VL"))
                    return new(ResultadoEnvioSeguridad.AceptacionSms,false,false,true);
                return Resultado(false);
            }
            if((int)resp.StatusCode is 400 or 401 or 403 or 404 or 422 or 429)
                return new(ResultadoEnvioSeguridad.RechazoDefinitivo,true,false,false);
            return Resultado(false);
        }
        catch(Exception ex){return Resultado(ex is HttpRequestException or IOException or OperationCanceledException);}
        static bool TiempoUtil(ConfiguracionSmsSeguridad c,DateTime ahora,DateTime expira)=>
            expira-ahora>=TimeSpan.FromSeconds(c.VigenciaSegundos+10);
    }
}
