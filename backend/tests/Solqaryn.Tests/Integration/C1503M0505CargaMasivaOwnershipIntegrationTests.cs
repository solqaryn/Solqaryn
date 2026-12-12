using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Repositories;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

// C15-03.M05.05: actual Oracle EF/MySQL and service authorization.
// The authenticated actor and verified request marker are supplied at the
// service boundary for ownership assertions; a separate signed HTTP check
// verifies that the P0 quarantine remains closed to all job routes.
[Trait("Category", "Integration")]
public sealed class C1503M0505CargaMasivaOwnershipIntegrationTests
{
    private static AppDbContext Context(DbContextOptions<AppDbContext> options, int empresaId)
    {
        var http = new DefaultHttpContext();
        http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = empresaId;
        return new AppDbContext(options,
            tenantHttpContextAccessor: new HttpContextAccessor { HttpContext = http });
    }

    private static CargaMasivaService Service(AppDbContext db, int actorId)
    {
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns((int?)actorId);
        actor.SetupGet(x => x.EstaAutenticado).Returns(true);
        // Deliberately contradictory legacy role: live tenant role must win.
        actor.SetupGet(x => x.EsAdministrador).Returns(true);
        return new CargaMasivaService(db, new UnitOfWork(db), actor.Object,
            Mock.Of<IAuditoriaService>(), NullLogger<CargaMasivaService>.Instance,
            Mock.Of<ITipoClientePredeterminadoResolver>(),
            new UsuarioScopeService(db, actor.Object));
    }

    // A separate connection revokes the actual membership after the first
    // job SELECT has executed, before the service can disclose its result.
    private sealed class RevokeMembershipAfterJobRead(Func<Task> revoke) : DbCommandInterceptor
    {
        private int _fired;
        public bool Fired => Volatile.Read(ref _fired) != 0;

        public override async ValueTask<DbDataReader> ReaderExecutedAsync(
            DbCommand command, CommandExecutedEventData eventData, DbDataReader result,
            CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("CargasMasivas", StringComparison.OrdinalIgnoreCase) &&
                Interlocked.CompareExchange(ref _fired, 1, 0) == 0)
                await revoke();

            return result;
        }
    }

    private static async Task<int> JobAsync(DbContextOptions<AppDbContext> options,
        int empresaId, int actorId, string name, byte[]? file = null,
        EstadoCargaMasiva state = EstadoCargaMasiva.Validada)
    {
        await using var db = Context(options, empresaId);
        var job = new CargaMasiva
        {
            Tipo = TipoCargaMasiva.VariantesInventario,
            Estado = state,
            NombreArchivo = name + ".csv",
            Extension = ".csv",
            ContentType = "text/csv",
            TamanoBytes = 64,
            HashArchivo = file is null ? Guid.NewGuid().ToString("N").PadRight(64, '0')
                : Convert.ToHexString(SHA256.HashData(file)).ToLowerInvariant(),
            DatosNormalizadosJson = "[]",
            CreadoPorUsuarioId = actorId,
            CreadoPorNombreUsuario = name
        };
        if (file is null)
        {
            job.Errores.Add(new CargaMasivaError
            {
                NumeroFila = 2, Campo = "Codigo", Codigo = "C1503_CI",
                Mensaje = "Synthetic job report", ValorOriginal = "C1503_REPORT_" + name,
                EsAdvertencia = true
            });
            job.FilasConAdvertencia = 1;
        }
        db.CargasMasivas.Add(job);
        await db.SaveChangesAsync();
        Assert.Equal(empresaId, db.Entry(job).Property<int?>("EmpresaId").CurrentValue);
        return job.Id;
    }

    [Fact]
    public async Task RealMySqlJobsRequireLiveTenantMembershipAndCreatorEvenWithLegacyAdmin()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL is mandatory");
        var cs = new MySqlConnectionStringBuilder(raw);
        if (cs.Server is not ("127.0.0.1" or "localhost") || cs.Port != 3306)
            throw new InvalidOperationException("Only local CI MySQL is allowed");
        cs.Database = "c1503_jobs_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(cs.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            int aId, bId, actorA, peerA, actorB;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var a = new Empresa("C1503 jobs A");
                var b = new Empresa("C1503 jobs B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                aId = a.Id;
                bId = b.Id;
                var roleA = new Rol
                {
                    Nombre = "C1503 jobs A member", NombreNormalizado = "C1503_JOBS_A_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = aId,
                    EsSistema = false, EsAdministrador = false, Activo = true
                };
                var roleB = new Rol
                {
                    Nombre = "C1503 jobs B member", NombreNormalizado = "C1503_JOBS_B_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = bId,
                    EsSistema = false, EsAdministrador = false, Activo = true
                };
                setup.Roles.AddRange(roleA, roleB);
                await setup.SaveChangesAsync();
                var uA = new Usuario { NombreUsuario = "c1503-job-a", NombreCompleto = "Actor A",
                    PasswordHash = "not-authenticatable", RolId = roleA.Id, Activo = true };
                var pA = new Usuario { NombreUsuario = "c1503-job-peer-a", NombreCompleto = "Peer A",
                    PasswordHash = "not-authenticatable", RolId = roleA.Id, Activo = true };
                var uB = new Usuario { NombreUsuario = "c1503-job-b", NombreCompleto = "Actor B",
                    PasswordHash = "not-authenticatable", RolId = roleB.Id, Activo = true };
                setup.Usuarios.AddRange(uA, pA, uB);
                await setup.SaveChangesAsync();
                actorA = uA.Id;
                peerA = pA.Id;
                actorB = uB.Id;
                setup.UsuarioEmpresas.AddRange(
                    new UsuarioEmpresa(actorA, aId, roleA.Id),
                    new UsuarioEmpresa(peerA, aId, roleA.Id),
                    new UsuarioEmpresa(actorB, bId, roleB.Id));
                await setup.SaveChangesAsync();
            }
            var ownA = await JobAsync(options, aId, actorA, "own-a");
            var otherA = await JobAsync(options, aId, peerA, "peer-a");
            var ownB = await JobAsync(options, bId, actorB, "own-b");
            Assert.NotEqual(ownA, otherA);
            Assert.NotEqual(ownA, ownB);
            await AssertHttpQuarantineAsync(cs.ConnectionString, options, aId, bId,
                actorA, actorB, ownA, otherA, ownB);

            await using (var db = Context(options, aId))
            {
                var service = Service(db, actorA);
                Assert.Equal(ownA, (await service.GetByIdAsync(ownA))?.Id);
                await service.AutorizarConfirmacionAsync(ownA);
                var csv = await service.DescargarErroresAsync(ownA, "csv");
                var csvText = Encoding.UTF8.GetString(csv.Contenido);
                Assert.Contains("C1503_REPORT_own-a", csvText);
                Assert.DoesNotContain("C1503_REPORT_peer-a", csvText);
                Assert.DoesNotContain("C1503_REPORT_own-b", csvText);
                var xlsx = await service.DescargarErroresAsync(ownA, "xlsx");
                using (var workbook = new ClosedXML.Excel.XLWorkbook(new MemoryStream(xlsx.Contenido)))
                    Assert.Equal("C1503_REPORT_own-a", workbook.Worksheet("Errores").Cell(2, 6).GetString());
                foreach (var formato in new[] { "csv", "xlsx" })
                {
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DescargarErroresAsync(otherA, formato));
                    var foreignFile = await Assert.ThrowsAsync<BusinessRuleException>(() => service.DescargarErroresAsync(ownB, formato));
                    var missingFile = await Assert.ThrowsAsync<BusinessRuleException>(() => service.DescargarErroresAsync(int.MaxValue, formato));
                    Assert.Equal(missingFile.Message, foreignFile.Message);
                }
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.AutorizarConfirmacionAsync(otherA));
                var foreign = await Assert.ThrowsAsync<BusinessRuleException>(() => service.AutorizarConfirmacionAsync(ownB));
                var missing = await Assert.ThrowsAsync<BusinessRuleException>(() => service.AutorizarConfirmacionAsync(int.MaxValue));
                Assert.Equal(missing.Message, foreign.Message);
                using (var cancelled = new CancellationTokenSource())
                {
                    cancelled.Cancel();
                    await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                        service.AutorizarConfirmacionAsync(ownA, cancelled.Token));
                }
                await using (var lockDb = Context(options, aId))
                {
                    await using var held = await CargaMasivaConfirmationLock.TryAcquireAsync(lockDb, otherA, CancellationToken.None);
                    Assert.NotNull(held);
                    var controller = new Solqaryn.API.Controllers.CargasMasivasController(service, db);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(async () =>
                    {
                        await controller.Confirmar(otherA, CancellationToken.None);
                    });
                }
                await using (var lockDb = Context(options, aId))
                {
                    await using var held = await CargaMasivaConfirmationLock.TryAcquireAsync(lockDb, ownA, CancellationToken.None);
                    Assert.NotNull(held);
                    var controller = new Solqaryn.API.Controllers.CargasMasivasController(service, db);
                    var busy = await Assert.ThrowsAsync<BusinessRuleException>(async () =>
                    {
                        await controller.Confirmar(ownA, CancellationToken.None);
                    });
                    Assert.Equal("Esta carga ya está siendo confirmada por otra solicitud. Espera a que finalice.", busy.Message);
                }
                Assert.Null(await service.GetByIdAsync(ownB));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByIdAsync(otherA));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.ConfirmarAsync(otherA));
                var page = await service.GetPagedAsync(new PagedRequest { PageSize = 100 });
                Assert.Equal(1, page.TotalCount);
                Assert.Equal(ownA, Assert.Single(page.Items).Id);
            }
            await using (var db = Context(options, bId))
            {
                var service = Service(db, actorB);
                Assert.Equal(ownB, (await service.GetByIdAsync(ownB))?.Id);
                var csvB = Encoding.UTF8.GetString((await service.DescargarErroresAsync(ownB, "csv")).Contenido);
                Assert.Contains("C1503_REPORT_own-b", csvB);
                Assert.DoesNotContain("C1503_REPORT_own-a", csvB);
                Assert.DoesNotContain("C1503_REPORT_peer-a", csvB);
                await Assert.ThrowsAsync<BusinessRuleException>(() => service.DescargarErroresAsync(ownA, "csv"));
                Assert.Null(await service.GetByIdAsync(ownA));
                Assert.Null(await service.GetByIdAsync(otherA));
                var page = await service.GetPagedAsync(new PagedRequest { PageSize = 100 });
                Assert.Equal(1, page.TotalCount);
                Assert.Equal(ownB, Assert.Single(page.Items).Id);
                var wrongActor = Service(db, actorA);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => wrongActor.GetByIdAsync(ownB));
            }
            var confirmedBytes = Encoding.UTF8.GetBytes("peer-confirmed-file");
            var pendingBytes = Encoding.UTF8.GetBytes("peer-pending-file");
            var confirmedId = await JobAsync(options, aId, peerA, "confirmed-peer",
                confirmedBytes, EstadoCargaMasiva.Confirmada);
            var pendingId = await JobAsync(options, aId, peerA, "pending-peer", pendingBytes);

            async Task<CargaMasivaDetalleDto> ValidateAsync(CargaMasivaService service, byte[] bytes)
            {
                using var stream = new MemoryStream(bytes);
                return await service.ValidarAsync(TipoCargaMasiva.VariantesInventario,
                    "duplicate.csv", "text/csv", bytes.Length, stream);
            }

            await using (var db = Context(options, aId))
            {
                var unauthorized = Service(db, actorA);
                var deniedConfirmed = await Assert.ThrowsAsync<ForbiddenAccessException>(
                    () => ValidateAsync(unauthorized, confirmedBytes));
                var deniedPending = await Assert.ThrowsAsync<ForbiddenAccessException>(
                    () => ValidateAsync(unauthorized, pendingBytes));
                Assert.Equal("No tienes acceso a esta carga masiva.", deniedConfirmed.Message);
                Assert.Equal(deniedConfirmed.Message, deniedPending.Message);
                var owner = Service(db, peerA);
                var ownConfirmed = await Assert.ThrowsAsync<BusinessRuleException>(
                    () => ValidateAsync(owner, confirmedBytes));
                Assert.Contains($"#{confirmedId}", ownConfirmed.Message);
                var ownPending = await ValidateAsync(owner, pendingBytes);
                Assert.Equal(pendingId, ownPending.Id);
                Assert.True(ownPending.ArchivoReutilizado);
                Assert.Equal(4, await db.CargasMasivas.CountAsync());
            }

            async Task SetMembershipAsync(bool active)
            {
                await using var authorityDb = new AppDbContext(options);
                var membership = await authorityDb.UsuarioEmpresas.IgnoreQueryFilters()
                    .SingleAsync(x => x.UsuarioId == actorA && x.EmpresaId == aId);
                if (active) membership.Activar();
                else membership.Desactivar();
                await authorityDb.SaveChangesAsync();
            }

            // The real MySQL job SELECT succeeds; revocation is committed on
            // another connection before the service publishes data/authority.
            Func<CargaMasivaService, Task>[] reads =
            [
                s => s.GetPagedAsync(new PagedRequest { PageSize = 100 }),
                s => s.GetByIdAsync(ownA),
                s => s.AutorizarConfirmacionAsync(ownA),
                s => ValidateAsync(s, confirmedBytes)
            ];
            foreach (var read in reads)
            {
                var probe = new RevokeMembershipAfterJobRead(() => SetMembershipAsync(false));
                var intercepted = new DbContextOptionsBuilder<AppDbContext>(options)
                    .AddInterceptors(probe).Options;
                try
                {
                    await using var requestDb = Context(intercepted, aId);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => read(Service(requestDb, actorA)));
                    Assert.True(probe.Fired);
                    await using var authorityDb = new AppDbContext(options);
                    Assert.False(await authorityDb.UsuarioEmpresas.IgnoreQueryFilters()
                        .Where(x => x.UsuarioId == actorA && x.EmpresaId == aId)
                        .Select(x => x.Activa).SingleAsync());
                    await using var otherDb = Context(options, bId);
                    Assert.Equal(ownB, (await Service(otherDb, actorB).GetByIdAsync(ownB))?.Id);
                }
                finally
                {
                    await SetMembershipAsync(true);
                }

                await using var restoredDb = Context(options, aId);
                Assert.Equal(ownA, (await Service(restoredDb, actorA).GetByIdAsync(ownA))?.Id);
                Assert.Equal(ownA, Assert.Single((await Service(restoredDb, actorA)
                    .GetPagedAsync(new PagedRequest { PageSize = 100 })).Items).Id);
            }

            await using (var db = new AppDbContext(options))
            {
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => Service(db, actorA)
                    .GetPagedAsync(new PagedRequest()));
                var membership = await db.UsuarioEmpresas.IgnoreQueryFilters()
                    .SingleAsync(x => x.UsuarioId == actorA && x.EmpresaId == aId);
                membership.Desactivar();
                await db.SaveChangesAsync();
            }
            await using (var db = Context(options, aId))
            {
                var service = Service(db, actorA);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByIdAsync(ownA));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DescargarErroresAsync(ownA, "csv"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DescargarErroresAsync(ownA, "xlsx"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetPagedAsync(new PagedRequest()));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => ValidateAsync(service, confirmedBytes));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.AutorizarConfirmacionAsync(ownA));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.ConfirmarAsync(ownA));
            }
            await using (var db = Context(options, aId))
            {
                // A denied confirmation must leave both the peer's job and the
                // revoked actor's job unchanged in the physical database.
                var jobs = await db.CargasMasivas.AsNoTracking()
                    .Where(x => x.Id == otherA || x.Id == ownA).ToListAsync();
                Assert.Equal(2, jobs.Count);
                Assert.All(jobs, job =>
                {
                    Assert.Equal(EstadoCargaMasiva.Validada, job.Estado);
                    Assert.Null(job.ErrorGeneral);
                    Assert.Null(job.FechaConfirmacion);
                });
            }
            await using (var db = Context(options, bId))
                Assert.Equal(ownB, (await Service(db, actorB).GetByIdAsync(ownB))?.Id);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RealMySqlPurchaseUploadRejectsMembershipRevokedDuringStorageIo()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL is mandatory");
        var cs = new MySqlConnectionStringBuilder(raw);
        if (cs.Server is not ("127.0.0.1" or "localhost") || cs.Port != 3306)
            throw new InvalidOperationException("Only local CI MySQL is allowed");
        cs.Database = "c1503_upload_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(cs.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            int aId, bId, actorA, actorB;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var a = new Empresa("C1503 files A");
                var b = new Empresa("C1503 files B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                aId = a.Id;
                bId = b.Id;
                var roleA = new Rol { Nombre = "C1503 files A member", NombreNormalizado = "C1503_FILES_A_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = aId, Activo = true };
                var roleB = new Rol { Nombre = "C1503 files B member", NombreNormalizado = "C1503_FILES_B_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = bId, Activo = true };
                setup.Roles.AddRange(roleA, roleB);
                await setup.SaveChangesAsync();
                var uA = new Usuario { NombreUsuario = "c1503-file-a", NombreCompleto = "Actor A",
                    PasswordHash = "not-authenticatable", RolId = roleA.Id, Activo = true };
                var uB = new Usuario { NombreUsuario = "c1503-file-b", NombreCompleto = "Actor B",
                    PasswordHash = "not-authenticatable", RolId = roleB.Id, Activo = true };
                setup.Usuarios.AddRange(uA, uB);
                await setup.SaveChangesAsync();
                actorA = uA.Id;
                actorB = uB.Id;
                setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(actorA, aId, roleA.Id),
                    new UsuarioEmpresa(actorB, bId, roleB.Id));
                await setup.SaveChangesAsync();
                var edit = await setup.Permisos.IgnoreQueryFilters().FirstOrDefaultAsync(p =>
                    p.Modulo == ModuloSistema.Compras && p.Accion == AccionPermiso.Editar &&
                    p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado);
                if (edit is null)
                {
                    edit = new Permiso { Codigo = "C1503.COMPRAS.EDITAR", Nombre = "Synthetic purchase edit",
                        Modulo = ModuloSistema.Compras, Accion = AccionPermiso.Editar,
                        Ambito = AmbitoAutorizacion.Empresa, Activo = true };
                    setup.Permisos.Add(edit);
                    await setup.SaveChangesAsync();
                }
                setup.RolPermisos.AddRange(new RolPermiso { RolId = roleA.Id, PermisoId = edit.Id },
                    new RolPermiso { RolId = roleB.Id, PermisoId = edit.Id });
                await setup.SaveChangesAsync();
            }

            async Task<int> SeedPurchaseAsync(int tenant, int actor, string label)
            {
                await using var db = Context(options, tenant);
                var compra = new Compra { EmpresaId = tenant, NumeroCompra = "C1503-UPLOAD-" + label,
                    ProveedorNombre = "Synthetic CI", CreadoPorUsuarioId = actor };
                db.Set<Compra>().Add(compra);
                await db.SaveChangesAsync();
                return compra.Id;
            }

            var ownA = await SeedPurchaseAsync(aId, actorA, "A");
            var ownB = await SeedPurchaseAsync(bId, actorB, "B");
            var assetA = new DocumentoAlmacenado("https://example.invalid/upload-A", "ci-A", "raw", "application/pdf", 9);
            var assetB = new DocumentoAlmacenado("https://example.invalid/upload-B", "ci-B", "raw", "application/pdf", 9);
            var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
            storage.Setup(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>()))
                .Returns((StorageTenantContext _, string op, string mime) =>
                    new CompraDocumentoReservaCarga(op, CompraDocumentoReservaCarga.TipoRecurso(mime), new string('A', 64)));
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    await using var revocation = new AppDbContext(options);
                    var membership = await revocation.UsuarioEmpresas.IgnoreQueryFilters()
                        .SingleAsync(x => x.UsuarioId == actorA && x.EmpresaId == aId);
                    membership.Desactivar();
                    await revocation.SaveChangesAsync();
                    return assetA;
                });
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == bId && t.UsuarioId == actorB),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(assetB);
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                    assetA.PublicId, assetA.ResourceType, CancellationToken.None))
                .Returns(Task.CompletedTask);

            async Task ExerciseAsync(int tenant, int actorId, bool revoke)
            {
                var http = new DefaultHttpContext();
                http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                http.Request.Headers["X-Empresa-Id"] = tenant.ToString();
                var accessor = new HttpContextAccessor { HttpContext = http };
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: accessor);
                var actor = new Mock<ICurrentUserService>();
                actor.SetupGet(x => x.UsuarioId).Returns((int?)actorId);
                actor.SetupGet(x => x.EstaAutenticado).Returns(true);
                var scope = new UsuarioScopeService(db, actor.Object);
                var audit = new Mock<IAuditoriaService>();
                var permisos = new PermisoService(new RolPermisoRepository(db), new RolRepository(db),
                    new PermisoRepository(db), audit.Object, actor.Object, scope);
                var service = new CompraDocumentoService(new CompraRepository(db, actor.Object, scope),
                    new CompraDocumentoRepository(db), storage.Object, actor.Object, audit.Object, accessor, scope, permisos);

                using var bytes = new MemoryStream(Encoding.ASCII.GetBytes("%PDF-1.4\n"));
                var file = new FormFile(bytes, 0, bytes.Length, "archivo", "receipt.pdf")
                    { Headers = new HeaderDictionary(), ContentType = "application/pdf" };
                System.Text.Json.JsonElement AuditPayload(int index, int referenceId,
                    string entity, string state, int purchaseId)
                {
                    var invocation = audit.Invocations[index];
                    Assert.Equal(nameof(IAuditoriaService.RegistrarEstrictoAsync), invocation.Method.Name);
                    Assert.Equal(ModuloSistema.Compras, Assert.IsType<ModuloSistema>(invocation.Arguments[0]));
                    Assert.Equal(AccionPermiso.Editar, Assert.IsType<AccionPermiso>(invocation.Arguments[1]));
                    Assert.Equal(referenceId, Assert.IsType<int>(invocation.Arguments[3]));
                    Assert.Equal(entity, Assert.IsType<string>(invocation.Arguments[4]));
                    Assert.Null(invocation.Arguments[5]);
                    Assert.Null(invocation.Arguments[7]);
                    Assert.Equal("Exito", Assert.IsType<string>(invocation.Arguments[8]));
                    Assert.Null(invocation.Arguments[9]);
                    var payload = System.Text.Json.JsonSerializer.SerializeToElement(invocation.Arguments[6]);
                    Assert.Equal(state, payload.GetProperty("estado").GetString());
                    Assert.Equal(purchaseId, payload.GetProperty("compraId").GetInt32());
                    Assert.True(Guid.TryParseExact(payload.GetProperty("operacionId").GetString(), "N", out _));
                    return payload;
                }

                if (revoke)
                {
                    await Assert.ThrowsAsync<BusinessRuleException>(() => service.UploadAsync(ownB, file));
                    Assert.Empty(audit.Invocations);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UploadAsync(ownA, file));
                    // Historical provider and compensation facts belong to the
                    // original operation; they do not grant local admission.
                    Assert.Equal(4, audit.Invocations.Count);
                    var intent = AuditPayload(0, ownA, "CompraDocumentoCarga", "INTENCION_CARGA", ownA);
                    Assert.Equal(5, intent.EnumerateObject().Count());
                    Assert.Equal(new string('A', 64), intent.GetProperty("huellaDestino").GetString());
                    Assert.Equal("raw", intent.GetProperty("tipoRecurso").GetString());
                    Assert.False(intent.TryGetProperty("huellaObjeto", out _));
                    var ack = AuditPayload(1, ownA, "CompraDocumentoCarga", "ACK_CARGA_PROVEEDOR", ownA);
                    var compensation = AuditPayload(2, ownA, "CompraDocumentoCarga", "INTENCION_COMPENSACION_CARGA", ownA);
                    var compensated = AuditPayload(3, ownA, "CompraDocumentoCarga", "ACK_COMPENSACION_CARGA", ownA);
                    var operationId = intent.GetProperty("operacionId").GetString();
                    var expectedDigest = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                        System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
                        {
                            empresaId = aId, compraId = ownA, assetA.Url, assetA.PublicId, assetA.ResourceType
                        })));
                    foreach (var stage in new[] { ack, compensation, compensated })
                    {
                        Assert.Equal(6, stage.EnumerateObject().Count());
                        Assert.Equal(operationId, stage.GetProperty("operacionId").GetString());
                        Assert.Equal(expectedDigest, stage.GetProperty("huellaObjeto").GetString());
                        Assert.Equal(intent.GetProperty("huellaDestino").GetString(), stage.GetProperty("huellaDestino").GetString());
                        Assert.Equal("raw", stage.GetProperty("tipoRecurso").GetString());
                    }
                    foreach (var payload in new[] { intent, ack, compensation, compensated })
                    {
                        Assert.DoesNotContain(assetA.Url, payload.GetRawText());
                        Assert.DoesNotContain(assetA.PublicId, payload.GetRawText());
                    }
                    // A subsequent denied request must emit no additional facts.
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UploadAsync(ownA, file));
                    Assert.Equal(4, audit.Invocations.Count);
                }
                else
                {
                    var result = await service.UploadAsync(ownB, file);
                    Assert.Equal(ownB, result.CompraId);
                    Assert.Equal("receipt.pdf", result.NombreOriginal);
                    Assert.True(result.Id > 0);
                    // The positive tenant must record exactly three correlated
                    // facts, in order, and never log the raw provider locator.
                    Assert.Equal(3, audit.Invocations.Count);
                    var intent = AuditPayload(0, ownB, "CompraDocumentoCarga", "INTENCION_CARGA", ownB);
                    Assert.Equal(5, intent.EnumerateObject().Count());
                    Assert.Equal(new string('A', 64), intent.GetProperty("huellaDestino").GetString());
                    Assert.Equal("raw", intent.GetProperty("tipoRecurso").GetString());
                    Assert.False(intent.TryGetProperty("huellaObjeto", out _));
                    var ack = AuditPayload(1, ownB, "CompraDocumentoCarga", "ACK_CARGA_PROVEEDOR", ownB);
                    var local = AuditPayload(2, result.Id, "CompraDocumento", "CARGA_LOCAL_CONFIRMADA", ownB);
                    var operationId = intent.GetProperty("operacionId").GetString();
                    Assert.Equal(operationId, ack.GetProperty("operacionId").GetString());
                    Assert.Equal(operationId, local.GetProperty("operacionId").GetString());
                    var expectedDigest = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                        System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
                        {
                            empresaId = bId, compraId = ownB, assetB.Url, assetB.PublicId, assetB.ResourceType
                        })));
                    Assert.Equal(expectedDigest, ack.GetProperty("huellaObjeto").GetString());
                    Assert.Equal(expectedDigest, local.GetProperty("huellaObjeto").GetString());
                    foreach (var stage in new[] { ack, local })
                    {
                        Assert.Equal(intent.GetProperty("huellaDestino").GetString(), stage.GetProperty("huellaDestino").GetString());
                        Assert.Equal("raw", stage.GetProperty("tipoRecurso").GetString());
                    }
                    foreach (var payload in new[] { intent, ack, local })
                    {
                        Assert.DoesNotContain(assetB.Url, payload.GetRawText());
                        Assert.DoesNotContain(assetB.PublicId, payload.GetRawText());
                    }
                }
            }

            await ExerciseAsync(aId, actorA, true);
            await ExerciseAsync(bId, actorB, false);
            storage.Verify(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == bId && t.UsuarioId == actorB),
                It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                assetA.PublicId, assetA.ResourceType, CancellationToken.None), Times.Once);
            storage.Verify(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), "application/pdf"), Times.Exactly(2));
            storage.VerifyNoOtherCalls();

            await using var readback = new AppDbContext(options);
            var persisted = await readback.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.CompraId == ownA || x.CompraId == ownB).ToListAsync();
            var only = Assert.Single(persisted);
            Assert.Equal(ownB, only.CompraId);
            Assert.Equal(bId, only.EmpresaId);
            Assert.Equal(assetB.PublicId, only.PublicId);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RealMySqlPurchaseDownloadRejectsMembershipRevokedDuringStorageIo()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL is mandatory");
        var cs = new MySqlConnectionStringBuilder(raw);
        if (cs.Server is not ("127.0.0.1" or "localhost") || cs.Port != 3306)
            throw new InvalidOperationException("Only local CI MySQL is allowed");
        cs.Database = "c1503_files_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(cs.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            int aId, bId, actorA, actorB;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var a = new Empresa("C1503 files A");
                var b = new Empresa("C1503 files B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                aId = a.Id;
                bId = b.Id;
                var roleA = new Rol { Nombre = "C1503 files A member", NombreNormalizado = "C1503_FILES_A_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = aId, Activo = true };
                var roleB = new Rol { Nombre = "C1503 files B member", NombreNormalizado = "C1503_FILES_B_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = bId, Activo = true };
                setup.Roles.AddRange(roleA, roleB);
                await setup.SaveChangesAsync();
                var uA = new Usuario { NombreUsuario = "c1503-file-a", NombreCompleto = "Actor A",
                    PasswordHash = "not-authenticatable", RolId = roleA.Id, Activo = true };
                var uB = new Usuario { NombreUsuario = "c1503-file-b", NombreCompleto = "Actor B",
                    PasswordHash = "not-authenticatable", RolId = roleB.Id, Activo = true };
                setup.Usuarios.AddRange(uA, uB);
                await setup.SaveChangesAsync();
                actorA = uA.Id;
                actorB = uB.Id;
                setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(actorA, aId, roleA.Id),
                    new UsuarioEmpresa(actorB, bId, roleB.Id));
                await setup.SaveChangesAsync();
                await SeedPurchaseExportGrantAsync(setup, roleA.Id, roleB.Id);
            }

            async Task<(int CompraId, int DocumentoId)> SeedAsync(int tenant, int actor, string label)
            {
                await using var db = Context(options, tenant);
                var compra = new Compra { EmpresaId = tenant, NumeroCompra = "C1503-FILE-" + label,
                    ProveedorNombre = "Synthetic CI", CreadoPorUsuarioId = actor };
                db.Set<Compra>().Add(compra);
                await db.SaveChangesAsync();
                var doc = new CompraDocumento { EmpresaId = tenant, CompraId = compra.Id,
                    NombreOriginal = label + ".pdf", ContentType = "application/pdf", SizeBytes = 3,
                    Url = "https://example.invalid/c1503-" + label, PublicId = "ci-" + label,
                    ResourceType = "raw", CreadoPorUsuarioId = actor };
                db.Set<CompraDocumento>().Add(doc);
                await db.SaveChangesAsync();
                return (compra.Id, doc.Id);
            }

            var ownA = await SeedAsync(aId, actorA, "A");
            var ownB = await SeedAsync(bId, actorB, "B");
            var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
            using var deniedStream = new MemoryStream(new byte[] { 1, 2, 3 });
            using var allowedStream = new MemoryStream(new byte[] { 4, 5, 6 });
            storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                    It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-A" && a.PublicId == "ci-A" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    // Commit a real membership revocation after authorization, during the I/O boundary.
                    await using var revocation = new AppDbContext(options);
                    var membership = await revocation.UsuarioEmpresas.IgnoreQueryFilters()
                        .SingleAsync(x => x.UsuarioId == actorA && x.EmpresaId == aId);
                    membership.Desactivar();
                    await revocation.SaveChangesAsync();
                    return ((Stream Contenido, string ContentType)?)(deniedStream, "application/pdf");
                });
            storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == bId && t.UsuarioId == actorB),
                    It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-B" && a.PublicId == "ci-B" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .ReturnsAsync(((Stream Contenido, string ContentType)?)(allowedStream, "application/pdf"));

            async Task ExerciseAsync(int tenant, int actorId, bool revoke)
            {
                var http = new DefaultHttpContext();
                http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                http.Request.Headers["X-Empresa-Id"] = tenant.ToString();
                var accessor = new HttpContextAccessor { HttpContext = http };
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: accessor);
                var actor = new Mock<ICurrentUserService>();
                actor.SetupGet(x => x.UsuarioId).Returns((int?)actorId);
                actor.SetupGet(x => x.EstaAutenticado).Returns(true);
                var scope = new UsuarioScopeService(db, actor.Object);
                var audit = new Mock<IAuditoriaService>();
                var permisos = new PermisoService(new RolPermisoRepository(db), new RolRepository(db),
                    new PermisoRepository(db), audit.Object, actor.Object, scope);
                Assert.True(await permisos.TienePermisoAsync(tenant, ModuloSistema.Compras, AccionPermiso.Exportar));
                var service = new CompraDocumentoService(new CompraRepository(db, actor.Object, scope),
                    new CompraDocumentoRepository(db), storage.Object, actor.Object, audit.Object, accessor, scope, permisos);
                if (revoke)
                {
                    Assert.Null(await service.DownloadAsync(ownA.CompraId, ownB.DocumentoId));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                        service.DownloadAsync(ownA.CompraId, ownA.DocumentoId));
                    Assert.False(deniedStream.CanRead);
                    audit.VerifyNoOtherCalls();
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                        service.DownloadAsync(ownA.CompraId, ownA.DocumentoId));
                }
                else
                {
                    var result = await service.DownloadAsync(ownB.CompraId, ownB.DocumentoId);
                    Assert.NotNull(result);
                    Assert.Same(allowedStream, result.Value.Contenido);
                    Assert.Equal(new byte[] { 4, 5, 6 }, allowedStream.ToArray());
                    Assert.Equal("B.pdf", result.Value.NombreArchivo);
                    await RevokePurchaseExportGrantAsync(db, tenant, actorId);
                    Assert.False(await permisos.TienePermisoAsync(tenant, ModuloSistema.Compras, AccionPermiso.Exportar));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                        service.DownloadAsync(ownB.CompraId, ownB.DocumentoId));
                }
            }

            await ExerciseAsync(aId, actorA, true);
            await ExerciseAsync(bId, actorB, false);
            storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-A" && a.PublicId == "ci-A" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-B" && a.PublicId == "ci-B" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RealMySqlPurchaseDownloadRevalidatesAfterAudit(bool revokeMembership)
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL is mandatory");
        var cs = new MySqlConnectionStringBuilder(raw);
        if (cs.Server is not ("127.0.0.1" or "localhost") || cs.Port != 3306)
            throw new InvalidOperationException("Only local CI MySQL is allowed");
        cs.Database = "c1503_files_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(cs.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            int aId, bId, actorA, actorB;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var a = new Empresa("C1503 files A");
                var b = new Empresa("C1503 files B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                aId = a.Id;
                bId = b.Id;
                var roleA = new Rol { Nombre = "C1503 files A member", NombreNormalizado = "C1503_FILES_A_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = aId, Activo = true };
                var roleB = new Rol { Nombre = "C1503 files B member", NombreNormalizado = "C1503_FILES_B_MEMBER",
                    Ambito = AmbitoAutorizacion.Empresa, EmpresaId = bId, Activo = true };
                setup.Roles.AddRange(roleA, roleB);
                await setup.SaveChangesAsync();
                var uA = new Usuario { NombreUsuario = "c1503-file-a", NombreCompleto = "Actor A",
                    PasswordHash = "not-authenticatable", RolId = roleA.Id, Activo = true };
                var uB = new Usuario { NombreUsuario = "c1503-file-b", NombreCompleto = "Actor B",
                    PasswordHash = "not-authenticatable", RolId = roleB.Id, Activo = true };
                setup.Usuarios.AddRange(uA, uB);
                await setup.SaveChangesAsync();
                actorA = uA.Id;
                actorB = uB.Id;
                setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(actorA, aId, roleA.Id),
                    new UsuarioEmpresa(actorB, bId, roleB.Id));
                await setup.SaveChangesAsync();
                await SeedPurchaseExportGrantAsync(setup, roleA.Id, roleB.Id);
            }

            async Task<(int CompraId, int DocumentoId)> SeedAsync(int tenant, int actor, string label)
            {
                await using var db = Context(options, tenant);
                var compra = new Compra { EmpresaId = tenant, NumeroCompra = "C1503-FILE-" + label,
                    ProveedorNombre = "Synthetic CI", CreadoPorUsuarioId = actor };
                db.Set<Compra>().Add(compra);
                await db.SaveChangesAsync();
                var doc = new CompraDocumento { EmpresaId = tenant, CompraId = compra.Id,
                    NombreOriginal = label + ".pdf", ContentType = "application/pdf", SizeBytes = 3,
                    Url = "https://example.invalid/c1503-" + label, PublicId = "ci-" + label,
                    ResourceType = "raw", CreadoPorUsuarioId = actor };
                db.Set<CompraDocumento>().Add(doc);
                await db.SaveChangesAsync();
                return (compra.Id, doc.Id);
            }

            var ownA = await SeedAsync(aId, actorA, "A");
            var ownB = await SeedAsync(bId, actorB, "B");
            var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
            using var deniedStream = new MemoryStream(new byte[] { 1, 2, 3 });
            using var allowedStream = new MemoryStream(new byte[] { 4, 5, 6 });
            storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == aId && t.UsuarioId == actorA),
                    It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-A" && a.PublicId == "ci-A" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .ReturnsAsync(((Stream Contenido, string ContentType)?)(deniedStream, "application/pdf"));
            storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == bId && t.UsuarioId == actorB),
                    It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-B" && a.PublicId == "ci-B" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .ReturnsAsync(((Stream Contenido, string ContentType)?)(allowedStream, "application/pdf"));

            async Task ExerciseAsync(int tenant, int actorId, bool revoke)
            {
                var http = new DefaultHttpContext();
                http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                http.Request.Headers["X-Empresa-Id"] = tenant.ToString();
                var accessor = new HttpContextAccessor { HttpContext = http };
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: accessor);
                var actor = new Mock<ICurrentUserService>();
                actor.SetupGet(x => x.UsuarioId).Returns((int?)actorId);
                actor.SetupGet(x => x.EstaAutenticado).Returns(true);
                var scope = new UsuarioScopeService(db, actor.Object);
                var audit = new Mock<IAuditoriaService>();
                if (revoke)
                {
                    audit.Setup(x => x.RegistrarEstrictoAsync(ModuloSistema.Compras, AccionPermiso.Exportar,
                        It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                        It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
                        .Returns(async () =>
                        {
                            // Keep the authenticated request's ambient HttpContext intact.
                            // HttpContextAccessor instances share an AsyncLocal holder;
                            // constructing another one here clears the caller's holder.
                            // A second DbContext still supplies independent persisted state.
                            await using var mutation = new AppDbContext(options, tenantHttpContextAccessor: accessor);
                            if (revokeMembership)
                            {
                                var membership = await mutation.UsuarioEmpresas.IgnoreQueryFilters()
                                    .SingleAsync(x => x.UsuarioId == actorA && x.EmpresaId == aId);
                                membership.Desactivar();
                            }
                            else
                            {
                                var changed = await mutation.Set<CompraDocumento>().SingleAsync(x => x.Id == ownA.DocumentoId);
                                changed.Url = "https://example.invalid/c1503-replaced";
                                changed.PublicId = "ci-replaced";
                            }
                            await mutation.SaveChangesAsync();
                            Assert.Same(http, accessor.HttpContext);
                        });
                }
                var permisos = new PermisoService(new RolPermisoRepository(db), new RolRepository(db),
                    new PermisoRepository(db), audit.Object, actor.Object, scope);
                Assert.True(await permisos.TienePermisoAsync(tenant, ModuloSistema.Compras, AccionPermiso.Exportar));
                var service = new CompraDocumentoService(new CompraRepository(db, actor.Object, scope),
                    new CompraDocumentoRepository(db), storage.Object, actor.Object, audit.Object, accessor, scope, permisos);
                if (revoke)
                {
                    Assert.Null(await service.DownloadAsync(ownA.CompraId, ownB.DocumentoId));
                    if (revokeMembership)
                    {
                        var denial = await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                            service.DownloadAsync(ownA.CompraId, ownA.DocumentoId));
                        Assert.Equal("El usuario autenticado no tiene una membresía activa en la empresa solicitada.", denial.Message);
                    }
                    else
                        Assert.Null(await service.DownloadAsync(ownA.CompraId, ownA.DocumentoId));
                    Assert.False(deniedStream.CanRead);
                    audit.Verify(x => x.RegistrarEstrictoAsync(ModuloSistema.Compras, AccionPermiso.Exportar,
                        It.Is<string>(message => message.StartsWith("Solicitud de descarga de comprobante de la compra ") && message.EndsWith("; entrega no confirmada.")),
                        It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                        It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Once);
                    audit.Verify(x => x.RegistrarEstrictoAsync(ModuloSistema.Compras, AccionPermiso.Exportar,
                        It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                        It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Once);
                }
                else
                {
                    var result = await service.DownloadAsync(ownB.CompraId, ownB.DocumentoId);
                    Assert.NotNull(result);
                    Assert.Same(allowedStream, result.Value.Contenido);
                    Assert.Equal(new byte[] { 4, 5, 6 }, allowedStream.ToArray());
                    Assert.Equal("B.pdf", result.Value.NombreArchivo);
                    await RevokePurchaseExportGrantAsync(db, tenant, actorId);
                    Assert.False(await permisos.TienePermisoAsync(tenant, ModuloSistema.Compras, AccionPermiso.Exportar));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                        service.DownloadAsync(ownB.CompraId, ownB.DocumentoId));
                    audit.Verify(x => x.RegistrarEstrictoAsync(ModuloSistema.Compras, AccionPermiso.Exportar,
                        It.Is<string>(message => message.StartsWith("Solicitud de descarga de comprobante de la compra ") && message.EndsWith("; entrega no confirmada.")),
                        It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                        It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()), Times.Once);
                }
            }

            await ExerciseAsync(aId, actorA, true);
            await ExerciseAsync(bId, actorB, false);
            storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-A" && a.PublicId == "ci-A" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(a => a.Url == "https://example.invalid/c1503-B" && a.PublicId == "ci-B" && a.ResourceType == "raw" && a.ContentType == "application/pdf" && a.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private static async Task SeedPurchaseExportGrantAsync(AppDbContext setup, int roleA, int roleB)
    {
        var export = await setup.Permisos.IgnoreQueryFilters().FirstOrDefaultAsync(p =>
            p.Modulo == ModuloSistema.Compras && p.Accion == AccionPermiso.Exportar &&
            p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado);
        if (export is null)
        {
            export = new Permiso { Codigo = "C1503.COMPRAS.EXPORTAR", Nombre = "Synthetic purchase export",
                Modulo = ModuloSistema.Compras, Accion = AccionPermiso.Exportar,
                Ambito = AmbitoAutorizacion.Empresa, Activo = true };
            setup.Permisos.Add(export);
            await setup.SaveChangesAsync();
        }
        setup.RolPermisos.AddRange(new RolPermiso { RolId = roleA, PermisoId = export.Id },
            new RolPermiso { RolId = roleB, PermisoId = export.Id });
        await setup.SaveChangesAsync();
    }

    private static async Task RevokePurchaseExportGrantAsync(AppDbContext db, int tenant, int actorId)
    {
        var membership = await db.UsuarioEmpresas.IgnoreQueryFilters()
            .SingleAsync(x => x.UsuarioId == actorId && x.EmpresaId == tenant);
        var grant = await db.RolPermisos.IgnoreQueryFilters().SingleAsync(x =>
            x.RolId == membership.RolId && x.Permiso.Modulo == ModuloSistema.Compras &&
            x.Permiso.Accion == AccionPermiso.Exportar);
        db.RolPermisos.Remove(grant);
        await db.SaveChangesAsync();
    }

    // This is the actual HTTP guard with signed, ephemeral JWTs and two real
    // companies in Oracle MySQL. It does not opt into a pilot or bypass P0.
    private static async Task AssertHttpQuarantineAsync(
        string connectionString, DbContextOptions<AppDbContext> options,
        int aId, int bId, int actorA, int actorB, int ownA, int otherA, int ownB)
    {
        const string issuer = "c1503-ci";
        const string audience = "c1503-ci-http";
        var key = new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(32));
        await using var db = new AppDbContext(options);
        async Task<string> SignAsync(int actorId)
        {
            var roleId = await db.Usuarios.IgnoreQueryFilters()
                .Where(u => u.Id == actorId).Select(u => u.RolId).SingleAsync();
            return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
                issuer, audience,
                new[] { new Claim("id", actorId.ToString()),
                    new Claim("rolId", roleId.ToString()), new Claim("esAdministrador", "false") },
                expires: DateTime.UtcNow.AddMinutes(5),
                signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256)));
        }
        var jwtA = await SignAsync(actorA);
        var jwtB = await SignAsync(actorB);
        var config = new ConfigurationBuilder().Build();
        using var host = await new HostBuilder()
            .ConfigureWebHost(web => web.UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddDbContext<AppDbContext>(o =>
                        o.UseMySQL(connectionString, mysql => mysql.MigrationsAssembly(
                            "Solqaryn.Infrastructure.Migrations")));
                    services.AddHttpContextAccessor();
                    services.AddSingleton<IConfiguration>(config);
                    // Inert collaborators for other routes; the quarantined
                    // job endpoints cannot execute their actions.
                    services.AddSingleton(Mock.Of<IPublicStoreHostTenantResolver>());
                    services.AddSingleton(Mock.Of<IPublicStoreProofReplayStore>());
                    services.AddScoped<ICurrentUserService, CurrentUserService>();
                    services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                    services.AddScoped<IRolPermisoRepository, RolPermisoRepository>();
                    services.AddScoped<IRolRepository, RolRepository>();
                    services.AddScoped<IPermisoRepository, PermisoRepository>();
                    services.AddScoped<IPermisoService, PermisoService>();
                    services.AddScoped<IUnitOfWork, UnitOfWork>();
                    services.AddScoped<IAuditoriaRepository, AuditoriaRepository>();
                    services.AddScoped<IAuditoriaService, AuditoriaService>();
                    services.AddSingleton(Mock.Of<ITipoClientePredeterminadoResolver>());
                    services.AddScoped<ICargaMasivaService, CargaMasivaService>();
                    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                        .AddJwtBearer(o => o.TokenValidationParameters = new TokenValidationParameters
                        {
                            ValidateIssuer = true, ValidateAudience = true,
                            ValidateLifetime = true, ValidateIssuerSigningKey = true,
                            ValidIssuer = issuer, ValidAudience = audience,
                            IssuerSigningKey = key, ClockSkew = TimeSpan.Zero
                        });
                    services.AddAuthorization();
                    services.AddControllers().AddApplicationPart(typeof(CargasMasivasController).Assembly);
                })
                .Configure(app =>
                {
                    app.UseRouting();
                    app.UseMiddleware<ExceptionHandlingMiddleware>();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseMiddleware<UnscopedCommercialTenantGuardMiddleware>();
                    app.UseEndpoints(routes => routes.MapControllers());
                })).StartAsync();
        using var client = host.GetTestClient();
        async Task DeniedAsync(HttpMethod method, string route, int tenant, string? jwt,
            HttpStatusCode expected)
        {
            using var request = new HttpRequestMessage(method, route);
            request.Headers.TryAddWithoutValidation("X-Empresa-Id", tenant.ToString());
            if (jwt is not null)
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
            using var response = await client.SendAsync(request);
            Assert.Equal(expected, response.StatusCode);
            Assert.Null(response.Content.Headers.ContentDisposition);
            var body = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain("C1503_REPORT_", body);
            if (expected == HttpStatusCode.ServiceUnavailable)
            {
                using var json = JsonDocument.Parse(body);
                Assert.Equal("TENANT_DATA_ISOLATION_REQUIRED", json.RootElement.GetProperty("code").GetString());
                Assert.True(response.Headers.CacheControl?.Private == true);
                Assert.True(response.Headers.CacheControl?.NoStore == true);
            }
        }
        var ownRoute = $"/cargas-masivas/{ownA}/errores?formato=csv";
        await DeniedAsync(HttpMethod.Get, ownRoute, aId, null, HttpStatusCode.Unauthorized);
        await DeniedAsync(HttpMethod.Get, ownRoute, aId, "invalid.jwt.signature", HttpStatusCode.Unauthorized);
        foreach (var (jwt, tenant) in new[] { (jwtA, aId), (jwtA, bId), (jwtB, bId), (jwtB, aId) })
        {
            await DeniedAsync(HttpMethod.Get, "/cargas-masivas", tenant, jwt, HttpStatusCode.ServiceUnavailable);
            foreach (var id in new[] { ownA, otherA, ownB, int.MaxValue })
            {
                foreach (var format in new[] { "csv", "xlsx" })
                    await DeniedAsync(HttpMethod.Get, $"/cargas-masivas/{id}/errores?formato={format}",
                        tenant, jwt, HttpStatusCode.ServiceUnavailable);
                await DeniedAsync(HttpMethod.Get, $"/cargas-masivas/{id}/progreso",
                    tenant, jwt, HttpStatusCode.ServiceUnavailable);
                await DeniedAsync(HttpMethod.Post, $"/cargas-masivas/{id}/confirmar",
                    tenant, jwt, HttpStatusCode.ServiceUnavailable);
            }
        }
        db.ChangeTracker.Clear();
        var unchanged = await db.CargasMasivas.IgnoreQueryFilters().AsNoTracking()
            .Where(j => j.Id == ownA || j.Id == otherA || j.Id == ownB).ToListAsync();
        Assert.Equal(3, unchanged.Count);
        Assert.All(unchanged, j =>
        {
            Assert.Equal(EstadoCargaMasiva.Validada, j.Estado);
            Assert.Null(j.FechaConfirmacion);
        });
    }
}
