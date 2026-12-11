using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public class ProductImageBatchUploadTests
{
    private static StorageTenantContext Tenant() =>
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));

    [Fact]
    public async Task CancelDuringSecondUpload_CompensatesFirstWithIndependentToken()
    {
        using var cancel = new CancellationTokenSource();
        var tenant = Tenant();
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        var first = Mock.Of<IFormFile>();
        var second = Mock.Of<IFormFile>();
        storage.Setup(x => x.UploadAsync(tenant, first, cancel.Token)).ReturnsAsync(("url1", "id1"));
        storage.Setup(x => x.UploadAsync(tenant, second, cancel.Token)).Returns(() =>
        {
            cancel.Cancel();
            return Task.FromCanceled<(string Url, string PublicId)>(cancel.Token);
        });
        storage.Setup(x => x.DeleteAsync(tenant, "id1", CancellationToken.None)).Returns(Task.CompletedTask);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            ProductImageBatchUpload.StageAsync(storage.Object, tenant, new[] { first, second }, cancel.Token));
        storage.Verify(x => x.DeleteAsync(tenant, "id1", CancellationToken.None), Times.Once);
        storage.Verify(x => x.UploadAsync(tenant, first, cancel.Token), Times.Once);
        storage.Verify(x => x.UploadAsync(tenant, second, cancel.Token), Times.Once);
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CleanupFailure_AttemptsAllConfirmedIds_AndFailsClosed()
    {
        var tenant = Tenant();
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        storage.Setup(x => x.DeleteAsync(tenant, "id1", CancellationToken.None))
            .ThrowsAsync(new InvalidOperationException("provider-internal-secret"));
        storage.Setup(x => x.DeleteAsync(tenant, "id2", CancellationToken.None)).Returns(Task.CompletedTask);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ProductImageBatchUpload.CompensateAsync(storage.Object, tenant,
                new[] { ("url1", "id1"), ("url2", "id2") }));
        Assert.DoesNotContain("provider-internal-secret", ex.Message);
        storage.Verify(x => x.DeleteAsync(tenant, "id1", CancellationToken.None), Times.Once);
        storage.Verify(x => x.DeleteAsync(tenant, "id2", CancellationToken.None), Times.Once);
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task SuccessfulBatch_DoesNotDeleteAnything()
    {
        var tenant = Tenant();
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        var first = Mock.Of<IFormFile>();
        var second = Mock.Of<IFormFile>();
        storage.Setup(x => x.UploadAsync(tenant, first, CancellationToken.None)).ReturnsAsync(("url1", "id1"));
        storage.Setup(x => x.UploadAsync(tenant, second, CancellationToken.None)).ReturnsAsync(("url2", "id2"));

        var result = await ProductImageBatchUpload.StageAsync(storage.Object, tenant, new[] { first, second }, CancellationToken.None);
        Assert.Equal(new[] { ("url1", "id1"), ("url2", "id2") }, result);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }


    [Fact]
    public async Task UpdateReplacementUploadFails_LeavesExistingGalleryAndMetadataUntouched()
    {
        var product = new Producto { Id = 11, Nombre = "Original", EmpresaId = 31 };
        var existing = new ProductoImagen { Id = 4, ProductoId = 11, EmpresaId = 31, Url = "old-url", PublicId = "old-id", EsPrincipal = true };
        product.Imagenes.Add(existing);
        var products = new Mock<IProductoRepository>();
        products.Setup(x => x.GetByIdAsync(11)).ReturnsAsync(product);
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));
        var http = new DefaultHttpContext();
        http.Request.Headers["X-Empresa-Id"] = "31";
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        var file = new Mock<IFormFile>();
        file.SetupGet(x => x.Length).Returns(100);
        file.SetupGet(x => x.ContentType).Returns("image/jpeg");
        file.SetupGet(x => x.FileName).Returns("new.jpg");
        storage.Setup(x => x.ValidateDeletion(It.Is<StorageTenantContext>(scope => scope.EmpresaId == 31), "old-url", "old-id"));
        storage.Setup(x => x.UploadAsync(It.Is<StorageTenantContext>(scope => scope.EmpresaId == 31),
            file.Object, CancellationToken.None)).ThrowsAsync(new BusinessRuleException("upload rejected"));
        var service = new ProductoService(products.Object, Mock.Of<ICategoriaRepository>(), storage.Object,
            Mock.Of<ICurrentUserService>(), Mock.Of<IAuditoriaService>(), null,
            new HttpContextAccessor { HttpContext = http }, scopes.Object);
        var dto = new UpdateProductoDto
        {
            Nombre = "Changed",
            ImagenesAEliminarIds = new List<int> { 4 },
            ImagenesNuevas = new List<IFormFile> { file.Object }
        };

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(11, dto));
        Assert.Equal("upload rejected", error.Message);
        Assert.Equal("Original", product.Nombre);
        Assert.Same(existing, Assert.Single(product.Imagenes));
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task UpdateMixedDeletion_RejectsWholeBatchBeforeRemoteEffects(bool foreignOwnership)
    {
        var product = new Producto { Id = 11, Nombre = "Original", EmpresaId = 31 };
        product.Imagenes.Add(new ProductoImagen { Id = 4, ProductoId = 11, EmpresaId = 31, Url = "url1", PublicId = "id1" });
        product.Imagenes.Add(new ProductoImagen { Id = 5, ProductoId = 11, EmpresaId = foreignOwnership ? 32 : 31, Url = "url2", PublicId = "id2" });
        var products = new Mock<IProductoRepository>();
        products.Setup(x => x.GetByIdAsync(11)).ReturnsAsync(product);
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));
        var http = new DefaultHttpContext();
        http.Request.Headers["X-Empresa-Id"] = "31";
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        if (!foreignOwnership)
        {
            storage.Setup(x => x.ValidateDeletion(It.Is<StorageTenantContext>(t => t.EmpresaId == 31), "url1", "id1"));
            storage.Setup(x => x.ValidateDeletion(It.Is<StorageTenantContext>(t => t.EmpresaId == 31), "url2", "id2"))
                .Throws(new BusinessRuleException("invalid locator"));
        }
        var service = new ProductoService(products.Object, Mock.Of<ICategoriaRepository>(), storage.Object,
            Mock.Of<ICurrentUserService>(), Mock.Of<IAuditoriaService>(), null,
            new HttpContextAccessor { HttpContext = http }, scopes.Object);
        var dto = new UpdateProductoDto { Nombre = "Changed", ImagenesAEliminarIds = new List<int> { 4, 5 } };

        if (foreignOwnership)
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UpdateAsync(11, dto));
        else
            await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(11, dto));

        Assert.Equal("Original", product.Nombre);
        Assert.Equal(2, product.Imagenes.Count);
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
        storage.Verify(x => x.UploadAsync(It.IsAny<StorageTenantContext>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    private static IFormFile ValidVariantFile()
    {
        var file = new Mock<IFormFile>();
        file.SetupGet(x => x.Length).Returns(100);
        file.SetupGet(x => x.ContentType).Returns("image/jpeg");
        file.SetupGet(x => x.FileName).Returns("variant.jpg");
        return file.Object;
    }

    private static (Producto Product, ProductoVariante Variant, Mock<IProductoRepository> Products,
        Mock<IImageStorageService> Storage, ProductoVarianteImagenService Service) VariantGallery()
    {
        var product = new Producto { Id = 11, Nombre = "P", EmpresaId = 31 };
        var variant = new ProductoVariante { Id = 21, ProductoId = 11, EmpresaId = 31 };
        var products = new Mock<IProductoRepository>();
        products.Setup(x => x.GetByIdAsync(11)).ReturnsAsync(product);
        var variants = new Mock<IProductoVarianteRepository>();
        variants.Setup(x => x.GetByIdAsync(21)).ReturnsAsync(variant);
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));
        var http = new DefaultHttpContext();
        http.Request.Headers["X-Empresa-Id"] = "31";
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        var service = new ProductoVarianteImagenService(products.Object, variants.Object, storage.Object,
            Mock.Of<ICurrentUserService>(), Mock.Of<IAuditoriaService>(),
            new HttpContextAccessor { HttpContext = http }, scopes.Object);
        return (product, variant, products, storage, service);
    }

    private static ProductoImagen GalleryImage(int id, int? empresaId, bool principal = false) =>
        new() { Id = id, EmpresaId = empresaId, ProductoId = 11, ProductoVarianteId = 21,
            Url = "url" + id, PublicId = "solqaryn/productos/empresas/31/img" + id, EsPrincipal = principal };

    [Theory]
    [InlineData("add", false)]
    [InlineData("principal", false)]
    [InlineData("delete", false)]
    [InlineData("add", true)]
    [InlineData("principal", true)]
    [InlineData("delete", true)]
    public async Task VariantGallery_RejectsForeignVariantOrMixedRowsBeforeEffects(string operation, bool foreignVariant)
    {
        var (product, variant, products, storage, service) = VariantGallery();
        product.Imagenes.Add(GalleryImage(4, 31, true));
        product.Imagenes.Add(GalleryImage(5, foreignVariant ? 31 : 32));
        if (foreignVariant) variant.EmpresaId = 32;

        Func<Task> action = operation switch
        {
            "add" => () => service.AddAsync(11, 21, new[] { ValidVariantFile() }),
            "principal" => () => service.SetPrincipalAsync(11, 21, 5),
            _ => () => service.DeleteAsync(11, 21, 4)
        };
        await Assert.ThrowsAsync<ForbiddenAccessException>(action);
        Assert.Equal(2, product.Imagenes.Count);
        Assert.True(product.Imagenes.Single(x => x.Id == 4).EsPrincipal);
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VariantUpload_InvalidSecondFileRejectsBeforeAnyUpload()
    {
        var (product, _, products, storage, service) = VariantGallery();
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.AddAsync(11, 21, new[] { ValidVariantFile(), Mock.Of<IFormFile>() }));
        Assert.Empty(product.Imagenes);
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VariantPrincipal_AlreadySelectedIsIdempotent()
    {
        var (product, _, products, storage, service) = VariantGallery();
        product.Imagenes.Add(GalleryImage(4, 31, true));
        Assert.True(await service.SetPrincipalAsync(11, 21, 4));
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VariantDeletion_RejectsUnconfirmedLocatorBeforeMutation()
    {
        var (product, _, products, storage, service) = VariantGallery();
        var image = GalleryImage(4, 31, true);
        product.Imagenes.Add(image);
        storage.Setup(x => x.ValidateDeletion(It.Is<StorageTenantContext>(t => t.EmpresaId == 31),
            image.Url, image.PublicId)).Throws(new BusinessRuleException("invalid pair"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.DeleteAsync(11, 21, 4));
        Assert.Same(image, Assert.Single(product.Imagenes));
        products.Verify(x => x.SaveChangesAsync(), Times.Never);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task VariantPrincipal_SaveFalseDoesNotReportSuccess()
    {
        var (product, _, products, storage, service) = VariantGallery();
        product.Imagenes.Add(GalleryImage(4, 31, true));
        product.Imagenes.Add(GalleryImage(5, 31));
        products.Setup(x => x.SaveChangesAsync()).ReturnsAsync(false);
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.SetPrincipalAsync(11, 21, 5));
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VariantSaveAckLost_DoesNotDeletePotentiallyPersistedImage()
    {
        var product = new Producto { Id = 11, Nombre = "P", EmpresaId = 31 };
        var variant = new ProductoVariante { Id = 21, ProductoId = 11, EmpresaId = 31 };
        var products = new Mock<IProductoRepository>();
        products.Setup(x => x.GetByIdAsync(11)).ReturnsAsync(product);
        products.Setup(x => x.SaveChangesAsync()).ThrowsAsync(new InvalidOperationException("lost ACK"));
        var variants = new Mock<IProductoVarianteRepository>();
        variants.Setup(x => x.GetByIdAsync(21)).ReturnsAsync(variant);
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(31, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(7, 31, 4, "Operador", false));
        var http = new DefaultHttpContext();
        http.Request.Headers["X-Empresa-Id"] = "31";
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 31;
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        var file = ValidVariantFile();
        storage.Setup(x => x.UploadAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 31), file, CancellationToken.None))
            .ReturnsAsync(("url", "id"));
        var service = new ProductoVarianteImagenService(products.Object, variants.Object, storage.Object,
            Mock.Of<ICurrentUserService>(), Mock.Of<IAuditoriaService>(),
            new HttpContextAccessor { HttpContext = http }, scopes.Object);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.AddAsync(11, 21, new[] { file }));
        products.Verify(x => x.SaveChangesAsync(), Times.Once);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
