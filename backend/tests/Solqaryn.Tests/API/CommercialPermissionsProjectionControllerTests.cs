using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests.API;

public sealed class CommercialPermissionsProjectionControllerTests
{
    [Fact]
    public async Task TresEmpresas_DevuelveSoloCapacidadesDePilotosHabilitadosTrasValidarMembresia()
    {
        await using var db = Database();
        var a = new Empresa("A");
        var b = new Empresa("B");
        var c = new Empresa("C");
        db.Set<Empresa>().AddRange(a, b, c);
        await db.SaveChangesAsync();

        var permissions = new Mock<IPermisoService>();
        permissions.Setup(x => x.GetMisPermisosAsync(a.Id)).ReturnsAsync(() => new MisPermisosDto
        {
            Rol = "Administrador", EsAdministrador = true,
            Permisos = new List<string> { "Productos:Ver", "Dashboard:Ver" }
        });
        var controller = Controller(db, permissions.Object,
            ("MultiEmpresa:PrivateReadPilotEnabled", "true"));

        var result = Assert.IsType<OkObjectResult>(
            await controller.GetMisPermisosEmpresa(a.Id));
        var body = Assert.IsType<ApiResponse<MisPermisosDto>>(result.Value);
        Assert.True(body.Data!.OperacionMultiEmpresaRestringida);
        Assert.Contains("Productos:Ver", body.Data.CapacidadesHabilitadas);
        Assert.DoesNotContain("Dashboard:Ver", body.Data.CapacidadesHabilitadas);
        Assert.Contains("productos", body.Data.RutasHabilitadas);
        Assert.Equal("private, no-store, max-age=0",
            controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task NoRevelaPermisosDeEmpresaSinMembresia()
    {
        await using var db = Database();
        var a = new Empresa("A");
        var b = new Empresa("B");
        db.Set<Empresa>().AddRange(a, b);
        await db.SaveChangesAsync();

        var permissions = new Mock<IPermisoService>();
        permissions.Setup(x => x.GetMisPermisosAsync(b.Id)).ReturnsAsync(new MisPermisosDto());
        var controller = Controller(db, permissions.Object);
        Assert.IsType<ForbidResult>(await controller.GetMisPermisosEmpresa(b.Id));
    }

    [Fact]
    public async Task EmpresaSuspendidaNoExponeCapacidadesAunqueExistaRol()
    {
        await using var db = Database();
        var a = new Empresa("A");
        var b = new Empresa("B");
        b.Desactivar();
        db.Set<Empresa>().AddRange(a, b);
        await db.SaveChangesAsync();

        var permissions = new Mock<IPermisoService>();
        permissions.Setup(x => x.GetMisPermisosAsync(b.Id)).ReturnsAsync(
            new MisPermisosDto { Rol = "Administrador", EsAdministrador = true });
        var controller = Controller(db, permissions.Object);
        Assert.IsType<ForbidResult>(await controller.GetMisPermisosEmpresa(b.Id));
    }

    // Exercise the same host/flag boundary as the HTTP pilot. Missing request
    // services or host identity must not grant onboarding or break normal reads.
    [Theory]
    [InlineData(false, null, true, true, true, true, false)]
    [InlineData(true, null, true, true, true, true, false)]
    [InlineData(true, "Production", true, true, true, true, false)]
    [InlineData(true, "Development", false, true, true, true, false)]
    [InlineData(true, "Development", true, false, true, true, false)]
    [InlineData(true, "Development", true, true, false, true, false)]
    [InlineData(true, "Development", true, true, true, false, false)]
    [InlineData(true, "Development", true, true, true, true, true)]
    public async Task OnboardingSaaS_RequiereHostDevFlagsYGrants(
        bool hasProvider, string? environmentName, bool pilot, bool readPilot,
        bool admin, bool canCreate, bool expected)
    {
        await using var db = Database();
        var a = new Empresa("A");
        var b = new Empresa("B");
        db.Set<Empresa>().AddRange(a, b);
        await db.SaveChangesAsync();

        var grants = new List<string> { "Configuracion:Ver" };
        if (canCreate) grants.Add("Configuracion:Crear");
        var permissions = new Mock<IPermisoService>();
        permissions.Setup(x => x.GetMisPermisosAsync(a.Id)).ReturnsAsync(
            new MisPermisosDto { Rol = "Miembro", EsAdministrador = admin, Permisos = grants });
        var controller = Controller(db, permissions.Object,
            ("MultiEmpresa:PrivateReadPilotEnabled", readPilot.ToString()),
            ("MultiEmpresa:PrivateSaasSubscriptionDevPilotEnabled", pilot.ToString()));

        var services = new ServiceCollection();
        if (environmentName is not null)
        {
            var host = new Mock<IHostEnvironment>();
            host.SetupGet(x => x.EnvironmentName).Returns(environmentName);
            services.AddSingleton<IHostEnvironment>(host.Object);
        }
        using var provider = services.BuildServiceProvider();
        if (hasProvider) controller.HttpContext.RequestServices = provider;

        var result = Assert.IsType<OkObjectResult>(
            await controller.GetMisPermisosEmpresa(a.Id));
        var body = Assert.IsType<ApiResponse<MisPermisosDto>>(result.Value);
        var dto = Assert.IsType<MisPermisosDto>(body.Data);
        Assert.True(dto.OperacionMultiEmpresaRestringida);
        Assert.Equal(expected, dto.CapacidadesHabilitadas.Contains("SaaSSubscription:Onboarding"));
        Assert.DoesNotContain("Configuracion:Crear", dto.CapacidadesHabilitadas);
        Assert.Equal("private, no-store, max-age=0", controller.Response.Headers.CacheControl.ToString());
    }

    private static AppDbContext Database() => new(
        new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("mf3-permissions-" + Guid.NewGuid().ToString("N"))
            .Options);

    private static PermisosController Controller(AppDbContext db, IPermisoService service,
        params (string Key, string Value)[] settings)
    {
        var catalog = new Mock<IPermisoCatalogoService>();
        var config = new ConfigurationBuilder().AddInMemoryCollection(
            settings.ToDictionary(x => x.Key, x => (string?)x.Value)).Build();
        return new PermisosController(service, catalog.Object, db, config)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };
    }
}
