using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Solqaryn.API.Services;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class HostingerVpsDominioVerifierTests
{
    private const string Domain="cliente.example.test",Proof="solqaryn-0123456789abcdef",Ip="93.184.216.34";
    private sealed class FakeDns(string txt=Proof,string? a=Ip,string? aaaa=null,bool alias=false,string? segundoA=null):HttpMessageHandler
    {
        public int Calls {get;private set;}
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
        {
            Calls++;
            Assert.Contains(request.RequestUri!.Host,new[]{"cloudflare-dns.com","dns.google"});
            var query=request.RequestUri.Query;
            int tipo=query.Contains("type=16&")?16:query.Contains("type=28&")?28:1;
            var data=tipo==16?"\""+txt+"\"":tipo==1?(request.RequestUri.Host=="dns.google"&&segundoA is not null?segundoA:a):aaaa;
            var name=tipo==16?"_solqaryn-verificacion."+Domain:Domain;
            object[] records=data is null?[]:[new {name=name+".",type=alias&&tipo==1?5:tipo,data}];
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(JsonSerializer.Serialize(new {Status=0,Answer=records}),Encoding.UTF8,"application/dns-json")});
        }
    }
    private static HostingerVpsDominioVerifier Create(FakeDns dns,string? ip=Ip,string provider="hostinger-vps")
    {
        var c=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["TiendaPublicacion:ProveedorHosting"]=provider,["TiendaPublicacion:VpsIngressIps"]=ip
        }).Build();
        return new(new HttpClient(dns),c,NullLogger<HostingerVpsDominioVerifier>.Instance);
    }
    [Fact]
    public async Task VinculacionAcreditaPropiedadYDireccionPeroNoDeclaraHttps()
    {
        var dns=new FakeDns();var v=Create(dns);
        var e=await v.VincularAsync(Domain,Proof,default);
        Assert.Equal("hostinger-vps",v.Proveedor);
        Assert.Equal("dns-acreditado",e.Estado);Assert.True(e.DnsAcreditado);Assert.Equal(6,dns.Calls);
        Assert.Contains(e.Desafios,x=>x.Tipo=="TXT"&&x.Nombre=="_solqaryn-verificacion."+Domain&&x.Valor==Proof);
        Assert.Contains(e.Desafios,x=>x.Tipo=="A"&&x.Nombre==Domain&&x.Valor==Ip);
    }
    [Theory]
    [InlineData("incorrecta","93.184.216.34",null,false,"titularidad-pendiente")]
    [InlineData(Proof,"8.8.8.8",null,false,"dns-pendiente")]
    [InlineData(Proof,Ip,"2606:4700:4700::1111",false,"dns-pendiente")]
    [InlineData(Proof,"169.254.169.254",null,false,"dns-pendiente")]
    [InlineData(Proof,Ip,null,true,"dns-pendiente")]
    public async Task DnsNoAcreditadoNoPermiteVerificarNiAbrirTls(string txt,string a,string? aaaa,bool alias,string esperado)
    {
        var v=Create(new(txt,a,aaaa,alias));
        var e=await v.VincularAsync(Domain,Proof,default);
        Assert.Equal(esperado,e.Estado);Assert.False(e.DnsAcreditado);
        Assert.False(await v.VerificarAsync(Domain,Proof,default));
    }
    [Fact]
    public async Task PropagacionParcialEntreResolvedoresImpideAcreditacion()
    {
        var v=Create(new FakeDns(segundoA:"8.8.8.8"));
        var e=await v.VincularAsync(Domain,Proof,default);
        Assert.Equal("dns-pendiente",e.Estado);Assert.False(e.DnsAcreditado);
        Assert.False(await v.VerificarAsync(Domain,Proof,default));
    }
    [Theory]
    [InlineData("127.0.0.1")]
    [InlineData("169.254.169.254")]
    [InlineData("10.2.3.4")]
    [InlineData("192.168.1.1")]
    [InlineData("::1")]
    [InlineData("::ffff:93.184.216.34")]
    [InlineData("fd00::1")]
    public async Task RechazaIngressPrivadoSinRed(string ip)
    {
        var dns=new FakeDns();var v=Create(dns,ip);
        Assert.Equal("no-configurado",(await v.VincularAsync(Domain,Proof,default)).Estado);
        Assert.False(await v.VerificarAsync(Domain,Proof,default));Assert.Equal(0,dns.Calls);
    }
    [Fact]
    public async Task CambioDeProveedorInvalidaVps()
    {
        var dns=new FakeDns();var v=Create(dns,Ip,"vercel-qa");
        Assert.Equal("no-configurado",(await v.VincularAsync(Domain,Proof,default)).Estado);
        Assert.Equal(0,dns.Calls);
    }
    [Theory]
    [InlineData("valid",true)]
    [InlineData("wrong-domain",false)]
    [InlineData("wrong-challenge",false)]
    [InlineData("wrong-origin",false)]
    [InlineData("expired",false)]
    [InlineData("future",false)]
    [InlineData("long-lease",false)]
    [InlineData("unverified-https",false)]
    [InlineData("missing",false)]
    [InlineData("malformed",false)]
    public async Task DominioGestionadoExigePruebaLocalExactaVigenteSinRed(string escenario,bool esperado)
    {
        var d=Directory.CreateTempSubdirectory("qa-domain-proof-");
        try
        {
            var dns=new FakeDns();
            var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
                ["TiendaPublicacion:ProveedorHosting"]="hostinger-vps",
                ["TiendaPublicacion:VpsIngressIps"]=Ip,
                ["TiendaPublicacion:VpsManagedDomains"]=Domain,
                ["TiendaPublicacion:VpsManagedProofDirectory"]=d.FullName
            }).Build();
            var v=new HostingerVpsDominioVerifier(new HttpClient(dns),cfg,NullLogger<HostingerVpsDominioVerifier>.Instance);
            var now=DateTimeOffset.UtcNow;
            if(escenario!="missing")
            {
                var path=Path.Combine(d.FullName,Domain+".json");
                var json=JsonSerializer.Serialize(new {
                    domain=escenario=="wrong-domain"?"otro.example.test":Domain,
                    challenge=escenario=="wrong-challenge"?"solqaryn-abcdef0123456789":Proof,
                    ingressIps=new[]{escenario=="wrong-origin"?"8.8.8.8":Ip},
                    verifiedAtUtc=escenario=="expired"?now.AddMinutes(-6):escenario=="future"?now.AddMinutes(1):now.AddSeconds(-2),
                    validUntilUtc=escenario=="expired"?now.AddMinutes(-1):escenario=="long-lease"?now.AddHours(1):now.AddMinutes(3),
                    dnsVerified=true,httpsVerified=escenario!="unverified-https"
                });
                await File.WriteAllTextAsync(path,escenario=="malformed"?"{":json);
            }
            var estado=await v.VincularAsync(Domain,Proof,default);
            Assert.Equal(esperado,estado.DnsAcreditado);
            Assert.Equal(esperado,await v.VerificarAsync(Domain,Proof,default));
            Assert.Equal(0,dns.Calls);
        }
        finally { d.Delete(true); }
    }
}
