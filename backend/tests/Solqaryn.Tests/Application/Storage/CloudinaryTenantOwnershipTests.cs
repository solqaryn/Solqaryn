using CloudinaryDotNet.Actions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Moq;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class CloudinaryTenantOwnershipTests
{
    [Theory]
    [InlineData("foto", true)]
    [InlineData("otra", false)]
    public void ValidateDeletion_RequiresExactPersistedPairWithoutNetwork(string id, bool allowed)
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        const string url = "https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/31/foto.jpg";
        var publicId = "solqaryn/productos/empresas/31/" + id;
        if (allowed)
            storage.ValidateDeletion(tenant, url, publicId);
        else
            Assert.Throws<BusinessRuleException>(() => storage.ValidateDeletion(tenant, url, publicId));
    }

    [Fact]
    public async Task DeleteAsync_PublicIdDeOtraEmpresa_FallaCerradoAntesDelProveedor()
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        var exception = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(
                tenant,
                "solqaryn/productos/empresas/32/producto-otro-tenant",
                CancellationToken.None));

        Assert.Contains("no pertenece", exception.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData("solqaryn/productos/empresas/31/../32/img")]
    [InlineData("solqaryn/productos/empresas/31/%2Fimg")]
    [InlineData("solqaryn/productos/empresas/31/sub\\img")]
    [InlineData("solqaryn/productos/empresas/31//img")]
    [InlineData("solqaryn/productos/empresas/31/")]
    [InlineData(" solqaryn/productos/empresas/31/img")]
    [InlineData("solqaryn/productos/empresas/31/img#fragment")]
    public async Task DeleteAsync_PublicIdNoCanonico_RechazaAntesDeProveedor(string publicId)
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(tenant, publicId, cancellation.Token));
    }

    [Theory]
    [InlineData("solqaryn/compras/empresas/31/../32/factura.pdf")]
    [InlineData("solqaryn/compras/empresas/31/%2Ffactura.pdf")]
    [InlineData("solqaryn/compras/empresas/31/sub\\factura.pdf")]
    [InlineData("solqaryn/compras/empresas/31//factura.pdf")]
    [InlineData("solqaryn/compras/empresas/31/")]
    [InlineData("/solqaryn/compras/empresas/31/factura.pdf")]
    [InlineData("solqaryn/compras/empresas/31/factura.pdf?other=1")]
    public async Task CompraDeleteAsync_PublicIdNoCanonico_RechazaAntesDeProveedor(string publicId)
    {
        var storage = CrearCompraStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(tenant, publicId, "raw", cancellation.Token));
    }

    [Fact]
    public async Task DeleteAsync_PublicIdsCanonicos_PasanOwnershipSinRed()
    {
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            CrearStorage().DeleteAsync(tenant,
                "solqaryn/productos/empresas/31/subfolder/img", cancellation.Token));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            CrearCompraStorage().DeleteAsync(tenant,
                "solqaryn/compras/empresas/31/subfolder/factura.pdf", "raw", cancellation.Token));
    }

    [Fact]
    public async Task DeleteAsync_CrossTenant_RegistraDenySafeSinLocatorNiSecretos()
    {
        var logger = new CapturingLogger<CloudinaryImageStorageService>();
        var storage = CrearStorage(logger);
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        const string locatorAjeno = "solqaryn/productos/empresas/32/producto-otro-tenant";

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(tenant, locatorAjeno, CancellationToken.None));

        var audit = Assert.Single(logger.Messages);
        Assert.Contains("TENANT_STORAGE_AUDIT", audit, StringComparison.Ordinal);
        Assert.Contains("DENY_SAFE", audit, StringComparison.Ordinal);
        Assert.Contains("TENANT_LOCATOR_MISMATCH", audit, StringComparison.Ordinal);
        Assert.DoesNotContain(locatorAjeno, audit, StringComparison.Ordinal);
        Assert.DoesNotContain("unit-test-secret", audit, StringComparison.Ordinal);
        Assert.DoesNotContain("empresas/32", audit, StringComparison.Ordinal);
    }

    [Fact]
    public async Task DownloadAsync_UrlDeOtraEmpresa_FallaCerradoAntesDeHttp()
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        var exception = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(
                tenant,
                "https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/32/producto.jpg",
                CancellationToken.None));

        Assert.Contains("no pertenece", exception.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData("http://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/31/a.jpg")]
    [InlineData("not-a-url")]
    [InlineData("https://example.test/unit-test/image/upload/v1/solqaryn/productos/empresas/31/a.jpg")]
    [InlineData("https://res.cloudinary.com/otra-cuenta/image/upload/v1/solqaryn/productos/empresas/31/a.jpg")]
    public async Task DownloadAsync_LocatorNoAutorizado_FallaCerrado(string locator)
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(tenant, locator, CancellationToken.None));
    }

    [Fact]
    public async Task DownloadAsync_ImagenDevRegistradaEnDirectorioAnterior_PasaValidacionTenantSinRed()
    {
        var storage = new CloudinaryImageStorageService(CrearConfiguracionDev());
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancelacion = new CancellationTokenSource();
        cancelacion.Cancel();

        // La cancelacion ocurre DESPUES del chequeo del locator: ninguna descarga de red.
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            storage.DownloadAsync(
                tenant,
                "https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/img.jpg",
                cancelacion.Token));
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_prod/origen-anterior/productos/empresas/31/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_qa/origen-anterior/productos/empresas/31/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/32/img.jpg")]
    [InlineData("https://res.cloudinary.com/otra-cuenta/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/img.jpg")]
    [InlineData("http://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/compras/empresas/31/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/subcarpeta/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/img.svg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_dev/origen-anterior/productos/empresas/31/img.jpg?source=otro")]
    public async Task DownloadAsync_ImagenDevDeOrigenNoAutorizado_FallaCerrado(string locator)
    {
        var storage = new CloudinaryImageStorageService(CrearConfiguracionDev());
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancelacion = new CancellationTokenSource();
        cancelacion.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(tenant, locator, cancelacion.Token));
    }

    [Fact]
    public async Task DownloadAsync_CarpetaAnteriorNoAbreOtrosEntornos()
    {
        var storage = new CloudinaryImageStorageService(CrearConfiguracionConPrefijo("solqaryn_qa"));
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancelacion = new CancellationTokenSource();
        cancelacion.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(
                tenant,
                "https://res.cloudinary.com/unit-test/image/upload/v1790367580/solqaryn_qa/origen-anterior/productos/empresas/31/img.jpg",
                cancelacion.Token));
    }

    [Fact]
    public async Task DeleteAsync_CarpetaAnteriorNoAmpliaPermisosDeBorrado()
    {
        var storage = new CloudinaryImageStorageService(CrearConfiguracionDev());
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(
                tenant,
                "solqaryn_dev/origen-anterior/productos/empresas/31/img",
                CancellationToken.None));
    }

    [Fact]
    public async Task CompraDeleteAsync_PublicIdDeOtraEmpresa_FallaCerradoAntesDelProveedor()
    {
        var storage = CrearCompraStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        var exception = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(
                tenant,
                "solqaryn/compras/empresas/32/comprobante-otro-tenant",
                "raw",
                CancellationToken.None));

        Assert.Contains("no pertenece", exception.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task CompraDeleteAsync_CrossTenant_RegistraDenySafeSinLocatorNiSecretos()
    {
        var logger = new CapturingLogger<CloudinaryCompraDocumentoStorageService>();
        var storage = CrearCompraStorage(logger);
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        const string locatorAjeno = "solqaryn/compras/empresas/32/comprobante-otro-tenant";

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DeleteAsync(tenant, locatorAjeno, "raw", CancellationToken.None));

        var audit = Assert.Single(logger.Messages);
        Assert.Contains("TENANT_STORAGE_AUDIT", audit, StringComparison.Ordinal);
        Assert.Contains("DENY_SAFE", audit, StringComparison.Ordinal);
        Assert.Contains("TENANT_LOCATOR_MISMATCH", audit, StringComparison.Ordinal);
        Assert.DoesNotContain(locatorAjeno, audit, StringComparison.Ordinal);
        Assert.DoesNotContain("unit-test-secret", audit, StringComparison.Ordinal);
        Assert.DoesNotContain("empresas/32", audit, StringComparison.Ordinal);
    }

    [Fact]
    public async Task CompraDownloadAsync_UrlDeOtraEmpresa_FallaCerradoAntesDeHttp()
    {
        var storage = CrearCompraStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);

        var exception = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(
                tenant,
                "https://res.cloudinary.com/unit-test/raw/upload/v1/solqaryn/compras/empresas/32/factura.pdf",
                CancellationToken.None));

        Assert.Contains("no pertenece", exception.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/raw/upload/v1/solqaryn/compras/empresas/32/solqaryn/compras/empresas/31/factura.pdf")]
    [InlineData("https://res.cloudinary.com/unit-test/raw/upload/v1/solqaryn/compras/empresas/31/sub%2Fforeign.pdf")]
    [InlineData("https://res.cloudinary.com/unit-test/raw/upload/v1/solqaryn/compras/empresas/31/factura.pdf?source=otro")]
    public async Task CompraDownloadAsync_LocatorNoCanonico_FallaAntesDeHttp(string locator)
    {
        var storage = CrearCompraStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(tenant, locator, cancellation.Token));
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/raw/upload/v1/solqaryn/compras/empresas/31/factura.pdf")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/solqaryn/compras/empresas/31/imagen.jpg")]
    public async Task CompraDownloadAsync_LocatorCanonico_PasaOwnershipSinRed(string locator)
    {
        var storage = CrearCompraStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            storage.DownloadAsync(tenant, locator, cancellation.Token));
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/32/solqaryn/productos/empresas/31/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/31/sub%2Fforeign.jpg")]
    public async Task DownloadAsync_LocatorNoCanonico_FallaAntesDeHttp(string locator)
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            storage.DownloadAsync(tenant, locator, cancellation.Token));
    }

    [Fact]
    public async Task DownloadAsync_ImagenCanonica_PasaOwnershipSinRed()
    {
        var storage = CrearStorage();
        var tenant = CrearScope(usuarioId: 7, empresaId: 31, rolId: 4);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            storage.DownloadAsync(tenant,
                "https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/empresas/31/img.jpg",
                cancellation.Token));
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/foreign/solqaryn/productos/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/sub%2Fforeign.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/img.jpg?other=1")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/img.jpg#other")]
    public async Task DownloadAsync_ProductoAdministrado_LocatorNoCanonico_FallaAntesDeHttp(string locator)
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        var context = new DefaultHttpContext { RequestAborted = cancellation.Token };
        var storage = new CloudinaryImageStorageService(CrearConfiguracion(),
            new HttpContextAccessor { HttpContext = context });
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.DownloadAsync(locator));
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v1/solqaryn/productos/img.jpg")]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/solqaryn/productos/img.jpg")]
    public async Task DownloadAsync_ProductoAdministrado_LegacyCanonico_PasaValidacionSinRed(string locator)
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        var context = new DefaultHttpContext { RequestAborted = cancellation.Token };
        var storage = new CloudinaryImageStorageService(CrearConfiguracion(),
            new HttpContextAccessor { HttpContext = context });
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => storage.DownloadAsync(locator));
    }

    [Fact]
    public async Task ResolverStorageTenant_ContextoSolicitadoSinMembresia_FallaCerrado()
    {
        var httpContext = new DefaultHttpContext();
        httpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "31";
        var accessor = new HttpContextAccessor { HttpContext = httpContext };
        var scopes = new Mock<IUsuarioScopeService>();
        scopes
            .Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync((UsuarioTenantScopeActual?)null);

        var exception = await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            StorageTenantContextResolver.ResolverRequeridoAsync(
                accessor,
                scopes.Object,
                CancellationToken.None));

        Assert.Contains("membresía activa", exception.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ResolverStorageTenant_MembresiaActiva_UsaEmpresaYUsuarioVerificados()
    {
        var httpContext = new DefaultHttpContext();
        httpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "31";
        var accessor = new HttpContextAccessor { HttpContext = httpContext };
        var scopes = new Mock<IUsuarioScopeService>();
        scopes
            .Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));

        var tenant = await StorageTenantContextResolver.ResolverRequeridoAsync(
            accessor,
            scopes.Object,
            CancellationToken.None);

        Assert.Equal(31, tenant.EmpresaId);
        Assert.Equal(7, tenant.UsuarioId);
        Assert.Equal("empresas/31", tenant.TenantPrefix);
    }

    [Fact]
    public async Task ResolverStorageTenant_DosMembresias_ProhibeCambiarHeaderFueraDelRbac()
    {
        var http = new DefaultHttpContext();
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "32";
        var accessor = new HttpContextAccessor { HttpContext = http };
        var scope = new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        // Aunque este usuario también sea administrador de B, la acción
        // fue autorizada bajo A. No se consulta siquiera la membresía B.
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            StorageTenantContextResolver.ResolverRequeridoAsync(
                accessor, scope.Object, CancellationToken.None));
        scope.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ResolverStorageTenant_ScopeConEmpresaInconsistente_Rechazado()
    {
        var http = new DefaultHttpContext();
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "31";
        var scope = new Mock<IUsuarioScopeService>();
        scope.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 32, 1, "Administrador B", true));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            StorageTenantContextResolver.ResolverRequeridoAsync(
                new HttpContextAccessor { HttpContext = http }, scope.Object));
    }

    [Fact]
    public async Task ResolverStorageTenant_RbacCoincideConMembresia_PermiteDescargaPropia()
    {
        var http = new DefaultHttpContext();
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "31";
        var scope = new Mock<IUsuarioScopeService>();
        scope.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 1, "Operador A", false));

        var tenant = await StorageTenantContextResolver.ResolverRequeridoAsync(
            new HttpContextAccessor { HttpContext = http }, scope.Object);
        Assert.Equal(31, tenant.EmpresaId);
        Assert.Equal("empresas/31", tenant.TenantPrefix);
    }


    private const string ProductFolder = "solqaryn/productos/empresas/31";
    private const string ProductId = ProductFolder + "/foto.v2";
    private const string ProductUrl = "https://res.cloudinary.com/unit-test/image/upload/v12/" + ProductId + ".jpg";

    [Fact]
    public void ProductUpload_ConfirmedMatchingTenantAndDottedPublicId_Accepted()
    {
        ProductImageProviderConfirmation.RequireConfirmedLocator(ProductUrl, ProductId, "unit-test", ProductFolder);
    }

    [Theory]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v12/solqaryn/productos/empresas/32/foto.v2.jpg", ProductId)]
    [InlineData(ProductUrl, "solqaryn/productos/empresas/32/foto.v2")]
    [InlineData(ProductUrl, ProductFolder + "/other")]
    [InlineData("https://res.cloudinary.com/other/image/upload/v12/" + ProductId + ".jpg", ProductId)]
    [InlineData("https://res.cloudinary.com/unit-test/raw/upload/v12/" + ProductId + ".jpg", ProductId)]
    [InlineData("https://evil.example/unit-test/image/upload/v12/" + ProductId + ".jpg", ProductId)]
    [InlineData(ProductUrl + "?private=token", ProductId)]
    [InlineData("https://res.cloudinary.com/unit-test/image/upload/v12/" + ProductFolder + "/nested%2Ffoto.v2.jpg", ProductFolder + "/nested/foto.v2")]
    public void ProductUpload_InconsistentProviderIdentity_Rejected(string url, string id)
    {
        Assert.Throws<BusinessRuleException>(() =>
            ProductImageProviderConfirmation.RequireConfirmedLocator(url, id, "unit-test", ProductFolder));
    }

    [Fact]
    public async Task ProductUpload_NoCancellation_ReturnsConfirmedWithoutCompensation()
    {
        var calls = 0;
        var result = await ProductImageProviderConfirmation.CompleteUploadAsync(
            (ProductUrl, ProductId), _ => { calls++; return Task.CompletedTask; }, CancellationToken.None);
        Assert.Equal((ProductUrl, ProductId), result);
        Assert.Equal(0, calls);
    }

    [Fact]
    public async Task ProductUpload_CancelledAfterProvider_CompensatesExactIdBeforeCancellation()
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        var calls = 0;
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            ProductImageProviderConfirmation.CompleteUploadAsync((ProductUrl, ProductId), id =>
            {
                Assert.Equal(ProductId, id);
                calls++;
                return Task.CompletedTask;
            }, cancellation.Token));
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task ProductUpload_AmbiguousCompensation_PropagatesFailureNotCancellation()
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ProductImageProviderConfirmation.CompleteUploadAsync((ProductUrl, ProductId), _ =>
            {
                ProductImageProviderConfirmation.RequireConfirmedDeletion(new DeletionResult { Result = "not found" });
                return Task.CompletedTask;
            }, cancellation.Token));
    }

    [Fact]
    public void ProductDelete_ConfirmedOk_Accepted()
    {
        ProductImageProviderConfirmation.RequireConfirmedDeletion(new DeletionResult { Result = "ok" });
    }

    [Theory]
    [InlineData("not found")]
    [InlineData("error")]
    [InlineData("OK")]
    [InlineData("")]
    public void ProductDelete_AmbiguousOrFailedProviderResponse_Rejected(string result)
    {
        Assert.Throws<BusinessRuleException>(() =>
            ProductImageProviderConfirmation.RequireConfirmedDeletion(new DeletionResult { Result = result }));
    }

    [Fact]
    public void ProductDelete_NoProviderResponse_Rejected()
    {
        Assert.Throws<BusinessRuleException>(() => ProductImageProviderConfirmation.RequireConfirmedDeletion(null));
    }

    private static CloudinaryImageStorageService CrearStorage(
        ILogger<CloudinaryImageStorageService>? logger = null) =>
        new(CrearConfiguracion(), logger: logger);

    private static CloudinaryCompraDocumentoStorageService CrearCompraStorage(
        ILogger<CloudinaryCompraDocumentoStorageService>? logger = null) =>
        new(CrearConfiguracion(), logger: logger);

    private static IConfiguration CrearConfiguracion() =>
        CrearConfiguracionConPrefijo(null);

    private static IConfiguration CrearConfiguracionDev() =>
        CrearConfiguracionConPrefijo("solqaryn_dev");

    private static IConfiguration CrearConfiguracionConPrefijo(string? prefijo) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Cloudinary:CloudName"] = "unit-test",
                ["Cloudinary:ApiKey"] = "unit-test-key",
                ["Cloudinary:ApiSecret"] = "unit-test-secret",
                ["Cloudinary:EnvironmentPrefix"] = prefijo
            })
            .Build();

    private static StorageTenantContext CrearScope(int usuarioId, int empresaId, int rolId)
    {
        var membresia = new UsuarioEmpresa(usuarioId, empresaId, rolId);
        var tenant = ContextoTenantActual.DesdeMembresia(membresia, usuarioId, empresaId);
        return StorageTenantContext.Desde(tenant);
    }

    private sealed class CapturingLogger<T> : ILogger<T>
    {
        public List<string> Messages { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Messages.Add(formatter(state, exception));
        }
    }
}
