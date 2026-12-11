using System.Reflection;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Priority3FileSecurityTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CompraDocumento_RegistroIncierto_NoEliminaArchivo(bool exception)
    {
        var (service, repository, storage) = CrearServicioDocumentos();
        var bytes = "%PDF-1.7 test"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "prueba.pdf")
        {
            Headers = new HeaderDictionary(), ContentType = "application/pdf"
        };
        storage.Setup(x => x.UploadAsync(It.IsAny<StorageTenantContext>(), archivo, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentoAlmacenado("https://example.invalid/prueba.pdf", "prueba", "raw", "application/pdf", bytes.Length));
        if (exception)
            repository.Setup(x => x.SaveChangesAsync()).ThrowsAsync(new InvalidOperationException("Respuesta de persistencia perdida"));
        else
            repository.Setup(x => x.SaveChangesAsync()).ReturnsAsync(false);

        if (exception)
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.UploadAsync(7, archivo));
        else
            await Assert.ThrowsAsync<ConflictException>(() => service.UploadAsync(7, archivo));
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task CompraDocumento_RetiroSinPersistencia_NoEliminaArchivo()
    {
        var (service, repository, storage) = CrearServicioDocumentos();
        repository.Setup(x => x.GetByIdAsync(7, 9)).ReturnsAsync(DocumentoParaRetirar());
        repository.Setup(x => x.SaveChangesAsync()).ReturnsAsync(false);
        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(7, 9));
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task CompraDocumento_RetiroInterrumpido_ReintentoSoloLimpieza()
    {
        var (service, repository, storage) = CrearServicioDocumentos();
        var documento = DocumentoParaRetirar();
        repository.Setup(x => x.GetByIdAsync(7, 9)).ReturnsAsync(() => documento.Eliminado ? null : documento);
        repository.Setup(x => x.GetRetiradoParaLimpiezaAsync(7, 9)).ReturnsAsync(() => documento.Eliminado ? documento : null);
        repository.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        storage.SetupSequence(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), "prueba", "raw", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new BusinessRuleException("Limpieza interrumpida"))
            .Returns(Task.CompletedTask);
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.DeleteAsync(7, 9));
        Assert.True(documento.Eliminado);
        Assert.True(await service.DeleteAsync(7, 9));
        repository.Verify(x => x.SaveChangesAsync(), Times.Once);
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), "prueba", "raw", It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task CompraDocumento_LimpiezaConIdentidadAjena_SeRechaza()
    {
        var (service, repository, storage) = CrearServicioDocumentos();
        var documento = DocumentoParaRetirar();
        documento.CompraId = 8;
        documento.Eliminado = true;
        repository.Setup(x => x.GetRetiradoParaLimpiezaAsync(7, 9)).ReturnsAsync(documento);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DeleteAsync(7, 9));
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData("ok", false, true)]
    [InlineData("not found", false, true)]
    [InlineData("error", false, false)]
    [InlineData(null, false, false)]
    [InlineData("ok", true, false)]
    public void CompraDocumento_AcuseRetiro_ExigeConfirmacion(string? resultado, bool error, bool valido)
    {
        if (valido) CloudinaryCompraDocumentoStorageService.ValidarAcuseRetiro(resultado, error);
        else Assert.Throws<BusinessRuleException>(() => CloudinaryCompraDocumentoStorageService.ValidarAcuseRetiro(resultado, error));
    }

    [Theory]
    [InlineData("text/html", 12)]
    [InlineData("application/pdf", 11)]
    public async Task CompraDocumento_DescargaInconsistente_NoEntregaContenido(string tipo, int longitud)
    {
        var (service, repository, storage) = CrearServicioDocumentos();
        var documento = DocumentoParaRetirar();
        repository.Setup(x => x.GetByIdAsync(7, 9)).ReturnsAsync(documento);
        var stream = new MemoryStream(new byte[longitud]);
        storage.Setup(x => x.DownloadAsync(It.IsAny<StorageTenantContext>(), documento.Url, It.IsAny<CancellationToken>()))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(stream, tipo));
        await Assert.ThrowsAsync<ConflictException>(() => service.DownloadAsync(7, 9));
        Assert.False(stream.CanRead);
    }

    private static CompraDocumento DocumentoParaRetirar() => new()
    {
        Id = 9, CompraId = 7, NombreOriginal = "prueba.pdf", ContentType = "application/pdf",
        SizeBytes = 12, PublicId = "prueba", ResourceType = "raw", Url = "https://example.invalid/prueba.pdf"
    };

    private static (CompraDocumentoService Service, Mock<ICompraDocumentoRepository> Repository,
        Mock<ICompraDocumentoStorageService> Storage) CrearServicioDocumentos()
    {
        var compra = new Mock<ICompraRepository>();
        compra.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(new Compra { Id = 7, NumeroCompra = "COM-000007" });
        var repository = new Mock<ICompraDocumentoRepository>();
        var storage = new Mock<ICompraDocumentoStorageService>();
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        accessor.HttpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        var scope = new Mock<IUsuarioScopeService>();
        scope.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        return (new CompraDocumentoService(compra.Object, repository.Object, storage.Object,
            new Mock<ICurrentUserService>().Object, new Mock<IAuditoriaService>().Object, accessor, scope.Object),
            repository, storage);
    }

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
        var service = new CompraDocumentoService(
            compraRepository.Object,
            documentoRepository.Object,
            storage.Object,
            currentUser.Object,
            auditoria.Object,
            httpContextAccessor,
            usuarioScope.Object);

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
