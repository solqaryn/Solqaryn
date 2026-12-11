using System.Net;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCompraDocumentoPrivateRoutingTests
{
    private static readonly StorageTenantContext Tenant =
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(7, 31, 4, "QA", true));
    private static readonly string Own = "solqaryn_qa/solqaryn/compras/empresas/31/privados/" +
        "0123456789abcdef0123456789abcdef.pdf";
    private static CloudinaryCompraDocumentoStorageService Storage(string? prefix)
        => new(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Cloudinary:CloudName"] = "fake-qa",
            ["Cloudinary:ApiKey"] = "fake-key",
            ["Cloudinary:ApiSecret"] = "fake-secret",
            ["Cloudinary:EnvironmentPrefix"] = prefix
        }).Build());

    [Theory]
    [InlineData("solqaryn_dev")]
    [InlineData("solqaryn_prod")]
    [InlineData(null)]
    public async Task PrivateReferences_NoFallbackFueraDeQA(string? prefix)
    {
        var storage = Storage(prefix);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(Tenant, "private:v1:" + Own, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(Tenant, Own, "raw-authenticated", default));
    }

    [Theory]
    [InlineData("solqaryn_qa/solqaryn/compras/empresas/32/privados/0123456789abcdef0123456789abcdef.pdf")]
    [InlineData("solqaryn_qa/solqaryn/compras/empresas/31/privados/../0123456789abcdef0123456789abcdef.pdf")]
    [InlineData("solqaryn_prod/solqaryn/compras/empresas/31/privados/0123456789abcdef0123456789abcdef.pdf")]
    public async Task PrivateReferences_RechazaEmpresaRutaYAmbienteAjenosAntesDeHttp(string locator)
    {
        var storage = Storage("solqaryn_qa");
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            storage.DownloadAsync(Tenant, "private:v1:" + locator, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            storage.DeleteAsync(Tenant, locator, "raw-authenticated", default));
    }

    [Fact]
    public async Task AltaQA_NoUsaUploadPublicoSiLosBytesNoCorresponden()
    {
        var storage = Storage("solqaryn_qa");
        using var bytes = new MemoryStream("invalid pdf"u8.ToArray());
        var file = new FormFile(bytes, 0, bytes.Length, "archivo", "qa.pdf")
        { Headers = new HeaderDictionary(), ContentType = "application/pdf" };
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.UploadAsync(Tenant, file, default));
    }

    [Fact]
    public async Task PrivateReferences_RespetaCancelacionAntesDeHttp()
    {
        var storage = Storage("solqaryn_qa");
        using var canceled = new CancellationTokenSource();
        canceled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            storage.DownloadAsync(Tenant, "private:v1:" + Own, canceled.Token));
    }
}
