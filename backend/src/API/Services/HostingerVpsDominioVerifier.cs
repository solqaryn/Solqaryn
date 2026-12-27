using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Net.Security;
using System.Security.Authentication;
using System.Text.Json;
using System.Text.RegularExpressions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Services;

/// <summary>Prueba DNS a través de un resolvedor fijo y TLS exclusivamente contra la IP del VPS
/// configurada por plataforma. Nunca contacta una IP elegida por el inquilino ni cambia DNS.</summary>
public sealed class HostingerVpsDominioVerifier(HttpClient client,IConfiguration cfg,ILogger<HostingerVpsDominioVerifier> log):ITiendaDominioVerifier
{
    public string Proveedor=>"hostinger-vps";
    public bool DominioReservado(string dominio)=>new[]{cfg["TiendaPublicacion:VpsPublicHost"],cfg["TiendaPublicacion:VpsAdminHost"]}.Where(h=>!string.IsNullOrWhiteSpace(h)).Any(h=>dominio==h||dominio.EndsWith("."+h,StringComparison.Ordinal));
    private static readonly Regex Host=new(@"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$",RegexOptions.CultureInvariant,TimeSpan.FromMilliseconds(50));
    private IPAddress[] Ingreso()
    {
        if(cfg["TiendaPublicacion:ProveedorHosting"]!=Proveedor)return [];
        var raw=cfg["TiendaPublicacion:VpsIngressIps"];
        if(string.IsNullOrWhiteSpace(raw))return [];
        var tokens=raw.Split(',',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries);
        if(tokens.Length is <1 or >4)return [];
        var ips=new List<IPAddress>();
        foreach(var token in tokens)
        {
            if(!IPAddress.TryParse(token,out var ip)||!EsPublica(ip))return [];
            ips.Add(ip);
        }
        return ips.Distinct().ToArray();
    }
    internal static bool EsPublica(IPAddress ip)
    {
        if(IPAddress.IsLoopback(ip)||ip.IsIPv4MappedToIPv6||ip.Equals(IPAddress.Any)||ip.Equals(IPAddress.IPv6Any))return false;
        var b=ip.GetAddressBytes();
        if(ip.AddressFamily==AddressFamily.InterNetwork)
            return b[0] is >0 and <224 && b[0]!=10 && b[0]!=127 &&
                !(b[0]==169&&b[1]==254)&&!(b[0]==172&&b[1] is >=16 and <=31)&&!(b[0]==192&&b[1]==168)&&
                !(b[0]==100&&b[1] is >=64 and <=127)&&!(b[0]==198&&b[1] is 18 or 19)&&
                !(b[0]==192&&b[1]==0)&&!(b[0]==192&&b[1]==0&&b[2]==2)&&
                !(b[0]==198&&b[1]==51&&b[2]==100)&&!(b[0]==203&&b[1]==0&&b[2]==113);
        return ip.AddressFamily==AddressFamily.InterNetworkV6 && (b[0]&0xe0)==0x20 &&
            !(b[0]==0x20&&b[1]==0x01&&b[2]==0x0d&&b[3]==0xb8);
    }
    internal bool DominioGestionado(string dominio)=>HostingerVpsManagedDomainProof.IsManaged(cfg,dominio);
    internal DateTimeOffset? PruebaGestionadaVigente(string dominio,string desafio,DateTimeOffset ahora)
        =>Valido(dominio,desafio)&&!DominioReservado(dominio)
            ?HostingerVpsManagedDomainProof.VerifiedUntil(cfg,dominio,desafio,Ingreso(),ahora):null;
    private static bool Valido(string dominio,string desafio)=>Host.IsMatch(dominio)&&desafio.Length is >=16 and <=256&&
        dominio==dominio.ToLowerInvariant();
    public async Task<EstadoVinculacionDominio> VincularAsync(string dominio,string desafio,CancellationToken ct)
    {
        var ips=Ingreso();
        if(ips.Length==0)return new("no-configurado",[]);
        if(!Valido(dominio,desafio)||DominioReservado(dominio))return new("dominio-invalido",[]);
        var registros=new List<DesafioProveedorDominio>{new("TXT","_solqaryn-verificacion."+dominio,desafio)};
        registros.AddRange(ips.Select(ip=>new DesafioProveedorDominio(ip.AddressFamily==AddressFamily.InterNetwork?"A":"AAAA",dominio,ip.ToString())));
        if(DominioGestionado(dominio))
        {
            ct.ThrowIfCancellationRequested();
            var acreditado=PruebaGestionadaVigente(dominio,desafio,DateTimeOffset.UtcNow) is not null;
            return new(acreditado?"dns-acreditado":"dns-pendiente",registros,acreditado);
        }
        using var budget=CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(TimeSpan.FromSeconds(10));
        try
        {
            var estado=await DnsAsync(dominio,desafio,ips,budget.Token);
            return new(estado,registros,estado=="dns-acreditado");
        }
        catch(Exception e) when(!ct.IsCancellationRequested&&e is HttpRequestException or IOException or JsonException or InvalidOperationException or OperationCanceledException)
        {log.LogWarning("No se pudo acreditar DNS de VPS ({Tipo}).",e.GetType().Name);return new("proveedor-no-disponible",registros);}
    }
    public async Task<bool> VerificarAsync(string dominio,string desafio,CancellationToken ct)
    {
        var ips=Ingreso();
        if(ips.Length==0||!Valido(dominio,desafio)||DominioReservado(dominio))return false;
        if(DominioGestionado(dominio))
        {
            ct.ThrowIfCancellationRequested();
            return PruebaGestionadaVigente(dominio,desafio,DateTimeOffset.UtcNow) is not null;
        }
        using var budget=CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(TimeSpan.FromSeconds(12));
        try
        {
            if(await DnsAsync(dominio,desafio,ips,budget.Token)!="dns-acreditado")return false;
            foreach(var ip in ips)
            {
                using var tcp=new TcpClient(ip.AddressFamily);
                await tcp.ConnectAsync(ip,443,budget.Token);
                using var tls=new SslStream(tcp.GetStream());
                await tls.AuthenticateAsClientAsync(new SslClientAuthenticationOptions {TargetHost=dominio},budget.Token);
                if(!tls.IsAuthenticated||!tls.IsEncrypted||tls.RemoteCertificate is null)return false;
            }
            return true;
        }
        catch(Exception e) when(!ct.IsCancellationRequested&&e is HttpRequestException or IOException or JsonException or InvalidOperationException or AuthenticationException or SocketException or OperationCanceledException)
        {log.LogWarning("No se pudo acreditar HTTPS de VPS ({Tipo}).",e.GetType().Name);return false;}
    }
    private async Task<string> DnsAsync(string dominio,string desafio,IPAddress[] ips,CancellationToken ct)
    {
        var txt="_solqaryn-verificacion."+dominio;
        var (ok,datos)=await ConsultarAsync(txt,16,ct);
        if(!ok||!datos.Contains("\""+desafio+"\"",StringComparer.Ordinal))return "titularidad-pendiente";
        foreach(var (tipo,af) in new[]{(1,AddressFamily.InterNetwork),(28,AddressFamily.InterNetworkV6)})
        {
            var (valido,registros)=await ConsultarAsync(dominio,tipo,ct);
            if(!valido)return "dns-pendiente";
            var actual=new HashSet<IPAddress>();
            foreach(var dato in registros)
            {
                if(!IPAddress.TryParse(dato,out var ip)||ip.AddressFamily!=af||!EsPublica(ip))return "dns-pendiente";
                actual.Add(ip);
            }
            if(!actual.SetEquals(ips.Where(i=>i.AddressFamily==af)))return "dns-pendiente";
        }
        return "dns-acreditado";
    }
    private async Task<(bool,List<string>)> ConsultarAsync(string nombre,int tipo,CancellationToken ct)
    {
        // Exigir dos vistas recursivas independientes antes de acreditar: no
        // confundir una respuesta cacheada o propagación parcial con DNS listo.
        var vistas=await Task.WhenAll(
            ConsultarOrigenAsync("https://cloudflare-dns.com/dns-query",nombre,tipo,ct),
            ConsultarOrigenAsync("https://dns.google/resolve",nombre,tipo,ct));
        if(!vistas.All(v=>v.Item1))return (false,[]);
        var a=new HashSet<string>(vistas[0].Item2,StringComparer.Ordinal);
        if(!a.SetEquals(vistas[1].Item2))return (false,[]);
        return (true,a.ToList());
    }
    private async Task<(bool,List<string>)> ConsultarOrigenAsync(string origen,string nombre,int tipo,CancellationToken ct)
    {
        using var req=new HttpRequestMessage(HttpMethod.Get,origen+"?type="+tipo+"&name="+Uri.EscapeDataString(nombre));
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/dns-json"));
        using var rsp=await client.SendAsync(req,ct);
        if(!rsp.IsSuccessStatusCode)return (false,[]);
        using var json=JsonDocument.Parse(await rsp.Content.ReadAsByteArrayAsync(ct));
        var root=json.RootElement;
        if(!root.TryGetProperty("Status",out var status)||!status.TryGetInt32(out var codigo)||codigo!=0||root.TryGetProperty("TC",out var truncado)&&truncado.ValueKind==JsonValueKind.True)return (false,[]);
        if(!root.TryGetProperty("Answer",out var answers))return (true,[]);
        if(answers.ValueKind!=JsonValueKind.Array||answers.GetArrayLength()>64)return (false,[]);
        var datos=new List<string>();
        foreach(var a in answers.EnumerateArray())
        {
            if(!a.TryGetProperty("type",out var t)||!t.TryGetInt32(out var n))return (false,[]);
            // No aceptamos alias a destinos elegidos por terceros.
            if(n==5)return (false,[]);
            if(n!=tipo)continue;
            if(!a.TryGetProperty("name",out var host)||!string.Equals(host.GetString()?.TrimEnd('.'),nombre,StringComparison.OrdinalIgnoreCase)||
                !a.TryGetProperty("data",out var dato)||dato.GetString() is not {Length:>0 and <=512} valor)return (false,[]);
            datos.Add(valor);
        }
        return (true,datos);
    }
}
