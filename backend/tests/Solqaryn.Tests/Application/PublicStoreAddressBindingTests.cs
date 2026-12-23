using Microsoft.AspNetCore.Http;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests.Application;
public sealed class PublicStoreAddressBindingTests
{
    private sealed class Registry : ITiendaDireccionLectura
    {
        public int Calls { get; private set; }
        public Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(ModalidadDireccionTienda modalidad,string clave,DateTime ahoraUtc,CancellationToken ct)
        {
            Calls++;
            var id = clave is "empresa-uno" or "empresa-uno.example.org" ? 1 : clave == "empresa-dos" ? 2 : 0;
            return Task.FromResult<DireccionTiendaResuelta?>(id > 0
                ? new(id,id==1?"empresa-uno":"empresa-dos",modalidad) : null);
        }
    }
    [Theory]
    [InlineData("slug","empresa-uno",1)]
    [InlineData("subdominio","empresa-dos",2)]
    [InlineData("dominio","empresa-uno.example.org",1)]
    public async Task ExplicitAddressResolvesOnlyMatchingTenant(string mode,string address,int expected)
    {
        var http=new DefaultHttpContext();
        http.Request.Method="GET";http.Request.Path="/tienda/cuenta/pedidos/45";
        http.Request.Headers[PublicStoreAddressBinding.ModeHeader]=mode;
        http.Request.Headers[PublicStoreAddressBinding.AddressHeader]=address;
        var registry=new Registry();
        var result=await PublicStoreAddressBinding.ResolveAsync(http,new(registry,TimeProvider.System),default);
        Assert.NotNull(result);Assert.Equal(expected,result.EmpresaId);Assert.Equal(1,registry.Calls);
    }
    [Theory]
    [InlineData("GET","/usuarios","slug","empresa-uno",false)]
    [InlineData("POST","/tienda/bootstrap","slug","empresa-uno",false)]
    [InlineData("GET","/tienda/cuenta","slug","empresa-uno",true)]
    [InlineData("GET","/tienda/cuenta","mal","empresa-uno",false)]
    public async Task ScopeAndInjectedTenantAreDenied(string method,string path,string mode,string address,bool inject)
    {
        var http=new DefaultHttpContext();http.Request.Method=method;http.Request.Path=path;
        http.Request.Headers[PublicStoreAddressBinding.ModeHeader]=mode;http.Request.Headers[PublicStoreAddressBinding.AddressHeader]=address;
        if(inject)http.Request.Headers["X-Empresa-Id"]="2";
        var registry=new Registry();
        Assert.Null(await PublicStoreAddressBinding.ResolveAsync(http,new(registry,TimeProvider.System),default));
        Assert.Equal(0,registry.Calls);
    }
    [Fact]
    public async Task UnknownTenantNotReplacedByLegacy()
    {
        var http=new DefaultHttpContext();http.Request.Method="GET";http.Request.Path="/tienda/productos";
        http.Request.Headers[PublicStoreAddressBinding.ModeHeader]="slug";http.Request.Headers[PublicStoreAddressBinding.AddressHeader]="desconocido";
        var registry=new Registry();Assert.Null(await PublicStoreAddressBinding.ResolveAsync(http,new(registry,TimeProvider.System),default));Assert.Equal(1,registry.Calls);
    }

    [Fact]
    public async Task ScopeBindsToImmutableTenantAndRejectsReassignedAddress()
    {
        var a=new DireccionTiendaResuelta(1,"empresa-uno",ModalidadDireccionTienda.Slug);
        var renamed=new DireccionTiendaResuelta(1,"empresa-nueva",ModalidadDireccionTienda.Dominio);
        var b=new DireccionTiendaResuelta(2,"empresa-uno",ModalidadDireccionTienda.Slug);
        Assert.Equal(a.Ambito,renamed.Ambito);Assert.NotEqual(a.Ambito,b.Ambito);
        var http=new DefaultHttpContext();http.Request.Method="GET";http.Request.Path="/tienda/productos";
        http.Request.Headers[PublicStoreAddressBinding.ModeHeader]="slug";
        http.Request.Headers[PublicStoreAddressBinding.AddressHeader]="empresa-dos";
        http.Request.Headers[PublicStoreAddressBinding.ScopeHeader]=a.Ambito;
        var registry=new Registry();
        Assert.Null(await PublicStoreAddressBinding.ResolveAsync(http,new(registry,TimeProvider.System),default));
        http.Request.Headers[PublicStoreAddressBinding.ScopeHeader]=b.Ambito;
        Assert.Equal(2,(await PublicStoreAddressBinding.ResolveAsync(http,new(registry,TimeProvider.System),default))!.EmpresaId);
    }
}
