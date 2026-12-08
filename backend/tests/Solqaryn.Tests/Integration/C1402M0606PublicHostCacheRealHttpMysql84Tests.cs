using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C1402M0606PublicHostCacheRealHttpMysql84Tests
{
    [Fact]
    public async Task BoundHostCannotUseSharedHttpCacheAndWarmMemoryCacheStaysTenantIsolated()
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
            Database = "c1402_host_cache_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated, mysql => mysql.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int idA, idB;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                await setup.Database.OpenConnectionAsync();
                await using (var command = setup.Database.GetDbConnection().CreateCommand())
                {
                    command.CommandText = "SELECT VERSION()";
                    Assert.StartsWith("8.4.", Convert.ToString(await command.ExecuteScalarAsync()));
                }
                await setup.Database.CloseConnectionAsync();
                var a = new Empresa("C14 host cache A");
                var b = new Empresa("C14 host cache B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                idA = a.Id;
                idB = b.Id;
                setup.PublicStoreBindings.Add(new PublicStoreBinding
                {
                    Host = "legacy.shop.example.test", StoreKey = "",
                    EmpresaId = idA, Activa = true
                });
                await setup.SaveChangesAsync();
            }

            async Task<int> SeedAsync(int tenant, string name)
            {
                var context = new DefaultHttpContext();
                context.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
                var accessor = new HttpContextAccessor { HttpContext = context };
                try
                {
                    await using var db = new AppDbContext(options, tenantHttpContextAccessor: accessor);
                    var category = new Categoria { Nombre = name, Activa = true };
                    db.Categorias.Add(category);
                    await db.SaveChangesAsync();
                    Assert.Equal<int?>(tenant, db.Entry(category).Property<int?>("EmpresaId").CurrentValue);
                    return category.Id;
                }
                finally { accessor.HttpContext = null; }
            }

            var categoryA = await SeedAsync(idA, "C14 category A");
            var categoryB = await SeedAsync(idB, "C14 category B");
            var config = new ConfigurationBuilder().AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["PublicStore:EnableMultiEmpresaBinding"] = "true",
                    ["PublicStore:HostBindings:0:Host"] = "a.shop.example.test",
                    ["PublicStore:HostBindings:0:EmpresaId"] = idA.ToString(),
                    ["PublicStore:HostBindings:1:Host"] = "b.shop.example.test",
                    ["PublicStore:HostBindings:1:EmpresaId"] = idB.ToString()
                }).Build();

            // Actual MVC result filter, controller, bootstrap/category services,
            // repositories, tenant resolver and shared memory cache. Only unrelated
            // uninvoked controller dependencies are stand-ins. No production flags.
            Task<IHost> StartAsync(IConfiguration binding) => new HostBuilder()
                .ConfigureWebHost(web => web.UseTestServer()
                    .ConfigureServices(services =>
                    {
                        services.AddSingleton(binding);
                        services.AddHttpContextAccessor();
                        services.AddMemoryCache();
                        services.AddSingleton<IPublicStoreCache, PublicStoreMemoryCache>();
                        services.AddSingleton<IPublicStoreHostTenantResolver, ConfiguredPublicStoreHostTenantResolver>();
                        services.AddScoped<IPublicStoreProofReplayStore, MySqlPublicStoreProofReplayStore>();
                        services.AddDbContext<AppDbContext>(o => o.UseMySQL(isolated,
                            mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")));
                        services.AddScoped<IEmpresaRepository, EmpresaRepository>();
                        services.AddScoped<IEmpresaConfiguracionRepository, EmpresaConfiguracionRepository>();
                        services.AddScoped<IPublicStoreTenantKeyProvider, PublicStoreTenantKeyProvider>();
                        services.AddScoped<ICategoriaRepository, CategoriaRepository>();
                        services.AddScoped<ICategoriaService, CategoriaService>();
                        services.AddScoped<ITiendaBootstrapService, TiendaBootstrapService>();
                        services.AddSingleton(Mock.Of<ICurrentUserService>());
                        services.AddSingleton(Mock.Of<IAuditoriaService>());
                        services.AddSingleton(Mock.Of<IProductoService>());
                        services.AddSingleton(Mock.Of<IPromocionPublicaService>());
                        services.AddSingleton(Mock.Of<IInventarioPublicoService>());
                        services.AddSingleton(Mock.Of<ICatalogoPublicoService>());
                        services.AddSingleton(Mock.Of<IEmpresaConfiguracionService>());
                        services.AddSingleton(Mock.Of<ITemaVisualService>());
                        services.AddSingleton(Mock.Of<IWhatsAppPublicoService>());
                        services.AddAuthorization();
                        services.AddRateLimiter(o => o.AddFixedWindowLimiter("AuthLogin", limit =>
                        {
                            limit.PermitLimit = 100;
                            limit.Window = TimeSpan.FromMinutes(1);
                        }));
                        services.AddControllers().AddApplicationPart(typeof(TiendaController).Assembly);
                    })
                    .Configure(app =>
                    {
                        app.UseRouting();
                        app.UseMiddleware<ExceptionHandlingMiddleware>();
                        app.UseAuthorization();
                        app.UseRateLimiter();
                        app.UseMiddleware<UnscopedCommercialTenantGuardMiddleware>();
                        app.UseEndpoints(routes => routes.MapControllers());
                    })).StartAsync();

            async Task<string> GetAsync(HttpClient client, string hostName, HttpStatusCode expected,
                int? expectedCategory = null, string path = "/tienda/categorias")
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, path);
                request.Headers.Host = hostName;
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", idB.ToString());
                request.Headers.TryAddWithoutValidation("X-Forwarded-Host", "b.shop.example.test");
                request.Headers.TryAddWithoutValidation("If-None-Match", "*");
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                Assert.True(response.Headers.CacheControl?.NoStore == true);
                Assert.True(response.Headers.CacheControl?.Private == true);
                Assert.Null(response.Headers.ETag);
                var body = await response.Content.ReadAsStringAsync();
                if (expectedCategory.HasValue)
                {
                    using var json = JsonDocument.Parse(body);
                    var category = Assert.Single(json.RootElement.GetProperty("data").EnumerateArray());
                    Assert.Equal(expectedCategory.Value, category.GetProperty("id").GetInt32());
                    return category.GetProperty("nombre").GetString()!;
                }
                Assert.DoesNotContain("C14 category A", body);
                Assert.DoesNotContain("C14 category B", body);
                return body;
            }

            using var host = await StartAsync(config);
            using var client = host.GetTestClient();
            Assert.Equal("C14 category A", await GetAsync(client, "a.shop.example.test", HttpStatusCode.OK, categoryA));
            Assert.Equal("C14 category B", await GetAsync(client, "b.shop.example.test", HttpStatusCode.OK, categoryB));
            var cache = host.Services.GetRequiredService<IPublicStoreCache>();
            async Task CheckWarmAsync(int tenant, int category)
            {
                var warm = await cache.GetOrCreateAsync<List<CategoriaCatalogoPublicoDto>>(
                    $"empresa:{tenant}", PublicStoreCacheSegments.Categories, "public-categories:v1",
                    TimeSpan.FromMinutes(1), _ => throw new InvalidOperationException("Expected real warm entry"));
                Assert.Equal(category, Assert.Single(warm).Id);
            }
            await CheckWarmAsync(idA, categoryA);
            await CheckWarmAsync(idB, categoryB);
            Assert.Equal("C14 category A", await GetAsync(client, "a.shop.example.test", HttpStatusCode.OK, categoryA));
            await GetAsync(client, "unbound.shop.example.test", HttpStatusCode.ServiceUnavailable);
            await GetAsync(client, "a.shop.example.test", HttpStatusCode.ServiceUnavailable, path: "/reportes/ventas");

            var writeContext = new DefaultHttpContext();
            writeContext.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = idA;
            var writeAccessor = new HttpContextAccessor { HttpContext = writeContext };
            try
            {
                await using var writer = new AppDbContext(options, cache, writeAccessor);
                var category = await writer.Categorias.SingleAsync(x => x.Id == categoryA);
                category.Nombre = "C14 category A updated";
                await writer.SaveChangesAsync();
            }
            finally { writeAccessor.HttpContext = null; }
            Assert.Equal("C14 category A updated", await GetAsync(client, "a.shop.example.test", HttpStatusCode.OK, categoryA));
            Assert.Equal("C14 category B", await GetAsync(client, "b.shop.example.test", HttpStatusCode.OK, categoryB));
            await CheckWarmAsync(idB, categoryB);
            await using (var suspension = new AppDbContext(options))
            {
                var company = await suspension.Set<Empresa>().SingleAsync(e => e.Id == idB);
                company.Desactivar();
                await suspension.SaveChangesAsync();
            }
            // Warm B cache must never bypass the live company check.
            await GetAsync(client, "b.shop.example.test", HttpStatusCode.ServiceUnavailable);
            Assert.Equal("C14 category A updated", await GetAsync(client, "a.shop.example.test", HttpStatusCode.OK, categoryA));

            // Also cover the persisted, revocable legacy owner when opt-in resolver is off.
            using var legacy = await StartAsync(new ConfigurationBuilder().Build());
            using var legacyClient = legacy.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(legacyClient, "legacy.shop.example.test", HttpStatusCode.OK, categoryA));

            IConfiguration LegacyProofConfig(string legacyHost) => new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["PublicStore:EnableMultiEmpresaBinding"] = "true",
                    ["PublicStore:RequireVerifiedProxyProof"] = "true",
                    ["PublicStore:HostBindings:0:Host"] = legacyHost,
                    ["PublicStore:HostBindings:0:EmpresaId"] = idA.ToString(),
                    ["PublicStore:LegacyUpstreamHost"] = legacyHost,
                    ["PublicStore:LegacyRootEmpresaId"] = idA.ToString()
                }).Build();
            // During migration an explicit configured owner can coexist with
            // the persisted owner, but cannot resurrect a revoked binding.
            using var legacyProof = await StartAsync(LegacyProofConfig("legacy.shop.example.test"));
            using var legacyProofClient = legacyProof.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(legacyProofClient,
                "legacy.shop.example.test", HttpStatusCode.OK, categoryA));
            // Preserve compatibility when no persisted binding has existed.
            using var configOnly = await StartAsync(LegacyProofConfig("config-only.shop.example.test"));
            using var configOnlyClient = configOnly.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(configOnlyClient,
                "config-only.shop.example.test", HttpStatusCode.OK, categoryA));

            await using (var rebind = new AppDbContext(options))
            {
                var binding = await rebind.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                    x => x.Host == "legacy.shop.example.test" && x.StoreKey == "");
                binding.Activa = false;
                await rebind.SaveChangesAsync();
            }
            await GetAsync(legacyClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);
            await GetAsync(legacyProofClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);
            Assert.Equal("C14 category A updated", await GetAsync(configOnlyClient,
                "config-only.shop.example.test", HttpStatusCode.OK, categoryA));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
