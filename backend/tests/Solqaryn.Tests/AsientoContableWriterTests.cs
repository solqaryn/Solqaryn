using Solqaryn.API.Controllers;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public sealed class AsientoContableWriterTests
{
    [Theory]
    [InlineData(typeof(AsientosContablesController))]
    [InlineData(typeof(ContabilizacionController))]
    public async Task Controller_MvcFactory_ResuelveConstructorSinAmbiguedad(Type controllerType)
    {
        await using var db = CreateDb();
        var services = new ServiceCollection();
        var transaccional = new Mock<IContabilidadTransaccional>(MockBehavior.Strict);
        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var resolved = 0;
        services.AddSingleton(db);
        services.AddSingleton<IAuditoriaService>(auditoria.Object);
        services.AddScoped<IContabilidadTransaccional>(_ =>
        {
            resolved++;
            return transaccional.Object;
        });
        await using var provider = services.BuildServiceProvider(new ServiceProviderOptions
        {
            ValidateScopes = true
        });
        await using var scope = provider.CreateAsyncScope();
        var factory = ActivatorUtilities.CreateFactory(controllerType, Type.EmptyTypes);
        var instance = factory(scope.ServiceProvider, Array.Empty<object>());
        Assert.Equal(controllerType, instance.GetType());
        Assert.Equal(1, resolved);
    }

    [Fact]
    public async Task CreateAsync_NumeroExistente_RetornaReplaySinAuditoria()
    {
        await using var db = CreateDb();
        // The required account navigation must resolve on a fresh read, just
        // as it must under the real relational FK. Do not seed orphan details.
        db.Set<CuentaContable>().AddRange(
            new CuentaContable { Id = 1, Codigo = "1-01", Nombre = "Caja", Tipo = TipoCuentaContable.Activo },
            new CuentaContable { Id = 2, Codigo = "1-02", Nombre = "Banco", Tipo = TipoCuentaContable.Activo });
        await db.SaveChangesAsync();
        var existing = AsientoContableApplicationService.CrearAggregate(new CrearAsientoContableDto
        {
            Concepto = "Asiento existente",
            Numero = "ASI-001",
            Detalles =
            [
                new() { CuentaContableId = 1, Debe = 100m, Haber = 0m },
                new() { CuentaContableId = 2, Debe = 0m, Haber = 100m }
            ]
        });
        db.AsientosContables.Add(existing);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        Assert.Equal(2, await db.AsientoDetalles.CountAsync());

        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var writer = new AsientoContableWriter(db, auditoria.Object);

        var result = await writer.CreateAsync(new CrearAsientoContableDto
        {
            Concepto = "Asiento existente",
            Numero = "ASI-001",
            Detalles =
            [
                new() { CuentaContableId = 1, Debe = 100m, Haber = 0m },
                new() { CuentaContableId = 2, Debe = 0m, Haber = 100m }
            ]
        });

        Assert.False(result.Created);
        Assert.Equal(existing.Id, result.Id);
        Assert.Equal("ASI-001", result.Asiento.Numero);
        Assert.Equal(100m, result.Asiento.TotalDebe);
        Assert.Equal(100m, result.Asiento.TotalHaber);
        Assert.Equal(new[] { "1-01", "1-02" }, result.Asiento.Detalles.Select(d => d.CuentaCodigo).OrderBy(c => c).ToArray());
        Assert.Equal(1, await db.AsientosContables.CountAsync());
        auditoria.VerifyNoOtherCalls();
        await Assert.ThrowsAsync<ConflictException>(() => writer.CreateAsync(new CrearAsientoContableDto
        {
            Concepto = "Otro asiento",
            Numero = "ASI-001",
            Detalles =
            [
                new() { CuentaContableId = 1, Debe = 100m, Haber = 0m },
                new() { CuentaContableId = 2, Debe = 0m, Haber = 100m }
            ]
        }));
        await Assert.ThrowsAsync<ConflictException>(() => writer.CreateAsync(new CrearAsientoContableDto
        {
            Concepto = "Asiento existente",
            Numero = "ASI-001",
            Detalles =
            [
                new() { CuentaContableId = 1, Debe = 101m, Haber = 0m },
                new() { CuentaContableId = 2, Debe = 0m, Haber = 101m }
            ]
        }));
        Assert.Equal(1, await db.AsientosContables.CountAsync());
        Assert.Equal(2, await db.AsientoDetalles.CountAsync());
        auditoria.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CreateAsync_CuentaInexistente_FallaAntesDePersistir()
    {
        await using var db = CreateDb();
        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var writer = new AsientoContableWriter(db, auditoria.Object);

        var dto = new CrearAsientoContableDto
        {
            Concepto = "Cuenta inexistente",
            Detalles =
            [
                new() { CuentaContableId = 901, Debe = 50m, Haber = 0m },
                new() { CuentaContableId = 902, Debe = 0m, Haber = 50m }
            ]
        };

        await Assert.ThrowsAsync<ResourceNotFoundException>(() => writer.CreateAsync(dto));
        Assert.Equal(0, await db.AsientosContables.CountAsync());
        auditoria.VerifyNoOtherCalls();
    }

    private static AppDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }
}
