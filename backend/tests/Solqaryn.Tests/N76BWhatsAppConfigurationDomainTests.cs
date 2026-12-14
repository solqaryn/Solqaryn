using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class N76BWhatsAppConfigurationDomainTests
{
    [Fact]
    public void Configuracion_EsTenantScopedYNoExponeSecretosEnClaro()
    {
        var configuracion = new ConfiguracionWhatsAppEmpresa(
            empresaId: 73,
            numeroTelefonoE164: "+50499990000",
            tokenSecretoReferencia: "vault://tenant-73/whatsapp/access-token",
            webhookSecretoReferencia: "vault://tenant-73/whatsapp/webhook-secret");

        Assert.Equal(73, configuracion.EmpresaId);
        Assert.Equal("+50499990000", configuracion.NumeroTelefonoE164);
        Assert.Equal("vault://tenant-73/whatsapp/access-token", configuracion.TokenSecretoReferencia);
        Assert.Equal("vault://tenant-73/whatsapp/webhook-secret", configuracion.WebhookSecretoReferencia);
        Assert.True(configuracion.Activa);
        Assert.Equal(1, configuracion.Version);

        Assert.Null(typeof(ConfiguracionWhatsAppEmpresa).GetProperty("Token"));
        Assert.Null(typeof(ConfiguracionWhatsAppEmpresa).GetProperty("AccessToken"));
        Assert.Null(typeof(ConfiguracionWhatsAppEmpresa).GetProperty("WebhookSecret"));
        Assert.Null(typeof(ConfiguracionWhatsAppEmpresa).GetProperty("WebhookSecreto"));
    }

    [Fact]
    public void Configuracion_RechazaTenantTelefonoYReferenciasInvalidas()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new ConfiguracionWhatsAppEmpresa(
            0, "+50499990000", "vault://token", "vault://webhook"));

        Assert.Throws<ArgumentException>(() => new ConfiguracionWhatsAppEmpresa(
            73, "99990000", "vault://token", "vault://webhook"));

        Assert.Throws<ArgumentException>(() => new ConfiguracionWhatsAppEmpresa(
            73, "+50499990000", "token-en-claro", "vault://webhook"));

        Assert.Throws<ArgumentException>(() => new ConfiguracionWhatsAppEmpresa(
            73, "+50499990000", "vault://token", "secreto-en-claro"));
    }

    [Fact]
    public void Reconfigurar_NormalizaYAvanzaVersionSinCambiarTenant()
    {
        var configuracion = new ConfiguracionWhatsAppEmpresa(
            73,
            "+50499990000",
            "vault://tenant-73/whatsapp/access-token-v1",
            "vault://tenant-73/whatsapp/webhook-secret-v1");

        configuracion.Reconfigurar(
            " +50499991111 ",
            " vault://tenant-73/whatsapp/access-token-v2 ",
            " vault://tenant-73/whatsapp/webhook-secret-v2 ");

        Assert.Equal(73, configuracion.EmpresaId);
        Assert.Equal("+50499991111", configuracion.NumeroTelefonoE164);
        Assert.Equal("vault://tenant-73/whatsapp/access-token-v2", configuracion.TokenSecretoReferencia);
        Assert.Equal("vault://tenant-73/whatsapp/webhook-secret-v2", configuracion.WebhookSecretoReferencia);
        Assert.Equal(2, configuracion.Version);
    }

    [Theory]
    [InlineData("+12345678", "+12345678")]
    [InlineData("+123456789012345", "+123456789012345")]
    [InlineData(" +50499990000 ", "+50499990000")]
    public void Configuracion_AceptaLimitesE164AsciiYNormaliza(string entrada, string esperado)
    {
        var creada = new ConfiguracionWhatsAppEmpresa(73, entrada, "vault://token", "vault://webhook");
        Assert.Equal(esperado, creada.NumeroTelefonoE164);

        var existente = new ConfiguracionWhatsAppEmpresa(73, "+50499991111", "vault://token", "vault://webhook");
        existente.Reconfigurar(entrada, "vault://token-v2", "vault://webhook-v2");
        Assert.Equal(esperado, existente.NumeroTelefonoE164);
        Assert.Equal(73, existente.EmpresaId);
        Assert.Equal(2L, existente.Version);
    }

    [Theory]
    [InlineData("")]
    [InlineData("12345678")]
    [InlineData("+1234567")]
    [InlineData("+1234567890123456")]
    [InlineData("+12345678A")]
    [InlineData("+1234 5678")]
    [InlineData("+1234567\u0668")]
    [InlineData("+\uFF11\uFF12\uFF13\uFF14\uFF15\uFF16\uFF17\uFF18")]
    [InlineData("\uFF0B12345678")]
    public void Configuracion_RechazaFormatoNoE164SinCambiarEstado(string entrada)
    {
        Assert.Throws<ArgumentException>(() =>
            new ConfiguracionWhatsAppEmpresa(73, entrada, "vault://token", "vault://webhook"));

        var existente = new ConfiguracionWhatsAppEmpresa(73, "+50499990000", "vault://token", "vault://webhook");
        Assert.Throws<ArgumentException>(() =>
            existente.Reconfigurar(entrada, "vault://token-v2", "vault://webhook-v2"));
        Assert.Equal("+50499990000", existente.NumeroTelefonoE164);
        Assert.Equal("vault://token", existente.TokenSecretoReferencia);
        Assert.Equal("vault://webhook", existente.WebhookSecretoReferencia);
        Assert.Equal(73, existente.EmpresaId);
        Assert.True(existente.Activa);
        Assert.Equal(1L, existente.Version);
    }
}
