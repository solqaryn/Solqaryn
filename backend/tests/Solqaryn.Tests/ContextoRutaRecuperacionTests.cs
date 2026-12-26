// AUTH-03: candidato local, pendiente de validación causal en QA.
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed class ContextoRutaRecuperacionTests
{
    [Fact] public void HashSeparaEmpresaModalidadDireccionOrigen()
    {
        var a=new ContextoRutaRecuperacion(OrigenRecuperacion.Publica,1,ModalidadDireccionTienda.Slug,"empresa-a");
        Assert.Equal(a.Huella(),a.Huella());
        Assert.NotEqual(Convert.ToHexString(a.Huella()),Convert.ToHexString((a with {EmpresaEntrada=2}).Huella()));
        Assert.NotEqual(Convert.ToHexString(a.Huella()),Convert.ToHexString((a with {Modalidad=ModalidadDireccionTienda.Subdominio}).Huella()));
        Assert.NotEqual(Convert.ToHexString(a.Huella()),Convert.ToHexString((a with {Direccion="empresa-b"}).Huella()));
        Assert.NotEqual(Convert.ToHexString(a.Huella()),Convert.ToHexString((a with {Origen=OrigenRecuperacion.PrivadaPersonal}).Huella()));
        Assert.NotEqual(Convert.ToHexString(a.Huella()),Convert.ToHexString(ResolverRutaRecuperacion.Plataforma().Huella()));
    }
    [Fact] public void NoEmpresaInferida()
    {
        Assert.Throws<ArgumentException>(()=>new ContextoRutaRecuperacion(OrigenRecuperacion.Publica,0,ModalidadDireccionTienda.Slug,"empresa-a").Huella());
        Assert.Throws<ArgumentException>(()=>new ContextoRutaRecuperacion(OrigenRecuperacion.Plataforma,1,null,null).Huella());
    }
}
