using System.Security.Cryptography;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class DocumentoPrivadoCryptoTests
{
    [Fact]
    public void CifraDistintoYConservaHuellaDentroDelAmbito()
    {
        var k=RandomNumberGenerator.GetBytes(32);var h=RandomNumberGenerator.GetBytes(32);
        var uno=DocumentoPrivadoCrypto.Cifrar("AB0012",1,2,3,"cliente",1,k,h);
        var dos=DocumentoPrivadoCrypto.Cifrar("AB0012",1,2,4,"cliente",2,k,h);
        Assert.Equal(uno.Huella,dos.Huella);
        Assert.NotEqual(uno.Nonce,dos.Nonce);
        Assert.Equal("AB0012",DocumentoPrivadoCrypto.Descifrar(uno,1,2,3,"cliente",k));
        Assert.ThrowsAny<CryptographicException>(()=>DocumentoPrivadoCrypto.Descifrar(uno,1,2,4,"cliente",k));
        Assert.ThrowsAny<CryptographicException>(()=>DocumentoPrivadoCrypto.Descifrar(uno,2,2,3,"cliente",k));
        Assert.ThrowsAny<CryptographicException>(()=>DocumentoPrivadoCrypto.Descifrar(uno,1,3,3,"cliente",k));
    }
    [Fact]
    public void DistintoPaisTipoEmpresaOIdentidadPrivadaNoCoincide()
    {
        var k=RandomNumberGenerator.GetBytes(32);var h=RandomNumberGenerator.GetBytes(32);
        var a=DocumentoPrivadoCrypto.Cifrar("1230",1,1,1,"cliente",1,k,h);
        var b=DocumentoPrivadoCrypto.Cifrar("1230",1,2,1,"cliente",1,k,h);
        var c=DocumentoPrivadoCrypto.Cifrar("1230",2,1,1,"cliente",1,k,h);
        var usuarioA=DocumentoPrivadoCrypto.Cifrar("1230",0,1,1,"usuario",1,k,h);
        var usuarioB=DocumentoPrivadoCrypto.Cifrar("1230",0,1,2,"usuario",1,k,h);
        Assert.NotEqual(a.Huella,b.Huella);Assert.NotEqual(a.Huella,c.Huella);
        Assert.NotEqual(usuarioA.Huella,usuarioB.Huella);
        Assert.Throws<ArgumentException>(()=>DocumentoPrivadoCrypto.Cifrar("1230",1,1,1,"usuario",1,k,h));
        Assert.Throws<CryptographicException>(()=>DocumentoPrivadoCrypto.Cifrar("1230",1,1,1,"cliente",1,k,k));
    }
}
