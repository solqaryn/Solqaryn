using System.Globalization;
using Microsoft.Extensions.Logging;
using MySqlConnector;
using Solqaryn.Infrastructure.AutomationV5;
using Xunit;
using OracleConnection = MySql.Data.MySqlClient.MySqlConnection;
using Rules = Solqaryn.Domain.AutomationV5.V5TenantLifecycleDomainRules;
using StateStore = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleStore;
using Queue = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleDeliveryQueue;
using Audit = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleAuditTrail;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0203M0306LifecycleDurableSafeAuditMysql84Tests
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

    private static Rules.ProposedLifecycleCommand Command(int tenant,
        Rules.State state, Rules.Command command, string key) => new()
    {
        RequestedTenantId = tenant.ToString(CultureInfo.InvariantCulture),
        Operation = command, ExpectedSourceState = state, ExpectedRevision = 1,
        IdempotencyKey = key, PayloadFingerprint = "0123456789abcdef0123456789abcdef",
        PreservesDataAndAuditHistory = true
    };

    [Fact]
    public async Task RealMysqlDurableAuditFencingTamperIsolationReplayCrashAndSafeErrors()
    {
        // Identical disposable Oracle/MySQL 8.4 boundary as certified M03.04/05.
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
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync()));
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = "CREATE DATABASE " + (char)96 + schema + (char)96;
            await create.ExecuteNonQueryAsync();
        }
        baseInfo.Database = schema;
        // Only this disposable MySqlConnector fixture installs same-name tamper
        // triggers using @sq_audit_probe. Treat it as a MySQL user variable,
        // not an unbound command parameter. The Oracle adapter is unchanged.
        baseInfo.AllowUserVariables = true;
        var nativeInfo = new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(raw)
        {
            Database = schema,
            Pooling = false
        };
        var scopedOracle = nativeInfo.ConnectionString;

        try
        {
            await using var fixture = new MySqlConnection(baseInfo.ConnectionString);
            await fixture.OpenAsync();
            async Task Sql(string statement)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = statement;
                await cmd.ExecuteNonQueryAsync();
            }
            async Task<long> Count(string statement)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = statement;
                return Convert.ToInt64(await cmd.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
            }

            await Sql(StateStore.StateSchemaSql);
            await Sql(StateStore.ReceiptSchemaSql);
            await Sql(Queue.QueueSchemaSql);
            await Sql(Audit.AuditSchemaSql);
            // Install audited profile before any state write.
            await Sql(Audit.ReceiptAuditTriggerSql);
            await Sql(Audit.QueueCaptureAuditTriggerSql);
            await Sql(Audit.QueueAuditTriggerSql);
            await Sql("""
                INSERT INTO V44C0203LifecycleState VALUES
                  (811,3,1,UTC_TIMESTAMP(6)),
                  (812,1,1,UTC_TIMESTAMP(6)),
                  (813,1,1,UTC_TIMESTAMP(6))
                """);

            var store = new StateStore(() => new OracleConnection(scopedOracle), requireAuditedProfile: true);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(811), Command(811, Rules.State.Active,
                    Rules.Command.Suspend, "first-a"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(812), Command(812, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "first-b"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(813), Command(813, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "first-c"))).Code);

            var queue = new Queue(() => new OracleConnection(scopedOracle), requireAuditedProfile: true);
            Assert.True(await queue.CaptureCommittedAsync(811));
            Assert.True(await queue.CaptureCommittedAsync(812));
            Assert.True(await queue.CaptureCommittedAsync(813));
            var logger = new ProbeLogger();
            var audit = new Audit(() => new OracleConnection(scopedOracle), logger);

            // Neither missing nor same-name replacement triggers may allow
            // source/queue mutation or replay in the explicit audited profile.
            await Sql("INSERT INTO V44C0203LifecycleState VALUES (820,1,1,UTC_TIMESTAMP(6))");
            var probeCommand = Command(820, Rules.State.Requested,
                Rules.Command.BeginProvisioning, "profile-guard");
            foreach (var (name, timing, table, definition) in new[]
            {
                ("TR_C0203_ReceiptAudit", "AFTER INSERT", "V44C0203LifecycleReceipt", Audit.ReceiptAuditTriggerSql),
                ("TR_C0203_QueueCaptureAudit", "BEFORE INSERT", "V44C0203LifecycleQueue", Audit.QueueCaptureAuditTriggerSql),
                ("TR_C0203_QueueAudit", "AFTER UPDATE", "V44C0203LifecycleQueue", Audit.QueueAuditTriggerSql)
            })
            {
                await Sql("DROP TRIGGER " + name);
                Assert.Equal(StateStore.Status.Unavailable, (await store.ApplyAsync(
                    Evidence(820), probeCommand)).Code);
                Assert.False(await queue.CaptureCommittedAsync(811));
                Assert.Null(await queue.TryLeaseAsync(811));
                Assert.Equal(Audit.Status.Unavailable,
                    (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
                await Sql("CREATE TRIGGER " + name + " " + timing + " ON " + table +
                    " FOR EACH ROW SET @sq_audit_probe=1");
                Assert.Equal(StateStore.Status.Unavailable, (await store.ApplyAsync(
                    Evidence(820), probeCommand)).Code);
                Assert.False(await queue.CaptureCommittedAsync(811));
                Assert.Null(await queue.TryLeaseAsync(811));
                Assert.Equal(Audit.Status.Unavailable,
                    (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
                await Sql("DROP TRIGGER " + name);
                await Sql(definition);
                Assert.Equal(1L, await Count("SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=820"));
                Assert.Equal(0L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=820"));
                Assert.Equal(Audit.Status.Replay,
                    (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
            }

            var recorded = await audit.ObserveAsync(811, 2, Audit.Kind.Committed);
            Assert.Equal(Audit.Status.Replay, recorded.Code);
            Assert.False(recorded.AuthorizesTenantMutation);
            Assert.False(recorded.GrantsPlatformPermission);
            Assert.False(recorded.CertifiesSignedJwtOrRbac);
            Assert.False(recorded.StartsCommercialWorker);
            Assert.False(recorded.AllowsProductionCutover);
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(999, 2, Audit.Kind.Committed)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(812, 2, Audit.Kind.Leased)).Code);

            var first = await queue.TryLeaseAsync(811);
            Assert.NotNull(first);
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Leased, first)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Leased,
                    first with { Token = new string('0', 32) })).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(812, 2, Audit.Kind.Leased, first)).Code);
            Assert.False(await queue.TryAckAsync(first with { Attempt = 2 }));
            Assert.False(await queue.TryFailAsync(first with { TargetState = Rules.State.Active }, 0));
            Assert.False(await queue.TryAckAsync(first with { Token = null! }));
            Assert.True(await queue.TryFailAsync(first, retrySeconds: 0));
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Retry, first)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Retry,
                    first with { Token = new string('0', 32) })).Code);
            Assert.False(await queue.TryAckAsync(first));
            // Reproduce the released-token hole in the actual MySQL trigger:
            // the old trigger accepted this ACK and journaled it as durable.
            await Assert.ThrowsAsync<MySqlException>(() => Sql("""
                UPDATE V44C0203LifecycleQueue
                SET AckUtc=UTC_TIMESTAMP(6)
                WHERE TenantId=811 AND ResultRevision=2
                """));
            Assert.Equal(0L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleAudit
                WHERE TenantId=811 AND ResultRevision=2 AND AuditKind=3
                """));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=811 AND ResultRevision=2 AND AttemptCount=1
                  AND AckUtc IS NULL AND LeaseToken IS NULL
                """));

            var second = await queue.TryLeaseAsync(811);
            Assert.NotNull(second);
            Assert.Equal(2, second.Attempt);
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Leased, second)).Code);
            await Sql("DROP TRIGGER TR_C0203_QueueAudit");
            await Sql("CREATE TRIGGER TR_C0203_QueueAudit AFTER UPDATE ON V44C0203LifecycleQueue FOR EACH ROW SET @sq_audit_probe=1");
            Assert.False(await queue.TryAckAsync(second));
            Assert.False(await queue.TryFailAsync(second, 0));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=811 AND ResultRevision=2 AND AttemptCount=2
                  AND AckUtc IS NULL AND LeaseToken IS NOT NULL
                """));
            await Sql("DROP TRIGGER TR_C0203_QueueAudit");
            await Sql(Audit.QueueAuditTriggerSql);
            Assert.True(await queue.TryAckAsync(second));
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Acknowledged, second)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Acknowledged,
                    second with { Token = new string('0', 32) })).Code);
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Acknowledged, second)).Code);
            Assert.Null(await queue.TryLeaseAsync(811));

            for (var attempt = 1; attempt <= 4; attempt++)
            {
                var lease = await queue.TryLeaseAsync(812);
                Assert.NotNull(lease);
                Assert.Equal(attempt, lease.Attempt);
                Assert.True(await queue.TryFailAsync(lease, retrySeconds: 0));
                if (attempt == 4)
                {
                    Assert.Equal(Audit.Status.Replay,
                        (await audit.ObserveAsync(812, 2, Audit.Kind.Quarantined, lease)).Code);
                    Assert.Equal(Audit.Status.Denied,
                        (await audit.ObserveAsync(812, 2, Audit.Kind.Quarantined,
                            lease with { Token = new string('0', 32) })).Code);
                }
            }
            Assert.Null(await queue.TryLeaseAsync(812)); // never attempt five
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=812 AND AttemptCount=4 AND DeadLetterUtc IS NOT NULL
                  AND AckUtc IS NULL AND LeaseToken IS NULL
                """));

            // A crashed fourth lease is Deferred until real persistent expiry.
            for (var attempt = 1; attempt <= 3; attempt++)
            {
                var lease = await queue.TryLeaseAsync(813);
                Assert.NotNull(lease);
                Assert.True(await queue.TryFailAsync(lease, retrySeconds: 0));
            }
            var heldFourth = await queue.TryLeaseAsync(813);
            Assert.NotNull(heldFourth);
            Assert.Equal(4, heldFourth.Attempt);
            Assert.Equal(Audit.Status.Deferred,
                (await audit.ObserveAsync(813, 2, Audit.Kind.Quarantined, heldFourth)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(813, 2, Audit.Kind.Quarantined,
                    heldFourth with { Attempt = 3 })).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(813, 2, Audit.Kind.Quarantined,
                    heldFourth with { Token = new string('0', 32) })).Code);
            // Privileged fixture clock adjustment; no adapter action is
            // performed until the verified trigger has been restored.
            await Sql("DROP TRIGGER TR_C0203_QueueAudit");
            await Sql("""
                UPDATE V44C0203LifecycleQueue
                SET LeaseUntilUtc=DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 SECOND)
                WHERE TenantId=813 AND ResultRevision=2 AND AttemptCount=4
                """);
            await Sql(Audit.QueueAuditTriggerSql);
            await Assert.ThrowsAsync<MySqlException>(() => Sql("""
                UPDATE V44C0203LifecycleQueue
                SET AckUtc=UTC_TIMESTAMP(6),LeaseToken=NULL,LeaseUntilUtc=NULL
                WHERE TenantId=813 AND ResultRevision=2
                """));
            Assert.False(await queue.TryAckAsync(heldFourth));
            Assert.Null(await queue.TryLeaseAsync(813));
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(813, 2, Audit.Kind.Quarantined, heldFourth)).Code);
            Assert.False(await queue.TryAckAsync(heldFourth));

            // The trigger rejects inconsistent queue changes. Simulate a privileged
            // storage corruption only in this disposable schema, then restore the
            // trigger: even coordinated receipt/queue tampering must not replay.
            await Assert.ThrowsAsync<MySqlException>(() => Sql("""
                UPDATE V44C0203LifecycleQueue
                SET ReceiptKeyHash=REPEAT('F',64)
                WHERE TenantId=811 AND ResultRevision=2
                """));
            Assert.Equal(Audit.Status.Replay,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
            await Sql("DROP TRIGGER TR_C0203_QueueAudit");
            await Sql("""
                UPDATE V44C0203LifecycleQueue
                SET ReceiptKeyHash=REPEAT('F',64)
                WHERE TenantId=811 AND ResultRevision=2
                """);
            Assert.Equal(Audit.Status.Unavailable,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
            await Sql("""
                UPDATE V44C0203LifecycleReceipt
                SET KeyHash=REPEAT('F',64)
                WHERE TenantId=811 AND ResultRevision=2
                """);
            await Sql(Audit.QueueAuditTriggerSql);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Committed)).Code);
            Assert.Equal(Audit.Status.Denied,
                (await audit.ObserveAsync(811, 2, Audit.Kind.Acknowledged, second)).Code);
            Assert.False(await queue.CaptureCommittedAsync(811));
            // 3 committed receipts + 4 tenant-A queue transitions + 8 each B/C.
            Assert.Equal(23L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleAudit"));
            // With the journal PRESENT, repeating capture is a no-op: no
            // duplicate delivery and no synthetic audit transition.
            Assert.True(await queue.CaptureCommittedAsync(812));
            Assert.Equal(23L, await Count("SELECT COUNT(*) FROM V44C0203LifecycleAudit"));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=812 AND ResultRevision=2 AND AttemptCount=4
                    AND DeadLetterUtc IS NOT NULL AND AckUtc IS NULL
                """));

            // An earlier committed revision may be absent from the queue after
            // partial materialization. The journal must still block overtaking.
            await Sql("INSERT INTO V44C0203LifecycleState VALUES (816,1,1,UTC_TIMESTAMP(6))");
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(816), Command(816, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "ordered-first"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(816), Command(816, Rules.State.Provisioning,
                    Rules.Command.CompleteProvisioning, "ordered-second") with
                    { ExpectedRevision = 2 })).Code);
            Assert.True(await queue.CaptureCommittedAsync(816));
            await Sql("DELETE FROM V44C0203LifecycleQueue WHERE TenantId=816 AND ResultRevision=2");
            Assert.Null(await queue.TryLeaseAsync(816));
            Assert.Equal(0L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleAudit
                WHERE TenantId=816 AND ResultRevision=3 AND AuditKind<>1
                """));
            Assert.True(await queue.CaptureCommittedAsync(816));
            var contenders = await Task.WhenAll(queue.TryLeaseAsync(816), queue.TryLeaseAsync(816));
            var orderedFirst = Assert.Single(contenders.Where(x => x is not null));
            Assert.NotNull(orderedFirst);
            Assert.Equal(2L, orderedFirst.Revision);
            Assert.True(await queue.TryFailAsync(orderedFirst, 0));
            var retryFirst = await queue.TryLeaseAsync(816);
            Assert.NotNull(retryFirst);
            Assert.Equal(2L, retryFirst.Revision);
            Assert.False(await queue.TryAckAsync(orderedFirst));
            Assert.True(await queue.TryAckAsync(retryFirst));
            var orderedSecond = await queue.TryLeaseAsync(816);
            Assert.NotNull(orderedSecond);
            Assert.Equal(3L, orderedSecond.Revision);
            Assert.True(await queue.TryAckAsync(orderedSecond));
            Assert.Null(await queue.TryLeaseAsync(816));

            // First capture must be atomic too: a missing anchor on either
            // receipt rejects the entire INSERT SELECT, including a valid first
            // revision. Other tenants remain independent.
            await Sql("""
                INSERT INTO V44C0203LifecycleState VALUES
                    (817,1,1,UTC_TIMESTAMP(6)),(818,1,1,UTC_TIMESTAMP(6)),
                    (819,1,1,UTC_TIMESTAMP(6))
                """);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(817), Command(817, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "capture-first"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(817), Command(817, Rules.State.Provisioning,
                    Rules.Command.CompleteProvisioning, "capture-second") with
                    { ExpectedRevision = 2 })).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(818), Command(818, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "capture-other"))).Code);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(819), Command(819, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "capture-outage"))).Code);
            await Sql("""
                DELETE FROM V44C0203LifecycleAudit
                WHERE TenantId=817 AND ResultRevision=3 AND AuditKind=1
                """);
            Assert.Equal(StateStore.Status.Unavailable, (await store.ApplyAsync(
                Evidence(817), Command(817, Rules.State.Provisioning,
                    Rules.Command.CompleteProvisioning, "capture-second") with
                    { ExpectedRevision = 2 })).Code);
            Assert.False(await queue.CaptureCommittedAsync(817));
            Assert.Equal(0L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue WHERE TenantId=817
                """));
            Assert.Null(await queue.TryLeaseAsync(817));
            // A direct INSERT cannot manufacture a terminal receipt or copy
            // another tenant's hash, even when a legitimate receipt exists.
            await Assert.ThrowsAsync<MySqlException>(() => Sql("""
                INSERT INTO V44C0203LifecycleQueue
                    (TenantId,ResultRevision,ResultState,ReceiptKeyHash,AckUtc)
                SELECT TenantId,ResultRevision,ResultState,KeyHash,UTC_TIMESTAMP(6)
                FROM V44C0203LifecycleReceipt WHERE TenantId=818
                """));
            await Assert.ThrowsAsync<MySqlException>(() => Sql("""
                INSERT INTO V44C0203LifecycleQueue
                    (TenantId,ResultRevision,ResultState,ReceiptKeyHash)
                SELECT r.TenantId,r.ResultRevision,r.ResultState,other.KeyHash
                FROM V44C0203LifecycleReceipt r
                JOIN V44C0203LifecycleReceipt other
                    ON other.TenantId=817 AND other.ResultRevision=2
                WHERE r.TenantId=818
                """));
            Assert.True(await queue.CaptureCommittedAsync(818));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=818 AND AttemptCount=0 AND AckUtc IS NULL
                """));
            // Restore the deliberately removed fixture anchor, not from the
            // production observer. A mismatching anchor must still reject.
            await Sql("""
                INSERT INTO V44C0203LifecycleAudit
                    (TenantId,ResultRevision,AuditKind,AttemptCount,ResultState,
                     AuditCode,ReceiptKeyHash,LeaseTokenHash,ObservedUtc)
                SELECT TenantId,ResultRevision,1,0,ResultState,'COMMITTED',
                    REPEAT('F',64),NULL,UTC_TIMESTAMP(6)
                FROM V44C0203LifecycleReceipt WHERE TenantId=817 AND ResultRevision=3
                """);
            Assert.Equal(StateStore.Status.Unavailable, (await store.ApplyAsync(
                Evidence(817), Command(817, Rules.State.Provisioning,
                    Rules.Command.CompleteProvisioning, "capture-second") with
                    { ExpectedRevision = 2 })).Code);
            Assert.False(await queue.CaptureCommittedAsync(817));
            Assert.Equal(0L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue WHERE TenantId=817
                """));
            await Sql("""
                UPDATE V44C0203LifecycleAudit a
                JOIN V44C0203LifecycleReceipt r
                    ON r.TenantId=a.TenantId AND r.ResultRevision=a.ResultRevision
                SET a.ReceiptKeyHash=r.KeyHash
                WHERE a.TenantId=817 AND a.ResultRevision=3 AND a.AuditKind=1
                """);
            Assert.Equal(StateStore.Status.Replay, (await store.ApplyAsync(
                Evidence(817), Command(817, Rules.State.Provisioning,
                    Rules.Command.CompleteProvisioning, "capture-second") with
                    { ExpectedRevision = 2 })).Code);
            Assert.True(await queue.CaptureCommittedAsync(817));
            Assert.True(await queue.CaptureCommittedAsync(817));
            Assert.Equal(2L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=817 AND AttemptCount=0
                """));
            Assert.Equal(2L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleAudit WHERE TenantId=817
                """));

            var forbidden = new Audit(() => new OracleConnection(raw), logger);
            Assert.Equal(Audit.Status.Denied,
                (await forbidden.ObserveAsync(812, 2, Audit.Kind.Committed)).Code);
            using var cancelled = new CancellationTokenSource();
            cancelled.Cancel();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                audit.ObserveAsync(812, 2, Audit.Kind.Committed, cancellationToken: cancelled.Token));

            // A missing audit table must roll back the ORIGINAL transaction,
            // not only deny an after-the-fact audit observation.
            await Sql("""
                INSERT INTO V44C0203LifecycleState VALUES
                    (814,1,1,UTC_TIMESTAMP(6)),(815,1,1,UTC_TIMESTAMP(6))
                """);
            Assert.Equal(StateStore.Status.Applied, (await store.ApplyAsync(
                Evidence(814), Command(814, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "failure-audit"))).Code);
            Assert.True(await queue.CaptureCommittedAsync(814));
            var unacked = await queue.TryLeaseAsync(814);
            Assert.NotNull(unacked);
            await Sql("DROP TABLE V44C0203LifecycleAudit");
            // Unlike the old UPDATE-only profile, an entirely new queue row
            // cannot be inserted after the journal disappears.
            Assert.False(await queue.CaptureCommittedAsync(819));
            Assert.Equal(0L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue WHERE TenantId=819
                """));
            Assert.False(await queue.TryAckAsync(unacked));
            Assert.False(await queue.TryFailAsync(unacked, retrySeconds: 0));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=814 AND ResultRevision=2
                  AND LeaseToken IS NOT NULL AND AckUtc IS NULL AND DeadLetterUtc IS NULL
                """));
            Assert.Equal(StateStore.Status.Unavailable, (await store.ApplyAsync(
                Evidence(815), Command(815, Rules.State.Requested,
                    Rules.Command.BeginProvisioning, "failure-store"))).Code);
            Assert.Equal(1L, await Count(
                "SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=815"));
            Assert.Equal(0L, await Count(
                "SELECT COUNT(*) FROM V44C0203LifecycleReceipt WHERE TenantId=815"));
            // Journal outages fail closed with no source, tenant or queue effects.
            Assert.Equal(Audit.Status.Unavailable,
                (await audit.ObserveAsync(812, 2, Audit.Kind.Committed)).Code);
            Assert.Equal(2L, await Count(
                "SELECT Revision FROM V44C0203LifecycleState WHERE TenantId=812"));
            // After DROP of the audit table, MySQL evaluates the installed
            // AFTER UPDATE trigger even on the idempotent no-op update.
            // That journal failure MUST reject capture rather than claim success.
            Assert.False(await queue.CaptureCommittedAsync(812));
            Assert.Equal(1L, await Count("""
                SELECT COUNT(*) FROM V44C0203LifecycleQueue
                WHERE TenantId=812 AND ResultRevision=2 AND AttemptCount=4
                    AND DeadLetterUtc IS NOT NULL AND AckUtc IS NULL
                """));
            Assert.Null(await queue.TryLeaseAsync(812));
            Assert.NotEmpty(logger.Entries);
            foreach (var line in logger.Entries)
            {
                Assert.DoesNotContain("first-a", line);
                Assert.DoesNotContain("first-b", line);
                Assert.DoesNotContain("c0203_m0304_", line);
                Assert.DoesNotContain("811", line);
                Assert.DoesNotContain("812", line);
                Assert.DoesNotContain("813", line);
            }
        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = "DROP DATABASE " + (char)96 + schema + (char)96;
            await drop.ExecuteNonQueryAsync();
        }
    }

    private sealed class ProbeLogger : ILogger<Audit>
    {
        public List<string> Entries { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull =>
            ProbeScope.Instance;
        public bool IsEnabled(LogLevel level) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter) =>
            Entries.Add(formatter(state, exception));

        private sealed class ProbeScope : IDisposable
        {
            public static readonly ProbeScope Instance = new();
            public void Dispose() { }
        }
    }
}
