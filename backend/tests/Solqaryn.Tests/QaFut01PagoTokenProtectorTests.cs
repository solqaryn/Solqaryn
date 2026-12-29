using System.Security.Cryptography;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFut01PagoTokenProtectorTests
{
    [Fact]
    public void TokenSeCifraConNonceDistintoYAutoridadCompuesta()
    {
        var clave=RandomNumberGenerator.GetBytes(32);using var p=new PagoSandboxTokenProtector("qa-test-v1",clave);
        var a=new AlcancePagoExterno(101,Guid.NewGuid());
        var intent=Guid.NewGuid();const string token="synthetic-token-only";
        var x=p.Cifrar(a,intent,token);var y=p.Cifrar(a,intent,token);
        Assert.False(x.SequenceEqual(y));Assert.Equal(token,p.Descifrar(a,intent,x));Assert.Equal(token,p.Descifrar(a,intent,y));
        Assert.ThrowsAny<CryptographicException>(()=>p.Descifrar(a with{EmpresaId=102},intent,x));
        Assert.ThrowsAny<CryptographicException>(()=>p.Descifrar(a with{CuentaProveedorId=Guid.NewGuid()},intent,x));
        Assert.ThrowsAny<CryptographicException>(()=>p.Descifrar(a,Guid.NewGuid(),x));
        using var otraVersion=new PagoSandboxTokenProtector("qa-test-v2",clave);
        Assert.ThrowsAny<CryptographicException>(()=>otraVersion.Descifrar(a,intent,x));
        x[30]^=1;Assert.ThrowsAny<CryptographicException>(()=>p.Descifrar(a,intent,x));
    }
    [Fact]
    public void RechazaClaveInvalidaSobreYTokenNoValido()
    {
        Assert.Throws<ArgumentException>(()=>new PagoSandboxTokenProtector("qa-test-v1",new byte[16]));
        using var p=new PagoSandboxTokenProtector("qa-test-v1",RandomNumberGenerator.GetBytes(32));
        var a=new AlcancePagoExterno(101,Guid.NewGuid());var intent=Guid.NewGuid();
        Assert.Throws<ArgumentException>(()=>p.Cifrar(a,intent,"invalid|token"));
        Assert.Throws<CryptographicException>(()=>p.Descifrar(a,intent,new byte[20]));
    }
}
