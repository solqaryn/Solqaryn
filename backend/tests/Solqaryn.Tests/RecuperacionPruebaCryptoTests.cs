using System.Security.Cryptography;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed class RecuperacionPruebaCryptoTests
{
    [Theory,InlineData(TipoPruebaRecuperacion.Otp),InlineData(TipoPruebaRecuperacion.Enlace)]
    public void ContextoFisicoYProveedor_NoReplayNiCruce(TipoPruebaRecuperacion tipo)
    {
        var h=RandomNumberGenerator.GetBytes(32);var k=RandomNumberGenerator.GetBytes(32);
        var c=new ContextoPruebaRecuperacion(2,1,7,2,5,8,CanalContactoRecuperacion.Correo,Guid.NewGuid(),tipo,RandomNumberGenerator.GetBytes(32));
        var v=RecuperacionPruebaCrypto.Generar(tipo);var digest=RecuperacionPruebaCrypto.Huella(v,c,1,h);
        Assert.True(RecuperacionPruebaCrypto.Verificar(v,digest,c,1,h));
        Assert.False(RecuperacionPruebaCrypto.Verificar(v,digest,c with{EmpresaCuentaId=3,EmpresaEntradaId=3},1,h));
        Assert.False(RecuperacionPruebaCrypto.Verificar(v,digest,c with{RevisionContacto=6},1,h));
        Assert.False(RecuperacionPruebaCrypto.Verificar(v,digest,c with{RevisionCredencial=9},1,h));
        Assert.False(RecuperacionPruebaCrypto.Verificar(v,digest,c with{DesafioId=Guid.NewGuid()},1,h));
        var e=RecuperacionPruebaCrypto.CifrarEntrega(v,c,1,k);
        Assert.Equal(v,RecuperacionPruebaCrypto.AbrirEntrega(e,c,k));
        Assert.ThrowsAny<CryptographicException>(()=>RecuperacionPruebaCrypto.AbrirEntrega(e,c with{EmpresaCuentaId=3,EmpresaEntradaId=3},k));
        e.Tag[0]^=1;
        Assert.ThrowsAny<CryptographicException>(()=>RecuperacionPruebaCrypto.AbrirEntrega(e,c,k));
    }
    [Fact] public void ReferenciaNeutral_NoDependeDeExistencia_YRespetaContexto()
    {
        var key=RandomNumberGenerator.GetBytes(32);var origin=RandomNumberGenerator.GetBytes(32);var nonce=Guid.NewGuid();
        var a=RecuperacionPruebaCrypto.ReferenciaSolicitud(nonce,"persona@example.invalid",CanalContactoRecuperacion.Correo,origin,1,key);
        Assert.Equal(a,RecuperacionPruebaCrypto.ReferenciaSolicitud(nonce,"persona@example.invalid",CanalContactoRecuperacion.Correo,origin,1,key));
        Assert.NotEqual(a,RecuperacionPruebaCrypto.ReferenciaSolicitud(Guid.NewGuid(),"persona@example.invalid",CanalContactoRecuperacion.Correo,origin,1,key));
        Assert.NotEqual(a,RecuperacionPruebaCrypto.ReferenciaSolicitud(nonce,"persona@example.invalid",CanalContactoRecuperacion.Sms,origin,1,key));
        Assert.NotEqual(a,RecuperacionPruebaCrypto.ReferenciaSolicitud(nonce,"persona@example.invalid",CanalContactoRecuperacion.Correo,RandomNumberGenerator.GetBytes(32),1,key));
    }
    [Fact] public void SesionRestringida_NoSeEntregaPorOutbox()
    {
        var c=new ContextoPruebaRecuperacion(0,1,2,0,1,1,CanalContactoRecuperacion.Correo,Guid.NewGuid(),TipoPruebaRecuperacion.SesionRestringida,RandomNumberGenerator.GetBytes(32));
        var v=RecuperacionPruebaCrypto.Generar(c.Tipo);
        Assert.Throws<ArgumentException>(()=>RecuperacionPruebaCrypto.CifrarEntrega(v,c,1,RandomNumberGenerator.GetBytes(32)));
    }
}
