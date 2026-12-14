using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class C0701VentaControllerServiciosTests
{
    [Theory]
    [InlineData(null)]
    [InlineData(8)]
    public async Task ServicioSinMarcaRbAcPropia_NoInvocaConsumidor(int? autorizada)
    {
        var producto = new Producto { Id = 22, EmpresaId = 7, Nombre = "Servicio", Activo = true,
            TipoInventario = TipoInventario.ServicioNoInventariable };
        var repo = new Mock<IProductoRepository>();
        repo.Setup(x => x.GetByIdAsync(22)).ReturnsAsync(producto);
        var venta = new Mock<IVentaService>();
        var controller = new VentasController(venta.Object, repo.Object, Mock.Of<IProductoEscanerService>())
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
        controller.HttpContext.Request.Headers["X-Empresa-Id"] = "7";
        if (autorizada.HasValue)
            controller.HttpContext.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = autorizada.Value;
        var entrada = new VentaDetalleInputDto { ProductoId = 22, Cantidad = 1, PrecioUnitario = 1 };
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            controller.Create(new CreateVentaDto { Detalles = [entrada] }));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            controller.Calcular(new CalcularVentaRequest { Detalles = [entrada] }));
        venta.Verify(x => x.CreateAsync(It.IsAny<CreateVentaDto>()), Times.Never);
        venta.Verify(x => x.CalcularVistaPreviaAsync(It.IsAny<CalcularVentaRequest>()), Times.Never);
    }

    [Fact]
    public async Task InsumoAdministrativo_ConMarcaPropia_SigueDenegado()
    {
        var producto = new Producto { Id = 22, EmpresaId = 7, Nombre = "Insumo", Activo = true,
            TipoInventario = TipoInventario.InsumoAdministrativo };
        var repo = new Mock<IProductoRepository>();
        repo.Setup(x => x.GetByIdAsync(22)).ReturnsAsync(producto);
        var venta = new Mock<IVentaService>();
        var controller = new VentasController(venta.Object, repo.Object, Mock.Of<IProductoEscanerService>())
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
        controller.HttpContext.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 7;
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            controller.Create(new CreateVentaDto
            {
                Detalles = [new VentaDetalleInputDto { ProductoId = 22, Cantidad = 1, PrecioUnitario = 1 }]
            }));
        venta.Verify(x => x.CreateAsync(It.IsAny<CreateVentaDto>()), Times.Never);
    }
}
