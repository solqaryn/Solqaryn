using System.Globalization;
using MySqlConnector;
using Solqaryn.Infrastructure.AutomationV5;
using Xunit;
using OracleConnection = MySql.Data.MySqlClient.MySqlConnection;
using Rules = Solqaryn.Domain.AutomationV5.V5TenantLifecycleDomainRules;
using Store = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleStore;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0203M0304IsolatedLifecycleMysql84Tests
{
    private static Rules.TrustedPlatformEvidence Evidence(int tenant) => new()
    {
        ActorId = "911", VerifiedTargetTenantId = tenant.ToString(CultureInfo.InvariantCulture),
        BackendVerifiedSignedJwt = true, CurrentExplicitPlatformGrantVerified = true,
        CurrentOperatorRoleVerified = true, TargetOwnershipVerifiedServerSide = true,
        FreshPolicyRevisionVerified = true, TrustedLifecycleConfigurationEnabled = true,
        RequestedCommandEnabledByTrustedConfiguration = true, RevocationPlanVerified = true,
        MembershipAndGrantsRevalidated = true, RetentionPolicyVerified = true,
        RestorationEvidenceVerified = true, DurableRecoveryCheckpointVerified = true,
        AuditAndFencingAvailable = true
    };

    private static Rules.ProposedLifecycleCommand Intent(int tenant, Rules.State state,
        long revision, Rules.Command op, string key) => new()
    {
        RequestedTenantId = tenant.ToString(CultureInfo.InvariantCulture),
        Operation = op, ExpectedSourceState = state, ExpectedRevision = revision,
        IdempotencyKey = key, PayloadFingerprint = "0123456789abcdef0123456789abcdef",
        PreservesDataAndAuditHistory = true
    };

    [Fact]
    public async Task RealMysqlLifecycleReplayConcurrencyRollbackAndRecovery()
    {
        // Reuse the existing GitHub-hosted C0203 read-only integration bootstrap,
        // but create a separate per-test schema; no commercial table is touched.
        var raw = Environment.GetEnvironmentVariable("C1502_M0503_MYSQL_TEST")
            ?? throw new InvalidOperationException("MYSQL84_EPHEMERAL_REQUIRED");
        var builder = new MySqlConnectionStringBuilder(raw);
        if (builder.Server != "127.0.0.1" || builder.Port != 3306 ||
            builder.Database != "solqaryn_c1502_m0503" || builder.UserID != "root" ||
            builder.SslMode != MySqlSslMode.Disabled)
            throw new InvalidOperationException("MYSQL84_LOOPBACK_ONLY");
        var schema = "c0203_m0304_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync()));
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = $"CREATE DATABASE `{schema}`";
            await create.ExecuteNonQueryAsync();
        }
        builder.Database = schema;
        var scoped = builder.ConnectionString;

        // MySqlConnector is used for the setup fixtures, but the lifecycle
        // adapter requires Oracle MySql.Data.  Reconstruct its connection from
        // the validated, runner-provided source instead of passing a connection
        // string normalized by a different provider. Disable Oracle pooling for
        // this disposable schema's concurrent/replay boundary test.
        var oracleBuilder = new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(raw)
        {
            Database = schema,
            Pooling = false
        };
        var oracleScoped = oracleBuilder.ConnectionString;
        try
        {
            await using var fixture = new MySqlConnection(scoped);
            await fixture.OpenAsync();
            async Task Sql(string sql)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = sql;
                await cmd.ExecuteNonQueryAsync();
            }
            async Task<long> Count(string sql)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = sql;
                return Convert.ToInt64(await cmd.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
            }
            await Sql(Store.StateSchemaSql);
            await Sql(Store.ReceiptSchemaSql);
            await Sql("INSERT INTO V44C0203LifecycleState VALUES (811,3,1,UTC_TIMESTAMP(6)),(812,1,1,UTC_TIMESTAMP(6)),(813,2,1,UTC_TIMESTAMP(6))");
            // Establish Oracle's first connection before testing the concurrent
            // transition.  This also fails with a causal provider error rather
            // than a generic Unavailable verdict if the test DSN is unsupported.
            await using (var oracleProbe = new OracleConnection(oracleScoped))
            {
                await oracleProbe.OpenAsync();
                Assert.StartsWith("8.4.", oracleProbe.ServerVersion);
            }
            var store = new Store(() => new OracleConnection(oracleScoped));
            var a = Intent(811, Rules.State.Active, 1, Rules.Command.Suspend, "a-suspend");
            Assert.Equal(Store.Status.Denied, (await store.ApplyAsync(Evidence(812), a)).Code);
            Assert.Equal(Store.Status.Denied, (await store.ApplyAsync(Evidence(811) with { ActorOrGrantRevoked = true }, a)).Code);
            var race = await Task.WhenAll(store.ApplyAsync(Evidence(811), a), store.ApplyAsync(Evidence(811), a));
            Assert.Single(race, x => x.Code == Store.Status.Applied);
            Assert.Single(race, x => x.Code == Store.Status.Replay);
            Assert.All(race, x => { Assert.Equal(Rules.State.Suspended, x.State); Assert.Equal(2L, x.Revision); Assert.False(x.AuthorizesLiveTenantMutation); });
            Assert.Equal(1L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=811"));
            Assert.Equal(2L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=811"));
            Assert.Equal(Store.Status.Conflict, (await store.ApplyAsync(Evidence(811),
                a with { PayloadFingerprint = "fedcba9876543210fedcba9876543210" })).Code);
            Assert.Equal(Store.Status.Stale, (await store.ApplyAsync(Evidence(811),
                a with { IdempotencyKey = "other-stale" })).Code);
            var b = Intent(812, Rules.State.Requested, 1, Rules.Command.BeginProvisioning, "b-begin");
            Assert.Equal(Store.Status.Conflict, (await store.ApplyAsync(Evidence(812),
                b with { IdempotencyKey = a.IdempotencyKey })).Code);
            Assert.Equal(1L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=812"));

            // Actual InnoDB statement failure after the state UPDATE. Both
            // state and immutable receipt must roll back before exact retry.
            await Sql("CREATE TRIGGER V44C0203FailReceipt BEFORE INSERT ON V44C0203LifecycleReceipt FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='isolated receipt failure'");
            Assert.Equal(Store.Status.Unavailable, (await store.ApplyAsync(Evidence(812), b)).Code);
            Assert.Equal(1L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.Equal(1L, await Count("SELECT LifecycleState FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.Equal(0L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=812"));
            await Sql("DROP TRIGGER V44C0203FailReceipt");
            Assert.Equal(Store.Status.Applied, (await store.ApplyAsync(Evidence(812), b)).Code);
            Assert.Equal(Store.Status.Replay, (await store.ApplyAsync(Evidence(812), b)).Code);
            Assert.Equal(Store.Status.Denied, (await store.ApplyAsync(Evidence(813),
                Intent(813, Rules.State.Provisioning, 1, Rules.Command.MarkRepairableFailure, "missing-checkpoint"))).Code);

            var steps = new[]
            {
                (Rules.State.Provisioning, Rules.Command.MarkRepairableFailure, "b-fail", Rules.State.RepairableFailure),
                (Rules.State.RepairableFailure, Rules.Command.ResumeProvisioning, "b-resume", Rules.State.Provisioning),
                (Rules.State.Provisioning, Rules.Command.CompleteProvisioning, "b-complete", Rules.State.Active),
                (Rules.State.Active, Rules.Command.Suspend, "b-suspend", Rules.State.Suspended),
                (Rules.State.Suspended, Rules.Command.Reactivate, "b-reactivate", Rules.State.Active),
                (Rules.State.Active, Rules.Command.Suspend, "b-suspend-again", Rules.State.Suspended),
                (Rules.State.Suspended, Rules.Command.Archive, "b-archive", Rules.State.Archived),
                (Rules.State.Archived, Rules.Command.LogicalDelete, "b-logical-delete", Rules.State.LogicalDeleted)
            };
            long revision = 2;
            foreach (var (state, op, key, expected) in steps)
            {
                var request = Intent(812, state, revision, op, key);
                var applied = await store.ApplyAsync(Evidence(812), request);
                Assert.Equal(Store.Status.Applied, applied.Code);
                Assert.Equal(expected, applied.State);
                Assert.Equal(++revision, applied.Revision);
                Assert.Equal(Store.Status.Replay, (await store.ApplyAsync(Evidence(812), request)).Code);
            }
            Assert.Equal(9L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=812"));
            Assert.Equal(10L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.Equal(7L - 1L, await Count("SELECT LifecycleState FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.Equal(1L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.Equal(2L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=811"));
            Assert.Equal(1L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=813"));
            Assert.Equal(0L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=813"));
            Assert.Equal(Store.Status.Denied, (await new Store(() => new OracleConnection(raw)).ApplyAsync(Evidence(811), a)).Code);
        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = $"DROP DATABASE `{schema}`";
            await drop.ExecuteNonQueryAsync();
        }
    }
}
