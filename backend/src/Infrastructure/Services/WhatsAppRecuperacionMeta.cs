// AUTH-05 – transport QA only, official Meta authentication COPY_CODE template.
// No commercial credentials, arbitrary message, URL, attachments or fallback.
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Security;

namespace Solqaryn.Infrastructure.Services;

internal sealed record ConfiguracionWhatsAppSeguridad(string VersionApi,string PhoneNumberId,string Plantilla,
    string Idioma,string Token,int TtlSegundos,int CaducidadMinutos,IReadOnlySet<string> Destinos)
{
    public override string ToString()=>"Configuración privada de WhatsApp (redactada).";
    internal static ConfiguracionWhatsAppSeguridad? Resolver(IConfiguration cfg,AmbitoEntregaWhatsApp ambito)
    {
        if(ambito.EmpresaEntrada<0||ambito.EmpresaEntrada==0&&!ambito.Personal||
            !cfg.GetValue<bool>("RecuperacionWhatsApp:TrabajadorHabilitado")||
            !cfg.GetValue<bool>("RecuperacionWhatsApp:CanalHabilitado")||
            cfg["RecuperacionWhatsApp:Modo"]!="SandboxQa")return null;
        // Exact scope. There is no platform fallback for a company or customer.
        var ruta=ambito.EmpresaEntrada==0?"RecuperacionWhatsApp:Plataforma":
            "RecuperacionWhatsApp:Empresas:"+ambito.EmpresaEntrada.ToString(System.Globalization.CultureInfo.InvariantCulture);
        var c=cfg.GetSection(ruta);
        if(!c.GetValue<bool>("Habilitado")||!c.GetValue<bool>("SandboxAcreditado")||!c.GetValue<bool>("PlantillaAprobada")||
            c["Categoria"]!="AUTHENTICATION"||c["Boton"]!="COPY_CODE")return null;
        var v=c["VersionApi"]??"";var id=c["PhoneNumberId"]??"";var t=c["Plantilla"]??"";
        var idioma=c["Idioma"]??"";var token=c["Token"]??"";
        int ttl=c.GetValue<int>("TtlSegundos"),caducidad=c.GetValue<int>("CaducidadMinutos");
        var destinos=c.GetSection("DestinosQa").GetChildren().Select(x=>x.Value??"").ToHashSet(StringComparer.Ordinal);
        if(!Regex.IsMatch(v,@"\Av[1-9][0-9]?\.0\z",RegexOptions.CultureInvariant)||
            !Regex.IsMatch(id,@"\A[1-9][0-9]{5,29}\z",RegexOptions.CultureInvariant)||
            !Regex.IsMatch(t,@"\A[a-z0-9_]{1,128}\z",RegexOptions.CultureInvariant)||
            !Regex.IsMatch(idioma,@"\A[a-z]{2}(_[A-Z]{2})?\z",RegexOptions.CultureInvariant)||
            ttl is <30 or >600||caducidad is <1 or >9||ttl+caducidad*60+10>600||
            token.Length is <16 or >16384||token.Any(x=>char.IsControl(x)||char.IsWhiteSpace(x))||
            destinos.Count is <1 or >5||destinos.Any(x=>!TelefonoValido(x))||
            id==cfg["WhatsApp:PhoneNumberId"]||
            string.Equals(token,cfg["WhatsApp:Token"],StringComparison.Ordinal))return null;
        return new(v,id,t,idioma,token,ttl,caducidad,destinos);
    }
    internal static bool TelefonoValido(string? s)=>s is not null&&
        Regex.IsMatch(s,@"\A\+[1-9][0-9]{7,14}\z",RegexOptions.CultureInvariant);
}

internal sealed class WhatsAppRecuperacionMeta(IConfiguration cfg,HttpClient http,TimeProvider reloj)
    :ITransporteWhatsAppRecuperacion
{
    internal static HttpClient CrearCliente()=>new(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false})
        {Timeout=TimeSpan.FromSeconds(30),MaxResponseContentBufferSize=65536};

    public async Task<TransicionCorreoSeguridad> EntregarAsync(AmbitoEntregaWhatsApp ambito,string destino,string otp,string messageId,
        Func<CancellationToken,Task<bool>> revalidar,DateTime leaseHastaUtc,DateTime desafioExpiraUtc,CancellationToken ct)
    {
        var fase=FaseEnvioSeguridad.NoIniciado;
        TransicionCorreoSeguridad Resultado(bool transitorio)=>EvaluadorEnvioCorreoSeguridad.Clasificar(fase,transitorio,false);
        var ahora=reloj.GetUtcNow().UtcDateTime;
        if(leaseHastaUtc.Kind!=DateTimeKind.Utc||desafioExpiraUtc.Kind!=DateTimeKind.Utc||desafioExpiraUtc<leaseHastaUtc||leaseHastaUtc<=ahora||
            leaseHastaUtc-ahora>TimeSpan.FromMinutes(2)||!ConfiguracionWhatsAppSeguridad.TelefonoValido(destino)||
            otp is not {Length:6}||!otp.All(x=>x is >= '0' and <= '9')||
            !Regex.IsMatch(messageId??"",@"\A[a-f0-9]{64}\z",RegexOptions.CultureInvariant))
            return Resultado(false);
        var c=ConfiguracionWhatsAppSeguridad.Resolver(cfg,ambito);
        if(c is null||!c.Destinos.Contains(destino)||!TiempoUtil(c,ahora,desafioExpiraUtc))return Resultado(false);
        try
        {
            using var limite=CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromSeconds(Math.Min(30,(leaseHastaUtc-ahora).TotalSeconds)));
            // Meta auth templates require OTP twice (body and COPY_CODE button).
            // The provider represents that approved button as subtype URL; no
            // arbitrary link or URL is ever supplied in the payload.
            var parametros=new[]{new{type="text",text=otp}};
            object[] components=[new{type="body",parameters=parametros},
                new{type="button",sub_type="url",index="0",parameters=parametros}];
            using var mensaje=new HttpRequestMessage(HttpMethod.Post,new Uri("https://graph.facebook.com/"+c.VersionApi+"/"+c.PhoneNumberId+"/messages"))
            {
                Content=JsonContent.Create(new{messaging_product="whatsapp",recipient_type="individual",to=destino[1..],
                    type="template",template=new{name=c.Plantilla,language=new{code=c.Idioma},components}})
            };
            mensaje.Headers.Authorization=new AuthenticationHeaderValue("Bearer",c.Token);
            fase=FaseEnvioSeguridad.Preparado;
            if(!await revalidar(limite.Token)||reloj.GetUtcNow().UtcDateTime>=leaseHastaUtc)return Resultado(false);
            // Re-resolve after the owner/policy check; a revoked provider,
            // scope, token, template or approved destination cancels delivery.
            var vigente=ConfiguracionWhatsAppSeguridad.Resolver(cfg,ambito);
            if(vigente is null||vigente.VersionApi!=c.VersionApi||vigente.PhoneNumberId!=c.PhoneNumberId||
                vigente.Plantilla!=c.Plantilla||vigente.Idioma!=c.Idioma||vigente.Token!=c.Token||
                vigente.TtlSegundos!=c.TtlSegundos||vigente.CaducidadMinutos!=c.CaducidadMinutos||
                !TiempoUtil(vigente,reloj.GetUtcNow().UtcDateTime,desafioExpiraUtc)||
                !vigente.Destinos.Contains(destino))return Resultado(false);
            limite.Token.ThrowIfCancellationRequested();
            fase=FaseEnvioSeguridad.Transmitiendo;
            using var respuesta=await http.SendAsync(mensaje,limite.Token);
            if(respuesta.StatusCode==HttpStatusCode.OK)
            {
                using var json=JsonDocument.Parse(await respuesta.Content.ReadAsStreamAsync(limite.Token));
                var raiz=json.RootElement;
                // Provider acceptance requires one exact recipient and one
                // message ID, never use provider-supplied identity as authority.
                if(raiz.TryGetProperty("messaging_product",out var producto)&&producto.GetString()=="whatsapp"&&
                    raiz.TryGetProperty("contacts",out var contactos)&&contactos.ValueKind==JsonValueKind.Array&&contactos.GetArrayLength()==1&&
                    contactos[0].TryGetProperty("input",out var entrada)&&Igual(entrada.GetString(),destino)&&
                    contactos[0].TryGetProperty("wa_id",out var wa)&&Igual(wa.GetString(),destino)&&
                    raiz.TryGetProperty("messages",out var mensajes)&&mensajes.ValueKind==JsonValueKind.Array&&mensajes.GetArrayLength()==1&&
                    mensajes[0].TryGetProperty("id",out var id)&&id.GetString() is {Length:>6 and <=512} valor&&
                    valor.StartsWith("wamid.",StringComparison.Ordinal)&&!valor.Any(char.IsControl))
                    return new(ResultadoEnvioSeguridad.AceptacionWhatsApp,false,false,true);
                return Resultado(false); // 200 incomplete/mismatch: uncertain, no retry.
            }
            if((int)respuesta.StatusCode is 400 or 401 or 403 or 404 or 413 or 422 or 429)
                return new(ResultadoEnvioSeguridad.RechazoDefinitivo,true,false,false);
            return Resultado(false);
        }
        catch(Exception ex)
        {
            // No response payload, recipient, OTP, token or exception in logs.
            return Resultado(ex is HttpRequestException or IOException or OperationCanceledException);
        }
        static bool Igual(string? valor,string e164)=>valor==e164||valor==e164[1..];
        static bool TiempoUtil(ConfiguracionWhatsAppSeguridad c,DateTime ahora,DateTime expira)=>
            expira-ahora>=TimeSpan.FromSeconds(c.TtlSegundos+c.CaducidadMinutos*60+10);
    }
}
