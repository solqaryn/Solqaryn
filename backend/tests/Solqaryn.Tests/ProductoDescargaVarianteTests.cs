using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class ProductoDescargaVarianteTests : IDisposable
{
    private readonly Mock<IProductoService> productos = new();
    private readonly Mock<IImageStorageService> storage = new(MockBehavior.Strict);
    private readonly Mock<IUsuarioScopeService> scope = new();
    private readonly Mock<IAuditoriaService> auditoria = new();
    private readonly ServiceProvider servicios;
    private readonly ProductosController controller;

    public ProductoDescargaVarianteTests()
    {
        productos.Setup(x => x.GetByIdAsync(9)).ReturnsAsync(new ProductoDto
        {
            Id = 9, Nombre = "Camisa",
            Imagenes = [new ProductoImagenDto { Id = 11, Url = "https://example.invalid/general.png", Orden = 0 }],
            Variantes =
            [
                new ProductoVarianteDto
                {
                    Id = 12, ProductoId = 9, Sku = "CAM-M",
                    Imagenes = [new ProductoImagenDto { Id = 21, ProductoVarianteId = 12,
                        Url = "https://example.invalid/propia.png", Orden = 0 }]
                },
                new ProductoVarianteDto { Id = 13, ProductoId = 9, Sku = "CAM-L" }
            ]
        });
        scope.Setup(x => x.ObtenerActualAsync(7, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(2, 7, 1, "QA", true));
        auditoria.Setup(x => x.RegistrarAsync(It.IsAny<ModuloSistema>(), It.IsAny<AccionPermiso>(),
            It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
            It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
            .Returns(Task.CompletedTask);
        servicios = new ServiceCollection().AddSingleton(scope.Object).BuildServiceProvider();
        var http = new DefaultHttpContext { RequestServices = servicios };
        http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = 7;
        controller = new ProductosController(productos.Object, Mock.Of<IProductoVarianteService>(),
            Mock.Of<IUnitOfWork>(), storage.Object, auditoria.Object)
        {
            ControllerContext = new ControllerContext { HttpContext = http }
        };
    }

    [Theory]
    [InlineData(12, 21, "propia", "CAM-M")]
    [InlineData(13, 11, "general", "CAM-L")]
    public async Task Descarga_Selecciona_Galeria_Exacta_Y_Audita(int varianteId, int imagenId, string origen, string sku)
    {
        storage.Setup(x => x.DownloadAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 7 && t.UsuarioId == 2),
                "https://example.invalid/" + origen + ".png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(((Stream)new MemoryStream(new byte[] { 1, 2, 3 }), "image/png"));
        var result = Assert.IsType<FileStreamResult>(await controller.DescargarImagenVariante(9, varianteId, imagenId));
        using var contenido = result.FileStream;
        Assert.Equal(3L, contenido.Length);
        Assert.Equal("image/png", result.ContentType);
        Assert.Equal($"Camisa-{sku}-1.png", result.FileDownloadName);
        storage.VerifyAll();
        auditoria.Verify(x => x.RegistrarAsync(ModuloSistema.Productos, AccionPermiso.Exportar,
            It.IsAny<string>(), imagenId, "ProductoVarianteImagen", null,
            It.Is<object>(v => (int)v.GetType().GetProperty("varianteId")!.GetValue(v)! == varianteId),
            null, "Exito", null), Times.Once);
    }

    [Theory]
    [InlineData(9, 12, 11)]
    [InlineData(9, 13, 21)]
    [InlineData(9, 99, 21)]
    [InlineData(10, 12, 21)]
    public async Task Descarga_Rechaza_Identidad_Ajena_O_Respaldo_No_Vigente(int productoId, int varianteId, int imagenId)
    {
        Assert.IsType<NotFoundObjectResult>(await controller.DescargarImagenVariante(productoId, varianteId, imagenId));
        storage.VerifyNoOtherCalls();
        auditoria.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Descarga_Exige_Membresia_Activa_Antes_Del_Storage()
    {
        scope.Setup(x => x.ObtenerActualAsync(7, It.IsAny<CancellationToken>()))
            .ReturnsAsync((UsuarioTenantScopeActual?)null);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.DescargarImagenVariante(9, 12, 21));
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Galeria_General_No_Expone_Imagen_Propia_De_Variante()
    {
        Assert.IsType<NotFoundObjectResult>(await controller.DescargarImagen(9, 21));
        storage.VerifyNoOtherCalls();
    }

    [Fact]
    public void Ruta_Exige_Permiso_Exportar_De_Productos()
    {
        var method = typeof(ProductosController).GetMethod(nameof(ProductosController.DescargarImagenVariante))!;
        var permiso = Assert.Single(method.CustomAttributes.Where(x => x.AttributeType == typeof(RequierePermisoAttribute)));
        Assert.Equal((int)ModuloSistema.Productos, Convert.ToInt32(permiso.ConstructorArguments[0].Value));
        Assert.Equal((int)AccionPermiso.Exportar, Convert.ToInt32(permiso.ConstructorArguments[1].Value));
        Assert.Equal("{id:int}/variantes/{varianteId:int}/imagenes/{imagenId:int}/descargar",
            method.GetCustomAttribute<HttpGetAttribute>()!.Template);
    }

    public void Dispose() => servicios.Dispose();
}
