// AUTH04 preparación; no ejecutar hasta cerrar AUTH03.
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed class RecuperacionEnlaceSeguroTests
{
    [Fact]
    public void SlugNoPrincipal_NoRedireccionNiQuery_DominioDistintoRechazado()
    {
        var a=new ContextoRutaRecuperacion(OrigenRecuperacion.Publica,1,ModalidadDireccionTienda.Slug,"empresa-a");
        var b=a with {Modalidad=ModalidadDireccionTienda.Dominio,Direccion="empresa-a.example"};
        var c=a with {Modalidad=ModalidadDireccionTienda.Subdominio};
        var match=RecuperacionEnlaceSeguro.CoincidenciaExacta(a.Huella(),[a,b,c]);
        Assert.Same(a,match);
        var u=RecuperacionEnlaceSeguro.Crear(match!,"solqarynqa.cloud",new("https://solqarynqa-nu.vercel.app/"),Guid.NewGuid(),new string('a',64));
        Assert.Equal("solqarynqa.cloud",u.Host);Assert.Equal("/empresa-a/cuenta",u.AbsolutePath);
        Assert.Empty(u.Query);Assert.StartsWith("#recuperar=",u.Fragment);Assert.DoesNotContain("/tienda",u.AbsolutePath);
        Assert.Null(RecuperacionEnlaceSeguro.CoincidenciaExacta(a.Huella(),[b,c]));
        Assert.Null(RecuperacionEnlaceSeguro.CoincidenciaExacta(a.Huella(),[a,a]));
    }
    [Theory,InlineData(ModalidadDireccionTienda.Subdominio,"empresa-a","empresa-a.solqarynqa.cloud","/acceso"),
     InlineData(ModalidadDireccionTienda.Dominio,"empresa-a.example","empresa-a.example","/acceso"),
     InlineData(ModalidadDireccionTienda.Slug,"empresa-a","solqarynqa.cloud","/empresa-a/acceso")]
    public void AccesoPrivado_ConservaModalidad(ModalidadDireccionTienda modo,string direccion,string host,string path)
    {
        var c=new ContextoRutaRecuperacion(OrigenRecuperacion.PrivadaPersonal,1,modo,direccion);
        var u=RecuperacionEnlaceSeguro.Crear(c,"solqarynqa.cloud",new("https://solqarynqa-nu.vercel.app/"),Guid.NewGuid(),new string('b',64));
        Assert.Equal(host,u.Host);Assert.Equal(path,u.AbsolutePath);Assert.Empty(u.Query);
    }
    [Fact]
    public void NoInyectaOrigenNiRedirect()
    {
        var c=new ContextoRutaRecuperacion(OrigenRecuperacion.Publica,1,ModalidadDireccionTienda.Dominio,"empresa.example/../../malicioso");
        Assert.Throws<ArgumentException>(()=>RecuperacionEnlaceSeguro.Crear(c,"solqarynqa.cloud",new("https://solqarynqa-nu.vercel.app/"),Guid.NewGuid(),new string('b',64)));
        var a=c with {Direccion="empresa.example"};
        Assert.Throws<InvalidOperationException>(()=>RecuperacionEnlaceSeguro.Crear(a,"solqarynqa.cloud",new("https://admin.example/login?return=https://otro.example"),Guid.NewGuid(),new string('b',64)));
    }
}
