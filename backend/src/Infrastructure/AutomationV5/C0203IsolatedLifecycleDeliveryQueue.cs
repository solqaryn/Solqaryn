using System.Data;
using System.Data.Common;
using MySql.Data.MySqlClient;
using Rules = Solqaryn.Domain.AutomationV5.V5TenantLifecycleDomainRules;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// C02-03.M03.05: durable, isolated MySQL delivery queue for already committed
/// C02-03.M03.04 lifecycle receipts. This class has no DI registration, worker
/// scheduler, provider client, live tenant writes or platform authorization.
/// A lease is never a permission to execute commercial side effects.
/// </summary>
public sealed class C0203IsolatedLifecycleDeliveryQueue(Func<DbConnection> factory, bool requireAuditedProfile = false)
{
    private readonly Func<DbConnection> _factory = factory ?? throw new ArgumentNullException(nameof(factory));
    private const int MaxAttempts = 4;

    public const string QueueSchemaSql = """
        CREATE TABLE V44C0203LifecycleQueue (
            TenantId INT NOT NULL,
            ResultRevision BIGINT NOT NULL,
            ResultState INT NOT NULL,
            ReceiptKeyHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            AttemptCount INT NOT NULL DEFAULT 0,
            LeaseToken CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
            LastLeaseTokenHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
            LeaseUntilUtc DATETIME(6) NULL,
            NextAttemptUtc DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
            AckUtc DATETIME(6) NULL,
            DeadLetterUtc DATETIME(6) NULL,
            CreatedUtc DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
            PRIMARY KEY (TenantId, ResultRevision),
            INDEX IX_C0203_QueueDue (TenantId, AckUtc, DeadLetterUtc, NextAttemptUtc),
            CONSTRAINT FK_C0203_QueueCommittedReceipt FOREIGN KEY (TenantId, ResultRevision)
                REFERENCES V44C0203LifecycleReceipt(TenantId, ResultRevision) ON DELETE RESTRICT,
            CHECK (TenantId > 0 AND ResultRevision > 0 AND ResultState BETWEEN 1 AND 7),
            CHECK (AttemptCount BETWEEN 0 AND 4),
            CHECK ((AttemptCount=0 AND LastLeaseTokenHash IS NULL) OR
                   (AttemptCount BETWEEN 1 AND 4 AND LastLeaseTokenHash IS NOT NULL))
        ) ENGINE=InnoDB
        """;

    public sealed record Lease(int TenantId, long Revision, Rules.State TargetState, int Attempt,
        string Token)
    {
        public bool AuthorizesLiveTenantMutation => false;
        public bool GrantsPlatformPermission => false;
        public bool CertifiesSignedJwtOrPolicy => false;
    }

    /// <summary>
    /// Materialize only immutable committed audit receipts into the same-tenant
    /// outbox. No caller-provided event body or routing/permission is accepted.
    /// Repeated scans cannot enqueue a duplicate event.
    /// </summary>
    public async Task<bool> CaptureCommittedAsync(int tenantId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (tenantId <= 0) return false;
        try
        {
            await using var db = _factory();
            if (!IsIsolated(db)) return false;
            await db.OpenAsync(cancellationToken);
            if (!IsMysql84(db)) return false;
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
            if (requireAuditedProfile && !await C0203IsolatedLifecycleAuditTrail.VerifyProfileAsync(db, tx, cancellationToken))
                return false;
            await using var cmd = Sql(db, tx, """
                INSERT INTO V44C0203LifecycleQueue
                    (TenantId, ResultRevision, ResultState, ReceiptKeyHash)
                SELECT r.TenantId, r.ResultRevision, r.ResultState, r.KeyHash
                FROM V44C0203LifecycleReceipt AS r
                WHERE r.TenantId=@tenant AND r.ResultRevision>0
                ON DUPLICATE KEY UPDATE
                    AttemptCount=V44C0203LifecycleQueue.AttemptCount
                """, ("@tenant", tenantId));
            await cmd.ExecuteNonQueryAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            return true;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { return false; }
    }

    /// <summary>
    /// Claim only this tenant's next due committed receipt, with a server-time
    /// lease and a fencing token. FOR UPDATE serializes competing consumers.
    /// </summary>
    public async Task<Lease?> TryLeaseAsync(int tenantId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (tenantId <= 0) return null;
        try
        {
            await using var db = _factory();
            if (!IsIsolated(db)) return null;
            await db.OpenAsync(cancellationToken);
            if (!IsMysql84(db)) return null;
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
            if (requireAuditedProfile && !await C0203IsolatedLifecycleAuditTrail.VerifyProfileAsync(db, tx, cancellationToken))
                return null;

            // EXPIRED_FOURTH_LEASE: a crashed worker cannot call TryFailAsync.
            // Quarantine its exhausted final lease durably before selecting work,
            // including an exhausted unleased row left by a previous interruption.
            await using (var quarantine = Sql(db, tx, """
                UPDATE V44C0203LifecycleQueue
                SET DeadLetterUtc=UTC_TIMESTAMP(6), LeaseToken=NULL, LeaseUntilUtc=NULL
                WHERE TenantId=@tenant AND AckUtc IS NULL AND DeadLetterUtc IS NULL
                  AND AttemptCount>=@maxAttempts
                  AND (LeaseUntilUtc IS NULL OR LeaseUntilUtc<=UTC_TIMESTAMP(6))
                """, ("@tenant", tenantId), ("@maxAttempts", MaxAttempts)))
            {
                await quarantine.ExecuteNonQueryAsync(cancellationToken);
            }

            // Select the OLDEST unresolved revision first, not just the oldest
            // due revision. If it is leased or backing off, later revisions must
            // wait; otherwise consumers can observe tenant states out of order.
            long revision = 0;
            Rules.State state = default;
            int attempts = 0;
            bool due = false;
            bool leaseReleased = false;
            await using (var command = Sql(db, tx, """
                SELECT ResultRevision, ResultState, AttemptCount,
                    CASE WHEN NextAttemptUtc<=UTC_TIMESTAMP(6) THEN 1 ELSE 0 END,
                    CASE WHEN LeaseUntilUtc IS NULL OR LeaseUntilUtc<=UTC_TIMESTAMP(6)
                        THEN 1 ELSE 0 END
                FROM V44C0203LifecycleQueue
                WHERE TenantId=@tenant AND AckUtc IS NULL AND DeadLetterUtc IS NULL
                ORDER BY ResultRevision LIMIT 1 FOR UPDATE
                """, ("@tenant", tenantId)))
            await using (var rows = await command.ExecuteReaderAsync(cancellationToken))
            {
                if (await rows.ReadAsync(cancellationToken))
                {
                    revision = rows.GetInt64(0);
                    state = (Rules.State)rows.GetInt32(1);
                    attempts = rows.GetInt32(2);
                    due = Convert.ToInt32(rows.GetValue(3)) == 1;
                    leaseReleased = Convert.ToInt32(rows.GetValue(4)) == 1;
                }
            }
            if (!Enum.IsDefined(state) || revision <= 0 || attempts < 0 ||
                attempts >= MaxAttempts || !due || !leaseReleased)
            {
                // Commit even when nothing can be leased: otherwise an expired
                // final attempt's dead-letter update is silently rolled back.
                await tx.CommitAsync(cancellationToken);
                return null;
            }
            var token = Guid.NewGuid().ToString("N");
            await using var assign = Sql(db, tx, """
                UPDATE V44C0203LifecycleQueue
                SET AttemptCount=AttemptCount+1,
                    LeaseToken=@token,
                    LastLeaseTokenHash=UPPER(SHA2(@token,256)),
                    LeaseUntilUtc=DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 30 SECOND)
                WHERE TenantId=@tenant AND ResultRevision=@revision
                  AND AckUtc IS NULL AND DeadLetterUtc IS NULL AND AttemptCount=@previous
                """, ("@token", token), ("@tenant", tenantId), ("@revision", revision),
                ("@previous", attempts));
            if (await assign.ExecuteNonQueryAsync(cancellationToken) != 1) return null;
            await tx.CommitAsync(cancellationToken);
            return new Lease(tenantId, revision, state, attempts + 1, token);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { return null; }
    }

    /// <summary>
    /// Acknowledge only the current, unexpired fencing token. A stale worker
    /// cannot acknowledge a later worker's event after re-delivery.
    /// </summary>
    public Task<bool> TryAckAsync(Lease? lease, CancellationToken cancellationToken = default) =>
        ChangeLeaseAsync(lease, acknowledge: true, retrySeconds: 0, cancellationToken);

    /// <summary>
    /// Release a failed delivery with bounded retry; the fourth failed attempt
    /// is quarantined durably. No raw provider error is persisted.
    /// </summary>
    public Task<bool> TryFailAsync(Lease? lease, int retrySeconds,
        CancellationToken cancellationToken = default) =>
        retrySeconds is < 0 or > 300
            ? Task.FromResult(false)
            : ChangeLeaseAsync(lease, acknowledge: false, retrySeconds, cancellationToken);

    private async Task<bool> ChangeLeaseAsync(Lease? lease, bool acknowledge, int retrySeconds,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (lease is null || lease.TenantId <= 0 || lease.Revision <= 0 ||
            lease.Attempt is < 1 or > MaxAttempts || !Enum.IsDefined(lease.TargetState) ||
            lease.Token is not { Length: 32 } || !lease.Token.All(Uri.IsHexDigit))
            return false;
        try
        {
            await using var db = _factory();
            if (!IsIsolated(db)) return false;
            await db.OpenAsync(cancellationToken);
            if (!IsMysql84(db)) return false;
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
            if (requireAuditedProfile && !await C0203IsolatedLifecycleAuditTrail.VerifyProfileAsync(db, tx, cancellationToken))
                return false;
            await using var cmd = db.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = acknowledge ? """
                UPDATE V44C0203LifecycleQueue
                SET AckUtc=UTC_TIMESTAMP(6), LeaseToken=NULL, LeaseUntilUtc=NULL
                WHERE TenantId=@tenant AND ResultRevision=@revision AND LeaseToken=@token
                  AND AttemptCount=@attempt AND ResultState=@state
                  AND LastLeaseTokenHash=UPPER(SHA2(@token,256))
                  AND LeaseUntilUtc>UTC_TIMESTAMP(6)
                  AND AckUtc IS NULL AND DeadLetterUtc IS NULL
                """ : """
                UPDATE V44C0203LifecycleQueue
                SET DeadLetterUtc=CASE WHEN AttemptCount>=4 THEN UTC_TIMESTAMP(6)
                     ELSE DeadLetterUtc END,
                    NextAttemptUtc=DATE_ADD(UTC_TIMESTAMP(6), INTERVAL @seconds SECOND),
                    LeaseToken=NULL, LeaseUntilUtc=NULL
                WHERE TenantId=@tenant AND ResultRevision=@revision AND LeaseToken=@token
                  AND AttemptCount=@attempt AND ResultState=@state
                  AND LastLeaseTokenHash=UPPER(SHA2(@token,256))
                  AND LeaseUntilUtc>UTC_TIMESTAMP(6)
                  AND AckUtc IS NULL AND DeadLetterUtc IS NULL
                """;
            Add(cmd, "@tenant", lease.TenantId);
            Add(cmd, "@revision", lease.Revision);
            Add(cmd, "@token", lease.Token);
            Add(cmd, "@attempt", lease.Attempt);
            Add(cmd, "@state", (int)lease.TargetState);
            if (!acknowledge) Add(cmd, "@seconds", retrySeconds);
            if (await cmd.ExecuteNonQueryAsync(cancellationToken) != 1) return false;
            await tx.CommitAsync(cancellationToken);
            return true;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { return false; }
    }

    private static bool IsMysql84(DbConnection db) =>
        db.ServerVersion.StartsWith("8.4.", StringComparison.Ordinal);

    private static bool IsIsolated(DbConnection db)
    {
        if (db is not MySqlConnection sql || db.State != ConnectionState.Closed) return false;
        var b = new MySqlConnectionStringBuilder(sql.ConnectionString);
        const string prefix = "c0203_m0304_";
        var name = b.Database;
        return b.Server == "127.0.0.1" && b.Port == 3306 && b.UserID == "root" &&
            name is not null && name.Length == prefix.Length + 32 &&
            name.StartsWith(prefix, StringComparison.Ordinal) &&
            name[prefix.Length..].All(Uri.IsHexDigit);
    }

    private static DbCommand Sql(DbConnection db, DbTransaction tx, string sql,
        params (string Name, object Value)[] args)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        foreach (var (name, value) in args) Add(cmd, name, value);
        return cmd;
    }

    private static void Add(DbCommand command, string name, object value)
    {
        var p = command.CreateParameter();
        p.ParameterName = name;
        p.Value = value;
        command.Parameters.Add(p);
    }
}
