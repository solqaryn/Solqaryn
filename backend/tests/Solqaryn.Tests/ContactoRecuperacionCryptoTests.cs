using System.Security.Cryptography;
using Solqaryn.Application.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class ContactoRecuperacionCryptoTests
{
    private static readonly byte[] Key = RandomNumberGenerator.GetBytes(32);
    private static readonly byte[] Hmac = RandomNumberGenerator.GetBytes(32);
    private static ContactoRecuperacionCrypto.Contexto Scope(int empresa,int propietario,Guid? desafio=null,
        CanalContactoRecuperacion canal=CanalContactoRecuperacion.Correo)
        => new(empresa,propietario,canal,PropositoContactoRecuperacion.RecuperarContrasena,desafio);

    [Fact]
    public void CifradoAutenticado_NoCruzaEmpresas_Propietarios_Canal_Desafio()
    {
        const string correo="recuperacion@example.invalid";
        var ctx=Scope(51,7);
        var dato=ContactoRecuperacionCrypto.Cifrar(correo,ctx,1,Key);
        Assert.Equal(correo,ContactoRecuperacionCrypto.Descifrar(dato,ctx,Key));
        Assert.False(System.Text.Encoding.UTF8.GetBytes(correo).SequenceEqual(dato.TextoCifrado));
        Assert.NotEqual(Convert.ToHexString(dato.Nonce),Convert.ToHexString(ContactoRecuperacionCrypto.Cifrar(correo,ctx,1,Key).Nonce));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato,Scope(52,7),Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato,Scope(51,8),Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato,Scope(0,7),Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato,Scope(51,7,canal:CanalContactoRecuperacion.Sms),Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato,Scope(51,7,Guid.NewGuid()),Key));
        var alterado=(byte[])dato.Tag.Clone();alterado[0]^=1;
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato with {Tag=alterado},ctx,Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(dato with {Version=2},ctx,Key));
    }

    [Fact]
    public void Hmac_Comprobante_VinculadoAlDesafio_NoReutilizableEnOtraCuentaOProposito()
    {
        var ctx=Scope(51,7,Guid.NewGuid());var codigo=ContactoRecuperacionCrypto.GenerarComprobante();
        Assert.Matches("^[0-9]{6}$",codigo);
        var huella=ContactoRecuperacionCrypto.HuellaComprobante(codigo,ctx,1,Hmac);
        Assert.Equal(32,huella.Length);
        Assert.True(ContactoRecuperacionCrypto.VerificarComprobante(codigo,huella,ctx,1,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante(codigo=="000000"?"000001":"000000",huella,ctx,1,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante(codigo,huella,Scope(52,7,ctx.DesafioId),1,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante(codigo,huella,Scope(51,8,ctx.DesafioId),1,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante(codigo,huella,Scope(51,7,Guid.NewGuid()),1,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante(codigo,huella,ctx,2,Hmac));
        Assert.False(ContactoRecuperacionCrypto.VerificarComprobante("invalido",huella,ctx,1,Hmac));
    }

    [Fact]
    public void ComprobanteEntregaCorreo_CifradoSeparado_Desafio_Propietario_Empresa_Version()
    {
        var id=Guid.NewGuid();
        var ctx=Scope(51,7,id);
        const string codigo="012345";
        var protegido=ContactoRecuperacionCrypto.CifrarComprobanteEntrega(codigo,ctx,1,Key);
        Assert.Equal(codigo,ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido,ctx,Key));
        Assert.Equal(6,protegido.TextoCifrado.Length);
        Assert.NotEqual(Convert.ToHexString(protegido.Nonce),Convert.ToHexString(ContactoRecuperacionCrypto.CifrarComprobanteEntrega(codigo,ctx,1,Key).Nonce));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.Descifrar(protegido,ctx,Key));
        var datoDestino=ContactoRecuperacionCrypto.Cifrar(codigo,ctx,1,Key);
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(datoDestino,ctx,Key));
        foreach(var ajeno in new[]{Scope(52,7,id),Scope(51,8,id),Scope(0,7,id),Scope(51,7,Guid.NewGuid()),Scope(51,7,id,CanalContactoRecuperacion.Sms)})
            Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido,ajeno,Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido with {Version=2},ctx,Key));
        var tag=(byte[])protegido.Tag.Clone();tag[0]^=1;
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido with {Tag=tag},ctx,Key));
        Assert.ThrowsAny<CryptographicException>(()=>ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido,ctx,Hmac));
        Assert.Throws<ArgumentException>(()=>ContactoRecuperacionCrypto.CifrarComprobanteEntrega(codigo,Scope(51,7),1,Key));
        Assert.Throws<ArgumentException>(()=>ContactoRecuperacionCrypto.CifrarComprobanteEntrega(codigo,Scope(51,7,id,CanalContactoRecuperacion.WhatsApp),1,Key));
    }

    [Theory]
    [InlineData("12345")]
    [InlineData("1234567")]
    [InlineData("12345x")]
    [InlineData("１２３４５６")]
    public void ComprobanteEntregaRechazaFormatoInvalido(string codigo)
        =>Assert.Throws<ArgumentException>(()=>ContactoRecuperacionCrypto.CifrarComprobanteEntrega(codigo,Scope(51,7,Guid.NewGuid()),1,Key));

    [Theory]
    [InlineData("a@example.invalid")]
    [InlineData("A@EXAMPLE.INVALID")]
    public void CorreoCanonicoRespetaLocalPart_Enmascarado(string original)
    {
        var valor=ContactoRecuperacionValidacion.CanonizarCorreo(original);
        Assert.Equal(original[..original.IndexOf('@')]+"@example.invalid",valor);
        Assert.Equal(original[..1]+"***@e***",ContactoRecuperacionValidacion.Enmascarar(CanalContactoRecuperacion.Correo,valor));
        Assert.Equal("+***11",ContactoRecuperacionValidacion.Enmascarar(CanalContactoRecuperacion.WhatsApp,"+50499991111"));
    }

    [Theory]
    [InlineData("Nombre <a@example.invalid>")]
    [InlineData("a@x.invalid\r\nBcc:x@y.invalid")]
    [InlineData("a@")]
    public void CorreoInvalidoNoSeAcepta(string valor)
        => Assert.Throws<ArgumentException>(()=>ContactoRecuperacionValidacion.CanonizarCorreo(valor));
}
