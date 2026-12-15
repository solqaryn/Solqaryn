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
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Security;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.AutomationV5;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Integration;

/// <summary>
/// C08-03.M03.03: actual DEV-only read source, signed HTTP bearer and Oracle EF
/// on an isolated MySQL 8.4 database. Never creates a production route or a
/// gym payment, membership, door or hardware authorization.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C0803M0303RealMysql84HttpIntegrationTests
{
    private const string BaseDatabase = "solqaryn_c1502_m0503";
    private const string Issuer = "c0803-m0303-test-only";
    private const string Audience = "c0803-m0303-client-only";
    private static readonly SymmetricSecurityKey Key = new(
        Encoding.UTF8.GetBytes("c0803-gym-real-mysql84-signed-jwt-test-only-2026"));
    private static readonly SymmetricSecurityKey ForgedKey = new(
        Encoding.UTF8.GetBytes("c0803-gym-real-mysql84-forged-jwt-test-only-2026"));

    private static string BaseConnection()
    {
        var raw = Environment.GetEnvironmentVariable("C1502_M0503_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var parsed = new MySqlConnectionStringBuilder(raw);
        if (parsed.Server != "127.0.0.1" || parsed.Port != 3306 ||
            parsed.Database != BaseDatabase || parsed.UserID != "root" ||
            parsed.SslMode != MySqlSslMode.Disabled)
            throw new InvalidOperationException("EPHEMERAL_MYSQL84_LOOPBACK_ONLY");
        return raw;
    }

    private static string Token(int actor, bool forged = false) =>
        Token(actor.ToString(System.Globalization.CultureInfo.InvariantCulture), forged);

    private static string Token(string actor, bool forged = false)
    {
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
            issuer: Issuer, audience: Audience,
            claims: [new Claim("id", actor)],
            notBefore: DateTime.UtcNow.AddMinutes(-1),
            expires: DateTime.UtcNow.AddMinutes(5),
            signingCredentials: new SigningCredentials(
                forged ? ForgedKey : Key, SecurityAlgorithms.HmacSha256)));
    }

    // TestServer-only recording logger; neither HTTP responses nor membership data are mocked.
    private sealed class SourceAuditCapture : ILogger<C0803IsolatedGymMembershipSource>
    {
        public sealed record Entry(int EventId, bool HasException, Dictionary<string, object?> Values);
        public System.Collections.Concurrent.ConcurrentQueue<Entry> Entries { get; } = new();
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel level, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter)
        {
            var values = state is IEnumerable<KeyValuePair<string, object?>> fields
                ? fields.ToDictionary(p => p.Key, p => p.Value)
                : new Dictionary<string, object?>();
            Entries.Enqueue(new Entry(eventId.Id, exception is not null, values));
        }
    }

    private static async Task<IHost> StartAsync(string connection, bool enableProbe = true,
        string? membershipConnection = null, SourceAuditCapture? sourceAudit = null)
    {
        var settings = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?>
            {
                ["GymAuthorization:EnableReadOnlyProbe"] = enableProbe ? "true" : "false"
            }).Build();
        return await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
            .ConfigureServices(services =>
            {
                services.AddSingleton<IConfiguration>(settings);
                services.AddRouting();
                services.AddHttpContextAccessor();
                services.AddDbContext<AppDbContext>(options => options.UseMySQL(
                    connection, mysql => mysql.MigrationsAssembly(
                        "Solqaryn.Infrastructure.Migrations")));
                services.AddScoped<ICurrentUserService, CurrentUserService>();
                services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                services.AddScoped<IC0803VerifiedGymActorSource,
                    C0803GymVerifiedActorSource>();
                // M03.05: compose only in the isolated TestServer; production DI is unchanged.
                if (membershipConnection is not null)
                {
                    services.AddScoped(_ => new C0803IsolatedGymMembershipStore(
                        () => new MySqlConnection(membershipConnection)));
                    services.AddScoped<IC0803VerifiedGymMembershipSource, C0803IsolatedGymMembershipSource>();
                    if (sourceAudit is not null)
                        services.AddSingleton<ILogger<C0803IsolatedGymMembershipSource>>(sourceAudit);
                }
                services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                    .AddJwtBearer(options =>
                    {
                        options.MapInboundClaims = false;
                        options.TokenValidationParameters = new TokenValidationParameters
                        {
                            ValidateIssuer = true, ValidIssuer = Issuer,
                            ValidateAudience = true, ValidAudience = Audience,
                            ValidateIssuerSigningKey = true, IssuerSigningKey = Key,
                            ValidateLifetime = true, ClockSkew = TimeSpan.Zero,
                            RequireSignedTokens = true, RequireExpirationTime = true
                        };
                    });
                services.AddAuthorization();
            }).Configure(app =>
            {
                app.UseRouting();
                app.UseAuthentication();
                app.UseAuthorization();
                app.UseEndpoints(endpoints =>
                {
                    if (enableProbe)
                    {
                        C0803GymReadOnlyProbeEndpoint.Map(endpoints);
                        // TestServer-only observation of the real actor source.
                        endpoints.MapGet("/__test/gym-grant/{tenantId:int}/{branchId:int}",
                            async (IC0803VerifiedGymActorSource source, CancellationToken ct) =>
                            {
                                var context = await source.ReadCurrentAsync(ct);
                                if (context?.Actor is not { } actor || !actor.SaaSMembershipActive)
                                    return (IResult)Results.StatusCode(403);
                                return Results.Text(actor.GymPermissionGrantedByServer
                                    ? "EXPLICIT_GYM_PREFLIGHT" : "NO_GYM_PREFLIGHT");
                            }).RequireAuthorization();
                        if (membershipConnection is not null)
                        {
                            endpoints.MapGet("/__test/gym-source/{tenantId:int}/{branchId:int}/{memberId:int}",
                                async (int tenantId, int memberId, IC0803VerifiedGymMembershipSource source,
                                    CancellationToken ct) =>
                                {
                                    var result = await source.ReadCurrentAsync(tenantId, memberId, ct);
                                    if (result?.Snapshot is not { } snapshot ||
                                        !result.FromTrustedTenantScopedStore || !result.CurrentVersionRead ||
                                        result.CurrentErpReconciliationVerified || snapshot.ErpPaymentReconciled)
                                        return (IResult)Results.StatusCode(403);
                                    // Only synthetic plan identifiers from the disposable fixture.
                                    return Results.Text($"ISOLATED_READ_NO_ERP:{snapshot.PlanId}");
                                }).RequireAuthorization();
                        }
                    }
                });
            })).StartAsync();
    }

    private static async Task<HttpResponseMessage> ReadAsync(
        HttpClient client, int tenant, int branch, string? jwt, bool checkGymGrant = false)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get,
            checkGymGrant ? $"/__test/gym-grant/{tenant}/{branch}" :
            $"/__dev/gym-auth-readonly/{tenant}/{branch}");
        if (jwt is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue(
                "Bearer", jwt);
        request.Headers.Add("X-Empresa-Id", "999999");
        request.Headers.Add("X-Rol-Id", "999999");
        return await client.SendAsync(request);
    }

    private static async Task<HttpResponseMessage> ReadSourceAsync(HttpClient client,
        int tenant, int branch, int member, string? jwt)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get,
            $"/__test/gym-source/{tenant}/{branch}/{member}");
        if (jwt is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
        request.Headers.Add("X-Empresa-Id", "999999");
        return await client.SendAsync(request);
    }

    [Fact]
    public async Task DevProbeIsNotMappedWithoutExplicitOptIn()
    {
        using var host = await StartAsync(BaseConnection(), enableProbe: false);
        using var client = host.GetTestClient();
        using var response = await ReadAsync(client, 1, 1, Token(1));
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task SignedJwtRealMembershipMysqlTenantABGrantRevocationAndRollback()
    {
        var original = BaseConnection();
        var schema = "c0803_m0303_" + Guid.NewGuid().ToString("N");
        var scoped = original.Replace("Database=" + BaseDatabase + ";",
            "Database=" + schema + ";", StringComparison.Ordinal);
        if (scoped == original)
            throw new InvalidOperationException("ISOLATED_SCHEMA_REQUIRED");

        // Keep the store's existing strict loopback/schema guard; no runtime bypass.
        var membershipSchema = "c0803_m0304_" + Guid.NewGuid().ToString("N");
        var membershipConnection = new MySqlConnectionStringBuilder(original)
            { Database = membershipSchema, Pooling = false }.ConnectionString;
        var membershipSchemaCreated = false;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(scoped, mysql => mysql.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var cmd = db.Database.GetDbConnection().CreateCommand())
            {
                cmd.CommandText = "SELECT VERSION()";
                Assert.StartsWith("8.4.",
                    Convert.ToString(await cmd.ExecuteScalarAsync()));
            }
            await db.Database.CloseConnectionAsync();

            var tenantA = new Empresa("C0803 gym isolated A");
            var tenantB = new Empresa("C0803 gym isolated B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();

            var roleA = new Rol
            {
                Nombre = "C0803 gym reader", NombreNormalizado = "C0803_GYM",
                Ambito = AmbitoAutorizacion.Empresa,
                EmpresaId = tenantA.Id, Activo = true
            };
            db.Roles.Add(roleA);
            await db.SaveChangesAsync();
            var actor = new Usuario
            {
                NombreUsuario = "gym_" + Guid.NewGuid().ToString("N")[..12],
                NombreCompleto = "Gym test actor",
                PasswordHash = "never-used-test-only",
                RolId = roleA.Id, Activo = true
            };
            db.Usuarios.Add(actor);
            await db.SaveChangesAsync();
            var membership = new UsuarioEmpresa(actor.Id, tenantA.Id, roleA.Id);
            db.UsuarioEmpresas.Add(membership);
            var branchA = new Sucursal
            {
                EmpresaId = tenantA.Id, Codigo = "GYM-A",
                Nombre = "Gym A", Activa = true
            };
            var branchB = new Sucursal
            {
                EmpresaId = tenantB.Id, Codigo = "GYM-B",
                Nombre = "Gym B", Activa = true
            };
            db.Set<Sucursal>().AddRange(branchA, branchB);
            var permission = await db.Permisos.IgnoreQueryFilters()
                .FirstOrDefaultAsync(p => p.Modulo == ModuloSistema.Sucursales &&
                    p.Accion == AccionPermiso.Ver &&
                    p.Ambito == AmbitoAutorizacion.Empresa &&
                    p.Activo && !p.Eliminado);
            if (permission is null)
            {
                permission = new Permiso
                {
                    Codigo = "C0803.SUCURSALES.VER",
                    Nombre = "C0803 isolated branch read",
                    Modulo = ModuloSistema.Sucursales,
                    Accion = AccionPermiso.Ver,
                    Ambito = AmbitoAutorizacion.Empresa,
                    Activo = true
                };
                db.Permisos.Add(permission);
            }
            await db.SaveChangesAsync();
            var grant = new RolPermiso { RolId = roleA.Id, PermisoId = permission.Id };
            db.RolPermisos.Add(grant);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            await using (var admin = new MySqlConnection(original))
            {
                await admin.OpenAsync();
                await using var create = admin.CreateCommand();
                create.CommandText = "CREATE DATABASE " + membershipSchema;
                await create.ExecuteNonQueryAsync();
                membershipSchemaCreated = true;
            }
            await using (var sql = new MySqlConnection(membershipConnection))
            {
                await sql.OpenAsync();
                await using var create = sql.CreateCommand();
                create.CommandText = C0803IsolatedGymMembershipStore.SchemaSql;
                await create.ExecuteNonQueryAsync();
                await using var insert = sql.CreateCommand();
                insert.CommandText = """
                    INSERT INTO V44C0803GymMembership VALUES
                    (@a,1,3,@ba,3,1,'2026-01-01','2027-01-01',1,0,0),
                    (@b,1,4,@bb,3,1,'2026-01-01','2027-01-01',1,0,0)
                    """;
                insert.Parameters.AddWithValue("@a", tenantA.Id);
                insert.Parameters.AddWithValue("@b", tenantB.Id);
                insert.Parameters.AddWithValue("@ba", branchA.Id);
                insert.Parameters.AddWithValue("@bb", branchB.Id);
                await insert.ExecuteNonQueryAsync();
            }
            var sourceAudit = new SourceAuditCapture();
            using var host = await StartAsync(scoped, membershipConnection: membershipConnection,
                sourceAudit: sourceAudit);
            using var client = host.GetTestClient();
            var jwt = Token(actor.Id);
            using (var anonymous = await ReadAsync(
                client, tenantA.Id, branchA.Id, null))
                Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
            using (var forged = await ReadAsync(
                client, tenantA.Id, branchA.Id, Token(actor.Id, forged: true)))
                Assert.Equal(HttpStatusCode.Unauthorized, forged.StatusCode);
            using (var wrongActor = await ReadAsync(
                client, tenantA.Id, branchA.Id, Token(actor.Id + 1)))
                Assert.Equal(HttpStatusCode.Forbidden, wrongActor.StatusCode);
            // Even a genuinely signed, noncanonical identity must fail closed.
            using (var aliasActor = await ReadAsync(client, tenantA.Id, branchA.Id,
                Token("0" + actor.Id.ToString(System.Globalization.CultureInfo.InvariantCulture))))
                Assert.Equal(HttpStatusCode.Forbidden, aliasActor.StatusCode);
            using (var foreignTenant = await ReadAsync(
                client, tenantB.Id, branchB.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, foreignTenant.StatusCode);
            using (var foreignBranch = await ReadAsync(
                client, tenantA.Id, branchB.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, foreignBranch.StatusCode);
            // Technical SaaS entitlement is separate from the enterprise role,
            // and the tenant must have exactly one currently valid subscription.
            using (var noSaas = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, noSaas.StatusCode);
            var plan = new Plan("C0803-" + Guid.NewGuid().ToString("N")[..12],
                "Isolated SaaS entitlement");
            db.Set<Plan>().Add(plan);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            db.Set<Suscripcion>().AddRange(
                new Suscripcion(tenantB.Id, plan.Id, now.AddDays(-1), now.AddDays(1)),
                new Suscripcion(tenantA.Id, plan.Id, now.AddDays(-3), now.AddDays(-2)),
                new Suscripcion(tenantA.Id, plan.Id, now.AddDays(2), now.AddDays(3)));
            await db.SaveChangesAsync();
            using (var noCurrentA = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, noCurrentA.StatusCode);

            var currentSaas = new Suscripcion(tenantA.Id, plan.Id,
                now.AddDays(-1), now.AddDays(1));
            db.Set<Suscripcion>().Add(currentSaas);
            await db.SaveChangesAsync();
            using (var positive = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
            {
                Assert.Equal(HttpStatusCode.OK, positive.StatusCode);
                Assert.Equal("READONLY_NO_GYM_GRANT",
                    await positive.Content.ReadAsStringAsync());
            }

            currentSaas.Suspender();
            await db.SaveChangesAsync();
            using (var suspended = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, suspended.StatusCode);
            currentSaas.Reactivar();
            await db.SaveChangesAsync();
            plan.Desactivar();
            await db.SaveChangesAsync();
            using (var inactivePlan = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, inactivePlan.StatusCode);
            plan.Activar();
            await db.SaveChangesAsync();
            var overlapping = new Suscripcion(tenantA.Id, plan.Id,
                now.AddHours(-1), now.AddHours(1));
            db.Set<Suscripcion>().Add(overlapping);
            await db.SaveChangesAsync();
            using (var ambiguous = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, ambiguous.StatusCode);
            overlapping.Cancelar(DateTime.UtcNow);
            await db.SaveChangesAsync();
            using (var restored = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
            {
                Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
                Assert.Equal("READONLY_NO_GYM_GRANT",
                    await restored.Content.ReadAsStringAsync());
            }

            // No automatic grant: exercise the actual persisted seed and role relation.
            await new SeedPermisoService(db).SeedDefaultsAsync();
            var gymPermission = await db.Permisos.IgnoreQueryFilters().SingleAsync(p =>
                p.Modulo == ModuloSistema.Gimnasio &&
                p.Accion == AccionPermiso.EvaluateGymMembershipAccess);
            Assert.False(await db.RolPermisos.IgnoreQueryFilters().AnyAsync(g =>
                g.PermisoId == gymPermission.Id));
            async Task AssertGymGrantAsync(string expected)
            {
                using var response = await ReadAsync(client, tenantA.Id, branchA.Id, jwt, true);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                Assert.Equal(expected, await response.Content.ReadAsStringAsync());
            }
            await AssertGymGrantAsync("NO_GYM_PREFLIGHT");
            using (var noGrant = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, noGrant.StatusCode);
            var firstAudit = Assert.Single(sourceAudit.Entries);
            Assert.Equal("Denied", firstAudit.Values["Outcome"]);
            Assert.Equal("ACTOR_NOT_VERIFIED", firstAudit.Values["ReasonCode"]);
            using (var noJwt = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, null))
                Assert.Equal(HttpStatusCode.Unauthorized, noJwt.StatusCode);
            Assert.Single(sourceAudit.Entries); // authentication rejects before the source

            var gymGrant = new RolPermiso { RolId = roleA.Id, PermisoId = gymPermission.Id };
            db.RolPermisos.Add(gymGrant);
            await db.SaveChangesAsync();
            await AssertGymGrantAsync("EXPLICIT_GYM_PREFLIGHT");
            // M03.05 real signed JWT + relational grant + isolated store through DI.
            var roleB = new Rol { Nombre = "C0803 gym reader B", NombreNormalizado = "C0803_GYM_B",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = tenantB.Id, Activo = true };
            db.Roles.Add(roleB);
            await db.SaveChangesAsync();
            var actorB = new Usuario { NombreUsuario = "gym_b_" + Guid.NewGuid().ToString("N")[..12],
                NombreCompleto = "Gym test actor B", PasswordHash = "never-used-test-only",
                RolId = roleB.Id, Activo = true };
            db.Usuarios.Add(actorB);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.Add(new UsuarioEmpresa(actorB.Id, tenantB.Id, roleB.Id));
            db.RolPermisos.AddRange(new RolPermiso { RolId = roleB.Id, PermisoId = permission.Id },
                new RolPermiso { RolId = roleB.Id, PermisoId = gymPermission.Id });
            await db.SaveChangesAsync();
            var jwtB = Token(actorB.Id);
            using (var ownA = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, jwt))
            {
                Assert.Equal(HttpStatusCode.OK, ownA.StatusCode);
                Assert.Equal("ISOLATED_READ_NO_ERP:3", await ownA.Content.ReadAsStringAsync());
            }
            using (var ownB = await ReadSourceAsync(client, tenantB.Id, branchB.Id, 1, jwtB))
            {
                Assert.Equal(HttpStatusCode.OK, ownB.StatusCode);
                Assert.Equal("ISOLATED_READ_NO_ERP:4", await ownB.Content.ReadAsStringAsync());
            }
            var positiveAudits = sourceAudit.Entries.ToArray();
            Assert.Equal(3, positiveAudits.Length); // initial denial plus separate A/B reads
            Assert.All(positiveAudits.Skip(1), entry =>
            {
                Assert.Equal("ReadOnly", entry.Values["Outcome"]);
                Assert.Equal("ERP_PROOF_NOT_AVAILABLE", entry.Values["ReasonCode"]);
            });
            using (var crossA = await ReadSourceAsync(client, tenantB.Id, branchB.Id, 1, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, crossA.StatusCode);
            using (var crossB = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, jwtB))
                Assert.Equal(HttpStatusCode.Forbidden, crossB.StatusCode);
            using (var wrongBranchSource = await ReadSourceAsync(client, tenantA.Id, branchB.Id, 1, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, wrongBranchSource.StatusCode);
            using (var missing = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 999, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, missing.StatusCode);
            var beforeForgedAudit = sourceAudit.Entries.Count;
            Assert.Equal(7, beforeForgedAudit); // A/B crossed, wrong branch and missing resource
            Assert.All(sourceAudit.Entries.ToArray().Skip(3), entry =>
                Assert.Equal("Denied", entry.Values["Outcome"]));
            using (var forgedSource = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, Token(actor.Id, forged: true)))
                Assert.Equal(HttpStatusCode.Unauthorized, forgedSource.StatusCode);
            Assert.Equal(beforeForgedAudit, sourceAudit.Entries.Count);
            using (var wrongTenant = await ReadAsync(client, tenantB.Id, branchB.Id, jwt, true))
                Assert.Equal(HttpStatusCode.Forbidden, wrongTenant.StatusCode);
            using (var wrongBranch = await ReadAsync(client, tenantA.Id, branchB.Id, jwt, true))
                Assert.Equal(HttpStatusCode.Forbidden, wrongBranch.StatusCode);
            using (var forgedGym = await ReadAsync(client, tenantA.Id, branchA.Id, Token(actor.Id, forged: true), true))
                Assert.Equal(HttpStatusCode.Unauthorized, forgedGym.StatusCode);
            using (var probeWithGymGrant = await ReadAsync(client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, probeWithGymGrant.StatusCode);
            gymPermission.Activo = false;
            await db.SaveChangesAsync();
            await AssertGymGrantAsync("NO_GYM_PREFLIGHT");
            using (var disabled = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, disabled.StatusCode);
            gymPermission.Activo = true;
            db.RolPermisos.Remove(gymGrant);
            await db.SaveChangesAsync();
            await AssertGymGrantAsync("NO_GYM_PREFLIGHT");
            using (var revokedSource = await ReadSourceAsync(client, tenantA.Id, branchA.Id, 1, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, revokedSource.StatusCode);
            using (var unaffectedB = await ReadSourceAsync(client, tenantB.Id, branchB.Id, 1, jwtB))
                Assert.Equal(HttpStatusCode.OK, unaffectedB.StatusCode);
            var events = sourceAudit.Entries.ToArray();
            Assert.Equal(10, events.Length);
            Assert.Equal(3, events.Count(e => Equals(e.Values["Outcome"], "ReadOnly")));
            Assert.Equal(7, events.Count(e => Equals(e.Values["Outcome"], "Denied")));
            Assert.Equal("ReadOnly", events[^1].Values["Outcome"]);
            Assert.Equal("ERP_PROOF_NOT_AVAILABLE", events[^1].Values["ReasonCode"]);
            Assert.All(events, entry =>
            {
                Assert.Equal(80307, entry.EventId);
                Assert.False(entry.HasException);
                Assert.Equal(new[] { "AuditAttempt", "Outcome", "ReasonCode", "{OriginalFormat}" },
                    entry.Values.Keys.OrderBy(k => k, StringComparer.Ordinal).ToArray());
                Assert.NotEqual(Guid.Empty, Assert.IsType<Guid>(entry.Values["AuditAttempt"]));
                Assert.Contains(Assert.IsType<string>(entry.Values["ReasonCode"]), new[]
                {
                    "INVALID_SCOPE", "ACTOR_NOT_VERIFIED", "SNAPSHOT_UNAVAILABLE_OR_REJECTED",
                    "AUTHORITY_CHANGED", "ERP_PROOF_NOT_AVAILABLE", "SOURCE_UNAVAILABLE"
                });
                Assert.Equal("Gym isolated membership read {AuditAttempt} {Outcome} {ReasonCode}",
                    entry.Values["{OriginalFormat}"]);
            });
            Assert.Equal(events.Length, events.Select(e => e.Values["AuditAttempt"]).Distinct().Count());
            await using (var sql = new MySqlConnection(scoped))
            {
                await sql.OpenAsync();
                await using var tx = await sql.BeginTransactionAsync();
                await using var insert = sql.CreateCommand();
                insert.Transaction = tx;
                insert.CommandText =
                    "INSERT INTO RolPermisos (RolId, PermisoId) VALUES (@role,@perm)";
                insert.Parameters.AddWithValue("@role", roleA.Id);
                insert.Parameters.AddWithValue("@perm", gymPermission.Id);
                await insert.ExecuteNonQueryAsync();
                await tx.RollbackAsync();
            }
            await AssertGymGrantAsync("NO_GYM_PREFLIGHT");

            // A signed token must not preserve a role disabled in current MySQL.
            var liveRole = await db.Roles.SingleAsync(r => r.Id == roleA.Id);
            liveRole.Activo = false;
            await db.SaveChangesAsync();
            using (var disabledRole = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, disabledRole.StatusCode);
            liveRole.Activo = true;
            await db.SaveChangesAsync();

            var committedGrant = await db.RolPermisos
                .SingleAsync(g => g.RolId == roleA.Id &&
                    g.PermisoId == permission.Id);
            db.RolPermisos.Remove(committedGrant);
            await db.SaveChangesAsync();
            using (var revoked = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, revoked.StatusCode);

            // A rolled-back MySQL grant must not become visible to EF readers.
            await using (var sql = new MySqlConnection(scoped))
            {
                await sql.OpenAsync();
                await using var tx = await sql.BeginTransactionAsync();
                await using var insert = sql.CreateCommand();
                insert.Transaction = tx;
                insert.CommandText =
                    "INSERT INTO RolPermisos (RolId, PermisoId) VALUES (@role,@perm)";
                insert.Parameters.AddWithValue("@role", roleA.Id);
                insert.Parameters.AddWithValue("@perm", permission.Id);
                await insert.ExecuteNonQueryAsync();
                await tx.RollbackAsync();
            }
            using (var afterRollback = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, afterRollback.StatusCode);

            db.RolPermisos.Add(new RolPermiso
            {
                RolId = roleA.Id, PermisoId = permission.Id
            });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var actualMembership = await db.UsuarioEmpresas
                .SingleAsync(x => x.UsuarioId == actor.Id &&
                    x.EmpresaId == tenantA.Id);
            actualMembership.Desactivar();
            await db.SaveChangesAsync();
            using (var disabledMembership = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden,
                    disabledMembership.StatusCode);

            actualMembership.Activar();
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var assignedBranch = await db.Set<Sucursal>()
                .SingleAsync(x => x.Id == branchA.Id);
            assignedBranch.EmpresaId = tenantB.Id;
            await db.SaveChangesAsync();
            using (var movedBranch = await ReadAsync(
                client, tenantA.Id, branchA.Id, jwt))
                Assert.Equal(HttpStatusCode.Forbidden, movedBranch.StatusCode);
        }
        finally
        {
            // Both schemas are generated locally from random GUIDs and disposable.
            if (membershipSchemaCreated)
            {
                await using var admin = new MySqlConnection(original);
                await admin.OpenAsync();
                await using var drop = admin.CreateCommand();
                drop.CommandText = "DROP DATABASE " + membershipSchema;
                await drop.ExecuteNonQueryAsync();
            }
            // Only this random, ephemeral CI database is ever dropped.
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
