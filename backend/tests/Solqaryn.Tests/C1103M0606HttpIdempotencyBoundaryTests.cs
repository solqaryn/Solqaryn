using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

// C11-03.M06.06: real controller boundary, not a wire-level JWT/MySQL test.
// Existing normalized ordinary-space contract and Application rules remain intact.
public sealed class C1103M0606HttpIdempotencyBoundaryTests
{
    [Theory]
    [InlineData("\tkey-1")]
    [InlineData("key-1\t")]
    [InlineData("key-\t1")]
    [InlineData("key-1\r")]
    public async Task ControlCharactersAreRejectedBeforeNormalizationOrStaging(string key)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"c1103-m0606-boundary-{Guid.NewGuid():N}")
            .Options;
        await using var db = new AppDbContext(options);
        var service = new Mock<IMensajeOutboxService>(MockBehavior.Strict);
        var http = new DefaultHttpContext();
        http.Request.Headers["X-Empresa-Id"] = "7";
        http.Request.Path = "/api/outbox/tenants/7";
        var controller = new MensajesOutboxController(service.Object, db)
        {
            ControllerContext = new ControllerContext { HttpContext = http }
        };
        var request = new RegistrarMensajeOutboxRequest(
            "ventas.factura.emitida", "{\"fixture\":true}", "Factura", "10", "corr-test");

        var result = await controller.Registrar(7, key, request, CancellationToken.None);

        var response = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status400BadRequest, response.StatusCode);
        var problem = Assert.IsType<ProblemDetails>(response.Value);
        Assert.Equal("OUTBOX_INVALID_REQUEST", problem.Extensions["code"]);
        service.VerifyNoOtherCalls();
        Assert.Empty(db.ChangeTracker.Entries());
    }
}
