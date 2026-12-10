using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using MySql.Data.MySqlClient;
using Rules = Solqaryn.Domain.AutomationV5.V5TenantLifecycleDomainRules;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// C02-03.M03.04: physical MySQL 8.4 isolated lifecycle rehearsal.
/// No AppDbContext, live Empresa writes, DI, endpoints, grants, or provider effects.
/// A trusted evidence snapshot is a precondition for this isolated adapter, NOT
/// proof of a live JWT or authorization to activate a commercial lifecycle.
/// </summary>
public sealed class C0203IsolatedLifecycleStore(Func<DbConnection> factory, bool requireAuditedProfile = false)
{
    private readonly Func<DbConnection> _factory = factory ?? throw new ArgumentNullException(nameof(factory));

    public const string StateSchemaSql = """
        CREATE TABLE V44C0203LifecycleState (
            TenantId INT NOT NULL PRIMARY KEY,
            LifecycleState INT NOT NULL,
            Revision BIGINT NOT NULL,
            UpdatedUtc DATETIME(6) NOT NULL,
            CHECK (TenantId > 0 AND LifecycleState BETWEEN 1 AND 7 AND Revision > 0)
        ) ENGINE=InnoDB
        """;
    public const string ReceiptSchemaSql = """
        CREATE TABLE V44C0203LifecycleReceipt (
            ActorId INT NOT NULL, KeyHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            TenantId INT NOT NULL, PayloadHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            OperationId INT NOT NULL, SourceState INT NOT NULL, SourceRevision BIGINT NOT NULL,
            ResultState INT NOT NULL, ResultRevision BIGINT NOT NULL, OccurredUtc DATETIME(6) NOT NULL,
            PRIMARY KEY (ActorId, KeyHash),
            UNIQUE KEY UX_C0203_TenantRevision (TenantId, ResultRevision),
            CONSTRAINT FK_C0203_ReceiptState FOREIGN KEY (TenantId)
                REFERENCES V44C0203LifecycleState(TenantId) ON DELETE RESTRICT,
            CHECK (ActorId > 0 AND OperationId BETWEEN 1 AND 8 AND SourceState BETWEEN 1 AND 7
                AND ResultState BETWEEN 1 AND 7 AND SourceRevision > 0 AND ResultRevision > SourceRevision)
        ) ENGINE=InnoDB
        """;

    public enum Status { Denied, Missing, Stale, Conflict, Applied, Replay, Unavailable }
    public readonly record struct Result(Status Code, Rules.State? State = null, long? Revision = null)
    {
        public bool AuthorizesLiveTenantMutation => false;
        public bool GrantsPlatformPermission => false;
        public bool CertifiesLiveJwtOrPolicy => false;
    }

    public async Task<Result> ApplyAsync(Rules.TrustedPlatformEvidence? trusted,
        Rules.ProposedLifecycleCommand? intent, CancellationToken token = default)
    {
        token.ThrowIfCancellationRequested();
        if (trusted is null || intent is null ||
            !PositiveId(trusted.ActorId, out var actor) ||
            !PositiveId(intent.RequestedTenantId, out var tenant) ||
            !string.Equals(trusted.VerifiedTargetTenantId, intent.RequestedTenantId, StringComparison.Ordinal) ||
            intent.ExpectedRevision <= 0 || intent.ExpectedRevision == long.MaxValue ||
            Rules.Evaluate(trusted with
            {
                PersistedState = intent.ExpectedSourceState,
                PersistedRevision = intent.ExpectedRevision
            }, intent).Code != "VERIFIED_PRECONDITIONS_REQUIRE_APPLICATION_CAS")
            return new(Status.Denied);

        // Only hashes of validated opaque values are persisted; no raw key, JWT,
        // caller payload, DSN or provider error is written into the audit receipt.
        var keyHash = Hash(intent.IdempotencyKey!);
        var payloadHash = Hash(intent.PayloadFingerprint!);
        try
        {
            await using var db = _factory();
            if (db is not MySqlConnection mysql || db.State != ConnectionState.Closed ||
                !IsIsolated(mysql.ConnectionString))
                return new(Status.Denied);
            await db.OpenAsync(token);
            if (!db.ServerVersion.StartsWith("8.4.", StringComparison.Ordinal))
                return new(Status.Denied);
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, token);
            if (requireAuditedProfile && !await C0203IsolatedLifecycleAuditTrail.VerifyProfileAsync(db, tx, token))
                return new(Status.Unavailable);

            // Lock the tenant row before lookup/transition; concurrent identical
            // requests wait, then read the committed immutable receipt.
            Rules.State current;
            long revision;
            await using (var cmd = Sql(db, tx, """
                SELECT LifecycleState, Revision FROM V44C0203LifecycleState
                WHERE TenantId=@tenant FOR UPDATE
                """, ("@tenant", tenant)))
            await using (var rows = await cmd.ExecuteReaderAsync(token))
            {
                if (!await rows.ReadAsync(token)) return new(Status.Missing);
                current = (Rules.State)rows.GetInt32(0);
                revision = rows.GetInt64(1);
            }
            if (!Enum.IsDefined(current) || revision <= 0) return new(Status.Unavailable);

            Result? replay = null;
            await using (var cmd = Sql(db, tx, """
                SELECT TenantId, PayloadHash, OperationId, SourceState, SourceRevision,
                       ResultState, ResultRevision FROM V44C0203LifecycleReceipt
                WHERE ActorId=@actor AND KeyHash=@key
                """, ("@actor", actor), ("@key", keyHash)))
            await using (var rows = await cmd.ExecuteReaderAsync(token))
            {
                if (await rows.ReadAsync(token))
                {
                    if (rows.GetInt32(0) != tenant ||
                        !string.Equals(rows.GetString(1), payloadHash, StringComparison.Ordinal) ||
                        rows.GetInt32(2) != (int)intent.Operation ||
                        rows.GetInt32(3) != (int)intent.ExpectedSourceState ||
                        rows.GetInt64(4) != intent.ExpectedRevision)
                        return new(Status.Conflict);
                    var committedState = (Rules.State)rows.GetInt32(5);
                    var committedRevision = rows.GetInt64(6);
                    token.ThrowIfCancellationRequested();
                    replay = Enum.IsDefined(committedState) && committedRevision == intent.ExpectedRevision + 1
                        && revision >= committedRevision && (revision != committedRevision || current == committedState)
                        ? new Result(Status.Replay, committedState, committedRevision) : new Result(Status.Unavailable);
                }
            }

            if (replay is { } previous)
            {
                if (requireAuditedProfile && previous.Code == Status.Replay &&
                    (previous.Revision is not long replayRevision || previous.State is not Rules.State replayState ||
                    !await C0203IsolatedLifecycleAuditTrail.HasCommittedAnchorAsync(db, tx,
                        tenant, replayRevision, (int)replayState, keyHash, token)))
                    return new(Status.Unavailable);
                return previous;
            }

            var snapshot = trusted with { PersistedState = current, PersistedRevision = revision };
            if (intent.Operation is Rules.Command.MarkRepairableFailure or Rules.Command.ResumeProvisioning)
            {
                // A durable checkpoint is not a boolean from the caller: require
                // the exact tenant/state/revision receipt of the preceding step.
                await using var checkpoint = Sql(db, tx, """
                    SELECT COUNT(*) FROM V44C0203LifecycleReceipt
                    WHERE TenantId=@tenant AND ResultRevision=@revision AND ResultState=@state
                    AND ((@state=2 AND OperationId IN (1,8)) OR (@state=7 AND OperationId=7))
                    """, ("@tenant", tenant), ("@revision", revision), ("@state", (int)current));
                var hasCheckpoint = Convert.ToInt64(await checkpoint.ExecuteScalarAsync(token),
                    CultureInfo.InvariantCulture) == 1;
                snapshot = snapshot with
                { DurableRecoveryCheckpointVerified = snapshot.DurableRecoveryCheckpointVerified && hasCheckpoint };
            }

            var verdict = Rules.Evaluate(snapshot, intent);
            if (verdict.Code == "STALE_LIFECYCLE_STATE_OR_REVISION") return new(Status.Stale);
            if (verdict.Code != "VERIFIED_PRECONDITIONS_REQUIRE_APPLICATION_CAS")
                return new(Status.Denied);
            var next = NextState(intent.Operation);
            var nextRevision = checked(revision + 1);

            await using (var change = Sql(db, tx, """
                UPDATE V44C0203LifecycleState
                SET LifecycleState=@next, Revision=@nextRevision, UpdatedUtc=UTC_TIMESTAMP(6)
                WHERE TenantId=@tenant AND LifecycleState=@source AND Revision=@revision
                """, ("@next", (int)next), ("@nextRevision", nextRevision),
                ("@tenant", tenant), ("@source", (int)current), ("@revision", revision)))
            {
                if (await change.ExecuteNonQueryAsync(token) != 1) return new(Status.Stale);
            }
            // Receipt doubles as the append-only transition audit. An insertion
            // failure (including the global actor/key uniqueness race) rolls
            // back the state change. No live side effects are possible.
            await using (var audit = Sql(db, tx, """
                INSERT INTO V44C0203LifecycleReceipt
                    (ActorId, KeyHash, TenantId, PayloadHash, OperationId, SourceState,
                     SourceRevision, ResultState, ResultRevision, OccurredUtc)
                VALUES (@actor, @key, @tenant, @payload, @op, @source,
                        @revision, @next, @nextRevision, UTC_TIMESTAMP(6))
                """, ("@actor", actor), ("@key", keyHash), ("@tenant", tenant),
                ("@payload", payloadHash), ("@op", (int)intent.Operation),
                ("@source", (int)current), ("@revision", revision),
                ("@next", (int)next), ("@nextRevision", nextRevision)))
            {
                if (await audit.ExecuteNonQueryAsync(token) != 1) return new(Status.Unavailable);
            }
            token.ThrowIfCancellationRequested();
            await tx.CommitAsync(token);
            return new(Status.Applied, next, nextRevision);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
        catch (MySqlException ex) when (ex.Number == 1062) { return new(Status.Conflict); }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // An uncertain commit is reconciled only by retrying the exact
            // immutable key against durable readback; never guess success.
            return new(Status.Unavailable);
        }
    }

    private static Rules.State NextState(Rules.Command operation) => operation switch
    {
        Rules.Command.BeginProvisioning or Rules.Command.ResumeProvisioning => Rules.State.Provisioning,
        Rules.Command.CompleteProvisioning or Rules.Command.Reactivate => Rules.State.Active,
        Rules.Command.Suspend => Rules.State.Suspended,
        Rules.Command.Archive => Rules.State.Archived,
        Rules.Command.LogicalDelete => Rules.State.LogicalDeleted,
        Rules.Command.MarkRepairableFailure => Rules.State.RepairableFailure,
        _ => throw new InvalidOperationException("INVALID_LIFECYCLE_OPERATION")
    };

    private static DbCommand Sql(DbConnection db, DbTransaction tx, string statement,
        params (string Name, object Value)[] parameters)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = statement;
        foreach (var (name, value) in parameters)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = name;
            p.Value = value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }

    private static bool PositiveId(string? value, out int id) =>
        int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out id) && id > 0 &&
        string.Equals(value, id.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal);

    private static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    private static bool IsIsolated(string connectionString)
    {
        var info = new MySqlConnectionStringBuilder(connectionString);
        const string prefix = "c0203_m0304_";
        var schema = info.Database;
        return info.Server == "127.0.0.1" && info.Port == 3306 && info.UserID == "root" &&
            schema is not null && schema.Length == prefix.Length + 32 &&
            schema.StartsWith(prefix, StringComparison.Ordinal) &&
            schema[prefix.Length..].All(Uri.IsHexDigit);
    }
}
