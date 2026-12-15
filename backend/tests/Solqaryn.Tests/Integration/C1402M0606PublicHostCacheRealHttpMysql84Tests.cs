using System.Net;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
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
            int idA, idB = 0;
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
                setup.Set<Empresa>().Add(a);
                await setup.SaveChangesAsync();
                idA = a.Id;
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
                        services.AddScoped<IUnitOfWork, UnitOfWork>();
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

            const string proxyFixtureKey = "c14-synthetic-local-fixture-not-a-production-key";
            async Task<string> GetAsync(HttpClient client, string hostName, HttpStatusCode expected,
                int? expectedCategory = null, string path = "/tienda/categorias", bool signedRoot = false,
                string? signedStoreKey = null, int? expectedBindingEmpresa = null,
                string? proofAt = null, string? proofNonce = null)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, path);
                request.Headers.Host = hostName;
                request.Headers.TryAddWithoutValidation("X-Empresa-Id", idB.ToString());
                request.Headers.TryAddWithoutValidation("X-Forwarded-Host", "b.shop.example.test");
                request.Headers.TryAddWithoutValidation("If-None-Match", "*");
                if (signedRoot || signedStoreKey is not null)
                {
                    var key = signedStoreKey ?? "-";
                    var at = proofAt ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
                    var nonce = proofNonce ?? Guid.NewGuid().ToString("N");
                    var canonical = $"v2\n{at}\nGET\n{path}\n{hostName}\n{key}\n{nonce}";
                    var proof = Convert.ToHexString(HMACSHA256.HashData(
                        Encoding.UTF8.GetBytes(proxyFixtureKey), Encoding.UTF8.GetBytes(canonical))).ToLowerInvariant();
                    request.Headers.TryAddWithoutValidation(PublicStoreProxyProof.OriginHeader, hostName);
                    request.Headers.TryAddWithoutValidation(PublicStoreProxyProof.KeyHeader, key);
                    request.Headers.TryAddWithoutValidation(PublicStoreProxyProof.AtHeader, at);
                    request.Headers.TryAddWithoutValidation(PublicStoreProxyProof.NonceHeader, nonce);
                    request.Headers.TryAddWithoutValidation(PublicStoreProxyProof.ProofHeader, proof);
                }
                using var response = await client.SendAsync(request);
                Assert.Equal(expected, response.StatusCode);
                Assert.True(response.Headers.CacheControl?.NoStore == true);
                Assert.True(response.Headers.CacheControl?.Private == true);
                Assert.Null(response.Headers.ETag);
                var body = await response.Content.ReadAsStringAsync();
                if (expectedBindingEmpresa.HasValue)
                {
                    using var json = JsonDocument.Parse(body);
                    var binding = json.RootElement.GetProperty("data");
                    Assert.Equal(expectedBindingEmpresa.Value, binding.GetProperty("empresaId").GetInt32());
                    Assert.True(binding.GetProperty("verificada").GetBoolean());
                    return body;
                }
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

            // Exercise the original single-company mode before creating tenant B.
            // A persisted root must not be resurrected by the implicit fallback.
            using (var mono = await StartAsync(new ConfigurationBuilder().Build()))
            using (var monoClient = mono.GetTestClient())
            {
                const string monoHost = "legacy.shop.example.test";
                Assert.Equal("C14 category A", await GetAsync(monoClient, monoHost,
                    HttpStatusCode.OK, categoryA));
                await using (var revoke = new AppDbContext(options))
                {
                    var binding = await revoke.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                        x => x.Host == monoHost && x.StoreKey == "");
                    binding.Activa = false;
                    await revoke.SaveChangesAsync();
                }
                await GetAsync(monoClient, monoHost, HttpStatusCode.ServiceUnavailable);
                // Preserve the original fallback when no persisted root exists.
                using (var unboundRequest = new HttpRequestMessage(HttpMethod.Get, "/tienda/categorias"))
                {
                    unboundRequest.Headers.Host = "mono-unbound.shop.example.test";
                    using var unboundResponse = await monoClient.SendAsync(unboundRequest);
                    Assert.Equal(HttpStatusCode.OK, unboundResponse.StatusCode);
                    using var json = JsonDocument.Parse(await unboundResponse.Content.ReadAsStringAsync());
                    var category = Assert.Single(json.RootElement.GetProperty("data").EnumerateArray());
                    Assert.Equal(categoryA, category.GetProperty("id").GetInt32());
                }
                await using (var restore = new AppDbContext(options))
                {
                    var binding = await restore.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                        x => x.Host == monoHost && x.StoreKey == "");
                    binding.Activa = true;
                    await restore.SaveChangesAsync();
                }
                Assert.Equal("C14 category A", await GetAsync(monoClient, monoHost,
                    HttpStatusCode.OK, categoryA));
            }

            await using (var addSecond = new AppDbContext(options))
            {
                var b = new Empresa("C14 host cache B");
                addSecond.Set<Empresa>().Add(b);
                await addSecond.SaveChangesAsync();
                idB = b.Id;
            }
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

            IConfiguration LegacyProofConfig(string legacyHost, bool requireProof = true) => new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["PublicStore:EnableMultiEmpresaBinding"] = "true",
                    ["PublicStore:RequireVerifiedProxyProof"] = requireProof.ToString(),
                    ["PublicStore:ProxySigningKey"] = proxyFixtureKey,
                    ["PublicStore:HostBindings:0:Host"] = legacyHost,
                    ["PublicStore:HostBindings:0:EmpresaId"] = idA.ToString(),
                    ["PublicStore:HostBindings:1:Host"] = legacyHost,
                    ["PublicStore:HostBindings:1:StoreKey"] = "secondary",
                    ["PublicStore:HostBindings:1:EmpresaId"] = idA.ToString(),
                    ["PublicStore:HostBindings:2:Host"] = legacyHost,
                    ["PublicStore:HostBindings:2:StoreKey"] = "config-only",
                    ["PublicStore:HostBindings:2:EmpresaId"] = idA.ToString(),
                    ["PublicStore:EnableDatabaseBindings"] = "false",
                    ["PublicStore:LegacyUpstreamHost"] = legacyHost,
                    ["PublicStore:LegacyRootEmpresaId"] = idA.ToString()
                }).Build();
            await using (var secondary = new AppDbContext(options))
            {
                secondary.PublicStoreBindings.Add(new PublicStoreBinding
                {
                    Host = "legacy.shop.example.test", StoreKey = "secondary",
                    EmpresaId = idA, Activa = true
                });
                await secondary.SaveChangesAsync();
            }
            // During migration an explicit configured owner can coexist with
            // the persisted owner, but cannot resurrect a revoked binding.
            using var legacyProof = await StartAsync(LegacyProofConfig("legacy.shop.example.test"));
            using var legacyProofClient = legacyProof.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(legacyProofClient,
                "legacy.shop.example.test", HttpStatusCode.OK, categoryA));
            Assert.Equal("C14 category A updated", await GetAsync(legacyProofClient,
                "legacy.shop.example.test", HttpStatusCode.OK, categoryA, signedRoot: true));
            // Separate API hosts share the physical replay ledger, not a memory cache.
            // An identical, still-fresh signature must not be accepted twice.
            using (var replica = await StartAsync(LegacyProofConfig("legacy.shop.example.test")))
            using (var replicaClient = replica.GetTestClient())
            {
                const string replayHost = "legacy.shop.example.test";
                const string replayPath = "/tienda/categorias";
                var replayTimestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                var replayAt = replayTimestamp.ToString(CultureInfo.InvariantCulture);
                var replayNonce = Guid.NewGuid().ToString("N");
                Assert.Equal("C14 category A updated", await GetAsync(legacyProofClient, replayHost,
                    HttpStatusCode.OK, categoryA, signedRoot: true, proofAt: replayAt, proofNonce: replayNonce));
                await GetAsync(replicaClient, replayHost, HttpStatusCode.ServiceUnavailable,
                    signedRoot: true, proofAt: replayAt, proofNonce: replayNonce);
                await GetAsync(legacyProofClient, replayHost, HttpStatusCode.ServiceUnavailable,
                    signedRoot: true, proofAt: replayAt, proofNonce: replayNonce);
                Assert.InRange(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - replayTimestamp, 0L, 30L);
                // A fresh proof must still succeed on the second host.
                Assert.Equal("C14 category A updated", await GetAsync(replicaClient, replayHost,
                    HttpStatusCode.OK, categoryA, signedRoot: true));

                var replayCanonical = $"v2\n{replayAt}\nGET\n{replayPath}\n{replayHost}\n-\n{replayNonce}";
                var replayDigest = HMACSHA256.HashData(Encoding.UTF8.GetBytes(proxyFixtureKey),
                    Encoding.UTF8.GetBytes(replayCanonical));
                await using var ledgerDb = new AppDbContext(options);
                await ledgerDb.Database.OpenConnectionAsync();
                await using var ledgerCommand = ledgerDb.Database.GetDbConnection().CreateCommand();
                ledgerCommand.CommandText = "SELECT COUNT(*) FROM PublicStoreProofReplays WHERE ProofDigest = @digest";
                var digestParameter = ledgerCommand.CreateParameter();
                digestParameter.ParameterName = "@digest";
                digestParameter.DbType = System.Data.DbType.Binary;
                digestParameter.Value = replayDigest;
                ledgerCommand.Parameters.Add(digestParameter);
                Assert.Equal(1L, Convert.ToInt64(await ledgerCommand.ExecuteScalarAsync(), CultureInfo.InvariantCulture));
            }
            // The configured secondary allowlist must respect a persisted revocation
            // even when the database resolver opt-in is disabled.
            const string secondaryHost = "legacy.shop.example.test";
            const string bindingPath = "/tienda/binding";
            await GetAsync(legacyProofClient, secondaryHost, HttpStatusCode.OK,
                path: bindingPath, signedStoreKey: "secondary", expectedBindingEmpresa: idA);
            await GetAsync(legacyProofClient, secondaryHost, HttpStatusCode.OK,
                path: bindingPath, signedStoreKey: "config-only", expectedBindingEmpresa: idA);
            await using (var secondaryMismatch = new AppDbContext(options))
            {
                var binding = await secondaryMismatch.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                    x => x.Host == secondaryHost && x.StoreKey == "secondary");
                binding.EmpresaId = idB;
                await secondaryMismatch.SaveChangesAsync();
            }
            await GetAsync(legacyProofClient, secondaryHost, HttpStatusCode.ServiceUnavailable,
                path: bindingPath, signedStoreKey: "secondary");
            await using (var secondaryRevoke = new AppDbContext(options))
            {
                var binding = await secondaryRevoke.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                    x => x.Host == secondaryHost && x.StoreKey == "secondary");
                binding.EmpresaId = idA;
                binding.Activa = false;
                await secondaryRevoke.SaveChangesAsync();
            }
            await GetAsync(legacyProofClient, secondaryHost, HttpStatusCode.ServiceUnavailable,
                path: bindingPath, signedStoreKey: "secondary");
            await GetAsync(legacyProofClient, secondaryHost, HttpStatusCode.OK,
                path: bindingPath, signedStoreKey: "config-only", expectedBindingEmpresa: idA);
            using var configuredRoot = await StartAsync(LegacyProofConfig("legacy.shop.example.test", false));
            using var configuredRootClient = configuredRoot.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(configuredRootClient,
                "legacy.shop.example.test", HttpStatusCode.OK, categoryA));
            // Preserve compatibility when no persisted binding has existed.
            using var configOnly = await StartAsync(LegacyProofConfig("config-only.shop.example.test"));
            using var configOnlyClient = configOnly.GetTestClient();
            Assert.Equal("C14 category A updated", await GetAsync(configOnlyClient,
                "config-only.shop.example.test", HttpStatusCode.OK, categoryA));

            Assert.Equal("C14 category A updated", await GetAsync(configOnlyClient,
                "config-only.shop.example.test", HttpStatusCode.OK, categoryA, signedRoot: true));

            await using (var mismatch = new AppDbContext(options))
            {
                var binding = await mismatch.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                    x => x.Host == "legacy.shop.example.test" && x.StoreKey == "");
                binding.EmpresaId = idB;
                await mismatch.SaveChangesAsync();
            }
            // The configured owner A is still active; a persisted mismatch must
            // deny rather than grant A or switch to the other persisted tenant.
            await GetAsync(legacyProofClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable,
                signedRoot: true);
            await GetAsync(configuredRootClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);

            await using (var rebind = new AppDbContext(options))
            {
                var binding = await rebind.PublicStoreBindings.IgnoreQueryFilters().SingleAsync(
                    x => x.Host == "legacy.shop.example.test" && x.StoreKey == "");
                binding.EmpresaId = idA;
                binding.Activa = false;
                await rebind.SaveChangesAsync();
            }
            await GetAsync(legacyClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);
            await GetAsync(legacyProofClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);
            await GetAsync(legacyProofClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable, signedRoot: true);
            await GetAsync(configuredRootClient, "legacy.shop.example.test", HttpStatusCode.ServiceUnavailable);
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
