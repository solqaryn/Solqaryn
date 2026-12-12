using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Integration;

/// <summary>
/// C14-02.M06.06: DELETE real, JWT/RBAC A/B y reversión SQL del agregado.
/// No certifica otras superficies de aceptación ni habilita el piloto fuera del TestServer.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C1402M0606ProductDeleteRealHttpMysql84Tests
{
    private const string Issuer = "c1402-m0606-ephemeral-issuer";
    private const string Audience = "c1402-m0606-ephemeral-audience";
    private static readonly SymmetricSecurityKey Key = new(
        Encoding.UTF8.GetBytes("c1402-m0606-local-test-signing-key-isolated-2026"));

    [Fact]
    public async Task RealDeleteRequiresLiveTenantGrantAndRollsBackProductVariantsAndAudit()
    {
        var raw = Environment.GetEnvironmentVariable("C1402_M0606_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") ||
            origin.Port != 3306 || origin.UserID != "root" ||
            origin.Database != "c1402_m0606_bootstrap")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");

        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c1402_delete_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var command = db.Database.GetDbConnection().CreateCommand())
            {
                command.CommandText = "SELECT VERSION()";
                Assert.StartsWith("8.4.", Convert.ToString(await command.ExecuteScalarAsync()));
            }
            await db.Database.CloseConnectionAsync();

            var a = new Empresa("C1402M0606 Tenant A");
            var b = new Empresa("C1402M0606 Tenant B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var roleA = new Rol
            {
                Nombre = "C1402M0606 role A", NombreNormalizado = "C1402M0606_A",
                EmpresaId = a.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            var roleB = new Rol
            {
                Nombre = "C1402M0606 role B", NombreNormalizado = "C1402M0606_B",
                EmpresaId = b.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            db.Roles.AddRange(roleA, roleB);
            await db.SaveChangesAsync();
            var userA = NewUser("a", roleA.Id);
            var userB = NewUser("b", roleB.Id);
            db.Usuarios.AddRange(userA, userB);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.AddRange(
                new UsuarioEmpresa(userA.Id, a.Id, roleA.Id),
                new UsuarioEmpresa(userB.Id, b.Id, roleB.Id));
            await db.SaveChangesAsync();

            var permission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Productos &&
                    p.Accion == AccionPermiso.EliminarLogico &&
                    p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado);
            if (permission is null)
            {
                permission = new Permiso
                {
                    Codigo = "C1402M0606.PRODUCTOS.ELIMINAR_LOGICO",
                    Nombre = "C1402 M0606 isolated permission",
                    Modulo = ModuloSistema.Productos, Accion = AccionPermiso.EliminarLogico,
                    Ambito = AmbitoAutorizacion.Empresa, Activo = true
                };
                db.Permisos.Add(permission);
                await db.SaveChangesAsync();
            }
            db.RolPermisos.AddRange(
                new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = permission.Id });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            async Task<(int Product, int Variant)> SeedAsync(int tenant, string name, bool technical, int stock = 0)
            {
                var context = new DefaultHttpContext();
                context.Items[Solqaryn.Application.Security.VerifiedCommercialTenant
                    .AuthorizedEmpresaIdItemKey] = tenant;
                await using var owned = new AppDbContext(options,
                    tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(context));
                var category = new Categoria { Nombre = "C14 " + name };
                owned.Categorias.Add(category);
                await owned.SaveChangesAsync();
                var product = new Producto
                {
                    Nombre = name, CategoriaId = category.Id, Precio = 100m, Costo = 50m
                };
                owned.Productos.Add(product);
                await owned.SaveChangesAsync();
                var variant = new ProductoVariante
                {
                    EmpresaId = tenant, ProductoId = product.Id, Sku = "C14-" + name,
                    Precio = 100m, Costo = 50m, EsTecnica = technical,
                    Cantidad = stock, Activo = true
                };
                owned.ProductoVariantes.Add(variant);
                await owned.SaveChangesAsync();
                Assert.Equal(tenant, product.EmpresaId);
                Assert.Equal(tenant, variant.EmpresaId);
                return (product.Id, variant.Id);
            }

            var ownA = await SeedAsync(a.Id, "A-simple", true);
            var ownB = await SeedAsync(b.Id, "B-commercial", false);
            var rollback = await SeedAsync(a.Id, "A-rollback", true);
            var withStock = await SeedAsync(a.Id, "A-stock", false, 3);
            // Product and RBAC services/repositories are real. Mocked dependencies
            // belong only to other (uninvoked) CRUD methods of the controller.
            // The multiempresa quarantine is OFF by default. This in-memory
            // test-only pilot flag is deliberately never deployed to environments.
            var pilotConfig = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["MultiEmpresa:PrivateProductDeletePilotEnabled"] = "false"
                })
                .Build();
            using var host = await new HostBuilder()
                .ConfigureLogging(log => log.AddConsole())
                .ConfigureWebHost(web => web.UseTestServer()
                    .ConfigureServices(services =>
                    {
                        services.AddDbContext<AppDbContext>(o =>
                            o.UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                                "Solqaryn.Infrastructure.Migrations")));
                        services.AddHttpContextAccessor();
                        // Reflection-based UseMiddleware resolves InvokeAsync
                        // parameters from DI even for a path not using public store.
                        // These inert public-host collaborators are not catalog
                        // authorization bypasses and are never called by DELETE /productos.
                        services.AddSingleton(Mock.Of<IPublicStoreHostTenantResolver>());
                        services.AddSingleton(Mock.Of<IPublicStoreProofReplayStore>());
                        services.AddSingleton<IConfiguration>(pilotConfig);
                        services.AddScoped<ICurrentUserService, CurrentUserService>();
                        services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                        services.AddScoped<IRolPermisoRepository, RolPermisoRepository>();
                        services.AddScoped<IRolRepository, RolRepository>();
                        services.AddScoped<IPermisoRepository, PermisoRepository>();
                        services.AddScoped<IPermisoService, PermisoService>();
                        services.AddScoped<IProductoRepository, ProductoRepository>();
                        services.AddScoped<ICategoriaRepository, CategoriaRepository>();
                        services.AddScoped<ICategoriaService, CategoriaService>();
                        services.AddScoped<IImpuestoRepository, ImpuestoRepository>();
                        services.AddScoped<IImpuestoService, ImpuestoService>();
                        services.AddScoped<IProductoService, ProductoService>();
                        // Real technical variant and durable audit share the EF transaction.
                        services.AddScoped<IProductoVarianteRepository, ProductoVarianteRepository>();
                        services.AddScoped<ICatalogoProductoRepository, CatalogoProductoRepository>();
                        services.AddScoped<ICatalogoProductoService, CatalogoProductoService>();
                        services.AddScoped<IProductoVarianteService, ProductoVarianteService>();
                        services.AddScoped<IUnitOfWork, UnitOfWork>();
                        services.AddScoped<IAuditoriaRepository, AuditoriaRepository>();
                        services.AddScoped<IAuditoriaService, AuditoriaService>();
                        services.AddSingleton(Mock.Of<IImageStorageService>());
                        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                            .AddJwtBearer(o => o.TokenValidationParameters =
                                new TokenValidationParameters
                                {
                                    ValidateIssuer = true,
                                    ValidateAudience = true,
                                    ValidateLifetime = true,
                                    ValidateIssuerSigningKey = true,
                                    ValidIssuer = Issuer,
                                    ValidAudience = Audience,
                                    IssuerSigningKey = Key,
                                    ClockSkew = TimeSpan.Zero
                                });
                        services.AddAuthorization();
                        services.AddControllers().AddApplicationPart(
                            typeof(ProductosController).Assembly);
                    })
                    .Configure(app =>
                    {
                        app.UseRouting();
                        app.UseMiddleware<ExceptionHandlingMiddleware>();
                        app.UseAuthentication();
                        app.UseAuthorization();
                        app.UseMiddleware<UnscopedCommercialTenantGuardMiddleware>();
                        app.UseEndpoints(routes => routes.MapControllers());
                    }))
                .StartAsync();
            using var client = host.GetTestClient();

            var jwtA = Sign(userA.Id, roleA.Id);
            var jwtB = Sign(userB.Id, roleB.Id);

            async Task DeleteAsync(int product, int selectedTenant, string? token,
                HttpStatusCode expected, bool sqlFailure = false)
            {
                using var request = new HttpRequestMessage(HttpMethod.Delete, $"/productos/{product}");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", selectedTenant.ToString());
                if (token is not null)
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                var body = await response.Content.ReadAsStringAsync();
                Assert.DoesNotContain("C14_AUDIT_FAILURE", body);
                if (sqlFailure) Assert.Contains("No fue posible guardar", body);
            }

            async Task ReadbackAsync((int Product, int Variant) target, int tenant,
                bool deleted, int? actor = null, int stock = 0)
            {
                await using var read = new AppDbContext(options);
                var product = await read.Productos.IgnoreQueryFilters().AsNoTracking()
                    .SingleAsync(x => x.Id == target.Product);
                var variant = await read.ProductoVariantes.IgnoreQueryFilters().AsNoTracking()
                    .SingleAsync(x => x.Id == target.Variant);
                Assert.Equal(tenant, product.EmpresaId);
                Assert.Equal(tenant, variant.EmpresaId);
                Assert.Equal(deleted, product.Eliminado);
                Assert.Equal(deleted, variant.Eliminado);
                Assert.Equal(!deleted, product.Activo);
                Assert.Equal(!deleted, variant.Activo);
                Assert.Equal(stock, variant.Cantidad);
                Assert.Equal(actor, product.EliminadoPorUsuarioId);
                Assert.Equal(actor, variant.EliminadoPorUsuarioId);
                var audits = await read.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.Modulo == ModuloSistema.Productos &&
                        x.Accion == AccionPermiso.EliminarLogico &&
                        x.Entidad == "Producto" && x.ReferenciaId == target.Product)
                    .ToListAsync();
                if (deleted)
                {
                    var audit = Assert.Single(audits);
                    Assert.Equal(tenant, audit.EmpresaId);
                    Assert.Equal(actor, audit.UsuarioId);
                }
                else Assert.Empty(audits);
            }

            await DeleteAsync(ownA.Product, a.Id, null, HttpStatusCode.Unauthorized);
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            pilotConfig["MultiEmpresa:PrivateProductDeletePilotEnabled"] = "true";
            // Authentication must reject unusable sessions before touching the aggregate,
            // even when the local product DELETE pilot permits the valid signed token.
            await DeleteAsync(ownA.Product, a.Id, "not-a-jwt", HttpStatusCode.Unauthorized);
            await DeleteAsync(ownA.Product, a.Id,
                Sign(userA.Id, roleA.Id, issuer: Issuer + "-unexpected"), HttpStatusCode.Unauthorized);
            await DeleteAsync(ownA.Product, a.Id,
                Sign(userA.Id, roleA.Id, audience: Audience + "-unexpected"), HttpStatusCode.Unauthorized);
            var clock = DateTime.UtcNow;
            await DeleteAsync(ownA.Product, a.Id,
                Sign(userA.Id, roleA.Id, notBefore: clock.AddMinutes(-10),
                    expires: clock.AddMinutes(-5)), HttpStatusCode.Unauthorized);
            await DeleteAsync(ownA.Product, a.Id,
                Sign(userA.Id, roleA.Id, notBefore: clock.AddMinutes(5),
                    expires: clock.AddMinutes(15)), HttpStatusCode.Unauthorized);
            await ReadbackAsync(ownA, a.Id, false);
            await ReadbackAsync(ownB, b.Id, false);
            await DeleteAsync(ownA.Product, a.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            await DeleteAsync(ownA.Product, b.Id, jwtB, HttpStatusCode.NotFound);
            await DeleteAsync(ownB.Product, a.Id, jwtA, HttpStatusCode.NotFound);
            await ReadbackAsync(ownA, a.Id, false);
            await ReadbackAsync(ownB, b.Id, false);

            // The shared UsuarioScopeService changed after the last DELETE proof.
            // A still-signed JWT must not resurrect a revoked membership or blocked actor.
            var membershipA = await db.UsuarioEmpresas.IgnoreQueryFilters()
                .SingleAsync(x => x.UsuarioId == userA.Id && x.EmpresaId == a.Id);
            membershipA.Desactivar();
            await db.SaveChangesAsync();
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            await ReadbackAsync(ownA, a.Id, false);
            await ReadbackAsync(ownB, b.Id, false);
            membershipA.Activar();
            await db.SaveChangesAsync();

            var persistedActorA = await db.Usuarios.IgnoreQueryFilters()
                .SingleAsync(x => x.Id == userA.Id);
            persistedActorA.Bloqueado = true;
            await db.SaveChangesAsync();
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            await ReadbackAsync(ownA, a.Id, false);
            await ReadbackAsync(ownB, b.Id, false);
            persistedActorA.Bloqueado = false;
            await db.SaveChangesAsync();

            var grantA = await db.RolPermisos.SingleAsync(x =>
                x.RolId == roleA.Id && x.PermisoId == permission.Id);
            db.RolPermisos.Remove(grantA);
            await db.SaveChangesAsync();
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            await ReadbackAsync(ownA, a.Id, false);
            db.RolPermisos.Add(new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id });
            await db.SaveChangesAsync();

            await DeleteAsync(withStock.Product, a.Id, jwtA, HttpStatusCode.BadRequest);
            await ReadbackAsync(withStock, a.Id, false, stock: 3);
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.OK);
            await ReadbackAsync(ownA, a.Id, true, userA.Id);
            await ReadbackAsync(ownB, b.Id, false);
            await DeleteAsync(ownA.Product, a.Id, jwtA, HttpStatusCode.NotFound);
            await ReadbackAsync(ownA, a.Id, true, userA.Id);
            await DeleteAsync(ownB.Product, b.Id, jwtB, HttpStatusCode.OK);
            await ReadbackAsync(ownB, b.Id, true, userB.Id);

            // Cause a real database failure at the durable audit INSERT, after
            // the product/variant UPDATEs. This is not a mocked UnitOfWork.
            var table = db.Model.FindEntityType(typeof(RegistroAuditoria))!.GetTableName();
            Assert.Equal("RegistrosAuditoria", table);
            await using (var sql = new MySqlConnection(isolated))
            {
                await sql.OpenAsync();
                await using var trigger = sql.CreateCommand();
                trigger.CommandText = "CREATE TRIGGER c14_delete_audit_failure BEFORE INSERT ON RegistrosAuditoria " +
                    "FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C14_AUDIT_FAILURE'";
                await trigger.ExecuteNonQueryAsync();
                try
                {
                    await DeleteAsync(rollback.Product, a.Id, jwtA, HttpStatusCode.ServiceUnavailable, sqlFailure: true);
                    await ReadbackAsync(rollback, a.Id, false);
                    await ReadbackAsync(ownB, b.Id, true, userB.Id);
                }
                finally
                {
                    trigger.CommandText = "DROP TRIGGER c14_delete_audit_failure";
                    await trigger.ExecuteNonQueryAsync();
                }
            }
            // Same request succeeds once the SQL failure has been removed.
            await DeleteAsync(rollback.Product, a.Id, jwtA, HttpStatusCode.OK);
            await ReadbackAsync(rollback, a.Id, true, userA.Id);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RealMediaExportRevalidatesPersistedGrantAndLocatorAfterStorage()
    {
        var raw = Environment.GetEnvironmentVariable("C1402_M0606_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") ||
            origin.Port != 3306 || origin.UserID != "root" ||
            origin.Database != "c1402_m0606_bootstrap")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");

        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c1402_media_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var command = db.Database.GetDbConnection().CreateCommand())
            {
                command.CommandText = "SELECT VERSION()";
                Assert.StartsWith("8.4.", Convert.ToString(await command.ExecuteScalarAsync()));
            }
            await db.Database.CloseConnectionAsync();

            var a = new Empresa("C1402M0606 Tenant A");
            var b = new Empresa("C1402M0606 Tenant B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var roleA = new Rol
            {
                Nombre = "C1402M0606 role A", NombreNormalizado = "C1402M0606_A",
                EmpresaId = a.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            var roleB = new Rol
            {
                Nombre = "C1402M0606 role B", NombreNormalizado = "C1402M0606_B",
                EmpresaId = b.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            db.Roles.AddRange(roleA, roleB);
            await db.SaveChangesAsync();
            var userA = NewUser("a", roleA.Id);
            var userB = NewUser("b", roleB.Id);
            db.Usuarios.AddRange(userA, userB);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.AddRange(
                new UsuarioEmpresa(userA.Id, a.Id, roleA.Id),
                new UsuarioEmpresa(userB.Id, b.Id, roleB.Id));
            await db.SaveChangesAsync();

            var permission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Productos &&
                    p.Accion == AccionPermiso.Exportar &&
                    p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado);
            if (permission is null)
            {
                permission = new Permiso
                {
                    Codigo = "C1402M0606.PRODUCTOS.EXPORTAR",
                    Nombre = "C1402 M0606 isolated permission",
                    Modulo = ModuloSistema.Productos, Accion = AccionPermiso.Exportar,
                    Ambito = AmbitoAutorizacion.Empresa, Activo = true
                };
                db.Permisos.Add(permission);
                await db.SaveChangesAsync();
            }
            db.RolPermisos.AddRange(
                new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = permission.Id });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            async Task<(int Product, int Variant, int Image)> SeedAsync(int tenant, string name, bool technical, int stock = 0)
            {
                var context = new DefaultHttpContext();
                context.Items[Solqaryn.Application.Security.VerifiedCommercialTenant
                    .AuthorizedEmpresaIdItemKey] = tenant;
                await using var owned = new AppDbContext(options,
                    tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(context));
                var category = new Categoria { Nombre = "C14 " + name };
                owned.Categorias.Add(category);
                await owned.SaveChangesAsync();
                var product = new Producto
                {
                    Nombre = name, CategoriaId = category.Id, Precio = 100m, Costo = 50m
                };
                owned.Productos.Add(product);
                await owned.SaveChangesAsync();
                var variant = new ProductoVariante
                {
                    EmpresaId = tenant, ProductoId = product.Id, Sku = "C14-" + name,
                    Precio = 100m, Costo = 50m, EsTecnica = technical,
                    Cantidad = stock, Activo = true
                };
                owned.ProductoVariantes.Add(variant);
                await owned.SaveChangesAsync();
                Assert.Equal(tenant, product.EmpresaId);
                Assert.Equal(tenant, variant.EmpresaId);
                var image = new ProductoImagen
                {
                    EmpresaId = tenant, ProductoId = product.Id,
                    Url = "https://example.invalid/" + name + ".jpg",
                    PublicId = name, Orden = 0, EsPrincipal = true
                };
                owned.ProductoImagenes.Add(image);
                await owned.SaveChangesAsync();
                return (product.Id, variant.Id, image.Id);
            }

            var ownA = await SeedAsync(a.Id, "A-media", true);
            var ownB = await SeedAsync(b.Id, "B-media", true);
            // Only external storage is substituted; JWT, guard, RBAC, ownership,
            // audit and HTTP controller use the actual application and Oracle EF.
            Func<Task>? duringStorage = null;
            MemoryStream? lastStream = null;
            int storageCalls = 0;
            var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
            storage.Setup(x => x.DownloadAsync(It.IsAny<StorageTenantContext>(),
                It.IsAny<string>(), It.IsAny<CancellationToken>()))
                .Returns(async (StorageTenantContext tenant, string url, CancellationToken ct) =>
                {
                    Assert.Equal(tenant.EmpresaId == a.Id ? userA.Id : userB.Id, tenant.UsuarioId);
                    Assert.Equal(tenant.EmpresaId == a.Id ? "https://example.invalid/A-media.jpg" :
                        "https://example.invalid/B-media.jpg", url);
                    storageCalls++;
                    var callback = duringStorage;
                    duringStorage = null;
                    if (callback is not null) await callback();
                    ct.ThrowIfCancellationRequested();
                    lastStream = new MemoryStream(new byte[] { 1, 2, 3 });
                    return ((Stream Contenido, string ContentType)?)(lastStream, "image/jpeg");
                });
            var pilotConfig = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["MultiEmpresa:PrivateMediaExportPilotEnabled"] = "false"
                })
                .Build();
            using var host = await new HostBuilder()
                .ConfigureLogging(log => log.AddConsole())
                .ConfigureWebHost(web => web.UseTestServer()
                    .ConfigureServices(services =>
                    {
                        services.AddDbContext<AppDbContext>(o =>
                            o.UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                                "Solqaryn.Infrastructure.Migrations")));
                        services.AddHttpContextAccessor();
                        // Reflection-based UseMiddleware resolves InvokeAsync
                        // parameters from DI even for a path not using public store.
                        // These inert public-host collaborators are not catalog
                        // authorization bypasses and are never called by DELETE /productos.
                        services.AddSingleton(Mock.Of<IPublicStoreHostTenantResolver>());
                        services.AddSingleton(Mock.Of<IPublicStoreProofReplayStore>());
                        services.AddSingleton<IConfiguration>(pilotConfig);
                        services.AddScoped<ICurrentUserService, CurrentUserService>();
                        services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                        services.AddScoped<IRolPermisoRepository, RolPermisoRepository>();
                        services.AddScoped<IRolRepository, RolRepository>();
                        services.AddScoped<IPermisoRepository, PermisoRepository>();
                        services.AddScoped<IPermisoService, PermisoService>();
                        services.AddScoped<IProductoRepository, ProductoRepository>();
                        services.AddScoped<ICategoriaRepository, CategoriaRepository>();
                        services.AddScoped<ICategoriaService, CategoriaService>();
                        services.AddScoped<IImpuestoRepository, ImpuestoRepository>();
                        services.AddScoped<IImpuestoService, ImpuestoService>();
                        services.AddScoped<IProductoService, ProductoService>();
                        // Real technical variant and durable audit share the EF transaction.
                        services.AddScoped<IProductoVarianteRepository, ProductoVarianteRepository>();
                        services.AddScoped<ICatalogoProductoRepository, CatalogoProductoRepository>();
                        services.AddScoped<ICatalogoProductoService, CatalogoProductoService>();
                        services.AddScoped<IProductoVarianteService, ProductoVarianteService>();
                        services.AddScoped<IUnitOfWork, UnitOfWork>();
                        services.AddScoped<IAuditoriaRepository, AuditoriaRepository>();
                        services.AddScoped<IAuditoriaService, AuditoriaService>();
                        services.AddSingleton(storage.Object);
                        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                            .AddJwtBearer(o => o.TokenValidationParameters =
                                new TokenValidationParameters
                                {
                                    ValidateIssuer = true,
                                    ValidateAudience = true,
                                    ValidateLifetime = true,
                                    ValidateIssuerSigningKey = true,
                                    ValidIssuer = Issuer,
                                    ValidAudience = Audience,
                                    IssuerSigningKey = Key,
                                    ClockSkew = TimeSpan.Zero
                                });
                        services.AddAuthorization();
                        services.AddControllers().AddApplicationPart(
                            typeof(ProductosController).Assembly);
                    })
                    .Configure(app =>
                    {
                        app.UseRouting();
                        app.UseMiddleware<ExceptionHandlingMiddleware>();
                        app.UseAuthentication();
                        app.UseAuthorization();
                        app.UseMiddleware<UnscopedCommercialTenantGuardMiddleware>();
                        app.UseEndpoints(routes => routes.MapControllers());
                    }))
                .StartAsync();
            using var client = host.GetTestClient();

            var jwtA = Sign(userA.Id, roleA.Id);
            var jwtB = Sign(userB.Id, roleB.Id);

            async Task ExportAsync((int Product, int Variant, int Image) target, bool zip,
                int selectedTenant, string? token, HttpStatusCode expected)
            {
                var suffix = zip ? "imagenes/descargar-todas" : $"imagenes/{target.Image}/descargar";
                using var request = new HttpRequestMessage(HttpMethod.Get, $"/productos/{target.Product}/{suffix}");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", selectedTenant.ToString());
                if (token is not null)
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                if (expected == HttpStatusCode.OK)
                {
                    var bytes = await response.Content.ReadAsByteArrayAsync();
                    if (zip)
                    {
                        using var archive = new System.IO.Compression.ZipArchive(new MemoryStream(bytes));
                        using var entry = Assert.Single(archive.Entries).Open();
                        using var output = new MemoryStream();
                        await entry.CopyToAsync(output);
                        Assert.Equal(new byte[] { 1, 2, 3 }, output.ToArray());
                    }
                    else Assert.Equal(new byte[] { 1, 2, 3 }, bytes);
                }
                else Assert.Null(response.Content.Headers.ContentDisposition);
            }

            await ExportAsync(ownA, false, a.Id, null, HttpStatusCode.Unauthorized);
            await ExportAsync(ownA, false, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            pilotConfig["MultiEmpresa:PrivateMediaExportPilotEnabled"] = "true";
            foreach (var zip in new[] { false, true })
            {
                var calls = storageCalls;
                await ExportAsync(ownA, zip, a.Id, jwtB, HttpStatusCode.ServiceUnavailable);
                await ExportAsync(ownB, zip, a.Id, jwtA, HttpStatusCode.NotFound);
                Assert.Equal(calls, storageCalls);
                await ExportAsync(ownA, zip, a.Id, jwtA, HttpStatusCode.OK);
                await ExportAsync(ownB, zip, b.Id, jwtB, HttpStatusCode.OK);

                duringStorage = async () =>
                {
                    await using var mutate = new AppDbContext(options);
                    var grant = await mutate.RolPermisos.SingleAsync(x =>
                        x.RolId == roleA.Id && x.PermisoId == permission.Id);
                    mutate.RolPermisos.Remove(grant);
                    await mutate.SaveChangesAsync();
                };
                await ExportAsync(ownA, zip, a.Id, jwtA, HttpStatusCode.Forbidden);
                Assert.NotNull(lastStream);
                Assert.False(lastStream!.CanRead);
                await using (var restore = new AppDbContext(options))
                {
                    restore.RolPermisos.Add(new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id });
                    await restore.SaveChangesAsync();
                }

                duringStorage = async () =>
                {
                    await using var mutate = new AppDbContext(options);
                    var member = await mutate.UsuarioEmpresas.IgnoreQueryFilters()
                        .SingleAsync(x => x.UsuarioId == userA.Id && x.EmpresaId == a.Id);
                    member.Desactivar();
                    await mutate.SaveChangesAsync();
                };
                await ExportAsync(ownA, zip, a.Id, jwtA, HttpStatusCode.Forbidden);
                Assert.False(lastStream!.CanRead);
                await using (var restore = new AppDbContext(options))
                {
                    var member = await restore.UsuarioEmpresas.IgnoreQueryFilters()
                        .SingleAsync(x => x.UsuarioId == userA.Id && x.EmpresaId == a.Id);
                    member.Activar();
                    await restore.SaveChangesAsync();
                }

                duringStorage = async () =>
                {
                    await using var mutate = new AppDbContext(options);
                    var locator = "https://example.invalid/changed.jpg";
                    await mutate.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE ProductoImagenes SET Url = {locator} WHERE Id = {ownA.Image} AND EmpresaId = {a.Id}");
                };
                await ExportAsync(ownA, zip, a.Id, jwtA, HttpStatusCode.Forbidden);
                Assert.False(lastStream!.CanRead);
                await using (var restore = new AppDbContext(options))
                {
                    var locator = "https://example.invalid/A-media.jpg";
                    await restore.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE ProductoImagenes SET Url = {locator} WHERE Id = {ownA.Image} AND EmpresaId = {a.Id}");
                }
                // A fresh authorization must work after restoring the test-only source.
                await ExportAsync(ownA, zip, a.Id, jwtA, HttpStatusCode.OK);
            }

            await using var read = new AppDbContext(options);
            var audits = await read.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.Modulo == ModuloSistema.Productos &&
                    x.Accion == AccionPermiso.Exportar &&
                    ((x.Entidad == "ProductoImagen" &&
                        (x.ReferenciaId == ownA.Image || x.ReferenciaId == ownB.Image)) ||
                     (x.Entidad == "Producto" &&
                        (x.ReferenciaId == ownA.Product || x.ReferenciaId == ownB.Product))))
                .ToListAsync();
            Assert.Equal(6, audits.Count);
            Assert.All(audits, x =>
            {
                Assert.Contains("preparada para entrega", x.Descripcion);
                Assert.Contains("PreparacionEntrega", x.ValoresNuevos!);
                Assert.Equal(x.EmpresaId == a.Id ? userA.Id : userB.Id, x.UsuarioId);
                Assert.True(x.EmpresaId == a.Id || x.EmpresaId == b.Id);
            });
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RealPurchaseDocumentExportDeniesGrantRevokedDuringStorage()
    {
        var raw = Environment.GetEnvironmentVariable("C1402_M0606_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") ||
            origin.Port != 3306 || origin.UserID != "root" ||
            origin.Database != "c1402_m0606_bootstrap")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c1402_purchase_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var command = db.Database.GetDbConnection().CreateCommand())
            {
                command.CommandText = "SELECT VERSION()";
                Assert.StartsWith("8.4.", Convert.ToString(await command.ExecuteScalarAsync()));
            }
            await db.Database.CloseConnectionAsync();

            var a = new Empresa("C1402 purchase A");
            var b = new Empresa("C1402 purchase B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var roleA = new Rol { Nombre = "C1402 purchase A", NombreNormalizado = "C1402_PURCHASE_A",
                EmpresaId = a.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true };
            var roleB = new Rol { Nombre = "C1402 purchase B", NombreNormalizado = "C1402_PURCHASE_B",
                EmpresaId = b.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true };
            db.Roles.AddRange(roleA, roleB);
            await db.SaveChangesAsync();
            var userA = NewUser("purchase-a", roleA.Id);
            var userB = NewUser("purchase-b", roleB.Id);
            db.Usuarios.AddRange(userA, userB);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.AddRange(new UsuarioEmpresa(userA.Id, a.Id, roleA.Id),
                new UsuarioEmpresa(userB.Id, b.Id, roleB.Id));
            await db.SaveChangesAsync();
            var permission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Compras &&
                    p.Accion == AccionPermiso.Exportar && p.Ambito == AmbitoAutorizacion.Empresa &&
                    p.Activo && !p.Eliminado);
            if (permission is null)
            {
                permission = new Permiso { Codigo = "C1402.COMPRAS.EXPORTAR",
                    Nombre = "C1402 isolated purchase export", Modulo = ModuloSistema.Compras,
                    Accion = AccionPermiso.Exportar, Ambito = AmbitoAutorizacion.Empresa, Activo = true };
                db.Permisos.Add(permission);
                await db.SaveChangesAsync();
            }
            db.RolPermisos.AddRange(new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = permission.Id });
            await db.SaveChangesAsync();
            var editPermission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Compras &&
                    p.Accion == AccionPermiso.Editar && p.Ambito == AmbitoAutorizacion.Empresa &&
                    p.Activo && !p.Eliminado);
            if (editPermission is null)
            {
                editPermission = new Permiso { Codigo = "C1402.COMPRAS.EDITAR",
                    Nombre = "C1402 isolated purchase edit", Modulo = ModuloSistema.Compras,
                    Accion = AccionPermiso.Editar, Ambito = AmbitoAutorizacion.Empresa, Activo = true };
                db.Permisos.Add(editPermission);
                await db.SaveChangesAsync();
            }
            db.RolPermisos.AddRange(new RolPermiso { RolId = roleA.Id, PermisoId = editPermission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = editPermission.Id });
            await db.SaveChangesAsync();
            var viewPermission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Compras &&
                    p.Accion == AccionPermiso.Ver && p.Ambito == AmbitoAutorizacion.Empresa &&
                    p.Activo && !p.Eliminado);
            if (viewPermission is null)
            {
                viewPermission = new Permiso { Codigo = "C1402.COMPRAS.VER",
                    Nombre = "C1402 isolated purchase view", Modulo = ModuloSistema.Compras,
                    Accion = AccionPermiso.Ver, Ambito = AmbitoAutorizacion.Empresa, Activo = true };
                db.Permisos.Add(viewPermission);
                await db.SaveChangesAsync();
            }
            db.RolPermisos.AddRange(new RolPermiso { RolId = roleA.Id, PermisoId = viewPermission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = viewPermission.Id });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            async Task<(int Purchase, int Document)> SeedAsync(int tenant, int actor, string name, string? purchaseNumber = null)
            {
                var http = new DefaultHttpContext();
                http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                await using var owned = new AppDbContext(options,
                    tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(http));
                var number = purchaseNumber ?? ("C1402-" + name);
                Assert.InRange(number.Length, 1, 20);
                var purchase = new Compra { EmpresaId = tenant, NumeroCompra = number,
                    ProveedorNombre = "Synthetic CI", CreadoPorUsuarioId = actor };
                owned.Set<Compra>().Add(purchase);
                await owned.SaveChangesAsync();
                var document = new CompraDocumento { EmpresaId = tenant, CompraId = purchase.Id,
                    NombreOriginal = name + ".pdf", ContentType = "application/pdf", SizeBytes = 3,
                    Url = "https://example.invalid/c1402-purchase-" + name,
                    PublicId = "ci-" + name, ResourceType = "raw", CreadoPorUsuarioId = actor };
                owned.Set<CompraDocumento>().Add(document);
                await owned.SaveChangesAsync();
                Assert.Equal(tenant, document.EmpresaId);
                return (purchase.Id, document.Id);
            }
            var ownA = await SeedAsync(a.Id, userA.Id, "A");
            var ownB = await SeedAsync(b.Id, userB.Id, "B");
            var lostB = await SeedAsync(b.Id, userB.Id, "C");
            var changedB = await SeedAsync(b.Id, userB.Id, "D");
            var failedB = await SeedAsync(b.Id, userB.Id, "E");
            var auditFailedB = await SeedAsync(b.Id, userB.Id, "F");
            var ackFailedB = await SeedAsync(b.Id, userB.Id, "G");
            var switchedB = await SeedAsync(b.Id, userB.Id, "H");

            async Task<int> CountDeleteIntentAsync(int tenant, int actor, int document)
            {
                await using var read = new AppDbContext(options);
                return await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .CountAsync(x => x.EmpresaId == tenant && x.UsuarioId == actor &&
                        x.Modulo == ModuloSistema.Compras && x.Accion == AccionPermiso.Editar &&
                        x.Entidad == "CompraDocumento" && x.ReferenciaId == document &&
                        x.Descripcion == "Solicitud de retiro de comprobante; retiro no confirmado.");
            }

            async Task<CompraDocumentoEvidenciaSql> ReadEvidenceAsync(
                int tenant, int actor, int purchase, string operation)
            {
                var requestContext = new HttpContextAccessor().HttpContext;
                var http = new DefaultHttpContext();
                http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                await using var read = new AppDbContext(options,
                    tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(http));
                var scope = StorageTenantContext.Desde(new UsuarioTenantScopeActual(actor, tenant, 1, "CI", false));
                var result = await new CompraDocumentoRepository(read).LeerEvidenciaOperacionAsync(scope, purchase, operation);
                Assert.Same(requestContext, new HttpContextAccessor().HttpContext);
                return result;
            }

            async Task<CompraDocumentoEvidenciaCarga> ReadUploadEvidenceAsync(
                int tenant, int actor, int purchase, string operation)
            {
                var requestContext = new HttpContextAccessor().HttpContext;
                var http = new DefaultHttpContext();
                http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                await using var read = new AppDbContext(options,
                    tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(http));
                var scope = StorageTenantContext.Desde(new UsuarioTenantScopeActual(actor, tenant, 1, "CI", false));
                var result = await new CompraDocumentoRepository(read).LeerEvidenciaCargaOperacionAsync(scope, purchase, operation);
                Assert.Same(requestContext, new HttpContextAccessor().HttpContext);
                return result;
            }

            async Task AssertDeleteEvidenceAsync(int document, params string[] expected)
            {
                await using var read = new AppDbContext(options);
                var evidence = await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                        x.Modulo == ModuloSistema.Compras && x.Accion == AccionPermiso.Editar &&
                        x.Entidad == "CompraDocumento" && x.ReferenciaId == document)
                    .OrderBy(x => x.Id).ToListAsync();
                Assert.Equal(expected.Length, evidence.Count);
                string? attempt = null;
                string? digest = null;
                for (var i = 0; i < evidence.Count; i++)
                {
                    var payload = evidence[i].ValoresNuevos;
                    Assert.NotNull(payload);
                    using var json = System.Text.Json.JsonDocument.Parse(payload!);
                    var item = json.RootElement;
                    Assert.Equal(expected[i], item.GetProperty("estado").GetString());
                    Assert.Equal(document, item.GetProperty("documentoId").GetInt32());
                    var currentAttempt = item.GetProperty("operacionId").GetString();
                    var currentDigest = item.GetProperty("huellaObjeto").GetString();
                    Assert.True(Guid.TryParseExact(currentAttempt, "N", out _));
                    Assert.Matches("^[A-F0-9]{64}$", currentDigest!);
                    attempt ??= currentAttempt;
                    digest ??= currentDigest;
                    Assert.Equal(attempt, currentAttempt);
                    Assert.Equal(digest, currentDigest);
                    Assert.DoesNotContain("example.invalid", payload!);
                    Assert.DoesNotContain("ci-", payload!);
                }
                if (attempt is not null)
                {
                    var purchase = await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                        .Where(x => x.Id == document && x.EmpresaId == b.Id).Select(x => x.CompraId).SingleAsync();
                    var state = expected.Length switch
                    {
                        1 => CompraDocumentoEvidenciaSql.IntencionRegistrada,
                        2 => CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                        3 => CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada,
                        _ => throw new InvalidOperationException()
                    };
                    Assert.Equal(state, await ReadEvidenceAsync(b.Id, userB.Id, purchase, attempt));
                    Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                        await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, attempt));
                }
            }

            var documentReads = 0;
            Func<Task>? duringDocumentRead = null;
            Func<Task>? duringStorage = null;
            Func<Task>? beforeConfirmUpload = null;
            Func<Task>? afterStageUpload = null;
            Func<Task>? beforeFinalUploadAudit = null;
            MemoryStream? lastStream = null;
            var calls = 0;
            var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
            storage.Setup(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
                    It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()))
                .Returns(async (StorageTenantContext tenant, DocumentoAlmacenado asset, CancellationToken ct) =>
                {
                    Assert.Equal(tenant.EmpresaId == a.Id ? userA.Id : userB.Id, tenant.UsuarioId);
                    var label = tenant.EmpresaId == a.Id ? "A" : "B";
                    Assert.Equal("https://example.invalid/c1402-purchase-" + label, asset.Url);
                    Assert.Equal("ci-" + label, asset.PublicId);
                    Assert.Equal("raw", asset.ResourceType);
                    Assert.Equal("application/pdf", asset.ContentType);
                    Assert.Equal(3L, asset.SizeBytes);
                    calls++;
                    var callback = duringStorage;
                    duringStorage = null;
                    if (callback is not null) await callback();
                    ct.ThrowIfCancellationRequested();
                    lastStream = new MemoryStream(new byte[] { 4, 5, 6 });
                    return ((Stream Contenido, string ContentType)?)(lastStream, "application/pdf");
                });
            var uploadA = new DocumentoAlmacenado("https://example.invalid/c1402-upload-A",
                "ci-upload-A", "raw", "application/pdf", 9);
            var uploadB = new DocumentoAlmacenado("https://example.invalid/c1402-upload-B",
                "ci-upload-B", "raw", "application/pdf", 9);
            storage.Setup(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>()))
                .Returns((StorageTenantContext _, string op, string mime) =>
                    new CompraDocumentoReservaCarga(op, CompraDocumentoReservaCarga.TipoRecurso(mime), new string('A', 64)));
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == a.Id && t.UsuarioId == userA.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    // Revoke only the edit grant, not membership, while storage is in flight.
                    await using var mutate = new AppDbContext(options);
                    var grant = await mutate.RolPermisos.SingleAsync(x =>
                        x.RolId == roleA.Id && x.PermisoId == editPermission.Id);
                    mutate.RolPermisos.Remove(grant);
                    await mutate.SaveChangesAsync();
                    return uploadA;
                });
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(uploadB);
            string? revokedUploadOperation = null;
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == a.Id && t.UsuarioId == userA.Id),
                    uploadA.PublicId, uploadA.ResourceType, CancellationToken.None))
                .Returns(async () =>
                {
                    await using var read = new AppDbContext(options);
                    var facts = await read.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                        .Where(x => x.EmpresaId == a.Id && x.UsuarioId == userA.Id &&
                            x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == ownA.Purchase)
                        .OrderBy(x => x.Id).ToListAsync();
                    Assert.Equal(3, facts.Count);
                    using var intent = System.Text.Json.JsonDocument.Parse(facts[2].ValoresNuevos!);
                    revokedUploadOperation = intent.RootElement.GetProperty("operacionId").GetString();
                    Assert.Equal("INTENCION_COMPENSACION_CARGA", intent.RootElement.GetProperty("estado").GetString());
                    Assert.Equal(CompraDocumentoEvidenciaSql.CompensacionIntencionRegistrada,
                        await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, revokedUploadOperation!));
                    Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                        .AnyAsync(x => x.PublicId == uploadA.PublicId));
                });
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == a.Id && t.UsuarioId == userA.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-A" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-A" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(Task.CompletedTask);
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-B" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-B" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, ownB.Document));
                });
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-C" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-C" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, lostB.Document));
                    throw new TimeoutException("Synthetic provider response loss");
                });
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-D" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-D" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, changedB.Document));
                    // A second SQL session changes the locator during the provider call.
                    // Isolated test schema only; the first request still has the old snapshot.
                    await using var mutate = new AppDbContext(options);
                    Assert.Equal(1, await mutate.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE CompraDocumentos SET PublicId = {"ci-D-replacement"}, Url = {"https://example.invalid/c1402-purchase-D-replacement"} WHERE Id = {changedB.Document} AND EmpresaId = {b.Id} AND CompraId = {changedB.Purchase}"));
                });
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-E" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-E" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () => Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, failedB.Document)));
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-F" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-F" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () => Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, auditFailedB.Document)));
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-G" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-G" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()))
                .Returns(async () => Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, ackFailedB.Document)));
            storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-H" && asset.ResourceType == "raw"), It.IsAny<CancellationToken>()))
                .Returns(async () =>
                {
                    Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, switchedB.Document));
                    var context = new HttpContextAccessor().HttpContext ?? throw new InvalidOperationException("Missing CI request context");
                    context.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = a.Id;
                });
            var config = new ConfigurationBuilder().AddInMemoryCollection(
                new Dictionary<string, string?> { ["MultiEmpresa:PrivateCommercialFilesPilotEnabled"] = "false" }).Build();
            using var host = await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddDbContext<AppDbContext>(o => o.UseMySQL(isolated, mysql =>
                        mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")));
                    services.AddHttpContextAccessor();
                    services.AddSingleton<IConfiguration>(config);
                    services.AddSingleton(Mock.Of<IPublicStoreHostTenantResolver>());
                    services.AddSingleton(Mock.Of<IPublicStoreProofReplayStore>());
                    services.AddScoped<ICurrentUserService, CurrentUserService>();
                    services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                    services.AddScoped<IRolPermisoRepository, RolPermisoRepository>();
                    services.AddScoped<IRolRepository, RolRepository>();
                    services.AddScoped<IPermisoRepository, PermisoRepository>();
                    services.AddScoped<IPermisoService, PermisoService>();
                    services.AddScoped<ICompraRepository, CompraRepository>();
                    services.AddScoped<ICompraDocumentoRepository>(sp =>
                        new PurchaseDocumentReadBoundary(new CompraDocumentoRepository(sp.GetRequiredService<AppDbContext>()),
                            async () =>
                            {
                                documentReads++;
                                var callback = duringDocumentRead;
                                duringDocumentRead = null;
                                if (callback is not null) await callback();
                            }, async () =>
                            {
                                var callback = beforeConfirmUpload;
                                beforeConfirmUpload = null;
                                if (callback is not null) await callback();
                            }, async () =>
                            {
                                var callback = afterStageUpload;
                                afterStageUpload = null;
                                if (callback is not null) await callback();
                            }, async () =>
                            {
                                var callback = beforeFinalUploadAudit;
                                beforeFinalUploadAudit = null;
                                if (callback is not null) await callback();
                            }));
                    services.AddScoped<ICompraDocumentoService, CompraDocumentoService>();
                    services.AddScoped<IUnitOfWork, UnitOfWork>();
                    services.AddScoped<IAuditoriaRepository, AuditoriaRepository>();
                    services.AddScoped<IAuditoriaService, AuditoriaService>();
                    services.AddSingleton(storage.Object);
                    // Other actions on the controller are not invoked by this route.
                    services.AddSingleton(Mock.Of<ICompraService>());
                    services.AddSingleton(Mock.Of<IProductoService>());
                    services.AddSingleton(Mock.Of<IProductoEscanerService>());
                    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                        .AddJwtBearer(o => o.TokenValidationParameters = new TokenValidationParameters
                        {
                            ValidateIssuer = true, ValidateAudience = true,
                            ValidateLifetime = true, ValidateIssuerSigningKey = true,
                            ValidIssuer = Issuer, ValidAudience = Audience,
                            IssuerSigningKey = Key, ClockSkew = TimeSpan.Zero
                        });
                    services.AddAuthorization();
                    services.AddControllers().AddApplicationPart(typeof(ComprasController).Assembly);
                }).Configure(app =>
                {
                    app.UseRouting();
                    app.UseMiddleware<ExceptionHandlingMiddleware>();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseMiddleware<UnscopedCommercialTenantGuardMiddleware>();
                    app.UseEndpoints(routes => routes.MapControllers());
                })).StartAsync();
            using var client = host.GetTestClient();
            var jwtA = Sign(userA.Id, roleA.Id);
            var jwtB = Sign(userB.Id, roleB.Id);

            async Task ExportAsync((int Purchase, int Document) target, int tenant,
                string? jwt, HttpStatusCode expected)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get,
                    $"/compras/{target.Purchase}/documentos/{target.Document}/descargar");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", tenant.ToString());
                if (jwt is not null)
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                if (expected == HttpStatusCode.OK)
                    Assert.Equal(new byte[] { 4, 5, 6 }, await response.Content.ReadAsByteArrayAsync());
                else
                    Assert.Null(response.Content.Headers.ContentDisposition);
            }

            await ExportAsync(ownA, a.Id, null, HttpStatusCode.Unauthorized);
            await ExportAsync(ownA, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            config["MultiEmpresa:PrivateCommercialFilesPilotEnabled"] = "true";
            await ExportAsync(ownA, a.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            await ExportAsync((ownA.Purchase, ownB.Document), a.Id, jwtA, HttpStatusCode.NotFound);
            Assert.Equal(0, calls);
            async Task ListAsync((int Purchase, int Document) target, int tenant, string jwt,
                HttpStatusCode expected, string? expectedName = null)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get,
                    $"/compras/{target.Purchase}/documentos");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", tenant.ToString());
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                var content = await response.Content.ReadAsStringAsync();
                if (expected == HttpStatusCode.OK)
                {
                    using var json = System.Text.Json.JsonDocument.Parse(content);
                    var items = json.RootElement.GetProperty("data");
                    Assert.Equal(1, items.GetArrayLength());
                    Assert.Equal(target.Document, items[0].GetProperty("id").GetInt32());
                    Assert.Equal(expectedName, items[0].GetProperty("nombreOriginal").GetString());
                    Assert.False(items[0].TryGetProperty("url", out _));
                    Assert.False(items[0].TryGetProperty("publicId", out _));
                }
                else
                {
                    Assert.DoesNotContain("A.pdf", content);
                    Assert.DoesNotContain("B.pdf", content);
                }
            }

            await ListAsync(ownA, a.Id, jwtA, HttpStatusCode.OK, "A.pdf");
            await ListAsync(ownB, b.Id, jwtB, HttpStatusCode.OK, "B.pdf");
            await ListAsync(ownB, a.Id, jwtA, HttpStatusCode.BadRequest);
            duringDocumentRead = async () =>
            {
                await using var mutate = new AppDbContext(options);
                var grant = await mutate.RolPermisos.SingleAsync(x =>
                    x.RolId == roleA.Id && x.PermisoId == viewPermission.Id);
                mutate.RolPermisos.Remove(grant);
                await mutate.SaveChangesAsync();
            };
            await ListAsync(ownA, a.Id, jwtA, HttpStatusCode.Forbidden);
            Assert.Null(duringDocumentRead);
            await ListAsync(ownB, b.Id, jwtB, HttpStatusCode.OK, "B.pdf");

            await ExportAsync(ownA, a.Id, jwtA, HttpStatusCode.OK);
            await ExportAsync(ownB, b.Id, jwtB, HttpStatusCode.OK);

            async Task<int> CountExportAuditAsync(int tenant, int actor, int document)
                => await db.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking().CountAsync(x =>
                    x.EmpresaId == tenant && x.UsuarioId == actor &&
                    x.Modulo == ModuloSistema.Compras && x.Accion == AccionPermiso.Exportar &&
                    x.Entidad == "CompraDocumento" && x.ReferenciaId == document &&
                    x.Descripcion.EndsWith("; entrega no confirmada."));

            Assert.Equal(1, await CountExportAuditAsync(a.Id, userA.Id, ownA.Document));
            Assert.Equal(1, await CountExportAuditAsync(b.Id, userB.Id, ownB.Document));

            // Inject a real persistence failure ONLY in the generated MySQL
            // schema. The request still has valid JWT, grant and asset ownership.
            await db.Database.ExecuteSqlRawAsync("""
                CREATE TRIGGER C1402RejectExportAudit BEFORE INSERT ON RegistrosAuditoria
                FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C1402 synthetic audit failure'
                """);
            try
            {
                await ExportAsync(ownA, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
                Assert.NotNull(lastStream);
                Assert.False(lastStream!.CanRead);
                Assert.Equal(1, await CountExportAuditAsync(a.Id, userA.Id, ownA.Document));
                Assert.Equal(1, await CountExportAuditAsync(b.Id, userB.Id, ownB.Document));
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectExportAudit");
            }

            duringStorage = async () =>
            {
                await using var mutate = new AppDbContext(options);
                var grant = await mutate.RolPermisos.SingleAsync(x =>
                    x.RolId == roleA.Id && x.PermisoId == permission.Id);
                mutate.RolPermisos.Remove(grant);
                await mutate.SaveChangesAsync();
            };
            await ExportAsync(ownA, a.Id, jwtA, HttpStatusCode.Forbidden);
            Assert.NotNull(lastStream);
            Assert.False(lastStream!.CanRead);
            Assert.Equal(4, calls);
            // A's grant was revoked in a separate SQL session during provider I/O.
            // Do not write a new authorized download audit after that revocation.
            Assert.Equal(1, await CountExportAuditAsync(a.Id, userA.Id, ownA.Document));
            // Revoking A's grant must not change B's legitimate access.
            await ExportAsync(ownB, b.Id, jwtB, HttpStatusCode.OK);
            Assert.Equal(5, calls);
            Assert.Equal(2, await CountExportAuditAsync(b.Id, userB.Id, ownB.Document));

            async Task<HttpStatusCode> UploadStatusAsync(int purchase, int tenant, string jwt)
            {
                using var request = new HttpRequestMessage(HttpMethod.Post, $"/compras/{purchase}/documentos");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", tenant.ToString());
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
                using var form = new MultipartFormDataContent();
                using var file = new ByteArrayContent(Encoding.ASCII.GetBytes("%PDF-1.4\n"));
                file.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
                form.Add(file, "archivo", "receipt.pdf");
                request.Content = form;
                using var response = await client.SendAsync(request);
                return response.StatusCode;
            }
            async Task UploadAsync(int purchase, int tenant, string jwt, HttpStatusCode expected)
                => Assert.Equal(expected, await UploadStatusAsync(purchase, tenant, jwt));

            await UploadAsync(ownA.Purchase, a.Id, jwtA, HttpStatusCode.Forbidden);
            await UploadAsync(ownB.Purchase, b.Id, jwtB, HttpStatusCode.OK);
            var uploaded = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.PublicId == uploadA.PublicId || x.PublicId == uploadB.PublicId).ToListAsync();
            var legitimate = Assert.Single(uploaded);
            Assert.Equal(uploadB.PublicId, legitimate.PublicId);
            Assert.Equal(b.Id, legitimate.EmpresaId);
            Assert.Equal(ownB.Purchase, legitimate.CompraId);
            Assert.Equal(userB.Id, legitimate.CreadoPorUsuarioId);
            storage.Verify(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == a.Id && t.UsuarioId == userA.Id),
                It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == a.Id && t.UsuarioId == userA.Id),
                uploadA.PublicId, uploadA.ResourceType, CancellationToken.None), Times.Once);
            Assert.NotNull(revokedUploadOperation);
            Assert.Equal(CompraDocumentoEvidenciaSql.CompensacionProveedorConfirmada,
                await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, revokedUploadOperation!));
            Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                await ReadEvidenceAsync(b.Id, userB.Id, ownB.Purchase, revokedUploadOperation!));

            // Confirm successful upload audit in the committed database, not the tracker.
            await using (var read = new AppDbContext(options))
            {
                var audit = await read.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                    .SingleAsync(x => x.Entidad == "CompraDocumento" && x.ReferenciaId == legitimate.Id &&
                        x.Modulo == ModuloSistema.Compras && x.Accion == AccionPermiso.Editar &&
                        x.Descripcion.StartsWith("Comprobante adjuntado a la compra "));
                Assert.Equal(b.Id, audit.EmpresaId);
                Assert.Equal(userB.Id, audit.UsuarioId);
                var stages = await read.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                        x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == ownB.Purchase)
                    .OrderBy(x => x.Id).ToListAsync();
                Assert.Equal(2, stages.Count);
                using var intent = System.Text.Json.JsonDocument.Parse(stages[0].ValoresNuevos!);
                using var ack = System.Text.Json.JsonDocument.Parse(stages[1].ValoresNuevos!);
                using var committed = System.Text.Json.JsonDocument.Parse(audit.ValoresNuevos!);
                var operation = intent.RootElement.GetProperty("operacionId").GetString();
                Assert.True(Guid.TryParseExact(operation, "N", out _));
                Assert.Equal("INTENCION_CARGA", intent.RootElement.GetProperty("estado").GetString());
                Assert.Equal("ACK_CARGA_PROVEEDOR", ack.RootElement.GetProperty("estado").GetString());
                Assert.Equal("CARGA_LOCAL_CONFIRMADA", committed.RootElement.GetProperty("estado").GetString());
                Assert.Equal(operation, ack.RootElement.GetProperty("operacionId").GetString());
                Assert.Equal(operation, committed.RootElement.GetProperty("operacionId").GetString());
                var digest = ack.RootElement.GetProperty("huellaObjeto").GetString();
                Assert.Equal(64, digest!.Length);
                Assert.Equal(digest, committed.RootElement.GetProperty("huellaObjeto").GetString());
                foreach (var stage in new[] { ack.RootElement, committed.RootElement })
                {
                    Assert.Equal(new string('A', 64), stage.GetProperty("huellaDestino").GetString());
                    Assert.Equal("raw", stage.GetProperty("tipoRecurso").GetString());
                }
                Assert.DoesNotContain(uploadB.Url, stages[1].ValoresNuevos!);
                Assert.DoesNotContain(uploadB.PublicId, stages[1].ValoresNuevos!);
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada,
                    await ReadEvidenceAsync(b.Id, userB.Id, ownB.Purchase, operation!));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, operation!));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(b.Id, userB.Id, lostB.Purchase, operation!));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(b.Id, userA.Id, ownB.Purchase, operation!));
                var reserved = await ReadUploadEvidenceAsync(b.Id, userB.Id, ownB.Purchase, operation!);
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada, reserved.Etapa);
                Assert.Equal(new CompraDocumentoReservaCarga(operation!, "raw", new string('A', 64)), reserved.Reserva);
                Assert.Equal(digest, reserved.HuellaObjeto);
                Assert.Equal(legitimate.Id, reserved.DocumentoId);
                Assert.Equal(CompraDocumentoObservacionLocal.ReferenciaActivaCoincidente, reserved.Local);
                // Independent historical digest encoding: do not silently change
                // earlier ACKs when sharing the implementation helper.
                var originalDigest = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                    System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
                    {
                        empresaId = b.Id, compraId = ownB.Purchase,
                        legitimate.Url, legitimate.PublicId, legitimate.ResourceType
                    })));
                Assert.Equal(originalDigest, digest);
                foreach (var foreign in new[] {
                    await ReadUploadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, operation!),
                    await ReadUploadEvidenceAsync(b.Id, userB.Id, lostB.Purchase, operation!),
                    await ReadUploadEvidenceAsync(b.Id, userA.Id, ownB.Purchase, operation!) })
                {
                    Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia, foreign.Etapa);
                    Assert.Null(foreign.Reserva);
                    Assert.Null(foreign.HuellaObjeto);
                    Assert.Null(foreign.DocumentoId);
                    Assert.Equal(CompraDocumentoObservacionLocal.NoConsultada, foreign.Local);
                }
            }

            // Independent persisted fixtures: a malformed sequence/digest must
            // not be interpreted as a local confirmation. All rows are synthetic
            // and confined to this temporary MySQL schema.
            var evidenceFixture = await SeedAsync(b.Id, userB.Id, "EVIDENCE");
            var foreignEvidenceFixture = await SeedAsync(b.Id, userB.Id, "EVIDENCE-X");
            var corruptOperation = Guid.NewGuid().ToString("N");
            var invalidSequence = Guid.NewGuid().ToString("N");
            var legacyIntent = Guid.NewGuid().ToString("N");
            var reservedIntent = Guid.NewGuid().ToString("N");
            var changedReservation = Guid.NewGuid().ToString("N");
            var wrongLocal = Guid.NewGuid().ToString("N");
            var foreignLocal = Guid.NewGuid().ToString("N");
            var evidenceHttp = new DefaultHttpContext();
            evidenceHttp.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = b.Id;
            await using (var evidenceDb = new AppDbContext(options,
                tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(evidenceHttp)))
            {
                RegistroAuditoria Fact(string op, string state, string entity, int reference, string? hash,
                    string? destination = null)
                {
                    var payload = new Dictionary<string, object>
                    {
                        ["compraId"] = evidenceFixture.Purchase, ["operacionId"] = op, ["estado"] = state
                    };
                    if (hash is not null) payload["huellaObjeto"] = hash;
                    if (destination is not null)
                    {
                        payload["tipoRecurso"] = "raw";
                        payload["huellaDestino"] = destination;
                    }
                    return new RegistroAuditoria
                    {
                        EmpresaId = b.Id, UsuarioId = userB.Id, NombreUsuario = "CI",
                        Modulo = ModuloSistema.Compras, Accion = AccionPermiso.Editar,
                        Entidad = entity, ReferenciaId = reference, Descripcion = "Synthetic evidence fixture",
                        ValoresNuevos = System.Text.Json.JsonSerializer.Serialize(payload)
                    };
                }
                evidenceDb.RegistrosAuditoria.AddRange(
                    Fact(corruptOperation, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase, null),
                    Fact(corruptOperation, "ACK_CARGA_PROVEEDOR", "CompraDocumentoCarga", evidenceFixture.Purchase, new string('A', 64)),
                    Fact(corruptOperation, "CARGA_LOCAL_CONFIRMADA", "CompraDocumento", evidenceFixture.Document, new string('B', 64)),
                    Fact(invalidSequence, "ACK_CARGA_PROVEEDOR", "CompraDocumentoCarga", evidenceFixture.Purchase, new string('A', 64)),
                    Fact(legacyIntent, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase, null),
                    Fact(reservedIntent, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase, null, new string('A', 64)),
                    Fact(changedReservation, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase, null, new string('A', 64)),
                    Fact(changedReservation, "ACK_CARGA_PROVEEDOR", "CompraDocumentoCarga", evidenceFixture.Purchase,
                        new string('B', 64), new string('C', 64)),
                    Fact(wrongLocal, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase,
                        null, new string('A', 64)),
                    Fact(wrongLocal, "ACK_CARGA_PROVEEDOR", "CompraDocumentoCarga", evidenceFixture.Purchase,
                        new string('B', 64), new string('A', 64)),
                    Fact(wrongLocal, "CARGA_LOCAL_CONFIRMADA", "CompraDocumento", evidenceFixture.Document,
                        new string('B', 64), new string('A', 64)),
                    Fact(foreignLocal, "INTENCION_CARGA", "CompraDocumentoCarga", evidenceFixture.Purchase,
                        null, new string('A', 64)),
                    Fact(foreignLocal, "ACK_CARGA_PROVEEDOR", "CompraDocumentoCarga", evidenceFixture.Purchase,
                        new string('B', 64), new string('A', 64)),
                    Fact(foreignLocal, "CARGA_LOCAL_CONFIRMADA", "CompraDocumento", foreignEvidenceFixture.Document,
                        new string('B', 64), new string('A', 64)));
                await evidenceDb.SaveChangesAsync();
                var scope = StorageTenantContext.Desde(new UsuarioTenantScopeActual(userB.Id, b.Id, 1, "CI", false));
                await using var tx = await evidenceDb.Database.BeginTransactionAsync();
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    new CompraDocumentoRepository(evidenceDb).LeerEvidenciaOperacionAsync(scope, evidenceFixture.Purchase, corruptOperation));
                await tx.RollbackAsync();
            }
            Assert.Equal(CompraDocumentoEvidenciaSql.Inconsistente,
                await ReadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, corruptOperation));
            Assert.Equal(CompraDocumentoEvidenciaSql.Inconsistente,
                await ReadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, invalidSequence));
            Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                await ReadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, Guid.NewGuid().ToString("N")));
            Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                await ReadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, "not-an-operation"));

            var legacy = await ReadUploadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, legacyIntent);
            Assert.Equal(CompraDocumentoEvidenciaSql.IntencionRegistrada, legacy.Etapa);
            Assert.Null(legacy.Reserva);
            var intentOnly = await ReadUploadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, reservedIntent);
            Assert.Equal(CompraDocumentoEvidenciaSql.IntencionRegistrada, intentOnly.Etapa);
            Assert.Equal(new CompraDocumentoReservaCarga(reservedIntent, "raw", new string('A', 64)), intentOnly.Reserva);
            Assert.Null(intentOnly.HuellaObjeto);
            Assert.Null(intentOnly.DocumentoId);
            foreach (var op in new[] { corruptOperation, invalidSequence, changedReservation })
            {
                var rejectedEvidence = await ReadUploadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, op);
                Assert.Equal(CompraDocumentoEvidenciaSql.Inconsistente, rejectedEvidence.Etapa);
                Assert.Null(rejectedEvidence.Reserva);
                Assert.Null(rejectedEvidence.HuellaObjeto);
                Assert.Null(rejectedEvidence.DocumentoId);
                Assert.Equal(CompraDocumentoObservacionLocal.NoConsultada, rejectedEvidence.Local);
            }
            foreach (var op in new[] { wrongLocal, foreignLocal })
            {
                var historic = await ReadUploadEvidenceAsync(b.Id, userB.Id, evidenceFixture.Purchase, op);
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada, historic.Etapa);
                Assert.Equal(CompraDocumentoObservacionLocal.NoConcluyente, historic.Local);
            }

            // Reject the intent at the real SQL boundary: no provider upload
            // may happen before the strict intent is durably acknowledged.
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectUploadIntent BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW BEGIN IF NEW.Entidad = 'CompraDocumentoCarga' AND NEW.Descripcion LIKE 'Solicitud de carga%' THEN " +
                "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic upload intent failure'; END IF; END");
            try
            {
                await UploadAsync(ownB.Purchase, b.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectUploadIntent");
            }
            storage.Verify(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Once);

            // The upload response was confirmed but its historical ACK cannot
            // commit. Keep the prior reservation, no INSERT and no remote deletion.
            var ackFailedPurchase = await SeedAsync(b.Id, userB.Id, "UPLOAD-ACK-FAILED", "C1402-ACK-FAILED");
            var ackFailedAsset = new DocumentoAlmacenado("https://example.invalid/c1402-upload-ack-failed-new",
                "ci-upload-ack-failed-new", "raw", "application/pdf", 9);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t =>
                    t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(ackFailedAsset);
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectUploadAck BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW BEGIN IF NEW.Entidad = 'CompraDocumentoCarga' AND NEW.Descripcion LIKE 'Proveedor confirmó la carga del objeto%' THEN " +
                "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic upload ACK failure'; END IF; END");
            try
            {
                await UploadAsync(ackFailedPurchase.Purchase, b.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectUploadAck");
            }
            await using (var ackRead = new AppDbContext(options))
            {
                Assert.False(await ackRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == ackFailedAsset.PublicId));
                var fact = Assert.Single(await ackRead.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                        x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == ackFailedPurchase.Purchase)
                    .ToListAsync());
                using var payload = System.Text.Json.JsonDocument.Parse(fact.ValoresNuevos!);
                Assert.Equal("INTENCION_CARGA", payload.RootElement.GetProperty("estado").GetString());
                var operation = payload.RootElement.GetProperty("operacionId").GetString()!;
                Assert.Equal(CompraDocumentoEvidenciaSql.IntencionRegistrada,
                    await ReadEvidenceAsync(b.Id, userB.Id, ackFailedPurchase.Purchase, operation));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, operation));
            }
            storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(),
                ackFailedAsset.PublicId, ackFailedAsset.ResourceType, It.IsAny<CancellationToken>()), Times.Never);

            // Reproduce the original false success with a real isolated MySQL
            // audit failure. The new metadata INSERT must roll back with its audit.
            var auditFailedUpload = new DocumentoAlmacenado("https://example.invalid/c1402-upload-audit-failed",
                "ci-upload-audit-failed", "raw", "application/pdf", 9);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t =>
                    t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(auditFailedUpload);
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectFinalUploadAudit BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW BEGIN IF NEW.Descripcion LIKE 'Comprobante adjuntado a la compra %' THEN " +
                "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic upload audit failure'; END IF; END");
            try
            {
                await UploadAsync(ownB.Purchase, b.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectFinalUploadAudit");
            }
            await using (var read = new AppDbContext(options))
            {
                Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == auditFailedUpload.PublicId));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == legitimate.Id && x.EmpresaId == b.Id && !x.Eliminado));
            }
            await using (var evidenceRead = new AppDbContext(options))
            {
                var pending = await evidenceRead.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                        x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == ownB.Purchase)
                    .OrderByDescending(x => x.Id).FirstAsync();
                using var ack = System.Text.Json.JsonDocument.Parse(pending.ValoresNuevos!);
                Assert.Equal("ACK_CARGA_PROVEEDOR", ack.RootElement.GetProperty("estado").GetString());
                var operation = ack.RootElement.GetProperty("operacionId").GetString()!;
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                    await ReadEvidenceAsync(b.Id, userB.Id, ownB.Purchase, operation));
            }
            storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(),
                auditFailedUpload.PublicId, auditFailedUpload.ResourceType, It.IsAny<CancellationToken>()), Times.Never);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t =>
                    t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(uploadB);

            async Task DeleteAsync((int Purchase, int Document) target, int tenant,
                string jwt, HttpStatusCode expected, bool guardDenial = true)
            {
                using var request = new HttpRequestMessage(HttpMethod.Delete,
                    $"/compras/{target.Purchase}/documentos/{target.Document}");
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", tenant.ToString());
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                if (expected == HttpStatusCode.ServiceUnavailable)
                {
                    using var json = System.Text.Json.JsonDocument.Parse(
                        await response.Content.ReadAsStringAsync());
                    Assert.False(json.RootElement.GetProperty("success").GetBoolean());
                    if (guardDenial)
                    {
                        Assert.Equal("TENANT_DATA_ISOLATION_REQUIRED",
                            json.RootElement.GetProperty("code").GetString());
                        Assert.True(response.Headers.CacheControl?.NoStore == true);
                    }
                }
            }

            // The outer tenant guard rejects before MVC or document I/O.
            // A has already lost Editar during the previous upload test.
            var readsBeforeGuardDenials = documentReads;
            config["MultiEmpresa:PrivateCommercialFilesPilotEnabled"] = "false";
            await DeleteAsync(ownB, b.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            config["MultiEmpresa:PrivateCommercialFilesPilotEnabled"] = "true";
            await DeleteAsync(ownA, a.Id, jwtB, HttpStatusCode.ServiceUnavailable);
            await DeleteAsync(ownA, a.Id, jwtA, HttpStatusCode.ServiceUnavailable);
            Assert.Equal(readsBeforeGuardDenials, documentReads);
            storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-A"), It.IsAny<CancellationToken>()), Times.Never);
            storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-B"), It.IsAny<CancellationToken>()), Times.Never);

            // Restore A's grant only in this isolated fixture. The next request
            // passes MVC authorization, then loses the grant at the actual SQL read boundary.
            await using (var restore = new AppDbContext(options))
            {
                restore.RolPermisos.Add(new RolPermiso { RolId = roleA.Id, PermisoId = editPermission.Id });
                await restore.SaveChangesAsync();
            }
            await DeleteAsync((ownA.Purchase, ownB.Document), a.Id, jwtA, HttpStatusCode.NotFound);
            Assert.Equal(readsBeforeGuardDenials + 1, documentReads);
            var readsBeforeRevocation = documentReads;
            duringDocumentRead = async () =>
            {
                await using var mutate = new AppDbContext(options);
                var grant = await mutate.RolPermisos.SingleAsync(x =>
                    x.RolId == roleA.Id && x.PermisoId == editPermission.Id);
                mutate.RolPermisos.Remove(grant);
                await mutate.SaveChangesAsync();
            };
            await DeleteAsync(ownA, a.Id, jwtA, HttpStatusCode.Forbidden);
            Assert.Equal(readsBeforeRevocation + 1, documentReads);
            Assert.Null(duringDocumentRead);
            storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-A"), It.IsAny<CancellationToken>()), Times.Never);
            var stillA = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == ownA.Document);
            Assert.False(stillA.Eliminado);
            Assert.Null(stillA.FechaEliminacion);
            Assert.Equal(a.Id, stillA.EmpresaId);

            Assert.Equal(0, await CountDeleteIntentAsync(a.Id, userA.Id, ownA.Document));
            Assert.Equal(0, await CountDeleteIntentAsync(b.Id, userB.Id, ownB.Document));

            // A real SQL audit write failure must precede every provider side effect.
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectDeleteAudit BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic delete audit failure'");
            try
            {
                await DeleteAsync(ownB, b.Id, jwtB, HttpStatusCode.ServiceUnavailable, guardDenial: false);
                storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                    It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-B"), It.IsAny<CancellationToken>()), Times.Never);
                var stillB = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .SingleAsync(x => x.Id == ownB.Document);
                Assert.False(stillB.Eliminado);
                Assert.Null(stillB.FechaEliminacion);
                Assert.Equal(0, await CountDeleteIntentAsync(b.Id, userB.Id, ownB.Document));
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectDeleteAudit");
            }

            // A lost provider response preserves the durable intent, not a false success/tombstone.
            await DeleteAsync(lostB, b.Id, jwtB, HttpStatusCode.InternalServerError);
            Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, lostB.Document));
            var uncertainB = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == lostB.Document);
            Assert.False(uncertainB.Eliminado);
            Assert.Null(uncertainB.FechaEliminacion);
            storage.Verify(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(ctx =>
                ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id), It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-C" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-C" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);

            // An ACK for the old object must not tombstone or overwrite a replacement.
            await DeleteAsync(changedB, b.Id, jwtB, HttpStatusCode.Conflict);
            var replacement = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == changedB.Document);
            Assert.False(replacement.Eliminado);
            Assert.Null(replacement.FechaEliminacion);
            Assert.Null(replacement.EliminadoPorUsuarioId);
            Assert.Equal(b.Id, replacement.EmpresaId);
            Assert.Equal("ci-D-replacement", replacement.PublicId);
            Assert.Equal("https://example.invalid/c1402-purchase-D-replacement", replacement.Url);
            Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, changedB.Document));
            storage.Verify(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(ctx =>
                ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-D"), It.IsAny<CancellationToken>()), Times.Once);
            storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-D-replacement"), It.IsAny<CancellationToken>()), Times.Never);

            // If SQL fails after the ACK, never claim that the local retirement committed.
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectDocumentRetirement BEFORE UPDATE ON CompraDocumentos " +
                "FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic retirement failure'");
            try
            {
                await DeleteAsync(failedB, b.Id, jwtB, HttpStatusCode.ServiceUnavailable, guardDenial: false);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectDocumentRetirement");
            }
            var failedRetirement = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == failedB.Document);
            Assert.False(failedRetirement.Eliminado);
            Assert.Null(failedRetirement.FechaEliminacion);
            Assert.Null(failedRetirement.EliminadoPorUsuarioId);
            Assert.Equal("ci-E", failedRetirement.PublicId);
            Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, failedB.Document));
            storage.Verify(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(ctx =>
                ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-E"), It.IsAny<CancellationToken>()), Times.Once);

            // The outcome audit and tombstone must roll back together on a real
            // SQL audit error, but an already persisted remote ACK remains available.
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectFinalRetirementAudit BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW BEGIN IF NEW.Descripcion LIKE 'Comprobante retirado de la compra %' THEN " +
                "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic outcome audit failure'; END IF; END");
            try
            {
                await DeleteAsync(auditFailedB, b.Id, jwtB, HttpStatusCode.ServiceUnavailable, guardDenial: false);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectFinalRetirementAudit");
            }
            var outcomeFailed = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == auditFailedB.Document);
            Assert.False(outcomeFailed.Eliminado);
            Assert.Null(outcomeFailed.FechaEliminacion);
            Assert.Null(outcomeFailed.EliminadoPorUsuarioId);
            Assert.Equal("ci-F", outcomeFailed.PublicId);
            await AssertDeleteEvidenceAsync(auditFailedB.Document, "INTENCION", "ACK_PROVEEDOR");

            // If SQL cannot record the provider ACK, only the earlier intent
            // survives. No success or local tombstone may be inferred.
            await db.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER C1402RejectProviderAck BEFORE INSERT ON RegistrosAuditoria " +
                "FOR EACH ROW BEGIN IF NEW.Descripcion LIKE 'Proveedor confirmó el retiro del objeto%' THEN " +
                "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic ACK audit failure'; END IF; END");
            try
            {
                await DeleteAsync(ackFailedB, b.Id, jwtB, HttpStatusCode.ServiceUnavailable, guardDenial: false);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS C1402RejectProviderAck");
            }
            var ackFailed = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == ackFailedB.Document);
            Assert.False(ackFailed.Eliminado);
            Assert.Null(ackFailed.FechaEliminacion);
            Assert.Null(ackFailed.EliminadoPorUsuarioId);
            Assert.Equal("ci-G", ackFailed.PublicId);
            await AssertDeleteEvidenceAsync(ackFailedB.Document, "INTENCION");

            // Change the server-side tenant marker during the provider boundary.
            // Only the original durable intent survives; no cross-tenant ACK.
            await DeleteAsync(switchedB, b.Id, jwtB, HttpStatusCode.Forbidden);
            await using (var read = new AppDbContext(options))
            {
                var switched = await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .SingleAsync(x => x.Id == switchedB.Document);
                Assert.Equal(b.Id, switched.EmpresaId);
                Assert.False(switched.Eliminado);
                Assert.Null(switched.FechaEliminacion);
                var facts = await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.Entidad == "CompraDocumento" && x.ReferenciaId == switchedB.Document)
                    .ToListAsync();
                var intent = Assert.Single(facts);
                Assert.Equal(b.Id, intent.EmpresaId);
                Assert.Equal(userB.Id, intent.UsuarioId);
            }
            await AssertDeleteEvidenceAsync(switchedB.Document, "INTENCION");
            storage.Verify(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-H"), It.IsAny<CancellationToken>()), Times.Once());

            await AssertDeleteEvidenceAsync(lostB.Document, "INTENCION");
            await AssertDeleteEvidenceAsync(changedB.Document, "INTENCION", "ACK_PROVEEDOR");
            await AssertDeleteEvidenceAsync(failedB.Document, "INTENCION", "ACK_PROVEEDOR");

            // Tenant B retains its own valid grant and can delete only its own document.
            await DeleteAsync(ownB, b.Id, jwtB, HttpStatusCode.OK);
            await DeleteAsync(ownB, b.Id, jwtB, HttpStatusCode.NotFound);
            Assert.Equal(1, await CountDeleteIntentAsync(b.Id, userB.Id, ownB.Document));
            storage.Verify(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(ctx =>
                ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id), It.Is<DocumentoAlmacenado>(asset => asset.PublicId == "ci-B" && asset.ResourceType == "raw" && asset.Url == "https://example.invalid/c1402-purchase-B" && asset.ContentType == "application/pdf" && asset.SizeBytes == 3), It.IsAny<CancellationToken>()), Times.Once);
            var removedB = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .SingleAsync(x => x.Id == ownB.Document);
            Assert.True(removedB.Eliminado);
            Assert.NotNull(removedB.FechaEliminacion);
            Assert.Equal(userB.Id, removedB.EliminadoPorUsuarioId);
            Assert.Equal(b.Id, removedB.EmpresaId);
            await AssertDeleteEvidenceAsync(ownB.Document, "INTENCION", "ACK_PROVEEDOR", "RETIRO_LOCAL_CONFIRMADO");

            // Parent disappears after the provider returned and the service staged
            // metadata, but before the real SQL admission lock. Only the new asset
            // may be compensated; no receipt INSERT or success audit is allowed.
            var revokedParent = await SeedAsync(b.Id, userB.Id, "ADMISSION");
            var rejectedAsset = new DocumentoAlmacenado("https://example.invalid/c1402-upload-admission",
                "ci-upload-admission", "raw", "application/pdf", 9);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(rejectedAsset);
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    rejectedAsset.PublicId, rejectedAsset.ResourceType, CancellationToken.None))
                .Returns(Task.CompletedTask);
            beforeConfirmUpload = async () =>
            {
                await using var mutate = new AppDbContext(options);
                Assert.Equal(1, await mutate.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Compras SET Eliminado = 1 WHERE Id = {revokedParent.Purchase} AND EmpresaId = {b.Id} AND Eliminado = 0"));
            };
            await UploadAsync(revokedParent.Purchase, b.Id, jwtB, HttpStatusCode.Forbidden);
            Assert.Null(beforeConfirmUpload);
            await using (var read = new AppDbContext(options))
            {
                Assert.True(await read.Set<Compra>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == revokedParent.Purchase && x.EmpresaId == b.Id && x.Eliminado));
                Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == rejectedAsset.PublicId));
                Assert.False(await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.EmpresaId == b.Id && x.Modulo == ModuloSistema.Compras &&
                        x.Accion == AccionPermiso.Editar && x.Entidad == "CompraDocumento" &&
                        x.Descripcion.StartsWith("Comprobante adjuntado a la compra C1402-ADMISSION:")));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == ownA.Document && x.EmpresaId == a.Id && !x.Eliminado));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == legitimate.Id && x.EmpresaId == b.Id && !x.Eliminado));
            }
            storage.Verify(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                rejectedAsset.PublicId, rejectedAsset.ResourceType, CancellationToken.None), Times.Once);

            // A failure after real EF staging but before SQL admission must
            // detach the row before the durable compensation intent is saved.
            var stagedRejected = await SeedAsync(b.Id, userB.Id, "STAGE-REJECTED");
            var stageAsset = new DocumentoAlmacenado("https://example.invalid/c1402-stage-rejected-new",
                "ci-stage-rejected-new", "raw", "application/pdf", 9);
            Assert.False(await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .AnyAsync(x => x.PublicId == stageAsset.PublicId));
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(stageAsset);
            string? stageOperation = null;
            Exception? stageCallbackFailure = null;
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    stageAsset.PublicId, stageAsset.ResourceType, CancellationToken.None))
                .Returns(async () =>
                {
                    try
                    {
                        var requestContext = new HttpContextAccessor().HttpContext;
                        Assert.NotNull(requestContext);
                        await using var stageRead = new AppDbContext(options);
                        var intentFact = await stageRead.RegistrosAuditoria.IgnoreQueryFilters().AsNoTracking()
                            .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                                x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == stagedRejected.Purchase)
                            .OrderByDescending(x => x.Id).FirstAsync();
                        using var intentPayload = System.Text.Json.JsonDocument.Parse(intentFact.ValoresNuevos!);
                        Assert.Equal("INTENCION_COMPENSACION_CARGA", intentPayload.RootElement.GetProperty("estado").GetString());
                        stageOperation = intentPayload.RootElement.GetProperty("operacionId").GetString();
                        Assert.Equal(CompraDocumentoEvidenciaSql.CompensacionIntencionRegistrada,
                            await ReadEvidenceAsync(b.Id, userB.Id, stagedRejected.Purchase, stageOperation!));
                        Assert.False(await stageRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                            .AnyAsync(x => x.PublicId == stageAsset.PublicId));
                        Assert.Same(requestContext, new HttpContextAccessor().HttpContext);
                    }
                    catch (Exception error)
                    {
                        stageCallbackFailure = error;
                        throw;
                    }
                });
            afterStageUpload = () => throw new Solqaryn.Application.Exceptions.BusinessRuleException("Synthetic stage rejection");
            var stageStatus = await UploadStatusAsync(stagedRejected.Purchase, b.Id, jwtB);
            Assert.Null(stageCallbackFailure);
            Assert.Equal(HttpStatusCode.BadRequest, stageStatus);
            Assert.Null(afterStageUpload);
            Assert.NotNull(stageOperation);
            Assert.Equal(CompraDocumentoEvidenciaSql.CompensacionProveedorConfirmada,
                await ReadEvidenceAsync(b.Id, userB.Id, stagedRejected.Purchase, stageOperation!));
            Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                await ReadEvidenceAsync(b.Id, userA.Id, stagedRejected.Purchase, stageOperation!));
            storage.Verify(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                stageAsset.PublicId, stageAsset.ResourceType, CancellationToken.None), Times.Once);
            await using (var stageRead = new AppDbContext(options))
            {
                Assert.False(await stageRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == stageAsset.PublicId));
                Assert.True(await stageRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == stagedRejected.Document && x.EmpresaId == b.Id && !x.Eliminado));
            }

            // Change the verified tenant inside the actual SQL confirmation callback,
            // after INSERT but before the final audit. Both must remain uncommitted;
            // the durable provider ACK survives and no ambiguous object is deleted.
            var switchedUpload = await SeedAsync(b.Id, userB.Id, "UPLOAD-SWITCHED", "C1402-UP-SWITCHED");
            var switchedUploadAsset = new DocumentoAlmacenado("https://example.invalid/c1402-upload-switched-new",
                "ci-upload-switched-new", "raw", "application/pdf", 9);
            Assert.False(await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .AnyAsync(x => x.PublicId == switchedUploadAsset.PublicId));
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(ctx => ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(switchedUploadAsset);
            beforeFinalUploadAudit = () =>
            {
                var requestContext = new HttpContextAccessor().HttpContext!;
                Assert.NotNull(requestContext);
                requestContext.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = a.Id;
                return Task.CompletedTask;
            };
            await UploadAsync(switchedUpload.Purchase, b.Id, jwtB, HttpStatusCode.Forbidden);
            Assert.Null(beforeFinalUploadAudit);
            storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), switchedUploadAsset.PublicId,
                switchedUploadAsset.ResourceType, It.IsAny<CancellationToken>()), Times.Never());
            await using (var read = new AppDbContext(options))
            {
                Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == switchedUploadAsset.PublicId));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == switchedUpload.Document && x.EmpresaId == b.Id && !x.Eliminado));
                Assert.False(await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Entidad == "CompraDocumento" &&
                        x.Descripcion.StartsWith("Comprobante adjuntado a la compra C1402-UP-SWITCHED:")));
                var facts = await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == switchedUpload.Purchase)
                    .OrderBy(x => x.Id).ToListAsync();
                Assert.Equal(2, facts.Count);
                Assert.All(facts, fact =>
                {
                    Assert.Equal(b.Id, fact.EmpresaId);
                    Assert.Equal(userB.Id, fact.UsuarioId);
                });
                var payloads = facts.Select(fact =>
                    System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(fact.ValoresNuevos!)).ToArray();
                Assert.Equal(new[] { "INTENCION_CARGA", "ACK_CARGA_PROVEEDOR" },
                    payloads.Select(fact => fact.GetProperty("estado").GetString()).ToArray());
                var operation = payloads[0].GetProperty("operacionId").GetString()!;
                Assert.Equal(operation, payloads[1].GetProperty("operacionId").GetString());
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                    await ReadEvidenceAsync(b.Id, userB.Id, switchedUpload.Purchase, operation));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, operation));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == ownA.Document && x.EmpresaId == a.Id && !x.Eliminado));
            }

            // Revoke the original edit grant in a separate committed SQL session
            // after the real INSERT, before its final audit. The request still
            // carries the original signed JWT, actor and verified tenant.
            var lateGrant = await SeedAsync(b.Id, userB.Id, "LATE-GRANT");
            var lateGrantAsset = new DocumentoAlmacenado("https://example.invalid/ci-late-grant-new",
                "ci-late-grant-new", "raw", "application/pdf", 9);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(ctx => ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(lateGrantAsset);
            var grantRemoved = false;
            beforeFinalUploadAudit = async () =>
            {
                await using var mutate = new AppDbContext(options);
                var grant = await mutate.RolPermisos.SingleAsync(x =>
                    x.RolId == roleB.Id && x.PermisoId == editPermission.Id);
                mutate.RolPermisos.Remove(grant);
                await mutate.SaveChangesAsync();
                grantRemoved = true;
            };
            try
            {
                await UploadAsync(lateGrant.Purchase, b.Id, jwtB, HttpStatusCode.Forbidden);
                Assert.True(grantRemoved);
                Assert.Null(beforeFinalUploadAudit);
                storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), lateGrantAsset.PublicId,
                    lateGrantAsset.ResourceType, It.IsAny<CancellationToken>()), Times.Never());
                await using var read = new AppDbContext(options);
                Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == lateGrantAsset.PublicId));
                var facts = await read.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == lateGrant.Purchase)
                    .OrderBy(x => x.Id).ToListAsync();
                Assert.Equal(2, facts.Count);
                Assert.All(facts, fact =>
                {
                    Assert.Equal(b.Id, fact.EmpresaId);
                    Assert.Equal(userB.Id, fact.UsuarioId);
                });
                var payloads = facts.Select(fact =>
                    System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(fact.ValoresNuevos!)).ToArray();
                Assert.Equal(new[] { "INTENCION_CARGA", "ACK_CARGA_PROVEEDOR" },
                    payloads.Select(fact => fact.GetProperty("estado").GetString()).ToArray());
                var operation = payloads[0].GetProperty("operacionId").GetString()!;
                Assert.Equal(operation, payloads[1].GetProperty("operacionId").GetString());
                Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                    await ReadEvidenceAsync(b.Id, userB.Id, lateGrant.Purchase, operation));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, operation));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == ownA.Document && x.EmpresaId == a.Id && !x.Eliminado));
            }
            finally
            {
                if (grantRemoved)
                {
                    await using var restore = new AppDbContext(options);
                    restore.RolPermisos.Add(new RolPermiso { RolId = roleB.Id, PermisoId = editPermission.Id });
                    await restore.SaveChangesAsync();
                }
            }
            var restoredAsset = new DocumentoAlmacenado("https://example.invalid/ci-restored-grant-new",
                "ci-restored-grant-new", "raw", "application/pdf", 9);
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(ctx => ctx.EmpresaId == b.Id && ctx.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(restoredAsset);
            await UploadAsync(lateGrant.Purchase, b.Id, jwtB, HttpStatusCode.OK);
            await using (var restoredRead = new AppDbContext(options))
            {
                Assert.True(await restoredRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == restoredAsset.PublicId && x.EmpresaId == b.Id && x.CompraId == lateGrant.Purchase));
                Assert.False(await restoredRead.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == lateGrantAsset.PublicId));
            }

            // Verify the actual scoped EF/MySQL unit after a cancelled staging.
            // Discarding must affect only the exact new entity and prevent a later
            // SaveChanges from persisting metadata for a compensated remote asset.
            var discardHttp = new DefaultHttpContext();
            discardHttp.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = b.Id;
            await using (var stagedContext = new AppDbContext(options,
                tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(discardHttp)))
            {
                var repo = new CompraDocumentoRepository(stagedContext);
                var abandoned = new CompraDocumento
                {
                    EmpresaId = b.Id, CompraId = ownB.Purchase, CreadoPorUsuarioId = userB.Id,
                    NombreOriginal = "abandoned.pdf", ContentType = "application/pdf",
                    SizeBytes = 9, ResourceType = "raw", PublicId = "ci-abandoned-stage",
                    Url = "https://example.invalid/ci-abandoned-stage"
                };
                await repo.AddAsync(abandoned);
                Assert.Equal(EntityState.Added, stagedContext.Entry(abandoned).State);
                repo.DescartarCargaPendiente(abandoned);
                repo.DescartarCargaPendiente(abandoned); // exact discard is idempotent
                Assert.Equal(EntityState.Detached, stagedContext.Entry(abandoned).State);
                Assert.False(await repo.SaveChangesAsync());

                var foreign = new CompraDocumento
                {
                    EmpresaId = a.Id, CompraId = ownA.Purchase, CreadoPorUsuarioId = userB.Id,
                    NombreOriginal = "foreign.pdf", ContentType = "application/pdf",
                    SizeBytes = 9, ResourceType = "raw", PublicId = "ci-foreign-stage",
                    Url = "https://example.invalid/ci-foreign-stage"
                };
                await repo.AddAsync(foreign);
                await Assert.ThrowsAsync<Solqaryn.Application.Exceptions.CompraDocumentoAdmisionException>(
                    () => repo.ConfirmarCargaAsync(() => throw new InvalidOperationException("audit must not execute")));
                Assert.Equal(EntityState.Detached, stagedContext.Entry(foreign).State);
                Assert.False(await repo.SaveChangesAsync());
            }
            await using (var read = new AppDbContext(options))
            {
                Assert.False(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.PublicId == "ci-abandoned-stage" || x.PublicId == "ci-foreign-stage"));
                Assert.True(await read.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(x => x.Id == ownA.Document && x.EmpresaId == a.Id && !x.Eliminado));
            }

            // Two independent HTTP requests cross the initial capacity check
            // while only one slot remains. Both provider uploads complete; only
            // one SQL row may be admitted and only the rejected object compensated.
            var crowded = await SeedAsync(b.Id, userB.Id, "CAPACITY");
            var seedHttp = new DefaultHttpContext();
            seedHttp.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = b.Id;
            await using (var seed = new AppDbContext(options,
                tenantHttpContextAccessor: new FixtureTenantHttpContextAccessor(seedHttp)))
            {
                for (var i = 1; i < CompraDocumento.MaxActivosPorCompra - 1; i++)
                    seed.Set<CompraDocumento>().Add(new CompraDocumento
                    {
                        EmpresaId = b.Id, CompraId = crowded.Purchase, CreadoPorUsuarioId = userB.Id,
                        NombreOriginal = $"seed-{i}.pdf", ContentType = "application/pdf",
                        SizeBytes = 9, ResourceType = "raw", PublicId = $"ci-capacity-seed-{i}",
                        Url = $"https://example.invalid/ci-capacity-seed-{i}"
                    });
                await seed.SaveChangesAsync();
            }
            var bothUploaded = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var arrivals = 0;
            var compensated = new System.Collections.Concurrent.ConcurrentBag<string>();
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()))
                .Returns(async (StorageTenantContext _, IFormFile __, CompraDocumentoReservaCarga reserva, CancellationToken ct) =>
                {
                    var n = Interlocked.Increment(ref arrivals);
                    if (n == 2) bothUploaded.TrySetResult();
                    await bothUploaded.Task.WaitAsync(TimeSpan.FromSeconds(30), ct);
                    return new DocumentoAlmacenado($"https://example.invalid/ci-capacity-race-{n}",
                        $"ci-capacity-race-{n}", "raw", "application/pdf", 9);
                });
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == b.Id && t.UsuarioId == userB.Id),
                    It.Is<string>(id => id.StartsWith("ci-capacity-race-")), "raw", CancellationToken.None))
                .Callback<StorageTenantContext, string, string, CancellationToken>((_, id, _, _) => compensated.Add(id))
                .Returns(Task.CompletedTask);
            var results = await Task.WhenAll(
                UploadStatusAsync(crowded.Purchase, b.Id, jwtB),
                UploadStatusAsync(crowded.Purchase, b.Id, jwtB));
            Assert.Single(results.Where(status => status == HttpStatusCode.OK));
            Assert.Single(results.Where(status => status == HttpStatusCode.BadRequest));
            Assert.Equal(2, arrivals);
            var active = await db.Set<CompraDocumento>().IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.EmpresaId == b.Id && x.CompraId == crowded.Purchase && !x.Eliminado).ToListAsync();
            Assert.Equal(CompraDocumento.MaxActivosPorCompra, active.Count);
            var retained = Assert.Single(active.Where(x => x.PublicId.StartsWith("ci-capacity-race-")));
            var rejected = Assert.Single(compensated);
            Assert.NotEqual(retained.PublicId, rejected);
            Assert.DoesNotContain(active, x => x.PublicId == rejected);

            // Verify the committed compensation chain independently of the
            // provider fixture. No local confirmation may belong to this attempt.
            await using (var verify = new AppDbContext(options))
            {
                var facts = await verify.Set<RegistroAuditoria>().IgnoreQueryFilters().AsNoTracking()
                    .Where(x => x.EmpresaId == b.Id && x.UsuarioId == userB.Id &&
                        x.Entidad == "CompraDocumentoCarga" && x.ReferenciaId == crowded.Purchase &&
                        x.Modulo == ModuloSistema.Compras && x.Accion == AccionPermiso.Editar)
                    .OrderBy(x => x.Id).ToListAsync();
                var payloads = facts.Select(x => System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(x.ValoresNuevos!)).ToList();
                var chain = Assert.Single(payloads.GroupBy(x => x.GetProperty("operacionId").GetString())
                    .Where(g => g.Any(x => x.GetProperty("estado").GetString() == "INTENCION_COMPENSACION_CARGA")));
                Assert.Equal(new[] { "INTENCION_CARGA", "ACK_CARGA_PROVEEDOR", "INTENCION_COMPENSACION_CARGA", "ACK_COMPENSACION_CARGA" },
                    chain.Select(x => x.GetProperty("estado").GetString()).ToArray());
                var rejectedDigest = CompraDocumentoReservaCarga.CalcularHuellaObjeto(b.Id, crowded.Purchase,
                    $"https://example.invalid/{rejected}", rejected, "raw");
                Assert.All(chain.Skip(1), x => Assert.Equal(rejectedDigest, x.GetProperty("huellaObjeto").GetString()));
                var evidence = await ReadUploadEvidenceAsync(b.Id, userB.Id, crowded.Purchase, chain.Key!);
                Assert.Equal(CompraDocumentoEvidenciaSql.CompensacionProveedorConfirmada, evidence.Etapa);
                Assert.Equal(rejectedDigest, evidence.HuellaObjeto);
                Assert.Null(evidence.DocumentoId);
                Assert.Equal(CompraDocumentoObservacionLocal.NoConsultada, evidence.Local);
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(a.Id, userA.Id, ownA.Purchase, chain.Key!));
                Assert.Equal(CompraDocumentoEvidenciaSql.SinEvidencia,
                    await ReadEvidenceAsync(b.Id, userB.Id, ownB.Purchase, chain.Key!));
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    // Independent SQL sessions must not set HttpContextAccessor.HttpContext:
    // its static AsyncLocal holder belongs to the live TestServer request.
    private sealed class FixtureTenantHttpContextAccessor(HttpContext context) : IHttpContextAccessor
    {
        public HttpContext? HttpContext { get; set; } = context;
    }

    // Real scoped repository with a deterministic post-read boundary for the race.
    private sealed class PurchaseDocumentReadBoundary(
        ICompraDocumentoRepository inner, Func<Task> afterRead, Func<Task> beforeConfirmUpload,
        Func<Task> afterStageUpload, Func<Task> beforeFinalUploadAudit) : ICompraDocumentoRepository
    {
        public async Task<List<CompraDocumento>> GetByCompraIdAsync(int compraId)
        {
            var documents = await inner.GetByCompraIdAsync(compraId);
            await afterRead();
            return documents;
        }
        public async Task<CompraDocumento?> GetByIdAsync(int compraId, int documentoId)
        {
            var document = await inner.GetByIdAsync(compraId, documentoId);
            await afterRead();
            return document;
        }
        public Task<int> CountByCompraIdAsync(int compraId) => inner.CountByCompraIdAsync(compraId);
        public async Task AddAsync(CompraDocumento documento)
        {
            await inner.AddAsync(documento);
            await afterStageUpload();
        }
        public void DescartarCargaPendiente(CompraDocumento documento) => inner.DescartarCargaPendiente(documento);
        public Task<bool> ConfirmarRetiroAsync(StorageTenantContext tenant, CompraDocumento snapshot,
            DateTime fechaUtc, Func<Task> registrarResultadoSql) =>
            inner.ConfirmarRetiroAsync(tenant, snapshot, fechaUtc, registrarResultadoSql);
        public void Update(CompraDocumento documento) => inner.Update(documento);
        public async Task<bool> ConfirmarCargaAsync(Func<Task> registrarResultadoSql)
        {
            await beforeConfirmUpload();
            return await inner.ConfirmarCargaAsync(async () =>
            {
                await beforeFinalUploadAudit();
                await registrarResultadoSql();
            });
        }
        public Task<bool> SaveChangesAsync() => inner.SaveChangesAsync();
    }

    private static Usuario NewUser(string suffix, int roleId) => new()
    {
        NombreUsuario = "c1402_m0606_" + suffix + "_" + Guid.NewGuid().ToString("N")[..9],
        NombreCompleto = "C1402 isolated actor " + suffix,
        PasswordHash = "not-a-real-password",
        RolId = roleId, Activo = true
    };

    private static string Sign(int userId, int roleId,
        string? issuer = null, string? audience = null,
        DateTime? notBefore = null, DateTime? expires = null)
    {
        var claims = new[]
        {
            new Claim("id", userId.ToString()),
            new Claim("rolId", roleId.ToString()),
            new Claim("esAdministrador", "false")
        };
        var token = new JwtSecurityToken(
            issuer: issuer ?? Issuer, audience: audience ?? Audience, claims: claims,
            notBefore: notBefore ?? DateTime.UtcNow.AddMinutes(-1),
            expires: expires ?? DateTime.UtcNow.AddMinutes(15),
            signingCredentials: new SigningCredentials(
                Key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
