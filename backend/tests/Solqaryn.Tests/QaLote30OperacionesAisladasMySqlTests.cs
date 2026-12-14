using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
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
public sealed class QaLote30OperacionesAisladasMySqlTests
{
    // This suite cannot consume deployed credentials or connect to QA, DEV or PROD.
    private static DbContextOptions<AppDbContext> Options()
    {
        if (Environment.GetEnvironmentVariable("CI") != "true" ||
            Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
            Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
            Environment.GetEnvironmentVariable("GITHUB_EVENT_NAME") != "push" ||
            Environment.GetEnvironmentVariable("GITHUB_RUN_ATTEMPT") != "1" ||
            Environment.GetEnvironmentVariable("GITHUB_WORKFLOW") != "QA - Lote 30 operaciones aisladas MySQL" ||
            Environment.GetEnvironmentVariable("QA_LOTE30_ISOLATED_MYSQL") != "1")
            throw new InvalidOperationException("Requires the designated disposable QA integration runner.");

        return new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_l30_{Guid.NewGuid():N};User=root;Password=solqaryn-ci-qa-disposable-only;SslMode=Required;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
    }

    private static ICurrentUserService Actor(int id, string name)
    {
        var current = new Mock<ICurrentUserService>();
        current.SetupGet(x => x.EstaAutenticado).Returns(true);
        current.SetupGet(x => x.UsuarioId).Returns(id);
        current.SetupGet(x => x.NombreUsuario).Returns(name);
        return current.Object;
    }

    private static UsuarioScopeService Scope(AppDbContext db, int id) =>
        new(db, Actor(id, "qa_l30"));

    private static async Task<(int EmpresaId, int UsuarioId)> TenantAsync(AppDbContext db, string tag)
    {
        var empresa = new Empresa("QA L30 " + tag);
        db.Set<Empresa>().Add(empresa);
        await db.SaveChangesAsync();
        var role = new Rol
        {
            Nombre = "QA L30 " + tag, NombreNormalizado = "QA L30 " + tag,
            EmpresaId = empresa.Id, Ambito = AmbitoAutorizacion.Empresa
        };
        db.Roles.Add(role);
        await db.SaveChangesAsync();
        var user = new Usuario
        {
            NombreUsuario = "qa_l30_" + tag.ToLowerInvariant(),
            NombreCompleto = "QA " + tag, PasswordHash = "fixture-no-login", RolId = role.Id
        };
        db.Usuarios.Add(user);
        await db.SaveChangesAsync();
        db.UsuarioEmpresas.Add(new UsuarioEmpresa(user.Id, empresa.Id, role.Id));
        await db.SaveChangesAsync();
        return (empresa.Id, user.Id);
    }

    private static async Task WithDatabase(Func<DbContextOptions<AppDbContext>, Task> action)
    {
        var options = Options();
        try
        {
            await using (var db = new AppDbContext(options))
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await action(options);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public Task MySql_SaaS_Onboarding_Replay_Limites_Modulos_Aislamiento() => WithDatabase(async options =>
    {
        (int EmpresaId, int UsuarioId) a, b;
        int planId, subscriptionId;
        const string code = "QA-L30-ISOLATED";
        const string key = "qa-l30-durable-key";
        var start = DateTime.UtcNow.AddMinutes(-2);
        start = start.AddTicks(-(start.Ticks % TimeSpan.TicksPerSecond));
        var payload = new OnboardingSuscripcionSaaSRequest(" qa-l30-isolated ", start);
        var audit = new Mock<IAuditoriaService>();
        await using (var db = new AppDbContext(options))
        {
            a = await TenantAsync(db, "A");
            b = await TenantAsync(db, "B");
            var plan = new Plan(code, "Plan descartable QA");
            plan.DefinirLimite("USUARIOS", 10);
            plan.DefinirLimite("PRODUCTOS", null);
            db.Set<Plan>().Add(plan);
            var inactive = new Plan("QA-L30-INACTIVE", "Inactivo");
            inactive.Desactivar();
            db.Set<Plan>().Add(inactive);
            await db.SaveChangesAsync();
            planId = plan.Id;
            var disabled = new PlanModulo(planId, code, "COMPRAS");
            disabled.Desactivar();
            db.Set<PlanModulo>().AddRange(new PlanModulo(planId, code, "INVENTARIO"),
                new PlanModulo(planId, code, "REPORTES"), disabled);
            await db.SaveChangesAsync();
        }
        await using (var db = new AppDbContext(options))
        {
            var service = new SuscripcionesSaaSService(new SuscripcionesSaaSRepository(db), Scope(db, a.UsuarioId), audit.Object);
            await Assert.ThrowsAsync<ResourceNotFoundException>(() => service.ObtenerActualAsync(a.EmpresaId));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.OnboardingAsync(b.EmpresaId, payload, key));
            await Assert.ThrowsAsync<ResourceNotFoundException>(() => service.OnboardingAsync(a.EmpresaId,
                payload with { PlanCodigo = "QA-L30-INACTIVE" }, "inactive-key"));
            var created = await service.OnboardingAsync(a.EmpresaId, payload, key);
            subscriptionId = created.Id;
            Assert.True(subscriptionId > 0);
            Assert.Equal(code, created.PlanCodigo);
            Assert.Equal(EstadoSuscripcion.Activa, created.Estado);
            Assert.Equal(start, created.InicioUtc);
        }
        // A separate context establishes durable replay, rather than a tracked entity.
        await using (var db = new AppDbContext(options))
        {
            var repository = new SuscripcionesSaaSRepository(db);
            var service = new SuscripcionesSaaSService(repository, Scope(db, a.UsuarioId), audit.Object);
            Assert.Equal(subscriptionId, (await service.OnboardingAsync(a.EmpresaId, payload, key)).Id);
            await Assert.ThrowsAsync<ConflictException>(() => service.OnboardingAsync(a.EmpresaId,
                payload with { InicioUtc = start.AddMinutes(-1) }, key));
            await Assert.ThrowsAsync<ConflictException>(() => service.OnboardingAsync(a.EmpresaId, payload, "different-key"));
            Assert.Equal(subscriptionId, (await service.ObtenerActualAsync(a.EmpresaId)).Id);
            var first = await service.ObtenerLimitesAsync(a.EmpresaId, new LimitesSuscripcionSaaSQuery(1, 1));
            var second = await service.ObtenerLimitesAsync(a.EmpresaId, new LimitesSuscripcionSaaSQuery(2, 1));
            Assert.Equal(2, first.Total);
            Assert.Equal(2, second.Total);
            Assert.Equal("PRODUCTOS", Assert.Single(first.Items).Clave);
            Assert.Null(first.Items[0].ValorMaximo);
            Assert.Equal("USUARIOS", Assert.Single(second.Items).Clave);
            Assert.Equal(10, second.Items[0].ValorMaximo);
            var filtered = await service.ObtenerLimitesAsync(a.EmpresaId, new LimitesSuscripcionSaaSQuery(1, 50, " usuarios "));
            Assert.Equal(1, filtered.Total);
            Assert.Equal(10, Assert.Single(filtered.Items).ValorMaximo);
            foreach (var (module, enabled) in new[] { ("INVENTARIO", true), ("REPORTES", true), ("COMPRAS", false), ("VENTAS", false) })
            {
                var decision = await service.EvaluarModuloAsync(a.EmpresaId, module);
                Assert.Equal(module, decision.ModuloClave);
                Assert.Equal(enabled, decision.Habilitado);
                Assert.Equal(planId, decision.PlanId);
                Assert.Equal(code, decision.PlanCodigo);
            }
            var other = new SuscripcionesSaaSService(repository, Scope(db, b.UsuarioId), audit.Object);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => other.ObtenerActualAsync(a.EmpresaId));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => other.ObtenerLimitesAsync(a.EmpresaId, new LimitesSuscripcionSaaSQuery()));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => other.EvaluarModuloAsync(a.EmpresaId, "INVENTARIO"));
            await Assert.ThrowsAsync<ResourceNotFoundException>(() => other.ObtenerActualAsync(b.EmpresaId));
            Assert.False((await other.EvaluarModuloAsync(b.EmpresaId, "INVENTARIO")).Habilitado);
            Assert.Equal(subscriptionId, (await repository.ObtenerPorIdempotenciaAsync(a.EmpresaId, key))!.Id);
            Assert.Null(await repository.ObtenerPorIdempotenciaAsync(b.EmpresaId, key));
            var saved = Assert.Single(await db.Set<Suscripcion>().AsNoTracking().Where(x => x.EmpresaId == a.EmpresaId || x.EmpresaId == b.EmpresaId).ToListAsync());
            Assert.Equal(a.EmpresaId, saved.EmpresaId);
            Assert.Equal(planId, saved.PlanId);
        }
        audit.Verify(x => x.RegistrarAsync(ModuloSistema.Configuracion, AccionPermiso.Crear,
            It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
            It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Once);
    });

    [Fact]
    public Task MySql_Plataforma_Automatizacion_Y_Empresas() => WithDatabase(async options =>
    {
        (int EmpresaId, int UsuarioId) a, b;
        int roleId, createdId;
        var audit = new Mock<IAuditoriaService>();
        var changes = new ActualizarAutomatizacionConfiguracionRequest
        {
            DiasBorradorVentaAlerta = 3, DiasBorradorCompraAlerta = 8, DiasCargaPendienteAlerta = 2,
            DiasMovimientoFinancieroPendienteAlerta = 9, LimiteSugerencias = 21,
            LimiteAutocompletado = 11, MostrarRecordatoriosDashboard = false
        };
        await using (var db = new AppDbContext(options))
        {
            a = await TenantAsync(db, "A");
            b = await TenantAsync(db, "B");
            var role = new Rol
            {
                Nombre = "QA L30 PLATAFORMA", NombreNormalizado = "QA L30 PLATAFORMA",
                Ambito = AmbitoAutorizacion.Plataforma
            };
            db.Roles.Add(role);
            await db.SaveChangesAsync();
            roleId = role.Id;
            // Explicit grants in this disposable DB only. No change to deployed IAM.
            foreach (var action in new[] { AccionPermiso.Ver, AccionPermiso.Editar, AccionPermiso.Crear, AccionPermiso.Activar, AccionPermiso.Desactivar })
            {
                var permission = await db.Permisos.SingleOrDefaultAsync(p =>
                    p.Modulo == ModuloSistema.ConfiguracionPlataforma && p.Accion == action &&
                    p.Ambito == AmbitoAutorizacion.Plataforma && p.Activo && !p.Eliminado);
                if (permission is null)
                {
                    permission = new Permiso
                    {
                        Codigo = "CONFIGURACIONPLATAFORMA." + action.ToString().ToUpperInvariant(),
                        Modulo = ModuloSistema.ConfiguracionPlataforma, Accion = action,
                        Ambito = AmbitoAutorizacion.Plataforma
                    };
                    db.Permisos.Add(permission);
                    await db.SaveChangesAsync();
                }
                db.RolPermisos.Add(new RolPermiso { RolId = roleId, PermisoId = permission.Id });
            }
            db.UsuarioRolesPlataforma.Add(new UsuarioRolPlataforma(a.UsuarioId, roleId));
            await db.SaveChangesAsync();
        }
        await using (var db = new AppDbContext(options))
        {
            var unauthorized = new AutomatizacionService(db, Actor(b.UsuarioId, "qa_l30_b"));
            var before = await unauthorized.GetConfiguracionAsync();
            Assert.False(await Scope(db, b.UsuarioId).TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => unauthorized.UpdateConfiguracionAsync(changes));
            Assert.Equal(before.DiasBorradorVentaAlerta, (await unauthorized.GetConfiguracionAsync()).DiasBorradorVentaAlerta);
            var scope = Scope(db, a.UsuarioId);
            foreach (var action in new[] { AccionPermiso.Ver, AccionPermiso.Editar, AccionPermiso.Crear, AccionPermiso.Activar, AccionPermiso.Desactivar })
                Assert.True(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, action));
            var automation = new AutomatizacionService(db, Actor(a.UsuarioId, "qa_l30_a"));
            var changed = await automation.UpdateConfiguracionAsync(changes);
            Assert.Equal(3, changed.DiasBorradorVentaAlerta);
            Assert.Equal(21, changed.LimiteSugerencias);
            Assert.False(changed.MostrarRecordatoriosDashboard);
            var company = new EmpresaService(new EmpresaRepository(db), Actor(a.UsuarioId, "qa_l30_a"), audit.Object);
            var created = await company.CreateAsync(new CreateEmpresaDto { Nombre = "QA L30 C" });
            createdId = created.Id;
            Assert.True(created.Activa);
            Assert.Equal("QA L30 C editada", (await company.UpdateAsync(createdId, new UpdateEmpresaDto { Nombre = "QA L30 C editada" }))!.Nombre);
            Assert.False((await company.CambiarEstadoAsync(createdId, false))!.Activa);
            Assert.Contains(await company.ListAsync(false), x => x.Id == createdId);
            Assert.True((await company.CambiarEstadoAsync(createdId, true))!.Activa);
            Assert.Contains(await company.ListAsync(true), x => x.Id == createdId);
        }
        await using (var db = new AppDbContext(options))
        {
            var automation = new AutomatizacionService(db, Actor(a.UsuarioId, "qa_l30_a"));
            var saved = await automation.GetConfiguracionAsync();
            Assert.Equal(changes.DiasBorradorVentaAlerta, saved.DiasBorradorVentaAlerta);
            Assert.Equal(changes.DiasBorradorCompraAlerta, saved.DiasBorradorCompraAlerta);
            Assert.Equal(changes.DiasCargaPendienteAlerta, saved.DiasCargaPendienteAlerta);
            Assert.Equal(changes.DiasMovimientoFinancieroPendienteAlerta, saved.DiasMovimientoFinancieroPendienteAlerta);
            Assert.Equal(changes.LimiteSugerencias, saved.LimiteSugerencias);
            Assert.Equal(changes.LimiteAutocompletado, saved.LimiteAutocompletado);
            Assert.Equal(changes.MostrarRecordatoriosDashboard, saved.MostrarRecordatoriosDashboard);
            Assert.Equal("qa_l30_a", saved.ActualizadoPor);
            Assert.NotNull(saved.FechaActualizacion);
            var company = await db.Set<Empresa>().AsNoTracking().SingleAsync(x => x.Id == createdId);
            Assert.Equal("QA L30 C editada", company.Nombre);
            Assert.True(company.Activa);
            Assert.Equal("QA L30 B", (await db.Set<Empresa>().AsNoTracking().SingleAsync(x => x.Id == b.EmpresaId)).Nombre);
            var assignment = await db.UsuarioRolesPlataforma.SingleAsync(x => x.UsuarioId == a.UsuarioId && x.RolId == roleId);
            assignment.Desactivar();
            await db.SaveChangesAsync();
            Assert.False(await Scope(db, a.UsuarioId).TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => automation.UpdateConfiguracionAsync(changes));
        }
        audit.Verify(x => x.RegistrarAsync(ModuloSistema.Configuracion, It.IsAny<AccionPermiso>(),
            It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
            It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Exactly(4));
    });

    [Fact]
    public Task MySql_Correo_WhatsApp_Logo_Sin_Proveedores_Externos() => WithDatabase(async options =>
    {
        (int EmpresaId, int UsuarioId) a, b;
        Guid messageId;
        var audit = new Mock<IAuditoriaService>();
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        await using (var db = new AppDbContext(options))
        {
            a = await TenantAsync(db, "A");
            b = await TenantAsync(db, "B");
            db.Set<ConfiguracionWhatsAppEmpresa>().Add(new ConfiguracionWhatsAppEmpresa(
                a.EmpresaId, "+12025550123", "fixture://qa/token", "fixture://qa/webhook"));
            await db.SaveChangesAsync();
            // Exercise the physical CHECK, not the domain validator.
            foreach (var invalid in new[] { "12025550123", "+1234567", "+12345678A", "+1234-5678" })
            {
                var error = await Assert.ThrowsAsync<MySql.Data.MySqlClient.MySqlException>(() =>
                    db.Database.ExecuteSqlInterpolatedAsync($"UPDATE ConfiguracionesWhatsAppEmpresa SET NumeroTelefonoE164={invalid} WHERE EmpresaId={a.EmpresaId}"));
                Assert.Equal(3819, error.Number);
                Assert.Contains("CK_ConfiguracionesWhatsAppEmpresa_Numero_E164", error.Message);
            }
            Assert.Equal("+12025550123", await db.Set<ConfiguracionWhatsAppEmpresa>().AsNoTracking()
                .Where(x => x.EmpresaId == a.EmpresaId).Select(x => x.NumeroTelefonoE164).SingleAsync());
        }
        var request = new RegistrarEmailEmpresarialRequest("fixture@example.invalid",
            "QA correo aislado", "<p>QA sin despacho</p>", CorrelationId: "qa-l30-mail");
        const string emailKey = "qa-l30-mail";
        await using (var db = new AppDbContext(options))
        {
            var mail = new EmailEmpresarialService(new EmailEmpresarialRepository(db), Scope(db, a.UsuarioId), audit.Object);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => mail.RegistrarAsync(b.EmpresaId, request, emailKey));
            var registered = await mail.RegistrarAsync(a.EmpresaId, request, emailKey);
            messageId = registered.MensajeId;
            Assert.NotEqual(Guid.Empty, messageId);
            Assert.Equal(EstadoEntregaEmail.Pendiente, registered.Estado);
            Assert.Equal(0, registered.Intentos);
            Assert.Null(registered.ProviderMessageId);
        }
        await using (var db = new AppDbContext(options))
        {
            var mail = new EmailEmpresarialService(new EmailEmpresarialRepository(db), Scope(db, a.UsuarioId), audit.Object);
            Assert.Equal(messageId, (await mail.RegistrarAsync(a.EmpresaId, request, emailKey)).MensajeId);
            await Assert.ThrowsAsync<ConflictException>(() => mail.RegistrarAsync(a.EmpresaId, request with { Asunto = "Otro" }, emailKey));
            Assert.Equal(messageId, (await mail.ObtenerAsync(a.EmpresaId, messageId))!.MensajeId);
            var other = new EmailEmpresarialService(new EmailEmpresarialRepository(db), Scope(db, b.UsuarioId), audit.Object);
            Assert.Null(await other.ObtenerAsync(b.EmpresaId, messageId));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => other.ObtenerAsync(a.EmpresaId, messageId));
            Assert.Equal(0, (await other.ListarAsync(b.EmpresaId, null, null, 1, 25)).Total);
            Assert.Equal(1, (await mail.ListarAsync(a.EmpresaId, EstadoEntregaEmail.Pendiente, "qa-l30-mail", 1, 25)).Total);
            Assert.Equal(1, await db.Set<EmailEmpresarial>().CountAsync(x => x.EmpresaId == a.EmpresaId));
            var controller = new WhatsAppController(db, new ConfigurationBuilder().Build(),
                Scope(db, a.UsuarioId), NullLogger<WhatsAppController>.Instance)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
            };
            controller.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = a.EmpresaId;
            var ok = Assert.IsType<OkObjectResult>(await controller.IniciarAsync(new IniciarWhatsAppRequest(a.EmpresaId), default));
            var whatsapp = Assert.IsType<IniciarWhatsAppResponse>(ok.Value);
            Assert.Equal("CONFIGURADA_SIN_SESION", whatsapp.Status);
            Assert.Equal("+12025550123", whatsapp.NumeroTelefonoE164);
            Assert.Null(whatsapp.Qr);
            Assert.True(whatsapp.RequiereProveedorSesion);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.IniciarAsync(new IniciarWhatsAppRequest(b.EmpresaId), default));
        }
        var publicId = $"empresas/{a.EmpresaId}/qa-l30-logo";
        const string url = "https://fixture.invalid/logo.png";
        storage.Setup(x => x.UploadAsync(It.Is<StorageTenantContext>(s => s.EmpresaId == a.EmpresaId && s.UsuarioId == a.UsuarioId),
            It.IsAny<IFormFile>(), It.IsAny<CancellationToken>())).ReturnsAsync((url, publicId));
        storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(s => s.EmpresaId == a.EmpresaId && s.UsuarioId == a.UsuarioId),
            publicId, It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);
        // The storage double has no transport and rejects every unexpected operation.
        await using (var db = new AppDbContext(options))
        {
            var config = new EmpresaConfiguracionService(new EmpresaConfiguracionRepository(db), storage.Object,
                audit.Object, new EmpresaRepository(db), Scope(db, a.UsuarioId));
            await using var stream = new MemoryStream(Convert.FromBase64String(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII="));
            IFormFile logo = new FormFile(stream, 0, stream.Length, "logo", "logo.png")
            { Headers = new HeaderDictionary(), ContentType = "image/png" };
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => config.UpdateTenantLogoAsync(b.EmpresaId, logo));
            Assert.Equal(url, (await config.UpdateTenantLogoAsync(a.EmpresaId, logo)).LogoUrl);
        }
        await using (var db = new AppDbContext(options))
        {
            var saved = await db.Set<Empresa>().AsNoTracking().SingleAsync(x => x.Id == a.EmpresaId);
            Assert.Equal(url, saved.LogoUrl);
            Assert.Equal(publicId, saved.LogoPublicId);
            var config = new EmpresaConfiguracionService(new EmpresaConfiguracionRepository(db), storage.Object,
                audit.Object, new EmpresaRepository(db), Scope(db, a.UsuarioId));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => config.RestaurarTenantLogoAsync(b.EmpresaId));
            Assert.Null((await config.RestaurarTenantLogoAsync(a.EmpresaId)).LogoUrl);
        }
        await using (var db = new AppDbContext(options))
        {
            var empresas = await db.Set<Empresa>().AsNoTracking().Where(x => x.Id == a.EmpresaId || x.Id == b.EmpresaId).ToListAsync();
            Assert.Equal(2, empresas.Count);
            Assert.All(empresas, x => { Assert.Null(x.LogoUrl); Assert.Null(x.LogoPublicId); });
            var persisted = Assert.Single(await db.Set<EmailEmpresarial>().AsNoTracking().Where(x => x.EmpresaId == a.EmpresaId).ToListAsync());
            Assert.Equal(messageId, persisted.MensajeId);
            Assert.Equal(EstadoEntregaEmail.Pendiente, persisted.Estado);
            Assert.Equal(0, persisted.Intentos);
            Assert.Null(persisted.ProviderMessageId);
        }
        storage.VerifyAll();
        storage.VerifyNoOtherCalls();
    });
}
