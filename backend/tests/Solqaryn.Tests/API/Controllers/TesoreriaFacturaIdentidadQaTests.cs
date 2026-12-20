using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Xunit;

namespace Solqaryn.Tests.API.Controllers;

public sealed class TesoreriaFacturaIdentidadQaTests
{
    [Fact]
    public async Task CobroYReversionTransportanElIdCanonicoYNoElNombreDeUsuario()
    {
        var servicio=new Mock<IFacturaService>();
        var dto=new RegistrarFacturaPagoDto{Monto=50m,CuentaBancariaDestinoId=7};
        var rev=new AnularFacturaPagoDto{Motivo="Ensayo QA"};
        servicio.Setup(s=>s.RegistrarPagoAsync(8,dto,37,It.IsAny<string?>()))
            .ReturnsAsync(new FacturaDto());
        servicio.Setup(s=>s.AnularPagoAsync(8,9,rev,37,It.IsAny<string?>()))
            .ReturnsAsync(new FacturaDto());
        var controller=new FacturasController(servicio.Object,null!,null!,null!,null!);
        controller.ControllerContext=new ControllerContext{HttpContext=new DefaultHttpContext()};
        controller.HttpContext.User=new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim("id","37"), new Claim(ClaimTypes.NameIdentifier,"usuario.qa"),new Claim("sub","usuario.qa")
        },"JWT-QA"));
        Assert.IsType<OkObjectResult>(await controller.RegistrarPago(8,dto));
        Assert.IsType<OkObjectResult>(await controller.AnularPago(8,9,rev));
        servicio.Verify(s=>s.RegistrarPagoAsync(8,dto,37,It.IsAny<string?>()),Times.Once);
        servicio.Verify(s=>s.AnularPagoAsync(8,9,rev,37,It.IsAny<string?>()),Times.Once);
    }
}
