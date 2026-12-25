using System.Collections.ObjectModel;
using System.Text.Json;
using System.Text.RegularExpressions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
namespace Solqaryn.API.Services;

/// <summary>Artefacto de control plano: exclusivamente nombres exactos del
/// registro acreditado. No recibe reglas de proxy, destinos ni expresiones de inquilinos.</summary>
public static class HostingerIngressPolicy
{
    private static readonly Regex Dns=new(@"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$",RegexOptions.CultureInvariant,TimeSpan.FromMilliseconds(50));
    public static bool QaHostValido(string host)=>Dns.IsMatch(host)&&host!="solqaryn.com"&&!host.EndsWith(".solqaryn.com",StringComparison.Ordinal)&&
        host!="solqaryn.hn"&&!host.EndsWith(".solqaryn.hn",StringComparison.Ordinal)&&!host.EndsWith(".vercel.app",StringComparison.Ordinal)&&!host.EndsWith(".onrender.com",StringComparison.Ordinal);
    public static IReadOnlyList<string> Hosts(string root,string admin,IEnumerable<TiendaPublicacion> empresasActivas,DateTime now)
    {
        if(!QaHostValido(root)||!QaHostValido(admin)||root==admin||now.Kind!=DateTimeKind.Utc)throw new InvalidOperationException("Raíces QA inválidas.");
        var hosts=new HashSet<string>(StringComparer.Ordinal){root,admin};
        foreach(var r in empresasActivas)
        {
            if(r.SubdominioAutorizado&&(r.SubdominioPrivadoHabilitado||r.Publicada&&r.SubdominioHabilitado))
            {
                string slug;try{slug=TiendaPublicacionService.NormalizarSlug(r.Slug);}catch{continue;}
                var host=slug+"."+root;
                if(QaHostValido(host)&&host!=admin&&hosts.Count<2048)hosts.Add(host);
            }
            if(r.DominioPropioAutorizado&&r.DominioProveedorPreparado=="hostinger-vps"&&r.DominioDnsAcreditadoHastaUtc>now&&r.DominioPropio is string d)
            {
                try{if(TiendaPublicacionService.NormalizarDominio(d)!=d)continue;}catch{continue;}
                if(d!=root&&d!=admin&&!d.EndsWith("."+root,StringComparison.Ordinal)&&!d.EndsWith("."+admin,StringComparison.Ordinal)&&QaHostValido(d)&&hosts.Count<2048)
                    hosts.Add(d);
            }
        }
        return hosts.Order(StringComparer.Ordinal).ToArray();
    }
    public static string TraefikJson(IEnumerable<string> hosts)
    {
        var routers=new Dictionary<string,object>(StringComparer.Ordinal);
        foreach(var h in hosts)
        {
            if(!QaHostValido(h))throw new InvalidOperationException("Hostname no autorizado.");
            var id=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(h))).ToLowerInvariant()[..24];
            routers.Add("sq-"+id,new{rule="Host(`"+h+"`)",entryPoints=new[]{"websecure"},service="gateway",tls=new{certResolver="httpqa"},middlewares=new[]{"vps-security"}});
        }
        // Individual HTTP-01 for each hostname, including SOLQARYN subdomains,
        // so no general DNS API token is necessary. An actual wildcard certificate
        // requires a separately authorized DNS-01 issuer.
        return JsonSerializer.Serialize(new{
            http=new{routers,services=new{gateway=new{loadBalancer=new{passHostHeader=true,servers=new[]{new{url="http://gateway:8080"}}}}},
                middlewares=new Dictionary<string,object>{{"vps-security",new{headers=new{contentTypeNosniff=true,frameDeny=true,referrerPolicy="no-referrer"}}}}},
            tls=new{options=new{@default=new{sniStrict=true,minVersion="VersionTLS12"}}}
        },new JsonSerializerOptions{WriteIndented=true});
    }
    public static string GatewayJson(IReadOnlyList<string> hosts,DateTime now)=>JsonSerializer.Serialize(new{hosts,hastaUtc=now.AddMinutes(10)});
    public static async Task AtomicAsync(string dir,string name,string body,CancellationToken ct)
    {
        if(!Path.IsPathFullyQualified(dir)||!Directory.Exists(dir)||new DirectoryInfo(dir).LinkTarget is not null||
           name is not ("hosts.json" or "solqaryn.yaml"))throw new InvalidOperationException("Volumen de configuración no provisionado.");
        var target=Path.Combine(dir,name);
        if(new FileInfo(target).LinkTarget is not null)throw new IOException("Destino de política no permitido.");
        // Archivos temporales sin extensión de configuración; cambio atómico
        // dentro del mismo volumen, nunca truncar el archivo observado.
        var tmp=Path.Combine(dir,".sq-"+Guid.NewGuid().ToString("N")+".tmp");
        try{await File.WriteAllTextAsync(tmp,body,ct);File.Move(tmp,target,true);}
        finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
}
