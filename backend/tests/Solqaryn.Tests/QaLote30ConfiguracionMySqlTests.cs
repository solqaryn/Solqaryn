using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaLote30ConfiguracionMySqlTests
{
    private static EmpresaConfiguracionService Service(AppDbContext db, int usuarioId,
        Mock<IAuditoriaService> audit)
    {
        var current = new Mock<ICurrentUserService>();
        current.SetupGet(x => x.EstaAutenticado).Returns(true);
        current.SetupGet(x => x.UsuarioId).Returns(usuarioId);
        return new EmpresaConfiguracionService(
            new EmpresaConfiguracionRepository(db),
            new Mock<IImageStorageService>(MockBehavior.Strict).Object,
            audit.Object,
            new EmpresaRepository(db),
            new UsuarioScopeService(db, current.Object));
    }

    private static UpdateConfigEmpresaTenantDto Config(long version, string nombre) => new()
    {
        Nombre = nombre, Moneda = "USD", ZonaHoraria = "America/Tegucigalpa",
        ImpuestosJson = "{}", EmisionJson = "{}", Version = version
    };

    private static UpdatePlantillaCorreoEmpresaDto Template(long version, string subject) => new()
    {
        Asunto = subject, Cuerpo = "Contenido local QA, no enviar.", Activa = true, Version = version
    };

    [Fact]
    public async Task MySql_Configuracion_Plantillas_Concurrencia_Y_Membresia_AB()
    {
        // No configuration or credentials from the live environment are accepted.
        if (Environment.GetEnvironmentVariable("CI") != "true" ||
            Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
            Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
            Environment.GetEnvironmentVariable("GITHUB_RUN_ATTEMPT") != "1" ||
            Environment.GetEnvironmentVariable("GITHUB_WORKFLOW") != "QA - Lote 30 persistencia local" ||
            Environment.GetEnvironmentVariable("QA_LOTE30_DISPOSABLE_MYSQL") != "1")
            throw new InvalidOperationException("Requires the designated disposable QA integration runner.");

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_config_{Guid.NewGuid():N};User=root;Password=root;SslMode=Required;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var audit = new Mock<IAuditoriaService>();
        try
        {
            int a, b, userA, userB;
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var ea = new Empresa("QA configuración A");
                var eb = new Empresa("QA configuración B");
                db.Set<Empresa>().AddRange(ea, eb);
                await db.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var roleA = new Rol { Nombre = "QA L30 A", NombreNormalizado = "QA L30 A",
                    EmpresaId = a, Ambito = AmbitoAutorizacion.Empresa };
                var roleB = new Rol { Nombre = "QA L30 B", NombreNormalizado = "QA L30 B",
                    EmpresaId = b, Ambito = AmbitoAutorizacion.Empresa };
                db.Roles.AddRange(roleA, roleB);
                await db.SaveChangesAsync();
                var ua = new Usuario { NombreUsuario = "qa_l30_a", NombreCompleto = "QA A",
                    PasswordHash = "fixture-no-login", RolId = roleA.Id };
                var ub = new Usuario { NombreUsuario = "qa_l30_b", NombreCompleto = "QA B",
                    PasswordHash = "fixture-no-login", RolId = roleB.Id };
                db.Usuarios.AddRange(ua, ub);
                await db.SaveChangesAsync();
                userA = ua.Id; userB = ub.Id;
                db.UsuarioEmpresas.AddRange(new UsuarioEmpresa(userA, a, roleA.Id),
                    new UsuarioEmpresa(userB, b, roleB.Id));
                await db.SaveChangesAsync();
            }

            const string kind = "QA_FIXTURE";
            long initialA, finalA, finalB;
            await using (var db = new AppDbContext(options))
            {
                var svc = Service(db, userA, audit);
                var initial = await svc.GetTenantAsync(a);
                initialA = initial.Version;
                Assert.Empty(initial.PlantillasCorreo);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.GetTenantAsync(b));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.UpdateTenantAsync(b, Config(initialA, "no")));
                var updated = await svc.UpdateTenantAsync(a, Config(initialA, "QA A editada"));
                Assert.Equal(initialA + 1, updated.Version);
                Assert.Equal("USD", updated.Moneda);
                Assert.Equal("QA A editada", updated.Nombre);
                var added = await svc.UpsertPlantillaTenantAsync(a, kind, Template(updated.Version, "Asunto A"));
                Assert.Equal(initialA + 2, added.Version);
                Assert.Equal("Asunto A", Assert.Single(added.PlantillasCorreo).Asunto);
                var edited = await svc.UpsertPlantillaTenantAsync(a, kind, Template(added.Version, "Asunto A editado"));
                Assert.Equal(initialA + 3, edited.Version);
                Assert.Equal("Asunto A editado", Assert.Single(edited.PlantillasCorreo).Asunto);
                var inactive = await svc.DesactivarPlantillaTenantAsync(a, kind, edited.Version);
                Assert.Equal(initialA + 4, inactive.Version);
                Assert.False(Assert.Single(inactive.PlantillasCorreo).Activa);
                finalA = inactive.Version;
                await Assert.ThrowsAsync<ConflictException>(() => svc.UpsertPlantillaTenantAsync(a, kind, Template(initialA, "Obsoleto")));
                var invalid = Config(finalA, "No persistir");
                invalid.ImpuestosJson = "{";
                await Assert.ThrowsAsync<BusinessRuleException>(() => svc.UpdateTenantAsync(a, invalid));
            }
            await using (var db = new AppDbContext(options))
            {
                var svc = Service(db, userB, audit);
                var initial = await svc.GetTenantAsync(b);
                Assert.Empty(initial.PlantillasCorreo);
                var saved = await svc.UpsertPlantillaTenantAsync(b, kind, Template(initial.Version, "Asunto B"));
                finalB = saved.Version;
                Assert.Equal("Asunto B", Assert.Single(saved.PlantillasCorreo).Asunto);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.DesactivarPlantillaTenantAsync(a, kind, finalA));
            }

            // Two real EF contexts read the same version. The losing save must
            // roll back its template mutation together with the version conflict.
            await using (var winnerDb = new AppDbContext(options))
            await using (var loserDb = new AppDbContext(options))
            {
                var winner = Service(winnerDb, userA, audit);
                var loser = Service(loserDb, userA, audit);
                Assert.Equal(finalA, (await winner.GetTenantAsync(a)).Version);
                Assert.Equal(finalA, (await loser.GetTenantAsync(a)).Version);
                var saved = await winner.UpsertPlantillaTenantAsync(a, kind, Template(finalA, "Ganador A"));
                Assert.Equal(finalA + 1, saved.Version);
                await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() =>
                    loser.UpsertPlantillaTenantAsync(a, kind, Template(finalA, "Perdedor A")));
            }
            // Independent readback verifies that no losing or cross-tenant write survived.
            await using (var readback = new AppDbContext(options))
            {
                var configA = await Service(readback, userA, audit).GetTenantAsync(a);
                var configB = await Service(readback, userB, audit).GetTenantAsync(b);
                Assert.Equal(finalA + 1, configA.Version);
                Assert.Equal("QA A editada", configA.Nombre);
                Assert.Equal("USD", configA.Moneda);
                Assert.Equal("Ganador A", Assert.Single(configA.PlantillasCorreo).Asunto);
                Assert.True(Assert.Single(configA.PlantillasCorreo).Activa);
                Assert.Equal(finalB, configB.Version);
                Assert.Equal("QA configuración B", configB.Nombre);
                Assert.Equal("HNL", configB.Moneda);
                Assert.Equal("Asunto B", Assert.Single(configB.PlantillasCorreo).Asunto);
                Assert.Equal(2, await readback.Set<PlantillaCorreoEmpresa>().CountAsync(x => x.TipoPlantilla == kind));
            }
            audit.Verify(x => x.RegistrarAsync(ModuloSistema.Configuracion, AccionPermiso.Editar,
                It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Exactly(6));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
