using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.API.Controllers;

/// <summary>
/// Aceptación de la gestión global mínima: datos de identidad únicamente.
/// Empresas y roles A/B aislados, sin atribuir privilegios de plataforma.
/// </summary>
public sealed class PlataformaGestionMvpSecurityTests
{
    private sealed record Datos(
        AppDbContext Db, PlataformaGestionMvpController Controller,
        Rol RolEmpresa, Rol RolAdmin, Rol RolPlataforma,
        Usuario Actor, Usuario EmpresaAdmin,
        Empresa EmpresaA, Empresa EmpresaB,
        UsuarioRolPlataforma? Grant);

    private static async Task<Datos> PrepararAsync(bool global = true)
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("p4-mvp-" + Guid.NewGuid().ToString("N")).Options);
        var rEmpresa = new Rol { Nombre = "Empleado", NombreNormalizado = "EMPL_SISTEMA",
            EsSistema = true, EsAdministrador = false, Activo = true,
            Ambito = AmbitoAutorizacion.Empresa };
        var rAdmin = new Rol { Nombre = "Admin empresa", NombreNormalizado = "ADMIN_EMP",
            EsSistema = true, EsAdministrador = true, Activo = true,
            Ambito = AmbitoAutorizacion.Empresa };
        var rGlobal = new Rol { Nombre = "Admin SOLQARYN", NombreNormalizado = "GLOBAL_PLAT",
            EsSistema = true, EsAdministrador = true, Activo = true,
            Ambito = AmbitoAutorizacion.Plataforma };
        db.Roles.AddRange(rEmpresa, rAdmin, rGlobal);
        await db.SaveChangesAsync();

        var actor = new Usuario { NombreUsuario = "operadorglobal",
            NombreCompleto = "Operador global", PasswordHash = "no-password", RolId = rEmpresa.Id };
        var admin = new Usuario { NombreUsuario = "adminempresa",
            NombreCompleto = "Admin corporativo", PasswordHash = "no-password", RolId = rAdmin.Id };
        db.Usuarios.AddRange(actor, admin);
        await db.SaveChangesAsync();

        var companyA = new Empresa("Comercio A inactivo");
        companyA.Desactivar();
        var companyB = new Empresa("Comercio B");
        db.Set<Empresa>().AddRange(companyA, companyB);
        await db.SaveChangesAsync();
        var grant = global ? new UsuarioRolPlataforma(actor.Id, rGlobal.Id) : null;
        if (grant is not null)
            db.Set<UsuarioRolPlataforma>().Add(grant);
        db.Set<UsuarioEmpresa>().Add(new UsuarioEmpresa(admin.Id, companyB.Id, rAdmin.Id));
        await db.SaveChangesAsync();

        var current = new Mock<ICurrentUserService>();
        current.SetupGet(x => x.EstaAutenticado).Returns(true);
        current.SetupGet(x => x.UsuarioId).Returns(actor.Id);
        current.SetupGet(x => x.NombreUsuario).Returns(actor.NombreUsuario);
        var http = new DefaultHttpContext();
        http.User = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.NameIdentifier, actor.Id.ToString()) }, "JWT"));
        http.Request.Headers["X-Empresa-Id"] = companyB.Id.ToString();
        var controller = new PlataformaGestionMvpController(
            db, current.Object, new PlataformaScopeService(db, current.Object))
        {
            ControllerContext = new ControllerContext { HttpContext = http }
        };
        return new Datos(db, controller, rEmpresa, rAdmin, rGlobal,
            actor, admin, companyA, companyB, grant);
    }

    // C02-03.M04.01: an omitted boolean must never be an implicit suspension.
    [Theory]
    [InlineData("{}")]
    [InlineData("{\"activaEspecificada\":true}")]
    public async Task EstadoOmitidoNoModificaEmpresaNiMembresia(string json)
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var miembro = new UsuarioEmpresa(t.Actor.Id, t.EmpresaB.Id, t.RolEmpresa.Id);
            t.Db.Set<UsuarioEmpresa>().Add(miembro);
            await t.Db.SaveChangesAsync();
            var dto = System.Text.Json.JsonSerializer.Deserialize<CambiarEstadoPlataformaMvpRequest>(
                json, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web))!;
            Assert.False(dto.ActivaEspecificada);
            Assert.IsType<BadRequestObjectResult>(await t.Controller.CambiarEstadoEmpresa(
                t.EmpresaB.Id, dto, CancellationToken.None));
            Assert.IsType<BadRequestObjectResult>(await t.Controller.CambiarEstadoMembresia(
                t.EmpresaB.Id, t.Actor.Id, dto, CancellationToken.None));
            t.Db.ChangeTracker.Clear();
            Assert.True((await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaB.Id)).Activa);
            Assert.False((await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaA.Id)).Activa);
            Assert.True((await t.Db.Set<UsuarioEmpresa>().IgnoreQueryFilters()
                .SingleAsync(m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.Actor.Id)).Activa);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Theory]
    [InlineData("{\"activa\":false}", false)]
    [InlineData("{\"activa\":true}", true)]
    public async Task EstadoExplicitoConservaContratoEmpresa(string json, bool activa)
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var dto = System.Text.Json.JsonSerializer.Deserialize<CambiarEstadoPlataformaMvpRequest>(
                json, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web))!;
            Assert.True(dto.ActivaEspecificada);
            Assert.Equal(activa, dto.Activa);
            Assert.IsType<OkObjectResult>(await t.Controller.CambiarEstadoEmpresa(
                t.EmpresaB.Id, dto, CancellationToken.None));
            t.Db.ChangeTracker.Clear();
            Assert.Equal(activa, (await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaB.Id)).Activa);
            Assert.False((await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaA.Id)).Activa);
            Assert.Single(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Theory]
    [InlineData("{\"activa\":null}")]
    [InlineData("{\"activa\":\"false\"}")]
    [InlineData("{\"activa\":0}")]
    public void EstadoDeTipoInvalidoNoSeDeserializa(string json)
    {
        Assert.Throws<System.Text.Json.JsonException>(() =>
            System.Text.Json.JsonSerializer.Deserialize<CambiarEstadoPlataformaMvpRequest>(
                json, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RepetirEstadoConservaAutorDeTransicionYAuditaSolicitud(bool activa)
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var miembro = new UsuarioEmpresa(t.Actor.Id, t.EmpresaB.Id, t.RolEmpresa.Id);
            if (!activa)
            {
                t.EmpresaB.Desactivar();
                miembro.Desactivar();
            }
            t.EmpresaB.ActualizadoPorUsuarioId = t.EmpresaAdmin.Id;
            t.EmpresaB.ActualizadoPorNombreUsuario = t.EmpresaAdmin.NombreUsuario;
            miembro.ActualizadoPorUsuarioId = t.EmpresaAdmin.Id;
            miembro.ActualizadoPorNombreUsuario = t.EmpresaAdmin.NombreUsuario;
            t.Db.Set<UsuarioEmpresa>().Add(miembro);
            await t.Db.SaveChangesAsync();
            for (var i = 0; i < 2; i++)
            {
                Assert.IsType<OkObjectResult>(await t.Controller.CambiarEstadoEmpresa(
                    t.EmpresaB.Id, new() { Activa = activa }, CancellationToken.None));
                Assert.IsType<OkObjectResult>(await t.Controller.CambiarEstadoMembresia(
                    t.EmpresaB.Id, t.Actor.Id, new() { Activa = activa }, CancellationToken.None));
            }
            t.Db.ChangeTracker.Clear();
            var empresa = await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaB.Id);
            var membresia = await t.Db.Set<UsuarioEmpresa>().IgnoreQueryFilters()
                .SingleAsync(m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.Actor.Id);
            Assert.Equal(activa, empresa.Activa);
            Assert.Equal(activa, membresia.Activa);
            Assert.Equal(t.EmpresaAdmin.Id, empresa.ActualizadoPorUsuarioId);
            Assert.Equal(t.EmpresaAdmin.NombreUsuario, empresa.ActualizadoPorNombreUsuario);
            Assert.Equal(t.EmpresaAdmin.Id, membresia.ActualizadoPorUsuarioId);
            Assert.Equal(t.EmpresaAdmin.NombreUsuario, membresia.ActualizadoPorNombreUsuario);
            Assert.False((await t.Db.Set<Empresa>().IgnoreQueryFilters()
                .SingleAsync(e => e.Id == t.EmpresaA.Id)).Activa);
            var auditorias = await t.Db.Set<RegistroAuditoria>().ToListAsync();
            Assert.Equal(4, auditorias.Count);
            Assert.All(auditorias, a =>
            {
                Assert.Equal(t.EmpresaB.Id, a.EmpresaId);
                Assert.Contains("ya aplicado; sin cambio", a.Descripcion);
            });
            var grant = await t.Db.Set<UsuarioRolPlataforma>().SingleAsync();
            grant.Desactivar();
            await t.Db.SaveChangesAsync();
            Assert.IsType<ForbidResult>(await t.Controller.CambiarEstadoEmpresa(
                t.EmpresaB.Id, new() { Activa = activa }, CancellationToken.None));
            Assert.IsType<ForbidResult>(await t.Controller.CambiarEstadoMembresia(
                t.EmpresaB.Id, t.Actor.Id, new() { Activa = activa }, CancellationToken.None));
            Assert.Equal(4, await t.Db.Set<RegistroAuditoria>().CountAsync());
        }
    }

    [Fact]
    public async Task AdministradorEmpresaNuncaActuaComoGlobal()
    {
        var t = await PrepararAsync(global: false);
        await using (t.Db)
        {
            Assert.IsType<ForbidResult>(await t.Controller.Roles(t.EmpresaB.Id));
            Assert.IsType<ForbidResult>(await t.Controller.CrearUsuario(new()
            {
                NombreUsuario = "nuevo1", NombreCompleto = "Nuevo usuario",
                Password = "PasswordSegura!42"
            }, CancellationToken.None));
            Assert.IsType<ForbidResult>(await t.Controller.Asignar(t.EmpresaA.Id, new()
            {
                UsuarioId = t.Actor.Id, RolId = t.RolAdmin.Id
            }, CancellationToken.None));
            Assert.IsType<ForbidResult>(await t.Controller.CambiarEstadoEmpresa(
                t.EmpresaA.Id, new() { Activa = true }, CancellationToken.None));
            Assert.Equal(2, await t.Db.Usuarios.CountAsync());
            Assert.False(t.EmpresaA.Activa);
            Assert.Single(await t.Db.Set<UsuarioEmpresa>().ToListAsync());
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task EmpresaAInactivaPermiteAdministracionGlobalSinHabilitarComercio()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var rolB = new Rol { Nombre = "Rol solo B", NombreNormalizado = "B_ONLY",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = t.EmpresaB.Id,
                Activo = true };
            t.Db.Roles.Add(rolB);
            await t.Db.SaveChangesAsync();

            var roles = Assert.IsType<OkObjectResult>(
                await t.Controller.Roles(t.EmpresaA.Id));
            var rolesPayload = System.Text.Json.JsonSerializer.Serialize(roles.Value);
            Assert.Contains("Empleado", rolesPayload);
            Assert.DoesNotContain("Rol solo B", rolesPayload);
            var miembros = Assert.IsType<OkObjectResult>(
                await t.Controller.Miembros(t.EmpresaB.Id, CancellationToken.None));
            Assert.Contains("adminempresa",
                System.Text.Json.JsonSerializer.Serialize(miembros.Value));
            Assert.False(t.EmpresaA.Activa);
            Assert.Equal(2, await t.Db.Set<RegistroAuditoria>().CountAsync());
            Assert.All(await t.Db.Set<RegistroAuditoria>().ToArrayAsync(),
                a => Assert.Equal(AmbitoAutorizacion.Plataforma, a.AmbitoAutoridad));
        }
    }

    [Fact]
    public async Task NoSePuedeAsignarRolPersonalizadoDeBOPrivilegioGlobalEnA()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var rolB = new Rol { Nombre = "Solo B", NombreNormalizado = "SOLO_B",
                EmpresaId = t.EmpresaB.Id, Ambito = AmbitoAutorizacion.Empresa,
                Activo = true };
            t.Db.Roles.Add(rolB);
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(await t.Controller.Asignar(
                t.EmpresaA.Id, new() { UsuarioId = t.Actor.Id, RolId = rolB.Id },
                CancellationToken.None));
            Assert.IsType<BadRequestObjectResult>(await t.Controller.Asignar(
                t.EmpresaA.Id, new() { UsuarioId = t.Actor.Id, RolId = t.RolPlataforma.Id },
                CancellationToken.None));
            Assert.Empty(await t.Db.Set<UsuarioEmpresa>().Where(
                m => m.EmpresaId == t.EmpresaA.Id).ToListAsync());
        }
    }

    [Fact]
    public async Task AsignacionDeAInclusoInactivaNoFiltraDatosDeB()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var r = Assert.IsType<OkObjectResult>(await t.Controller.Asignar(
                t.EmpresaA.Id,
                new() { UsuarioId = t.Actor.Id, RolId = t.RolAdmin.Id },
                CancellationToken.None));
            Assert.NotNull(r.Value);
            var m = Assert.Single(await t.Db.Set<UsuarioEmpresa>().Where(
                x => x.EmpresaId == t.EmpresaA.Id).ToListAsync());
            Assert.Equal(t.Actor.Id, m.UsuarioId);
            Assert.Equal(t.RolAdmin.Id, m.RolId);
            Assert.False(t.EmpresaA.Activa);
            Assert.Equal(1, await t.Db.Set<UsuarioEmpresa>()
                .CountAsync(x => x.EmpresaId == t.EmpresaB.Id));
            Assert.All(await t.Db.Set<RegistroAuditoria>().ToArrayAsync(),
                audit => Assert.Equal(t.EmpresaA.Id, audit.EmpresaId));
        }
    }

    [Fact]
    public async Task UltimoAdministradorNoSeRevocaNiDegrada()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            Assert.IsType<ConflictObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaB.Id, t.EmpresaAdmin.Id,
                    new() { Activa = false }, CancellationToken.None));
            Assert.IsType<ConflictObjectResult>(
                await t.Controller.CambiarRol(t.EmpresaB.Id, t.EmpresaAdmin.Id,
                    new() { RolId = t.RolEmpresa.Id }, CancellationToken.None));
            var m = Assert.Single(await t.Db.Set<UsuarioEmpresa>()
                .Where(x => x.EmpresaId == t.EmpresaB.Id).ToListAsync());
            Assert.True(m.Activa);
            Assert.Equal(t.RolAdmin.Id, m.RolId);
        }
    }

    [Fact]
    public async Task RevocacionDeRolGlobalEsInmediata()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            Assert.NotNull(t.Grant);
            t.Grant!.Desactivar();
            await t.Db.SaveChangesAsync();
            Assert.IsType<ForbidResult>(
                await t.Controller.Miembros(t.EmpresaB.Id, CancellationToken.None));
            Assert.IsType<ForbidResult>(
                await t.Controller.CambiarRol(t.EmpresaB.Id, t.EmpresaAdmin.Id,
                    new() { RolId = t.RolEmpresa.Id }, CancellationToken.None));
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task UsuarioNuevoNoRecibePrivilegiosGlobalesNiMembresiaImplicitamente()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var result = Assert.IsType<CreatedResult>(
                await t.Controller.CrearUsuario(new() {
                    NombreUsuario = "nuevo-empleado", NombreCompleto = "Nuevo Operador",
                    Password = "ClaveSegura!42" }, CancellationToken.None));
            Assert.NotNull(result.Value);
            var nuevo = await t.Db.Usuarios.SingleAsync(u => u.NombreUsuario == "nuevo-empleado");
            Assert.Equal(t.RolEmpresa.Id, nuevo.RolId);
            Assert.False(nuevo.Activo); // Login bloqueado hasta primera membresía.
            Assert.True(BCrypt.Net.BCrypt.Verify("ClaveSegura!42", nuevo.PasswordHash));
            Assert.Empty(await t.Db.Set<UsuarioRolPlataforma>()
                .Where(x => x.UsuarioId == nuevo.Id).ToListAsync());
            Assert.Empty(await t.Db.Set<UsuarioEmpresa>()
                .Where(x => x.UsuarioId == nuevo.Id).ToListAsync());
            Assert.Single(await t.Db.Set<RegistroAuditoria>().ToListAsync());

            Assert.IsType<OkObjectResult>(await t.Controller.Asignar(
                t.EmpresaA.Id,
                new() { UsuarioId = nuevo.Id, RolId = t.RolEmpresa.Id },
                CancellationToken.None));
            Assert.True(nuevo.Activo);
            Assert.Single(await t.Db.Set<UsuarioEmpresa>()
                .Where(m => m.UsuarioId == nuevo.Id && m.EmpresaId == t.EmpresaA.Id)
                .ToListAsync());
        }
    }

    // P1-008.A: consultar inactivas y reactivar solo la membresía elegida,
    // sin conceder permisos globales ni alterar una membresía de otra empresa.
    [Fact]
    public async Task P1008A_MembresiaInactivaSeListaYReactivaSinModificarEmpresaB()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, t.RolEmpresa.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            await t.Db.SaveChangesAsync();

            var listado = Assert.IsType<OkObjectResult>(
                await t.Controller.Miembros(t.EmpresaA.Id, CancellationToken.None));
            var payload = System.Text.Json.JsonSerializer.Serialize(listado.Value);
            Assert.Contains("adminempresa", payload);
            Assert.Contains("\"activa\":false", payload);
            Assert.False(enA.Activa);

            Assert.IsType<OkObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));

            Assert.True(enA.Activa);
            var enB = await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id);
            Assert.True(enB.Activa);
            Assert.Equal(t.RolAdmin.Id, enB.RolId);
            Assert.Contains(await t.Db.Set<RegistroAuditoria>().ToListAsync(),
                a => a.EmpresaId == t.EmpresaA.Id);
        }
    }

    [Fact]
    public async Task P1008A_ReactivarRolGlobalDeOtraEmpresaSeRechazaSinMutacion()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, t.RolPlataforma.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.False(enA.Activa);
            Assert.True((await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id)).Activa);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task P1008A_ReactivacionRequiereAutoridadGlobalVigente()
    {
        var t = await PrepararAsync(global: false);
        await using (t.Db)
        {
            Assert.IsType<ForbidResult>(
                await t.Controller.Miembros(t.EmpresaB.Id, CancellationToken.None));
            Assert.IsType<ForbidResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaB.Id, t.EmpresaAdmin.Id,
                    new() { Activa = false }, CancellationToken.None));
            Assert.True((await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id)).Activa);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }


    // P1-008.B: rechazo sin saltarse identidad/rol empresarial ni mutar otro tenant.
    [Fact]
    public async Task P1008B_UsuarioInactivoNoSeReactivaPorMembresia()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, t.RolEmpresa.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            t.EmpresaAdmin.Activo = false;
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.False(enA.Activa);
            Assert.False(t.EmpresaAdmin.Activo);
            var enB = await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id);
            Assert.True(enB.Activa);
            Assert.Equal(t.RolAdmin.Id, enB.RolId);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task P1008B_UsuarioBloqueadoNoSeReactivaPorMembresia()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, t.RolEmpresa.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            t.EmpresaAdmin.Bloqueado = true;
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.False(enA.Activa);
            Assert.True(t.EmpresaAdmin.Bloqueado);
            Assert.True((await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id)).Activa);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task P1008B_RolInactivoNoHabilitaMembresia()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var rolInactivo = new Rol {
                Nombre = "Rol suspendido A", NombreNormalizado = "P1008B_ROL_INACTIVO_A",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = t.EmpresaA.Id, Activo = false
            };
            t.Db.Roles.Add(rolInactivo);
            await t.Db.SaveChangesAsync();
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, rolInactivo.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.False(enA.Activa);
            Assert.False(rolInactivo.Activo);
            var enB = await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id);
            Assert.True(enB.Activa);
            Assert.Equal(t.RolAdmin.Id, enB.RolId);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task P1008B_RolPrivadoDeEmpresaBNoHabilitaMembresiaA()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var rolSoloB = new Rol {
                Nombre = "Rol privado B", NombreNormalizado = "P1008B_ROL_SOLO_B",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = t.EmpresaB.Id, Activo = true
            };
            t.Db.Roles.Add(rolSoloB);
            await t.Db.SaveChangesAsync();
            var enA = new UsuarioEmpresa(t.EmpresaAdmin.Id, t.EmpresaA.Id, rolSoloB.Id);
            enA.Desactivar();
            t.Db.Set<UsuarioEmpresa>().Add(enA);
            await t.Db.SaveChangesAsync();

            Assert.IsType<BadRequestObjectResult>(
                await t.Controller.CambiarEstadoMembresia(t.EmpresaA.Id, t.EmpresaAdmin.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.False(enA.Activa);
            Assert.Equal(rolSoloB.Id, enA.RolId);
            var enB = await t.Db.Set<UsuarioEmpresa>().SingleAsync(
                m => m.EmpresaId == t.EmpresaB.Id && m.UsuarioId == t.EmpresaAdmin.Id);
            Assert.True(enB.Activa);
            Assert.Equal(t.RolAdmin.Id, enB.RolId);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task EmpresaInactivaNoSeReactivaSinAdminYLaEdicionDeNombreEsAuditada()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            Assert.IsType<ConflictObjectResult>(
                await t.Controller.CambiarEstadoEmpresa(t.EmpresaA.Id,
                    new() { Activa = true }, CancellationToken.None));
            Assert.IsType<OkObjectResult>(
                await t.Controller.CambiarNombre(t.EmpresaA.Id,
                    new() { Nombre = "Comercio A renombrado" }, CancellationToken.None));
            Assert.False(t.EmpresaA.Activa);
            Assert.Equal("Comercio A renombrado", t.EmpresaA.Nombre);
            Assert.Equal(1, await t.Db.Set<RegistroAuditoria>().CountAsync());
        }
    }

    [Fact]
    public async Task MiddlewareSoloPermiteRutasExactasGlobalesAutenticadas()
    {
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("p4-mvp-middleware-" + Guid.NewGuid().ToString("N")).Options);
        db.Set<Empresa>().AddRange(new Empresa("Comercio A"), new Empresa("Comercio B"));
        await db.SaveChangesAsync();
        int llamadas = 0;
        var middleware = new UnscopedCommercialTenantGuardMiddleware(context => {
            llamadas++;
            context.Response.StatusCode = 204;
            return Task.CompletedTask;
        });
        async Task<int> Status(string verb, string path, bool autenticado = true)
        {
            var http = new DefaultHttpContext();
            http.Request.Method = verb;
            http.Request.Path = path;
            http.Response.Body = new MemoryStream();
            http.User = new ClaimsPrincipal(new ClaimsIdentity(
                autenticado ? new[] { new Claim(ClaimTypes.NameIdentifier, "42") } :
                Array.Empty<Claim>(), autenticado ? "JWT" : null));
            await middleware.InvokeAsync(http, db);
            return http.Response.StatusCode;
        }

        Assert.Equal(204, await Status("GET", "/plataforma/gestion/roles"));
        Assert.Equal(204, await Status("GET", "/plataforma/gestion/usuarios/buscar"));
        Assert.Equal(204, await Status("POST", "/plataforma/gestion/usuarios"));
        Assert.Equal(204, await Status("GET", "/plataforma/gestion/empresas/1/membresias"));
        Assert.Equal(204, await Status("POST", "/plataforma/gestion/empresas/2/membresias"));
        Assert.Equal(204, await Status("PUT", "/plataforma/gestion/empresas/1/membresias/2/rol"));
        Assert.Equal(204, await Status("PUT", "/plataforma/gestion/empresas/1/estado"));
        Assert.Equal(503, await Status("GET", "/plataforma/gestion/empresas/1/usuarios"));
        Assert.Equal(503, await Status("POST", "/plataforma/gestion/empresas/1/nombre"));
        Assert.Equal(503, await Status("PUT", "/plataforma/gestion/empresas/1/estado/mas"));
        Assert.Equal(503, await Status("GET", "/plataforma/gestion/usuarios"));
        Assert.Equal(503, await Status("GET", "/plataforma/gestion/roles", false));
        Assert.Equal(503, await Status("GET", "/clientes"));
        Assert.Equal(7, llamadas);
    }

    // C02-04.M05.02: contract of the actual global API. These controller-level
    // regressions DO NOT substitute for authenticated HTTP/MySQL 8.4 integration.
    [Theory]
    [InlineData(-1)]
    [InlineData(int.MinValue)]
    public async Task C0204M0502_InvalidGlobalCatalogCompanyIdFailsClosed(int empresaId)
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var error = Assert.IsType<BadRequestObjectResult>(
                await t.Controller.Roles(empresaId, CancellationToken.None));
            var json = System.Text.Json.JsonSerializer.Serialize(error.Value);
            Assert.DoesNotContain("PasswordHash", json);
            Assert.DoesNotContain("Comercio B", json);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
            Assert.Contains("no-store", t.Controller.Response.Headers.CacheControl.ToString());
        }
    }

    [Theory]
    [InlineData("x")]
    [InlineData("two words")]
    [InlineData("<script>")]
    public async Task C0204M0502_InvalidUsernameDtoDoesNotQueryOrAudit(string nombre)
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var error = Assert.IsType<BadRequestObjectResult>(
                await t.Controller.BuscarUsuario(nombre, CancellationToken.None));
            var json = System.Text.Json.JsonSerializer.Serialize(error.Value);
            Assert.DoesNotContain(nombre, json);
            Assert.DoesNotContain("PasswordHash", json);
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task C0204M0502_EnterpriseJwtWithoutPersistedGlobalGrantIsDenied()
    {
        var t = await PrepararAsync(global: false);
        await using (t.Db)
        {
            Assert.IsType<ForbidResult>(
                await t.Controller.Roles(t.EmpresaB.Id, CancellationToken.None));
            Assert.IsType<ForbidResult>(
                await t.Controller.BuscarUsuario("adminempresa", CancellationToken.None));
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task C0204M0502_RevocationRejectsSubsequentDtoRequest()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            Assert.NotNull(t.Grant);
            t.Grant!.Desactivar();
            await t.Db.SaveChangesAsync();
            Assert.IsType<ForbidResult>(
                await t.Controller.BuscarUsuario("adminempresa", CancellationToken.None));
            Assert.Empty(await t.Db.Set<RegistroAuditoria>().ToListAsync());
        }
    }

    [Fact]
    public async Task C0204M0502_ValidGlobalLookupReturnsMinimizedDtoWithAudit()
    {
        var t = await PrepararAsync();
        await using (t.Db)
        {
            var response = Assert.IsType<OkObjectResult>(
                await t.Controller.BuscarUsuario("adminempresa", CancellationToken.None));
            var json = System.Text.Json.JsonSerializer.Serialize(response.Value);
            Assert.Contains("adminempresa", json);
            Assert.DoesNotContain("PasswordHash", json);
            Assert.DoesNotContain("no-password", json);
            Assert.Contains("no-store", t.Controller.Response.Headers.CacheControl.ToString());
            var audit = Assert.Single(await t.Db.Set<RegistroAuditoria>().ToListAsync());
            Assert.Null(audit.EmpresaId);
            Assert.Equal(AmbitoAutorizacion.Plataforma, audit.AmbitoAutoridad);
        }
    }

}
