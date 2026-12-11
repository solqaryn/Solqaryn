using System.Reflection;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Priority3FileSecurityTests
{
    [Fact]
    public async Task CompraDocumento_RejectsSpoofedPdfBeforeStorage()
    {
        var compraRepository = new Mock<ICompraRepository>();
        compraRepository.Setup(x => x.GetByIdAsync(7))
            .ReturnsAsync(new Compra { Id = 7, NumeroCompra = "COM-000007" });
        var documentoRepository = new Mock<ICompraDocumentoRepository>();
        var storage = new Mock<ICompraDocumentoStorageService>();
        var currentUser = new Mock<ICurrentUserService>();
        var auditoria = new Mock<IAuditoriaService>();
        var httpContextAccessor = new HttpContextAccessor
        {
            HttpContext = new DefaultHttpContext()
        };
        httpContextAccessor.HttpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        var usuarioScope = new Mock<IUsuarioScopeService>();
        usuarioScope
            .Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(Task.CompletedTask);
        var service = new CompraDocumentoService(
            compraRepository.Object,
            documentoRepository.Object,
            storage.Object,
            currentUser.Object,
            auditoria.Object,
            httpContextAccessor,
            usuarioScope.Object,
            permisos.Object);

        var bytes = "<html>not-a-pdf</html>"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UploadAsync(7, archivo));
        Assert.Contains("contenido real", error.Message, StringComparison.OrdinalIgnoreCase);
        storage.Verify(
            x => x.UploadAsync(
                It.IsAny<StorageTenantContext>(),
                It.IsAny<IFormFile>(),
                It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Theory]
    [InlineData("before-save")]
    [InlineData("lost-ack")]
    [InlineData("not-confirmed")]
    [InlineData("confirmed")]
    public async Task CompraDocumento_Upload_CompensatesOnlyBeforePersistenceBegins(string phase)
    {
        var compraRepository = new Mock<ICompraRepository>();
        compraRepository.Setup(x => x.GetByIdAsync(7))
            .ReturnsAsync(new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" });
        var documentoRepository = new Mock<ICompraDocumentoRepository>();
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var http = new DefaultHttpContext();
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        var usuarioScope = new Mock<IUsuarioScopeService>();
        usuarioScope.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(Task.CompletedTask);

        var bytes = "%PDF-1.7 fixture"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };
        var asset = new DocumentoAlmacenado("https://example.invalid/receipt.pdf",
            "solqaryn/compras/empresas/3/receipt.pdf", "raw", "application/pdf", bytes.Length);
        storage.Setup(x => x.UploadAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3), archivo, CancellationToken.None))
            .ReturnsAsync(asset);

        if (phase == "before-save")
        {
            documentoRepository.Setup(x => x.AddAsync(It.IsAny<CompraDocumento>()))
                .ThrowsAsync(new InvalidOperationException("tracking failed"));
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                asset.PublicId, asset.ResourceType, CancellationToken.None)).Returns(Task.CompletedTask);
        }
        else
        {
            documentoRepository.Setup(x => x.AddAsync(It.IsAny<CompraDocumento>()))
                .Callback<CompraDocumento>(document => document.Id = 99).Returns(Task.CompletedTask);
            if (phase == "lost-ack")
                documentoRepository.Setup(x => x.SaveChangesAsync()).ThrowsAsync(new InvalidOperationException("lost ACK"));
            else
                documentoRepository.Setup(x => x.SaveChangesAsync()).ReturnsAsync(phase == "confirmed");
        }

        var service = new CompraDocumentoService(compraRepository.Object, documentoRepository.Object,
            storage.Object, Mock.Of<ICurrentUserService>(), Mock.Of<IAuditoriaService>(),
            new HttpContextAccessor { HttpContext = http }, usuarioScope.Object, permisos.Object);

        if (phase == "confirmed")
            Assert.Equal(99, (await service.UploadAsync(7, archivo)).Id);
        else if (phase == "not-confirmed")
            await Assert.ThrowsAsync<BusinessRuleException>(() => service.UploadAsync(7, archivo));
        else
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.UploadAsync(7, archivo));

        documentoRepository.Verify(x => x.SaveChangesAsync(),
            phase == "before-save" ? Times.Never() : Times.Once());
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), asset.PublicId, asset.ResourceType,
            It.IsAny<CancellationToken>()), phase == "before-save" ? Times.Once() : Times.Never());
    }

    [Theory]
    [InlineData("http://127.0.0.1/internal", false)]
    [InlineData("https://169.254.169.254/latest/meta-data/", false)]
    [InlineData("https://res.cloudinary.com.evil.example/demo/image/upload/file.pdf", false)]
    [InlineData("https://res.cloudinary.com/other-cloud/raw/upload/file.pdf", false)]
    [InlineData("https://user@res.cloudinary.com/demo/raw/upload/file.pdf", false)]
    [InlineData("https://res.cloudinary.com/demo/raw/upload/v1/compras/file.pdf", true)]
    [InlineData("https://res.cloudinary.com/demo/image/upload/v1/compras/file.png", true)]
    public void CompraDocumentoStorage_CloudinaryUrlAllowlistIsFailClosed(string url, bool expected)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Cloudinary:CloudName"] = "demo",
                ["Cloudinary:ApiKey"] = "test-key",
                ["Cloudinary:ApiSecret"] = "test-secret",
                ["Cloudinary:EnvironmentPrefix"] = "dev"
            })
            .Build();
        var service = new CloudinaryCompraDocumentoStorageService(configuration);
        var method = typeof(CloudinaryCompraDocumentoStorageService)
            .GetMethod("EsUrlCloudinaryPermitida", BindingFlags.Instance | BindingFlags.NonPublic);

        Assert.NotNull(method);
        var actual = (bool)method!.Invoke(service, new object[] { url })!;
        Assert.Equal(expected, actual);
    }
}
