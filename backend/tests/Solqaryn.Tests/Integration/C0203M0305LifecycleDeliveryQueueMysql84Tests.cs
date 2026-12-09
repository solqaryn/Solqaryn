using System.Globalization;
using MySqlConnector;
using Solqaryn.Infrastructure.AutomationV5;
using Xunit;
using OracleConnection = MySql.Data.MySqlClient.MySqlConnection;
using Rules = Solqaryn.Domain.AutomationV5.V5TenantLifecycleDomainRules;
using StateStore = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleStore;
using Queue = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleDeliveryQueue;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0203M0305LifecycleDeliveryQueueMysql84Tests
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

    private static Rules.ProposedLifecycleCommand Command(int tenant, Rules.State source,
        Rules.Command operation, string key, long expectedRevision = 1) => new()
    {
        RequestedTenantId = tenant.ToString(CultureInfo.InvariantCulture),
        Operation = operation, ExpectedSourceState = source, ExpectedRevision = expectedRevision,
        IdempotencyKey = key,
        PayloadFingerprint = "0123456789abcdef0123456789abcdef",
        PreservesDataAndAuditHistory = true
    };

    [Fact]
    public async Task RealMysqlCommittedReceiptsLeaseFencingReplayRetryDeadLetterAndTenantIsolation()
    {
        // Disposable GitHub-hosted MySQL 8.4 only. Never query a commercial DSN.
        var raw = Environment.GetEnvironmentVariable("C1502_M0503_MYSQL_TEST")
            ?? throw new InvalidOperationException("MYSQL84_EPHEMERAL_REQUIRED");
        var baseInfo = new MySqlConnectionStringBuilder(raw);
        if (baseInfo.Server != "127.0.0.1" || baseInfo.Port != 3306 ||
            baseInfo.Database != "solqaryn_c1502_m0503" || baseInfo.UserID != "root" ||
            baseInfo.SslMode != MySqlSslMode.Disabled)
            throw new InvalidOperationException("MYSQL84_LOOPBACK_ONLY");

        var schema = "c0203_m0304_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var check = admin.CreateCommand())
        {
            check.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await check.ExecuteScalarAsync()));
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = $"CREATE DATABASE `{schema}`";
            await create.ExecuteNonQueryAsync();
        }
        baseInfo.Database = schema;
        var scopedFixture = baseInfo.ConnectionString;
        var nativeInfo = new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(raw)
        {
            Database = schema,
            Pooling = false
        };
        var scopedOracle = nativeInfo.ConnectionString;
        try
        {
            await using var fixture = new MySqlConnection(scopedFixture);
            await fixture.OpenAsync();
            async Task Sql(string statement)
            {
                await using var command = fixture.CreateCommand();
                command.CommandText = statement;
                await command.ExecuteNonQueryAsync();
            }
            async Task<long> Count(string statement)
            {
                await using var command = fixture.CreateCommand();
                command.CommandText = statement;
                return Convert.ToInt64(await command.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
            }

            await Sql(StateStore.StateSchemaSql);
            await Sql(StateStore.ReceiptSchemaSql);
            await Sql(Queue.QueueSchemaSql);
            await Sql("""
                INSERT INTO V44C0203LifecycleState
                VALUES (811,3,1,UTC_TIMESTAMP(6)),(812,1,1,UTC_TIMESTAMP(6))
                """);

            // Real committed lifecycle receipts are the ONLY queue input.
            var lifecycle = new StateStore(() => new OracleConnection(scopedOracle));
            Assert.Equal(StateStore.Status.Applied, (await lifecycle.ApplyAsync(
                Evidence(811), Command(811, Rules.State.Active,
                    Rules.Command.Suspend, "a-suspend"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await lifecycle.ApplyAsync(
                Evidence(812), Command(812, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "b-begin"))).Code);

            var queue = new Queue(() => new OracleConnection(scopedOracle));
            Assert.False(await queue.CaptureCommittedAsync(-1));
            Assert.Null(await queue.TryLeaseAsync(-1));
            Assert.Null(await queue.TryLeaseAsync(812)); // not yet captured
            Assert.True(await queue.CaptureCommittedAsync(811));
            Assert.True(await queue.CaptureCommittedAsync(811)); // exact replay
            Assert.Equal(1L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleQueue WHERE TenantId=811"));
            Assert.Equal(0L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleQueue WHERE TenantId=812"));

            var first = await queue.TryLeaseAsync(811);
            Assert.NotNull(first);
            Assert.Equal(1, first.Attempt);
            Assert.Equal(2L, first.Revision);
            Assert.Equal(Rules.State.Suspended, first.TargetState);
            Assert.False(first.AuthorizesLiveTenantMutation);
            Assert.False(first.GrantsPlatformPermission);
            Assert.False(first.CertifiesSignedJwtOrPolicy);
            Assert.Null(await queue.TryLeaseAsync(811)); // no double lease
            Assert.False(await queue.TryAckAsync(first with { Token = new string('0', 32) }));
            Assert.False(await queue.TryAckAsync(first with { TenantId = 812 }));
            Assert.True(await queue.TryFailAsync(first, retrySeconds: 0));
            Assert.False(await queue.TryAckAsync(first)); // stale token fenced

            // Competing workers must not both lease the same committed receipt.
            var race = await Task.WhenAll(queue.TryLeaseAsync(811), queue.TryLeaseAsync(811));
            var winner = Assert.Single(race, x => x is not null);
            Assert.NotNull(winner);
            Assert.Equal(2, winner.Attempt);
            Assert.True(await queue.TryAckAsync(winner));
            Assert.False(await queue.TryAckAsync(winner)); // duplicate ack rejected
            Assert.Null(await queue.TryLeaseAsync(811));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=811 AND AckUtc IS NOT NULL AND DeadLetterUtc IS NULL
                """));

            Assert.True(await queue.CaptureCommittedAsync(812));
            Assert.True(await queue.CaptureCommittedAsync(812));
            Assert.Equal(2L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleQueue"));
            Assert.Null(await queue.TryLeaseAsync(811)); // no cross-tenant delivery
            for (var attempt = 1; attempt <= 4; attempt++)
            {
                var lease = await queue.TryLeaseAsync(812);
                Assert.NotNull(lease);
                Assert.Equal(attempt, lease.Attempt);
                Assert.Equal(Rules.State.Provisioning, lease.TargetState);
                Assert.False(await queue.TryAckAsync(lease with { TenantId = 811 }));
                Assert.True(await queue.TryFailAsync(lease, retrySeconds: 0));
                Assert.False(await queue.TryAckAsync(lease));
            }
            Assert.Null(await queue.TryLeaseAsync(812)); // bounded dead letter
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=812 AND AttemptCount=4 AND DeadLetterUtc IS NOT NULL
                    AND AckUtc IS NULL AND LeaseToken IS NULL
                """));
            Assert.True(await queue.CaptureCommittedAsync(812));
            Assert.Null(await queue.TryLeaseAsync(812)); // capture never revives dead letter

            // No queue operation changed the source, receipt or commercial tenant data.
            Assert.Equal(2L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt"));
            Assert.Equal(2L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=811"));
            Assert.Equal(2L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=812"));
            Assert.False(await new Queue(() => new OracleConnection(raw)).CaptureCommittedAsync(811));

            
            // Ordered delivery: an older leased or backed-off revision must
            // block a newer committed revision of the SAME tenant.
            Assert.Equal(StateStore.Status.Applied, (await lifecycle.ApplyAsync(
                Evidence(811), Command(811, Rules.State.Suspended,
                    Rules.Command.Reactivate, "a-reactivate", 2))).Code);
            Assert.True(await queue.CaptureCommittedAsync(811));
            var older = await queue.TryLeaseAsync(811);
            Assert.NotNull(older);
            Assert.Equal(3L, older.Revision);

            Assert.Equal(StateStore.Status.Applied, (await lifecycle.ApplyAsync(
                Evidence(811), Command(811, Rules.State.Active,
                    Rules.Command.Suspend, "a-resuspend", 3))).Code);
            Assert.True(await queue.CaptureCommittedAsync(811));
            Assert.Null(await queue.TryLeaseAsync(811)); // older revision leased
            Assert.True(await queue.TryFailAsync(older, retrySeconds: 300));
            Assert.Null(await queue.TryLeaseAsync(811)); // older revision backing off
            await Sql("""
                UPDATE V44C0203LifecycleQueue
                SET NextAttemptUtc=DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 SECOND)
                WHERE TenantId=811 AND ResultRevision=3
                """);
            var retriedOlder = await queue.TryLeaseAsync(811);
            Assert.NotNull(retriedOlder);
            Assert.Equal(3L, retriedOlder.Revision);
            Assert.Equal(2, retriedOlder.Attempt);
            Assert.True(await queue.TryAckAsync(retriedOlder));
            var newer = await queue.TryLeaseAsync(811);
            Assert.NotNull(newer);
            Assert.Equal(4L, newer.Revision);
            Assert.True(await queue.TryAckAsync(newer));

            // Crash after the fourth lease: no TryFailAsync call is possible.
            // The next queue poll must durably quarantine the expired lease.
            await Sql("""
                INSERT INTO V44C0203LifecycleState
                VALUES (813,1,1,UTC_TIMESTAMP(6))
                """);
            Assert.Equal(StateStore.Status.Applied, (await lifecycle.ApplyAsync(
                Evidence(813), Command(813, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "c-begin"))).Code);
            Assert.True(await queue.CaptureCommittedAsync(813));
            for (var attempt = 1; attempt <= 3; attempt++)
            {
                var retry = await queue.TryLeaseAsync(813);
                Assert.NotNull(retry);
                Assert.Equal(attempt, retry.Attempt);
                Assert.True(await queue.TryFailAsync(retry, retrySeconds: 0));
            }
            var exhausted = await queue.TryLeaseAsync(813);
            Assert.NotNull(exhausted);
            Assert.Equal(4, exhausted.Attempt);
            Assert.Null(await queue.TryLeaseAsync(813)); // final lease still held
            await Sql("""
                UPDATE V44C0203LifecycleQueue
                SET LeaseUntilUtc=DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 SECOND)
                WHERE TenantId=813 AND ResultRevision=2 AND AttemptCount=4
                """);
            Assert.Null(await queue.TryLeaseAsync(813)); // triggers durable quarantine
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=813 AND ResultRevision=2 AND AttemptCount=4
                  AND DeadLetterUtc IS NOT NULL AND LeaseToken IS NULL
                  AND LeaseUntilUtc IS NULL AND AckUtc IS NULL
                """));
            Assert.False(await queue.TryAckAsync(exhausted));
            Assert.True(await queue.CaptureCommittedAsync(813));
            Assert.Null(await queue.TryLeaseAsync(813)); // replay cannot revive

        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = $"DROP DATABASE `{schema}`";
            await drop.ExecuteNonQueryAsync();
        }
    }
}
