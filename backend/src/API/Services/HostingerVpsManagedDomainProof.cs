using System.Net;
using System.Text.Json;

namespace Solqaryn.API.Services;

/// <summary>
/// Acreditación de un dominio propio detrás de un DNS inverso gestionado por el
/// operador de QA. El proceso de prueba del VPS (fuera de la API) comprueba DNS
/// autoritativo, titularidad, destino real y ambos certificados antes de escribir
/// atómicamente una prueba de corta duración en un volumen de sólo lectura.
/// Los dominios no incluidos expresamente conservan el verificador DNS directo.
/// </summary>
internal static class HostingerVpsManagedDomainProof
{
    internal static bool IsManaged(IConfiguration cfg,string domain)
        => (cfg["TiendaPublicacion:VpsManagedDomains"] ?? "")
            .Split(',',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries)
            .Contains(domain,StringComparer.Ordinal);

    internal static DateTimeOffset? VerifiedUntil(IConfiguration cfg,string domain,string challenge,
        IReadOnlyCollection<IPAddress> ingress,DateTimeOffset now)
    {
        if(!IsManaged(cfg,domain)||ingress.Count==0||domain.Length is <1 or >253||
            domain.Any(c=>!(c is >= 'a' and <= 'z' or >= '0' and <= '9' or '.' or '-'))||
            challenge.Length is <16 or >256)return null;
        try
        {
            var dir=cfg["TiendaPublicacion:VpsManagedProofDirectory"]??"";
            if(!Path.IsPathFullyQualified(dir)||!Directory.Exists(dir)||new DirectoryInfo(dir).LinkTarget is not null)return null;
            var file=new FileInfo(Path.Combine(dir,domain+".json"));
            if(!file.Exists||file.LinkTarget is not null||file.Length is <1 or >4096)return null;
            using var json=JsonDocument.Parse(File.ReadAllBytes(file.FullName),new JsonDocumentOptions{MaxDepth=8});
            var r=json.RootElement;
            if(r.ValueKind!=JsonValueKind.Object||r.GetProperty("domain").GetString()!=domain||
                r.GetProperty("challenge").GetString()!=challenge||
                r.GetProperty("dnsVerified").ValueKind!=JsonValueKind.True||
                r.GetProperty("httpsVerified").ValueKind!=JsonValueKind.True)return null;
            var verified=r.GetProperty("verifiedAtUtc").GetDateTimeOffset();
            var until=r.GetProperty("validUntilUtc").GetDateTimeOffset();
            if(verified.Offset!=TimeSpan.Zero||until.Offset!=TimeSpan.Zero||
                verified>now||until<=now||until<=verified||until-verified>TimeSpan.FromMinutes(5)||
                verified<now.AddMinutes(-5))return null;
            var addresses=r.GetProperty("ingressIps");
            if(addresses.ValueKind!=JsonValueKind.Array||addresses.GetArrayLength() is <1 or >4)return null;
            var actual=new HashSet<IPAddress>();
            foreach(var a in addresses.EnumerateArray())
            {
                if(!IPAddress.TryParse(a.GetString(),out var ip)||!HostingerVpsDominioVerifier.EsPublica(ip)||!actual.Add(ip))return null;
            }
            return actual.SetEquals(ingress)?until:null;
        }
        catch(Exception e) when(e is IOException or UnauthorizedAccessException or JsonException or InvalidOperationException or
            KeyNotFoundException or FormatException or ArgumentException)
        {return null;}
    }
}
