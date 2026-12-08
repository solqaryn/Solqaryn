using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests.API;

public sealed class ProductoMediaFreshAuthorizationTests
{
    [Theory]
    [InlineData(false, "storage-grant")]
    [InlineData(true, "storage-grant")]
    [InlineData(false, "audit-grant")]
    [InlineData(true, "audit-grant")]
    [InlineData(false, "audit-failure")]
    [InlineData(true, "audit-failure")]
    [InlineData(false, "membership")]
    [InlineData(true, "membership")]
    [InlineData(false, "ownership")]
    [InlineData(true, "ownership")]
    [InlineData(false, "success")]
    [InlineData(true, "success")]
    public async Task Exportacion_revalida_autoridad_y_propiedad_antes_de_entregar(bool zip, string scenario)
    {
        const int empresa = 11, actor = 7, producto = 21, imagen = 31;
        var grant = true;
        var member = true;
        var owner = true;
        var checks = 0;
        var auditCalls = 0;
        var source = new MemoryStream(new byte[] { 1, 2, 3 });
        var dto = new ProductoImagenDto { Id = imagen, Url = "https://example.invalid/image.jpg", Orden = 0 };
        var products = new Mock<IProductoService>(MockBehavior.Strict);
        products.Setup(x => x.GetByIdAsync(producto)).ReturnsAsync(new ProductoDto
        {
            Id = producto, Nombre = "Media", Imagenes = new() { dto }
        });
        products.Setup(x => x.ImagenesDescargaVigentesAsync(empresa, producto,
            It.Is<IReadOnlyCollection<ProductoImagenDto>>(v => v.Count == 1 && v.Single().Id == imagen),
            zip, It.IsAny<CancellationToken>()))
            .Returns(() => Task.FromResult(owner));
        var scopes = new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x => x.ObtenerActualAsync(empresa, It.IsAny<CancellationToken>()))
            .Returns(() => Task.FromResult<UsuarioTenantScopeActual?>(member
                ? new UsuarioTenantScopeActual(actor, empresa, 1, "Rol", false) : null));
        var permissions = new Mock<IPermisoService>(MockBehavior.Strict);
        permissions.Setup(x => x.VerificarPermisoAsync(empresa, ModuloSistema.Productos, AccionPermiso.Exportar))
            .Returns(() =>
            {
                checks++;
                return grant ? Task.CompletedTask : Task.FromException(new ForbiddenAccessException("Revocado"));
            });
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        storage.Setup(x => x.DownloadAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == empresa && t.UsuarioId == actor),
            dto.Url, It.IsAny<CancellationToken>()))
            .Returns(() =>
            {
                if (scenario == "storage-grant") grant = false;
                if (scenario == "membership") member = false;
                if (scenario == "ownership") owner = false;
                return Task.FromResult<(Stream Contenido, string ContentType)?>( (source, "image/jpeg") );
            });
        var audit = new Mock<IAuditoriaService>();
        audit.Setup(x => x.RegistrarEstrictoAsync(ModuloSistema.Productos, AccionPermiso.Exportar,
            It.Is<string>(s => s.Contains("preparada para entrega")), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
            It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
            .Returns(() =>
            {
                auditCalls++;
                if (scenario == "audit-grant") grant = false;
                if (scenario == "audit-failure") return Task.FromException(new InvalidOperationException("AUDIT_WRITE_FAILED"));
                return Task.CompletedTask;
            });
        using var services = new ServiceCollection()
            .AddSingleton(scopes.Object).AddSingleton(permissions.Object).BuildServiceProvider();
        var http = new DefaultHttpContext { RequestServices = services };
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = empresa;
        var controller = new ProductosController(products.Object, Mock.Of<IProductoVarianteService>(),
            Mock.Of<IUnitOfWork>(), storage.Object, audit.Object)
        { ControllerContext = new ControllerContext { HttpContext = http } };

        Task<IActionResult> Run() => zip ? controller.DescargarTodasLasImagenes(producto)
            : controller.DescargarImagen(producto, imagen);

        if (scenario != "success")
        {
            if (scenario == "audit-failure")
                await Assert.ThrowsAsync<InvalidOperationException>(() => Run());
            else
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => Run());
            Assert.False(source.CanRead);
            Assert.Equal(scenario is "audit-grant" or "audit-failure" ? 1 : 0, auditCalls);
        }
        else
        {
            var result = await Run();
            Assert.Equal(2, checks);
            Assert.Equal(1, auditCalls);
            if (zip)
            {
                Assert.IsType<FileContentResult>(result);
                Assert.False(source.CanRead);
            }
            else
            {
                var file = Assert.IsType<FileStreamResult>(result);
                Assert.Same(source, file.FileStream);
                await file.FileStream.DisposeAsync();
            }
        }
    }
}
