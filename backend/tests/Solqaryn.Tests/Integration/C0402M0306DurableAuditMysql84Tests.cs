using Microsoft.Extensions.Logging;
using MySql.Data.MySqlClient;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Infrastructure.AutomationV5;
using Rules = Solqaryn.Domain.AutomationV5.C0402ContractDomainRules;
using Service = Solqaryn.Application.AutomationV5.C0402ContractApplicationService;
using Xunit;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0402M0306DurableAuditMysql84Tests
{
    [Fact]
    public async Task ActualMysql84CommitsSanitizedAuditsAndDeniesUnsafeOperations()
    {
        var raw = Environment.GetEnvironmentVariable("C0402_M0306_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var root = new MySqlConnectionStringBuilder(raw);
        if (root.Server != "127.0.0.1" || root.Port != 3306 || root.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        var schema = "c0402_m0306_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync())!);
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = "CREATE DATABASE `" + schema + "`";
            await create.ExecuteNonQueryAsync();
        }
        var isolated = new MySqlConnectionStringBuilder(raw) { Database = schema }
            .ConnectionString;
        try
        {
            await ExecuteAsync(isolated, """
                CREATE TABLE V23C0402ContractAuditIsolated (
                    EventId CHAR(32) NOT NULL PRIMARY KEY,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=InnoDB
                """);
            var sink = new C0402IsolatedMySqlContractAuditSink(
                () => new MySqlConnection(isolated));
            var logger = new TestLogger();
            var preflight = new C0402ContractAuditedPreflight(
                new Service(new Actor(), new Contract()), sink, logger);
            var intent = new Service.ClientIntent(7001, 101, 2,
                Rules.ContractOperation.Suspend,
                new DateTime(2026, 1, 2, 0, 0, 0, DateTimeKind.Utc),
                "private-client-cause-do-not-persist");
            var accepted = await preflight.PrepareAuditedAsync(intent);
            Assert.True(accepted.IsDomainCandidateOnly);
            var denied = await preflight.PrepareAuditedAsync(intent with { TenantHint = 202 });
            Assert.Equal("CLIENT_TENANT_HINT_MISMATCH", denied.Code);
            Assert.False(denied.IsDomainCandidateOnly);
            await using (var inspect = new MySqlConnection(isolated))
            {
                await inspect.OpenAsync();
                await using var query = inspect.CreateCommand();
                query.CommandText = """
                    SELECT OutcomeCode, IsDomainCandidateOnly, EventId
                    FROM V23C0402ContractAuditIsolated
                    ORDER BY IsDomainCandidateOnly DESC
                    """;
                await using var records = await query.ExecuteReaderAsync();
                Assert.True(await records.ReadAsync());
                Assert.Equal(accepted.Code, records.GetString(0));
                Assert.True(records.GetBoolean(1));
                var acceptedEventId = records.GetString(2);
                Assert.True(Guid.TryParseExact(acceptedEventId, "N", out _));
                Assert.Contains(acceptedEventId, logger.Lines[0]);
                Assert.True(await records.ReadAsync());
                Assert.Equal(denied.Code, records.GetString(0));
                Assert.False(records.GetBoolean(1));
                var deniedEventId = records.GetString(2);
                Assert.True(Guid.TryParseExact(deniedEventId, "N", out _));
                Assert.NotEqual(acceptedEventId, deniedEventId);
                Assert.Contains(deniedEventId, logger.Lines[1]);
                Assert.DoesNotContain(acceptedEventId, logger.Lines[1]);
                Assert.DoesNotContain(deniedEventId, logger.Lines[0]);
                Assert.False(await records.ReadAsync());
            }
            Assert.DoesNotContain("private-client-cause", string.Join(";", logger.Lines));
            // MySQL 8.4 regression: disabled logging must not persist a candidate.
            var disabledLogger = new TestLogger { Enabled = false };
            var disabledPreflight = new C0402ContractAuditedPreflight(
                new Service(new Actor(), new Contract()), sink, disabledLogger);
            var logUnavailable = await disabledPreflight.PrepareAuditedAsync(intent);
            Assert.Equal("CONTRACT_STRUCTURED_LOG_UNAVAILABLE", logUnavailable.Code);
            Assert.False(logUnavailable.IsDomainCandidateOnly);
            Assert.Empty(disabledLogger.Lines);
            // An enabled but throwing ILogger must never leave a positive
            // durable candidate behind a negative preflight response.
            var throwingLogger = new TestLogger { Throw = true };
            var throwingPreflight = new C0402ContractAuditedPreflight(
                new Service(new Actor(), new Contract()), sink, throwingLogger);
            var loggerFailure = await throwingPreflight.PrepareAuditedAsync(intent);
            Assert.Equal("CONTRACT_AUDIT_OR_LOG_UNAVAILABLE", loggerFailure.Code);
            Assert.False(loggerFailure.IsDomainCandidateOnly);
            Assert.Empty(throwingLogger.Lines);
            Assert.False(await sink.AppendAsync(
                new C0402ContractAuditEntry("UNAUTHORIZED_EVENT", "OK", true),
                CancellationToken.None));
            Assert.False(await sink.AppendAsync(
                new C0402ContractAuditEntry("C0402_CONTRACT_PREFLIGHT",
                    "private-leak", true), CancellationToken.None));
            // Well-shaped but unknown outcomes must not persist caller data.
            Assert.False(await sink.AppendAsync(
                new C0402ContractAuditEntry("C0402_CONTRACT_PREFLIGHT",
                    "SYNTHETIC_PRIVATE_911", false), CancellationToken.None));
            Assert.False(await new C0402IsolatedMySqlContractAuditSink(
                () => new MySqlConnection(raw)).AppendAsync(
                new C0402ContractAuditEntry("C0402_CONTRACT_PREFLIGHT",
                    denied.Code, false), CancellationToken.None));
            // R2 adversarial audit-integrity invariant: no false-positive
            // candidate or disguised denied candidate may reach durable MySQL.
            Assert.False(await sink.AppendAsync(
                new C0402ContractAuditEntry("C0402_CONTRACT_PREFLIGHT",
                    "LIVE_SERVER_JWT_RBAC_MEMBERSHIP_REQUIRED", true),
                CancellationToken.None));
            Assert.False(await sink.AppendAsync(
                new C0402ContractAuditEntry("C0402_CONTRACT_PREFLIGHT",
                    "REAL_AUTHORIZED_ATOMIC_TRANSACTION_AND_POLICY_STILL_REQUIRED",
                    false), CancellationToken.None));
            await using (var verify = new MySqlConnection(isolated))
            {
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                Assert.Equal(2L, Convert.ToInt64(await count.ExecuteScalarAsync()));
            }
            await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
                await sink.AppendAsync(new C0402ContractAuditEntry(
                    "C0402_CONTRACT_PREFLIGHT", accepted.Code, true),
                    new CancellationToken(true)));
            // Exercise the real MySQL sink at its connection boundary, not a
            // synthetic success. Cancellation must win even if the factory
            // reports a generic provider error or returns an unopened connection.
            using (var cancelledFactory = new CancellationTokenSource())
            {
                var interrupted = new C0402IsolatedMySqlContractAuditSink(() =>
                {
                    cancelledFactory.Cancel();
                    throw new InvalidOperationException("private-factory-failure");
                });
                var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
                    await interrupted.AppendAsync(new C0402ContractAuditEntry(
                        "C0402_CONTRACT_PREFLIGHT", accepted.Code, true),
                        cancelledFactory.Token));
                Assert.Equal(cancelledFactory.Token, error.CancellationToken);
            }
            using (var cancelledConnection = new CancellationTokenSource())
            {
                var interrupted = new C0402IsolatedMySqlContractAuditSink(() =>
                {
                    cancelledConnection.Cancel();
                    return new MySqlConnection(isolated);
                });
                var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
                    await interrupted.AppendAsync(new C0402ContractAuditEntry(
                        "C0402_CONTRACT_PREFLIGHT", accepted.Code, true),
                        cancelledConnection.Token));
                Assert.Equal(cancelledConnection.Token, error.CancellationToken);
            }
            // The existing physical row count below also proves that neither
            // cancelled factory path inserted an extra audit row.

            // A lost acknowledgement must be recoverable by replaying the
            // very same server-generated event, not by rewriting audit history.
            var replay = new C0402ContractAuditEntry(
                "C0402_CONTRACT_PREFLIGHT", denied.Code, false);
            Assert.True(await sink.AppendAsync(replay, CancellationToken.None));
            Assert.True(await sink.AppendAsync(replay, CancellationToken.None));
            var collision = replay with { OutcomeCode = "LIVE_SERVER_JWT_RBAC_MEMBERSHIP_REQUIRED" };
            Assert.Equal(replay.EventId, collision.EventId);
            Assert.NotEqual(replay.OutcomeCode, collision.OutcomeCode);
            Assert.False(await sink.AppendAsync(collision, CancellationToken.None));
            var forgedCandidate = replay with
            {
                OutcomeCode = accepted.Code,
                IsDomainCandidateOnly = true
            };
            Assert.Equal(replay.EventId, forgedCandidate.EventId);
            Assert.False(await sink.AppendAsync(forgedCandidate, CancellationToken.None));

            // Independent connections race on the same primary key; both
            // exact acknowledgements are valid, but only one record may exist.
            var concurrent = new C0402ContractAuditEntry(
                "C0402_CONTRACT_PREFLIGHT", denied.Code, false);
            var otherSink = new C0402IsolatedMySqlContractAuditSink(
                () => new MySqlConnection(isolated));
            var outcomes = await Task.WhenAll(
                sink.AppendAsync(concurrent, CancellationToken.None).AsTask(),
                otherSink.AppendAsync(concurrent, CancellationToken.None).AsTask());
            Assert.All(outcomes, value => Assert.True(value));
            await using (var verifyReplay = new MySqlConnection(isolated))
            {
                await verifyReplay.OpenAsync();
                await using var count = verifyReplay.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                Assert.Equal(4L, Convert.ToInt64(await count.ExecuteScalarAsync()));
                await using var original = verifyReplay.CreateCommand();
                original.CommandText = """
                    SELECT EventCode, OutcomeCode, IsDomainCandidateOnly
                    FROM V23C0402ContractAuditIsolated
                    WHERE EventId = @id
                    """;
                original.Parameters.AddWithValue("@id", replay.EventId);
                await using var row = await original.ExecuteReaderAsync();
                Assert.True(await row.ReadAsync());
                Assert.Equal(replay.EventCode, row.GetString(0));
                Assert.Equal(replay.OutcomeCode, row.GetString(1));
                Assert.False(row.GetBoolean(2));
                Assert.False(await row.ReadAsync());
            }
            await ExecuteAsync(isolated, "DROP TABLE V23C0402ContractAuditIsolated");
            var failClosed = await preflight.PrepareAuditedAsync(intent);
            Assert.Equal("CONTRACT_AUDIT_SINK_UNAVAILABLE", failClosed.Code);
            Assert.False(failClosed.IsDomainCandidateOnly);
            Assert.Equal(3, logger.Lines.Count);

            // Same schema and table name are insufficient for a durable audit:
            // a nontransactional table or an updatable view must not be written.
            await ExecuteAsync(isolated, """
                CREATE TABLE V23C0402ContractAuditIsolated (
                    EventId CHAR(32) NOT NULL PRIMARY KEY,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=MyISAM
                """);
            var nonTransactional = await preflight.PrepareAuditedAsync(intent);
            Assert.Equal("CONTRACT_AUDIT_SINK_UNAVAILABLE", nonTransactional.Code);
            Assert.False(nonTransactional.IsDomainCandidateOnly);
            await using (var verify = new MySqlConnection(isolated))
            {
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
            }
            await ExecuteAsync(isolated, "DROP TABLE V23C0402ContractAuditIsolated");
            await ExecuteAsync(isolated, """
                CREATE TABLE V23C0402BackingAudit (
                    EventId CHAR(32) NOT NULL PRIMARY KEY,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=InnoDB
                """);
            await ExecuteAsync(isolated, """
                CREATE VIEW V23C0402ContractAuditIsolated AS
                SELECT EventId, EventCode, OutcomeCode, IsDomainCandidateOnly, OccurredUtc
                FROM V23C0402BackingAudit
                """);
            var viewDenied = await preflight.PrepareAuditedAsync(intent);
            Assert.Equal("CONTRACT_AUDIT_SINK_UNAVAILABLE", viewDenied.Code);
            Assert.False(viewDenied.IsDomainCandidateOnly);
            await using (var verify = new MySqlConnection(isolated))
            {
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402BackingAudit";
                Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
            }

            // An InnoDB base table without the exact EventId primary key is
            // not a replay boundary. An absent or composite key can admit
            // duplicate events or conflicting outcomes for the same EventId.
            await ExecuteAsync(isolated, "DROP VIEW V23C0402ContractAuditIsolated");
            await ExecuteAsync(isolated, """
                CREATE TABLE V23C0402ContractAuditIsolated (
                    EventId CHAR(32) NOT NULL,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=InnoDB
                """);

            async Task AssertUnsafeReplayStorageDenied()
            {
                Assert.False(await sink.AppendAsync(replay, CancellationToken.None));
                Assert.False(await sink.AppendAsync(replay, CancellationToken.None));
                Assert.False(await sink.AppendAsync(collision, CancellationToken.None));
                await using var verify = new MySqlConnection(isolated);
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
            }

            await AssertUnsafeReplayStorageDenied();
            await ExecuteAsync(isolated, """
                ALTER TABLE V23C0402ContractAuditIsolated
                ADD PRIMARY KEY (EventId, OutcomeCode)
                """);
            await AssertUnsafeReplayStorageDenied();

            // Restore the supported fixture only; replay again must be
            // acknowledged once durably, with a conflicting outcome denied.
            await ExecuteAsync(isolated, """
                ALTER TABLE V23C0402ContractAuditIsolated
                DROP PRIMARY KEY, ADD PRIMARY KEY (EventId)
                """);
            // The isolated append-only contract cannot accept triggers:
            // a BEFORE trigger can alter an acknowledged event, and an AFTER
            // trigger can perform a nontransactional write even if we roll back.
            await ExecuteAsync(isolated, """
                CREATE TRIGGER V23C0402RewriteAudit
                BEFORE INSERT ON V23C0402ContractAuditIsolated
                FOR EACH ROW SET NEW.OutcomeCode = 'SERVER_PREFLIGHT_UNAVAILABLE'
                """);
            await AssertUnsafeReplayStorageDenied();
            await ExecuteAsync(isolated, "DROP TRIGGER V23C0402RewriteAudit");
            await ExecuteAsync(isolated, """
                CREATE TABLE V23C0402AuditSideEffect (Marker INT NOT NULL)
                ENGINE=MyISAM
                """);
            await ExecuteAsync(isolated, """
                CREATE TRIGGER V23C0402WriteSideEffect
                AFTER INSERT ON V23C0402ContractAuditIsolated
                FOR EACH ROW INSERT INTO V23C0402AuditSideEffect VALUES (1)
                """);
            await AssertUnsafeReplayStorageDenied();
            await using (var verify = new MySqlConnection(isolated))
            {
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402AuditSideEffect";
                Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
            }
            await ExecuteAsync(isolated, "DROP TRIGGER V23C0402WriteSideEffect");

            // A same-name transactional table may silently lose the UTC
            // timestamp's time-of-day or fractional precision. Reject it
            // before insert, including nullable timestamps.
            foreach (var unsafeType in new[] { "DATE NOT NULL", "DATETIME(0) NOT NULL", "DATETIME(6) NULL" })
            {
                await ExecuteAsync(isolated,
                    "ALTER TABLE V23C0402ContractAuditIsolated MODIFY OccurredUtc " + unsafeType);
                await AssertUnsafeReplayStorageDenied();
            }
            await ExecuteAsync(isolated,
                "ALTER TABLE V23C0402ContractAuditIsolated MODIFY OccurredUtc DATETIME(6) NOT NULL");

            async Task<DateTime> ReadOccurredUtcAsync()
            {
                await using var verify = new MySqlConnection(isolated);
                await verify.OpenAsync();
                await using var read = verify.CreateCommand();
                read.CommandText = "SELECT OccurredUtc FROM V23C0402ContractAuditIsolated WHERE EventId = @id";
                read.Parameters.AddWithValue("@id", replay.EventId);
                return Assert.IsType<DateTime>(await read.ExecuteScalarAsync());
            }

            var beforeInsert = DateTime.UtcNow;
            Assert.True(await sink.AppendAsync(replay, CancellationToken.None));
            var afterInsert = DateTime.UtcNow;
            var firstTimestamp = await ReadOccurredUtcAsync();
            Assert.InRange(firstTimestamp.Ticks, beforeInsert.Ticks - 9, afterInsert.Ticks);
            Assert.Equal(0L, firstTimestamp.Ticks % 10);
            Assert.True(await sink.AppendAsync(replay, CancellationToken.None));
            Assert.Equal(firstTimestamp.Ticks, (await ReadOccurredUtcAsync()).Ticks);
            Assert.False(await sink.AppendAsync(collision, CancellationToken.None));
            Assert.Equal(firstTimestamp.Ticks, (await ReadOccurredUtcAsync()).Ticks);

            // MySQL BOOLEAN is TINYINT(1), not a two-value enum. A corrupt
            // candidate flag of 2 must not be acknowledged as a true replay.
            var corrupt = new C0402ContractAuditEntry(
                "C0402_CONTRACT_PREFLIGHT", accepted.Code, true);
            await using (var inject = new MySqlConnection(isolated))
            {
                await inject.OpenAsync();
                await using var insert = inject.CreateCommand();
                insert.CommandText = """
                    INSERT INTO V23C0402ContractAuditIsolated
                    (EventId, EventCode, OutcomeCode, IsDomainCandidateOnly, OccurredUtc)
                    VALUES (@id, @event, @outcome, 2, UTC_TIMESTAMP(6))
                    """;
                insert.Parameters.AddWithValue("@id", corrupt.EventId);
                insert.Parameters.AddWithValue("@event", corrupt.EventCode);
                insert.Parameters.AddWithValue("@outcome", corrupt.OutcomeCode);
                Assert.Equal(1, await insert.ExecuteNonQueryAsync());
            }
            Assert.False(await sink.AppendAsync(corrupt, CancellationToken.None));
            await using (var verify = new MySqlConnection(isolated))
            {
                await verify.OpenAsync();
                await using var count = verify.CreateCommand();
                count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                Assert.Equal(2L, Convert.ToInt64(await count.ExecuteScalarAsync()));
                await using var flag = verify.CreateCommand();
                flag.CommandText = """
                    SELECT CAST(IsDomainCandidateOnly AS SIGNED)
                    FROM V23C0402ContractAuditIsolated WHERE EventId = @id
                    """;
                flag.Parameters.AddWithValue("@id", corrupt.EventId);
                Assert.Equal(2L, Convert.ToInt64(await flag.ExecuteScalarAsync()));
            }

            // Reproduce a pooled session carrying a same-name temporary
            // table, then prove the audit is committed to the permanent table.
            var contaminated = new MySqlConnectionStringBuilder(isolated)
            {
                Pooling = true,
                ConnectionReset = false,
                MaximumPoolSize = 1,
                MinimumPoolSize = 0
            }.ConnectionString;
            await ExecuteAsync(contaminated, """
                CREATE TEMPORARY TABLE V23C0402ContractAuditIsolated (
                    EventId CHAR(32) NOT NULL PRIMARY KEY,
                    EventCode VARCHAR(64) NOT NULL,
                    OutcomeCode VARCHAR(96) NOT NULL,
                    IsDomainCandidateOnly BOOLEAN NOT NULL,
                    OccurredUtc DATETIME(6) NOT NULL
                ) ENGINE=InnoDB
                """);
            try
            {
                await using (var probe = new MySqlConnection(contaminated))
                {
                    await probe.OpenAsync();
                    await using var count = probe.CreateCommand();
                    count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                    Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
                }
                var cleanSettings = new MySqlConnectionStringBuilder(isolated)
                {
                    Pooling = false
                };
                var independentEvent = new C0402ContractAuditEntry(
                    "C0402_CONTRACT_PREFLIGHT", denied.Code, false);
                var isolatedSink = new C0402IsolatedMySqlContractAuditSink(
                    () => new MySqlConnection(contaminated));
                Assert.True(await isolatedSink.AppendAsync(independentEvent, CancellationToken.None));
                Assert.True(await isolatedSink.AppendAsync(independentEvent, CancellationToken.None));
                await using (var durable = new MySqlConnection(cleanSettings.ConnectionString))
                {
                    await durable.OpenAsync();
                    await using var read = durable.CreateCommand();
                    read.CommandText = """
                        SELECT COUNT(*) FROM V23C0402ContractAuditIsolated
                        WHERE EventId = @id AND OutcomeCode = @outcome
                        """;
                    read.Parameters.AddWithValue("@id", independentEvent.EventId);
                    read.Parameters.AddWithValue("@outcome", independentEvent.OutcomeCode);
                    Assert.Equal(1L, Convert.ToInt64(await read.ExecuteScalarAsync()));
                }
                await using (var probe = new MySqlConnection(contaminated))
                {
                    await probe.OpenAsync();
                    await using var count = probe.CreateCommand();
                    count.CommandText = "SELECT COUNT(*) FROM V23C0402ContractAuditIsolated";
                    Assert.Equal(0L, Convert.ToInt64(await count.ExecuteScalarAsync()));
                }
            }
            finally
            {
                await ExecuteAsync(contaminated,
                    "DROP TEMPORARY TABLE IF EXISTS V23C0402ContractAuditIsolated");
            }
        }
        finally
        {
            await using var cleanup = admin.CreateCommand();
            cleanup.CommandText = "DROP DATABASE `" + schema + "`";
            await cleanup.ExecuteNonQueryAsync();
        }
    }

    private static async Task ExecuteAsync(string connectionString, string sql)
    {
        await using var db = new MySqlConnection(connectionString);
        await db.OpenAsync();
        await using var cmd = db.CreateCommand();
        cmd.CommandText = sql;
        await cmd.ExecuteNonQueryAsync();
    }

    private sealed class Actor : IC0402VerifiedContractActorSource
    {
        public ValueTask<Service.VerifiedServerActor?> ReadCurrentAsync(
            CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            return ValueTask.FromResult<Service.VerifiedServerActor?>(
                new(new Rules.VerifiedActor(101, 911, true, true, true, false),
                    true, true, true, true));
        }
    }

    private sealed class Contract : IC0402VerifiedContractSnapshotSource
    {
        public ValueTask<Service.VerifiedContractContext?> ReadOwnedAsync(
            int tenant, long id, CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            if (tenant != 101 || id != 7001)
                return ValueTask.FromResult<Service.VerifiedContractContext?>(null);
            return ValueTask.FromResult<Service.VerifiedContractContext?>(
                new(new Rules.ContractSnapshot(101, 7001, Rules.ContractState.Active, 2,
                    new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc), null),
                    new Rules.CommercialEvidence(true, true, true, true, true, true, true),
                    true, true, true, true));
        }
    }

    private sealed class TestLogger : ILogger<C0402ContractAuditedPreflight>
    {
        public List<string> Lines { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool Enabled { get; init; } = true;
        public bool Throw { get; init; }
        public bool IsEnabled(LogLevel level) => Enabled;
        public void Log<TState>(LogLevel level, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (Throw) throw new InvalidOperationException("private-logger-secret");
            Lines.Add(formatter(state, exception));
        }
    }
}
