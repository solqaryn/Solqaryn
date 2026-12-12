using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Security;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.AutomationV5;
using Rules = Solqaryn.Domain.AutomationV5.C0402ContractDomainRules;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Integration;

/// <summary>Ruta solo dentro del assembly de pruebas, no API de produccion.</summary>
[ApiController]
[Authorize]
[Route("c0402-m0306-test/{empresaId:int}")]
public sealed class C0402M0306TestOnlyController(
    C0402ContractReadOnlyPreflightQueue queue) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(int empresaId, CancellationToken ct)
    {
        var intent = new C0402ContractApplicationService.ClientIntent(
            7001, empresaId, 2, Rules.ContractOperation.Suspend,
            new DateTime(2026, 1, 2, 0, 0, 0, DateTimeKind.Utc),
            "private-contract-cause-must-not-persist");
        if (!queue.TryEnqueue(intent)) return BadRequest();
        var decision = (await queue.DrainAsync(1, ct)).Single();
        var result = new {
            decision.Code, decision.IsDomainCandidateOnly,
            permitsContractMutation = decision.AuthorizesContractMutation,
            permitsPaymentOrRefund = decision.AuthorizesPaymentOrRefund
        };
        return decision.IsDomainCandidateOnly
            ? Ok(result)
            : StatusCode(StatusCodes.Status403Forbidden, result);
    }
}

[Trait("Category", "Integration")]
public sealed class C0402M0306SignedJwtAuditMysql84HttpIntegrationTests
{
    private const string Issuer = "c0402-m0306-ci-issuer";
    private const string Audience = "c0402-m0306-ci-audience";
    private static readonly SymmetricSecurityKey Key = new(
        Encoding.UTF8.GetBytes("c0402-m0306-ephemeral-jwt-integration-key-only-2026"));

    private sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUserService
    {
        public bool EstaAutenticado => accessor.HttpContext?.User.Identity?.IsAuthenticated == true;
        public int? UsuarioId => int.TryParse(
            accessor.HttpContext?.User.FindFirst("id")?.Value, out var id) ? id : null;
        public string? NombreUsuario => null;
        public string? NombreCompleto => null;
        public int? RolId => 999999;
        public bool EsAdministrador => true;
    }

    // Only the contract snapshot is synthetic; JWT signature, HTTP, actor
    // membership, RBAC revocation and audit COMMIT all use real test services.
    // This does not certify a live contract repository or production DI.
    private sealed class TestOnlyOwnedContract(int tenantId)
        : IC0402VerifiedContractSnapshotSource
    {
        public ValueTask<C0402ContractApplicationService.VerifiedContractContext?> ReadOwnedAsync(
            int authenticatedTenantId, long contractIdHint, CancellationToken ct)
        {
            ct.ThrowIfCancellationRequested();
            if (authenticatedTenantId != tenantId || contractIdHint != 7001)
                return ValueTask.FromResult<
                    C0402ContractApplicationService.VerifiedContractContext?>(null);
            return ValueTask.FromResult<
                C0402ContractApplicationService.VerifiedContractContext?>(
                new(new Rules.ContractSnapshot(tenantId, 7001,
                        Rules.ContractState.Active, 2,
                        new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc), null),
                    new Rules.CommercialEvidence(true, true, true, true, true, true, true),
                    true, true, true, true));
        }
    }

    // The middleware actor is read twice. The test can revoke a relational
    // RBAC grant AFTER the first read but BEFORE returning the contract snapshot.
    // This is still an isolated test source; no production contract DI is added.
    private sealed class RevokingContractSource(
        IC0402VerifiedContractSnapshotSource inner,
        Func<CancellationToken, Task> onRead) : IC0402VerifiedContractSnapshotSource
    {
        public async ValueTask<C0402ContractApplicationService.VerifiedContractContext?>
            ReadOwnedAsync(int tenant, long id, CancellationToken ct)
        {
            var snapshot = await inner.ReadOwnedAsync(tenant, id, ct);
            await onRead(ct);
            ct.ThrowIfCancellationRequested();
            return snapshot;
        }
    }

    [Fact]
    public async Task SignedJwtMysqlTenantABAndRoleRevocationFailClosed()
    {
        var raw = Environment.GetEnvironmentVariable("C0402_M0306_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") ||
            origin.Port != 3306 || origin.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");

        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c0402_m0306_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated, m => m.MigrationsAssembly(
                "Solqaryn.Infrastructure.Migrations")).Options;

        var snapshotSchema = "c0402_m0304_" + Guid.NewGuid().ToString("N");
        var snapshotConnection = new MySqlConnectionStringBuilder(raw)
        {
            Database = snapshotSchema
        }.ConnectionString;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var sql = db.Database.GetDbConnection().CreateCommand())
            {
                sql.CommandText = "SELECT VERSION()";
                var version = Convert.ToString(await sql.ExecuteScalarAsync());
                Assert.True(version?.StartsWith("8.4.", StringComparison.Ordinal) == true);
            }
            await db.Database.CloseConnectionAsync();

            var a = new Empresa("C0402M0306 Tenant A");
            var b = new Empresa("C0402M0306 Tenant B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var roleA = new Rol
            {
                Nombre = "C0402M0306 role A", NombreNormalizado = "C0402_A",
                EmpresaId = a.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            var roleB = new Rol
            {
                Nombre = "C0402M0306 role B", NombreNormalizado = "C0402_B",
                EmpresaId = b.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            db.Roles.AddRange(roleA, roleB);
            await db.SaveChangesAsync();
            var user = new Usuario
            {
                NombreUsuario = "c0402_" + Guid.NewGuid().ToString("N")[..12],
                NombreCompleto = "C0402 isolated actor",
                PasswordHash = "not-a-real-password",
                RolId = roleA.Id, Activo = true
            };
            db.Usuarios.Add(user);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.Add(new UsuarioEmpresa(user.Id, a.Id, roleA.Id));
            await db.SaveChangesAsync();
            async Task<Permiso> RequirePreflightGrantAsync(
                ModuloSistema module, string code)
            {
                var permission = await db.Permisos.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(p =>
                        p.Modulo == module &&
                        p.Accion == AccionPermiso.Ver &&
                        p.Ambito == AmbitoAutorizacion.Empresa);
                if (permission is null)
                {
                    permission = new Permiso
                    {
                        Codigo = code,
                        Nombre = code,
                        Modulo = module,
                        Accion = AccionPermiso.Ver,
                        Ambito = AmbitoAutorizacion.Empresa,
                        Activo = true
                    };
                    db.Permisos.Add(permission);
                    await db.SaveChangesAsync();
                }
                Assert.True(permission.Activo && !permission.Eliminado);
                db.RolPermisos.Add(new RolPermiso
                {
                    RolId = roleA.Id, PermisoId = permission.Id
                });
                await db.SaveChangesAsync();
                return permission;
            }
            await RequirePreflightGrantAsync(
                ModuloSistema.Facturacion, "C0402M0306.FACTURACION.VER");
            var configPermission = await RequirePreflightGrantAsync(
                ModuloSistema.Configuracion, "C0402M0306.CONFIGURACION.VER");
            db.ChangeTracker.Clear();
            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE V23C0402ContractAuditIsolated (
                    EventId CHAR(32) NOT NULL PRIMARY KEY,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=InnoDB
                """);

            // Integrate the already isolated physical snapshot adapter with the
            // signed JWT -> queue -> audited preflight -> durable sink chain.
            // The physical row does not confer institutional policy approval.
            await using (var admin = new MySqlConnection(raw))
            {
                await admin.OpenAsync();
                await using var create = admin.CreateCommand();
                create.CommandText = "CREATE DATABASE `" + snapshotSchema + "`";
                await create.ExecuteNonQueryAsync();
            }
            await using (var physical = new MySqlConnection(snapshotConnection))
            {
                await physical.OpenAsync();
                await using var create = physical.CreateCommand();
                create.CommandText = """
                    CREATE TABLE V22C0402ContractSnapshotIsolated (
                        TenantId INT NOT NULL, ContractId BIGINT NOT NULL,
                        StateId INT NOT NULL, Version BIGINT NOT NULL,
                        StartUtc DATETIME(6) NOT NULL, EndUtc DATETIME(6) NULL,
                        PRIMARY KEY (TenantId, ContractId)
                    ) ENGINE=InnoDB
                    """;
                await create.ExecuteNonQueryAsync();
                await using var seed = physical.CreateCommand();
                seed.CommandText = """
                    INSERT INTO V22C0402ContractSnapshotIsolated
                    (TenantId, ContractId, StateId, Version, StartUtc, EndUtc)
                    VALUES (@a,7001,3,2,'2026-01-01',NULL),
                           (@b,7001,5,7,'2026-01-01',NULL)
                    """;
                seed.Parameters.AddWithValue("@a", a.Id);
                seed.Parameters.AddWithValue("@b", b.Id);
                Assert.Equal(2, await seed.ExecuteNonQueryAsync());
            }
            var physicalSource = new C0402IsolatedMySqlContractSnapshotAdapter(
                () => new MySqlConnection(snapshotConnection));
            var snapshotA = await physicalSource.ReadOwnedAsync(a.Id, 7001, CancellationToken.None);
            var snapshotB = await physicalSource.ReadOwnedAsync(b.Id, 7001, CancellationToken.None);
            Assert.NotNull(snapshotA);
            Assert.NotNull(snapshotB);
            Assert.Equal(a.Id, snapshotA.Contract.EmpresaId);
            Assert.Equal(b.Id, snapshotB.Contract.EmpresaId);
            Assert.Equal(2L, snapshotA.Contract.Version);
            Assert.Equal(7L, snapshotB.Contract.Version);
            Assert.Equal(Rules.ContractState.Active, snapshotA.Contract.State);
            Assert.Equal(Rules.ContractState.Cancelled, snapshotB.Contract.State);
            Assert.False(snapshotA.PolicyProvenanceVerified);
            Assert.False(snapshotB.PolicyProvenanceVerified);
            var usePhysicalSnapshot = false;
            var revokeDuringContractAwait = false;
            var timeoutDuringContractAwait = false;
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ContractAuthorization:EnableReadOnlyActorProbe"] = "true"
                }).Build();
            using var host = await new HostBuilder()
                .ConfigureWebHost(web => web.UseTestServer()
                    .ConfigureServices(services =>
                    {
                        services.AddSingleton<IConfiguration>(config);
                        services.AddDbContext<AppDbContext>(o =>
                            o.UseMySQL(isolated, m => m.MigrationsAssembly(
                                "Solqaryn.Infrastructure.Migrations")));
                        services.AddHttpContextAccessor();
                        services.AddScoped<ICurrentUserService, HttpCurrentUser>();
                        services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                        services.AddScoped<IC0402VerifiedContractActorSource,
                            C0402ContractVerifiedActorSource>();
                        services.AddScoped<IC0402VerifiedContractSnapshotSource>(
                            _ => new RevokingContractSource(
                                usePhysicalSnapshot
                                    ? physicalSource
                                    : new TestOnlyOwnedContract(a.Id),
                                async ct =>
                                {
                                    if (timeoutDuringContractAwait)
                                    {
                                        timeoutDuringContractAwait = false;
                                        Assert.False(ct.IsCancellationRequested);
                                        throw new TaskCanceledException("private-contract-provider-timeout");
                                    }
                                    if (!revokeDuringContractAwait) return;
                                    revokeDuringContractAwait = false;
                                    await using var updater = new AppDbContext(options);
                                    var revokedGrant = await updater.RolPermisos
                                        .IgnoreQueryFilters()
                                        .SingleAsync(p => p.RolId == roleA.Id &&
                                            p.PermisoId == configPermission.Id, ct);
                                    updater.RolPermisos.Remove(revokedGrant);
                                    await updater.SaveChangesAsync(ct);
                                }));
                        services.AddScoped<C0402ContractApplicationService>();
                        services.AddScoped<C0402ContractAuditedPreflight>();
                        services.AddScoped<C0402ContractReadOnlyPreflightQueue>();
                        services.AddScoped<IC0402ContractAuditSink>(_ =>
                            new C0402IsolatedMySqlContractAuditSink(
                                () => new MySqlConnection(isolated)));
                        services.AddLogging(l => l.SetMinimumLevel(LogLevel.Information).AddConsole());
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
                            typeof(C0402M0306TestOnlyController).Assembly);
                    })
                    .Configure(app =>
                    {
                        app.UseRouting();
                        app.UseAuthentication();
                        app.UseAuthorization();
                        app.UseEndpoints(routes => routes.MapControllers());
                    }))
                .StartAsync();
            using var client = host.GetTestClient();

            using (var anonymous = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
                Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);

            var signed = Sign(user.Id);
            var parts = signed.Split('.');
            parts[2] = (parts[2][0] == 'A' ? "B" : "A") + parts[2][1..];
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Bearer", string.Join(".", parts));
            using (var forged = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
                Assert.Equal(HttpStatusCode.Unauthorized, forged.StatusCode);

            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Bearer", signed);
            client.DefaultRequestHeaders.TryAddWithoutValidation(
                "X-Empresa-Id", b.Id.ToString());
            using (var allowed = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
            {
                var sanitizedBody = await allowed.Content.ReadAsStringAsync();
                Assert.True(allowed.StatusCode == HttpStatusCode.OK,
                    $"Expected signed-JWT candidate HTTP 200 but got {(int)allowed.StatusCode}: {sanitizedBody}");
                // The test-only endpoint intentionally omits tenant/resource IDs.
                // Validate the actual sanitized decision contract instead.
                using var payload = JsonDocument.Parse(sanitizedBody);
                var response = payload.RootElement;
                Assert.Equal(JsonValueKind.Object, response.ValueKind);
                Assert.Equal(4, response.EnumerateObject().Count());
                Assert.Equal("REAL_AUTHORIZED_ATOMIC_TRANSACTION_AND_POLICY_STILL_REQUIRED",
                    response.GetProperty("code").GetString());
                Assert.True(response.GetProperty("isDomainCandidateOnly").GetBoolean());
                Assert.False(response.GetProperty("permitsContractMutation").GetBoolean());
                Assert.False(response.GetProperty("permitsPaymentOrRefund").GetBoolean());
                Assert.DoesNotContain("private-contract-cause", sanitizedBody,
                    StringComparison.Ordinal);
            }
            using (var foreign = await client.GetAsync(
                $"/c0402-m0306-test/{b.Id}"))
                Assert.Equal(HttpStatusCode.Forbidden, foreign.StatusCode);

            usePhysicalSnapshot = true;
            using (var realUnapproved = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
            {
                Assert.Equal(HttpStatusCode.Forbidden, realUnapproved.StatusCode);
                var body = await realUnapproved.Content.ReadAsStringAsync();
                using var payload = JsonDocument.Parse(body);
                Assert.Equal("VERIFIED_OWNED_CONTRACT_VERSION_AND_POLICY_REQUIRED",
                    payload.RootElement.GetProperty("code").GetString());
                Assert.False(payload.RootElement.GetProperty("isDomainCandidateOnly").GetBoolean());
                Assert.False(payload.RootElement.GetProperty("permitsContractMutation").GetBoolean());
                Assert.False(payload.RootElement.GetProperty("permitsPaymentOrRefund").GetBoolean());
                Assert.DoesNotContain("private-contract-cause", body);
            }
            using (var realForeign = await client.GetAsync(
                $"/c0402-m0306-test/{b.Id}"))
                Assert.Equal(HttpStatusCode.Forbidden, realForeign.StatusCode);
            usePhysicalSnapshot = false;

            // A provider-local timeout is not a cancelled HTTP request. The
            // live signed-JWT caller receives a sanitized denial, and a physical
            // audit row must exist with no positive candidate or private error.
            timeoutDuringContractAwait = true;
            using (var providerTimeout = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
            {
                Assert.Equal(HttpStatusCode.Forbidden, providerTimeout.StatusCode);
                var body = await providerTimeout.Content.ReadAsStringAsync();
                using var payload = JsonDocument.Parse(body);
                Assert.Equal("SERVER_PREFLIGHT_UNAVAILABLE",
                    payload.RootElement.GetProperty("code").GetString());
                Assert.False(payload.RootElement.GetProperty("isDomainCandidateOnly").GetBoolean());
                Assert.False(payload.RootElement.GetProperty("permitsContractMutation").GetBoolean());
                Assert.False(payload.RootElement.GetProperty("permitsPaymentOrRefund").GetBoolean());
                Assert.DoesNotContain("private-contract-provider-timeout", body);
            }

            // Real signed JWT + EF/Oracle MySQL 8.4 revocation happens while
            // the trusted contract source yields. This must be denied despite
            // the earlier successful actor lookup, without a positive audit row.
            revokeDuringContractAwait = true;
            using (var midAwaitRevoked = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
            {
                Assert.Equal(HttpStatusCode.Forbidden, midAwaitRevoked.StatusCode);
                var body = await midAwaitRevoked.Content.ReadAsStringAsync();
                Assert.Contains("LIVE_SERVER_JWT_RBAC_MEMBERSHIP_REQUIRED", body);
                Assert.DoesNotContain("private-contract-cause", body);
            }
            using (var revoked = await client.GetAsync(
                $"/c0402-m0306-test/{a.Id}"))
                Assert.Equal(HttpStatusCode.Forbidden, revoked.StatusCode);
            // Seven authenticated calls reached the audit boundary: candidate A,
            // foreign B, physical A without policy, physical foreign B, provider
            // timeout, mid-await RBAC revocation A and revoked A.
            await using (var auditConnection = new MySqlConnection(isolated))
            {
                await auditConnection.OpenAsync();
                await using var auditQuery = auditConnection.CreateCommand();
                auditQuery.CommandText = """
                    SELECT COUNT(*), SUM(IsDomainCandidateOnly),
                           GROUP_CONCAT(OutcomeCode ORDER BY IsDomainCandidateOnly DESC)
                    FROM V23C0402ContractAuditIsolated
                    """;
                await using var auditRows = await auditQuery.ExecuteReaderAsync();
                Assert.True(await auditRows.ReadAsync());
                Assert.Equal(7L, Convert.ToInt64(auditRows.GetValue(0)));
                Assert.Equal(1L, Convert.ToInt64(auditRows.GetValue(1)));
                // A foreign tenant can be rejected earlier by the verified JWT/RBAC
                // actor source, before application-level client-hint comparison.
                // Both are valid fail-closed outcomes; the HTTP 403 and persisted
                // audit record must never become a candidate or leak a cause.
                var outcomes = auditRows.GetString(2)
                    .Split(',', StringSplitOptions.RemoveEmptyEntries);
                Assert.Equal(7, outcomes.Length);
                Assert.Equal(1, outcomes.Count(code => code == "VERIFIED_OWNED_CONTRACT_VERSION_AND_POLICY_REQUIRED"));
                Assert.Equal(1, outcomes.Count(code => code == "SERVER_PREFLIGHT_UNAVAILABLE"));
                Assert.Equal(
                    "REAL_AUTHORIZED_ATOMIC_TRANSACTION_AND_POLICY_STILL_REQUIRED",
                    outcomes[0]);
                Assert.Equal(4, outcomes.Count(code =>
                    code is "CLIENT_TENANT_HINT_MISMATCH" or
                        "LIVE_SERVER_JWT_RBAC_MEMBERSHIP_REQUIRED"));
                Assert.DoesNotContain(
                    "private-contract-cause", string.Join(',', outcomes));
                Assert.False(await auditRows.ReadAsync());
            }
        }
        finally
        {
            try
            {
                await using var cleanup = new AppDbContext(options);
                await cleanup.Database.EnsureDeletedAsync();
            }
            finally
            {
                await using var admin = new MySqlConnection(raw);
                await admin.OpenAsync();
                await using var drop = admin.CreateCommand();
                drop.CommandText = "DROP DATABASE IF EXISTS `" + snapshotSchema + "`";
                await drop.ExecuteNonQueryAsync();
            }
        }
    }

    private static string Sign(int id)
    {
        var token = new JwtSecurityToken(
            issuer: Issuer, audience: Audience,
            claims:
            [
                new Claim("id", id.ToString()),
                new Claim("rolId", "999999"),
                new Claim("esAdministrador", "true")
            ],
            notBefore: DateTime.UtcNow.AddMinutes(-1),
            expires: DateTime.UtcNow.AddMinutes(15),
            signingCredentials: new SigningCredentials(
                Key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
