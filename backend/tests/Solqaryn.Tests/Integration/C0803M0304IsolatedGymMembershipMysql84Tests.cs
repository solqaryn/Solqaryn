using Microsoft.Extensions.Logging;
using MySqlConnector;
using Xunit;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Infrastructure.AutomationV5;
using Service = Solqaryn.Application.AutomationV5.C0803GymMembershipApplicationService;
using Rules = Solqaryn.Domain.AutomationV5.C0803GymMembershipDomainRules;
using OracleConnection = MySql.Data.MySqlClient.MySqlConnection;
using Store = Solqaryn.Infrastructure.AutomationV5.C0803IsolatedGymMembershipStore;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0803M0304IsolatedGymMembershipMysql84Tests
{
    [Fact]
    public async Task TenantBranchRevisionConcurrencyAndRollbackRemainIsolated()
    {
        var raw = Environment.GetEnvironmentVariable("C1502_M0503_MYSQL_TEST")
            ?? throw new InvalidOperationException("MYSQL84_EPHEMERAL_REQUIRED");
        var info = new MySqlConnectionStringBuilder(raw);
        if (info.Server != "127.0.0.1" || info.Port != 3306 ||
            info.Database != "solqaryn_c1502_m0503" || info.UserID != "root" ||
            info.SslMode != MySqlSslMode.Disabled)
            throw new InvalidOperationException("MYSQL84_LOOPBACK_ONLY");

        var schema = "c0803_m0304_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync()));
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = "CREATE DATABASE " + schema;
            await create.ExecuteNonQueryAsync();
        }
        try
        {
            info.Database = schema;
            var native = new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(raw)
                { Database = schema, Pooling = false }.ConnectionString;
            await using var fixture = new MySqlConnection(info.ConnectionString);
            await fixture.OpenAsync();
            async Task Sql(string sql)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = sql;
                await cmd.ExecuteNonQueryAsync();
            }

            await Sql(Store.SchemaSql);
            await Sql("""
                INSERT INTO V44C0803GymMembership VALUES
                (10,1,3,7,3,1,'2026-01-01','2027-01-01',1,0,0),
                (20,1,4,7,3,1,'2026-01-01','2027-01-01',1,0,0)
                """);
            var store = new Store(() => new OracleConnection(native));
            var a = Assert.IsType<Solqaryn.Domain.AutomationV5.C0803GymMembershipDomainRules.MembershipSnapshot>(
                await store.ReadAsync(10,1,7));
            Assert.Equal(10,a.TenantEmpresaId);
            Assert.Equal(3,a.PlanId);
            Assert.Equal(DateTimeKind.Utc,a.StartsAtUtc.Kind);
            Assert.False(a.ErpPaymentReconciled);
            Assert.Null(await store.ReadAsync(10,1,8));
            Assert.Null(await store.ReadAsync(30,1,7));
            Assert.Null(await new Store(() => new OracleConnection(raw)).ReadAsync(10,1,7));

            // M03.05: real isolated SQL through the application provider contract.
            // The actor is a fixture, not a JWT/permission grant in a live tenant.
            var actors = new FixtureActorSource(10, 7);
            var sourceAudit = new AuditCapture<C0803IsolatedGymMembershipSource>();
            var preparationAudit = new AuditCapture<Service>();
            var source = new C0803IsolatedGymMembershipSource(actors, store, sourceAudit);
            var verified = Assert.IsType<Service.VerifiedMembership>(
                await source.ReadCurrentAsync(10, 1, CancellationToken.None));
            Assert.Equal(3, verified.Snapshot!.PlanId);
            Assert.True(verified.FromTrustedTenantScopedStore);
            Assert.True(verified.CurrentVersionRead);
            Assert.False(verified.CurrentErpReconciliationVerified);
            Assert.Null(await source.ReadCurrentAsync(20, 1, CancellationToken.None));
            actors.Context = FixtureActorSource.Create(20, 7);
            var verifiedB = Assert.IsType<Service.VerifiedMembership>(
                await source.ReadCurrentAsync(20, 1, CancellationToken.None));
            Assert.Equal(4, verifiedB.Snapshot!.PlanId);
            Assert.Null(await source.ReadCurrentAsync(10, 1, CancellationToken.None));
            actors.Context = FixtureActorSource.Create(10, 8);
            Assert.Null(await source.ReadCurrentAsync(10, 1, CancellationToken.None));
            actors.Context = FixtureActorSource.Create(10, 7);
            var revoked = actors.Context with
            {
                Actor = actors.Context.Actor! with { PermissionRevoked = true }
            };
            var changingStore = new Store(() =>
            {
                actors.Context = revoked;
                return new OracleConnection(native);
            });
            var changingSource = new C0803IsolatedGymMembershipSource(actors, changingStore, sourceAudit);
            Assert.Null(await changingSource.ReadCurrentAsync(10, 1, CancellationToken.None));
            // A denied actor must not even reach the connection factory.
            var deniedReads = 0;
            var noRead = new Store(() =>
            {
                deniedReads++;
                return new OracleConnection(native);
            });
            Assert.Null(await new C0803IsolatedGymMembershipSource(actors, noRead, sourceAudit)
                .ReadCurrentAsync(10, 1, CancellationToken.None));
            Assert.Equal(0, deniedReads);
            actors.Context = FixtureActorSource.Create(10, 7);
            var app = new Service(actors, source, audit: preparationAudit);
            var preparation = await app.PrepareAsync(new Service.ClientIntent(1, 3, 7, 1));
            Assert.Equal("FRESH_TENANT_SCOPED_MEMBER_AND_ERP_PROOF_REQUIRED", preparation.Code);
            Assert.False(preparation.RequiresAtomicAuthenticatedBackendRecheck);
            Assert.False(preparation.AuthorizesDoorOrHardware);
            Assert.False(preparation.AuthorizesJwtRbacOrPayments);
            // Real MySQL A/B reads and rejection paths emit only opaque and
            // fixed structured audit values. An ERP-unverified read is not an access grant.
            Assert.Contains(sourceAudit.Entries, e => Equals(e["Outcome"], "ReadOnly") &&
                Equals(e["ReasonCode"], "ERP_PROOF_NOT_AVAILABLE"));
            Assert.Contains(sourceAudit.Entries, e => Equals(e["ReasonCode"], "ACTOR_NOT_VERIFIED"));
            Assert.Contains(sourceAudit.Entries, e => Equals(e["ReasonCode"], "SNAPSHOT_UNAVAILABLE_OR_REJECTED"));
            var entry = Assert.Single(preparationAudit.Entries);
            Assert.Equal("Denied", entry["Outcome"]);
            Assert.Equal("FRESH_TENANT_SCOPED_MEMBER_AND_ERP_PROOF_REQUIRED", entry["ReasonCode"]);
            var attempts = sourceAudit.Entries.Concat(preparationAudit.Entries).ToArray();
            Assert.All(attempts, e =>
            {
                Assert.Equal(new[] { "AuditAttempt", "Outcome", "ReasonCode", "{OriginalFormat}" },
                    e.Keys.OrderBy(k => k, StringComparer.Ordinal).ToArray());
                Assert.NotEqual(Guid.Empty, Assert.IsType<Guid>(e["AuditAttempt"]));
            });
            Assert.Equal(attempts.Length, attempts.Select(e => e["AuditAttempt"]).Distinct().Count());

            // An unavailable audit sink must deny even a verified actor before opening MySQL.
            var unavailableReads = 0;
            var unavailableStore = new Store(() =>
            {
                unavailableReads++;
                return new OracleConnection(native);
            });
            foreach (var audit in new ILogger<C0803IsolatedGymMembershipSource>?[]
                { null, new AuditCapture<C0803IsolatedGymMembershipSource> { Enabled = false } })
                Assert.Null(await new C0803IsolatedGymMembershipSource(actors, unavailableStore, audit)
                    .ReadCurrentAsync(10, 1, CancellationToken.None));
            Assert.Equal(0, unavailableReads);

            // Logging failures must not expose private snapshots or exception details.
            var unavailableAuditSource = new C0803IsolatedGymMembershipSource(actors, store,
                new AuditCapture<C0803IsolatedGymMembershipSource> { Fail = true });
            Assert.Null(await unavailableAuditSource.ReadCurrentAsync(10, 1, CancellationToken.None));
            var unavailableAuditApp = new Service(actors, source,
                audit: new AuditCapture<Service> { Fail = true });
            var safeFailure = await unavailableAuditApp.PrepareAsync(new Service.ClientIntent(1, 3, 7, 1));
            Assert.Equal("GYM_AUDIT_UNAVAILABLE", safeFailure.Code);
            Assert.False(safeFailure.RequiresAtomicAuthenticatedBackendRecheck);
            Assert.False(safeFailure.AuthorizesDoorOrHardware);
            using (var cancelled = new CancellationTokenSource())
            {
                cancelled.Cancel();
                await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
                {
                    await source.ReadCurrentAsync(10, 1, cancelled.Token);
                });
            }

            Assert.Equal(Store.Status.Denied,(await store.SetSuspensionAsync(0,1,7,1,true)).Code);
            Assert.Equal(Store.Status.Missing,(await store.SetSuspensionAsync(10,1,8,1,true)).Code);
            var results = await Task.WhenAll(store.SetSuspensionAsync(10,1,7,1,true),
                store.SetSuspensionAsync(10,1,7,1,true));
            Assert.Single(results, x => x.Code == Store.Status.Applied);
            Assert.Single(results, x => x.Code == Store.Status.AlreadyCurrent);
            Assert.Equal(Store.Status.Stale,(await store.SetSuspensionAsync(10,1,7,1,false)).Code);
            Assert.Equal(2L,(await store.ReadAsync(10,1,7))!.Version);
            Assert.True((await store.ReadAsync(10,1,7))!.SuspensionActive);
            Assert.Equal(1L,(await store.ReadAsync(20,1,7))!.Version);
            Assert.False((await store.ReadAsync(20,1,7))!.SuspensionActive);

            await Sql("""
                CREATE TRIGGER c0803_reject_update BEFORE UPDATE ON V44C0803GymMembership
                FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='fixture failure'
                """);
            Assert.Equal(Store.Status.Unavailable,(await store.SetSuspensionAsync(10,1,7,2,false)).Code);
            Assert.Equal(2L,(await store.ReadAsync(10,1,7))!.Version);
            Assert.True((await store.ReadAsync(10,1,7))!.SuspensionActive);
            await Sql("DROP TRIGGER c0803_reject_update");
            Assert.Equal(Store.Status.Applied,(await store.SetSuspensionAsync(10,1,7,2,false)).Code);
            Assert.False((await store.ReadAsync(10,1,7))!.SuspensionActive);
            Assert.Equal(3L,(await store.ReadAsync(10,1,7))!.Version);
        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = "DROP DATABASE " + schema;
            await drop.ExecuteNonQueryAsync();
        }
    }

    private sealed class AuditCapture<T> : ILogger<T>
    {
        public List<Dictionary<string, object?>> Entries { get; } = new();
        public bool Fail { get; init; }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool Enabled { get; init; } = true;
        public bool IsEnabled(LogLevel logLevel) => Enabled;
        public void Log<TState>(LogLevel level, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (Fail) throw new InvalidOperationException("synthetic audit failure");
            Assert.Null(exception);
            Assert.True(eventId.Id is 80306 or 80307);
            Entries.Add(Assert.IsAssignableFrom<IEnumerable<KeyValuePair<string, object?>>>(state)
                .ToDictionary(p => p.Key, p => p.Value));
        }
    }

    private sealed class FixtureActorSource(int tenant, int branch) : IC0803VerifiedGymActorSource
    {
        public Service.AuthenticatedContext Context { get; set; } = Create(tenant, branch);
        public static Service.AuthenticatedContext Create(int tenant, int branch) =>
            new(new Rules.VerifiedActor(1, tenant, branch, true, true, true, false),
                true, true, true, true);
        public ValueTask<Service.AuthenticatedContext?> ReadCurrentAsync(CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            return ValueTask.FromResult<Service.AuthenticatedContext?>(Context);
        }
    }
}
