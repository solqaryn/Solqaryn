using System.Data;
using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Logging;
using MySql.Data.MySqlClient;
using Queue = Solqaryn.Infrastructure.AutomationV5.C0203IsolatedLifecycleDeliveryQueue;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// C02-03.M03.06: durable, non-authorizing audit of committed isolated lifecycle
/// receipts and observable queue outcomes. Never opens commercial databases,
/// invokes a provider, registers a hosted worker, or grants tenant authority.
/// </summary>
public sealed class C0203IsolatedLifecycleAuditTrail
{
    private readonly Func<DbConnection> _factory;
    private readonly ILogger<C0203IsolatedLifecycleAuditTrail> _logger;
    private static readonly EventId AuditEvent = new(20306, "C0203IsolatedLifecycleAudit");

    public C0203IsolatedLifecycleAuditTrail(
        Func<DbConnection> factory, ILogger<C0203IsolatedLifecycleAuditTrail> logger)
    {
        _factory = factory ?? throw new ArgumentNullException(nameof(factory));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public enum Kind { Committed = 1, Leased = 2, Acknowledged = 3, Retry = 4, Quarantined = 5 }
    public enum Status { Recorded, Replay, Deferred, Denied, Unavailable }

    public readonly record struct Result(Status Code)
    {
        public bool AuthorizesTenantMutation => false;
        public bool GrantsPlatformPermission => false;
        public bool CertifiesSignedJwtOrRbac => false;
        public bool StartsCommercialWorker => false;
        public bool AllowsProductionCutover => false;
    }

    public const string AuditSchemaSql = """
        CREATE TABLE V44C0203LifecycleAudit (
            TenantId INT NOT NULL,
            ResultRevision BIGINT NOT NULL,
            AuditKind TINYINT UNSIGNED NOT NULL,
            AttemptCount TINYINT UNSIGNED NOT NULL,
            ResultState INT NOT NULL,
            AuditCode VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            ReceiptKeyHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            LeaseTokenHash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
            ObservedUtc DATETIME(6) NOT NULL,
            PRIMARY KEY (TenantId, ResultRevision, AuditKind, AttemptCount),
            CONSTRAINT FK_C0203_AuditCommittedReceipt FOREIGN KEY (TenantId, ResultRevision)
                REFERENCES V44C0203LifecycleReceipt(TenantId, ResultRevision) ON DELETE RESTRICT,
            CHECK (TenantId > 0 AND ResultRevision > 0 AND AuditKind BETWEEN 1 AND 5
                AND ResultState BETWEEN 1 AND 7),
            CHECK ((AuditKind=1 AND AttemptCount=0 AND LeaseTokenHash IS NULL)
                OR (AuditKind IN (2,3) AND AttemptCount BETWEEN 1 AND 4
                    AND LeaseTokenHash IS NOT NULL)
                OR (AuditKind=4 AND AttemptCount BETWEEN 1 AND 3
                    AND LeaseTokenHash IS NOT NULL)
                OR (AuditKind=5 AND AttemptCount=4
                    AND LeaseTokenHash IS NOT NULL))
        ) ENGINE=InnoDB
        """;

    // Install all three triggers explicitly for the AUDITED isolated profile.
    // Journal inserts occur in the SAME InnoDB transaction as their source
    // operations, never as a best-effort after-the-fact observer.
    public const string ReceiptAuditTriggerSql = """
        CREATE TRIGGER TR_C0203_ReceiptAudit
        AFTER INSERT ON V44C0203LifecycleReceipt
        FOR EACH ROW
        INSERT INTO V44C0203LifecycleAudit
            (TenantId,ResultRevision,AuditKind,AttemptCount,
             ResultState,AuditCode,ReceiptKeyHash,LeaseTokenHash,ObservedUtc)
        VALUES (NEW.TenantId,NEW.ResultRevision,1,0,
                NEW.ResultState,'COMMITTED',NEW.KeyHash,NULL,UTC_TIMESTAMP(6))
        """;

    // The INSERT branch of INSERT ... ON DUPLICATE KEY UPDATE must also
    // authenticate the committed journal anchor. The UPDATE trigger alone
    // cannot prevent first materialization during a journal outage.
    public const string QueueCaptureAuditTriggerSql = """
        CREATE TRIGGER TR_C0203_QueueCaptureAudit
        BEFORE INSERT ON V44C0203LifecycleQueue
        FOR EACH ROW
        BEGIN
        IF NEW.AttemptCount<>0 OR NEW.LeaseToken IS NOT NULL
            OR NEW.LastLeaseTokenHash IS NOT NULL OR NEW.LeaseUntilUtc IS NOT NULL
            OR NEW.AckUtc IS NOT NULL OR NEW.DeadLetterUtc IS NOT NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='LIFECYCLE_CAPTURE_INVALID_STATE';
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM V44C0203LifecycleAudit a
            INNER JOIN V44C0203LifecycleReceipt r
                ON r.TenantId=a.TenantId AND r.ResultRevision=a.ResultRevision
            WHERE a.TenantId=NEW.TenantId AND a.ResultRevision=NEW.ResultRevision
              AND a.AuditKind=1 AND a.AttemptCount=0 AND a.AuditCode='COMMITTED'
              AND a.ReceiptKeyHash=r.KeyHash AND a.ReceiptKeyHash=NEW.ReceiptKeyHash
              AND a.ResultState=r.ResultState AND a.ResultState=NEW.ResultState
              AND a.LeaseTokenHash IS NULL
        ) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='LIFECYCLE_RECEIPT_MISMATCH';
        END IF;
        END
        """;

    public const string QueueAuditTriggerSql = """
        CREATE TRIGGER TR_C0203_QueueAudit
        AFTER UPDATE ON V44C0203LifecycleQueue
        FOR EACH ROW
        BEGIN
        IF NOT EXISTS (
            SELECT 1 FROM V44C0203LifecycleAudit a
            INNER JOIN V44C0203LifecycleReceipt r
                ON r.TenantId=a.TenantId AND r.ResultRevision=a.ResultRevision
            WHERE a.TenantId=NEW.TenantId AND a.ResultRevision=NEW.ResultRevision
              AND a.AuditKind=1 AND a.AttemptCount=0 AND a.AuditCode='COMMITTED'
              AND a.ReceiptKeyHash=r.KeyHash AND a.ReceiptKeyHash=NEW.ReceiptKeyHash
              AND a.ResultState=r.ResultState AND a.ResultState=NEW.ResultState
        ) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='LIFECYCLE_RECEIPT_MISMATCH';
        END IF;
        IF ((OLD.DeadLetterUtc IS NULL AND NEW.DeadLetterUtc IS NOT NULL)
            OR (OLD.AckUtc IS NULL AND NEW.AckUtc IS NOT NULL)
            OR (OLD.LeaseToken IS NOT NULL AND NEW.LeaseToken IS NULL)
            OR (NEW.LeaseToken IS NOT NULL AND NEW.AttemptCount=OLD.AttemptCount+1))
            AND EXISTS (
                SELECT 1 FROM V44C0203LifecycleReceipt earlier
                WHERE earlier.TenantId=NEW.TenantId
                  AND earlier.ResultRevision<NEW.ResultRevision
                  AND NOT EXISTS (
                      SELECT 1 FROM V44C0203LifecycleAudit terminal
                      WHERE terminal.TenantId=earlier.TenantId
                        AND terminal.ResultRevision=earlier.ResultRevision
                        AND terminal.ReceiptKeyHash=earlier.KeyHash
                        AND terminal.ResultState=earlier.ResultState
                        AND terminal.AuditKind IN (3,5)
                  )
            ) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='LIFECYCLE_PREDECESSOR_UNRESOLVED';
        END IF;
        INSERT INTO V44C0203LifecycleAudit
            (TenantId,ResultRevision,AuditKind,AttemptCount,
             ResultState,AuditCode,ReceiptKeyHash,LeaseTokenHash,ObservedUtc)
        SELECT NEW.TenantId, NEW.ResultRevision,
            CASE
                WHEN OLD.DeadLetterUtc IS NULL AND NEW.DeadLetterUtc IS NOT NULL THEN 5
                WHEN OLD.AckUtc IS NULL AND NEW.AckUtc IS NOT NULL THEN 3
                WHEN OLD.LeaseToken IS NOT NULL AND NEW.LeaseToken IS NULL THEN 4
                ELSE 2
            END,
            NEW.AttemptCount, NEW.ResultState,
            CASE
                WHEN OLD.DeadLetterUtc IS NULL AND NEW.DeadLetterUtc IS NOT NULL THEN 'QUARANTINED'
                WHEN OLD.AckUtc IS NULL AND NEW.AckUtc IS NOT NULL THEN 'ACKNOWLEDGED'
                WHEN OLD.LeaseToken IS NOT NULL AND NEW.LeaseToken IS NULL THEN 'RETRY'
                ELSE 'LEASED'
            END,
            NEW.ReceiptKeyHash, NEW.LastLeaseTokenHash, UTC_TIMESTAMP(6)
        WHERE (OLD.DeadLetterUtc IS NULL AND NEW.DeadLetterUtc IS NOT NULL)
           OR (OLD.AckUtc IS NULL AND NEW.AckUtc IS NOT NULL)
           OR (OLD.LeaseToken IS NOT NULL AND NEW.LeaseToken IS NULL)
           OR (NEW.LeaseToken IS NOT NULL
               AND NEW.AttemptCount=OLD.AttemptCount+1);
        END
        """;

    /// <summary>
    /// Records only a database-observed fact, never an assertion supplied by
    /// the client. A stored event is a history marker, not a delivery grant.
    /// All source/queue checks and the insert share a locked InnoDB transaction.
    /// </summary>
    public async Task<Result> ObserveAsync(int tenantId, long revision, Kind kind,
        Queue.Lease? lease = null, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (tenantId <= 0 || revision <= 0 || !Enum.IsDefined(kind) ||
            (kind == Kind.Committed && lease is not null) ||
            (kind != Kind.Committed && !ValidLease(lease, tenantId, revision)))
            return SafeResult(Status.Denied, kind, 0);

        var expectedHash = lease is null ? null : HashToken(lease.Token);
        try
        {
            await using var db = _factory();
            if (!IsIsolated(db)) return SafeResult(Status.Denied, kind, 0);
            await db.OpenAsync(cancellationToken);
            if (!db.ServerVersion.StartsWith("8.4.", StringComparison.Ordinal))
                return SafeResult(Status.Denied, kind, 0);
            await using var tx = await db.BeginTransactionAsync(
                IsolationLevel.ReadCommitted, cancellationToken);

            int committedState;
            string receiptHash;
            int auditAttempt;
            string auditCode;
            bool verified;
            bool deferred = false;

            await using (var read = Sql(db, tx, """
                SELECT r.ResultState, r.KeyHash, s.Revision, s.LifecycleState,
                       q.ResultState, q.ReceiptKeyHash, q.AttemptCount,
                       q.LeaseToken, q.LastLeaseTokenHash, q.LeaseUntilUtc,
                       q.AckUtc, q.DeadLetterUtc, q.NextAttemptUtc, UTC_TIMESTAMP(6),
                       a.ReceiptKeyHash, a.ResultState, a.AuditCode
                FROM V44C0203LifecycleReceipt AS r
                INNER JOIN V44C0203LifecycleState AS s ON s.TenantId=r.TenantId
                LEFT JOIN V44C0203LifecycleQueue AS q
                    ON q.TenantId=r.TenantId AND q.ResultRevision=r.ResultRevision
                LEFT JOIN V44C0203LifecycleAudit AS a
                    ON a.TenantId=r.TenantId AND a.ResultRevision=r.ResultRevision
                    AND a.AuditKind=1 AND a.AttemptCount=0
                WHERE r.TenantId=@tenant AND r.ResultRevision=@revision
                FOR UPDATE
                """, ("@tenant", tenantId), ("@revision", revision)))
            await using (var rows = await read.ExecuteReaderAsync(cancellationToken))
            {
                if (!await rows.ReadAsync(cancellationToken))
                    return SafeResult(Status.Denied, kind, 0);

                committedState = rows.GetInt32(0);
                receiptHash = rows.GetString(1);
                var stateRevision = rows.GetInt64(2);
                var currentState = rows.GetInt32(3);
                var queued = !rows.IsDBNull(4);
                var queueState = queued ? rows.GetInt32(4) : 0;
                var queueHash = queued ? rows.GetString(5) : "";
                var attempts = queued ? rows.GetInt32(6) : 0;
                var persistedToken = queued && !rows.IsDBNull(7) ? rows.GetString(7) : null;
                var lastLeaseHash = queued && !rows.IsDBNull(8)
                    ? rows.GetString(8) : null;
                var leaseUntil = queued && !rows.IsDBNull(9)
                    ? rows.GetDateTime(9) : (DateTime?)null;
                var acked = queued && !rows.IsDBNull(10);
                var quarantined = queued && !rows.IsDBNull(11);
                var nowUtc = rows.GetDateTime(13);
                if (rows.IsDBNull(14) || rows.IsDBNull(15) || rows.IsDBNull(16))
                    return SafeResult(Status.Unavailable, kind, 0);

                // Every outcome must originate from the immutable committed
                // receipt. A tampered queue copy is denied, not logged as true.
                var coherent = stateRevision >= revision &&
                    (stateRevision != revision || currentState == committedState) &&
                    committedState is >= 1 and <= 7 &&
                    ValidHash(receiptHash) &&
                    string.Equals(rows.GetString(14), receiptHash, StringComparison.Ordinal) &&
                    rows.GetInt32(15) == committedState &&
                    string.Equals(rows.GetString(16), "COMMITTED", StringComparison.Ordinal) &&
                    (!queued || (queueState == committedState &&
                        string.Equals(queueHash, receiptHash, StringComparison.Ordinal) &&
                        attempts is >= 0 and <= 4 &&
                        (attempts == 0 ? lastLeaseHash is null : ValidHash(lastLeaseHash))));
                if (!coherent) return SafeResult(Status.Denied, kind, 0);

                auditAttempt = kind == Kind.Committed ? 0 : attempts;
                auditCode = kind switch
                {
                    Kind.Committed => "COMMITTED",
                    Kind.Leased => "LEASED",
                    Kind.Acknowledged => "ACKNOWLEDGED",
                    Kind.Retry => "RETRY",
                    Kind.Quarantined => "QUARANTINED",
                    _ => "DENIED"
                };
                if (kind == Kind.Quarantined && queued && attempts == 4 &&
                    !acked && !quarantined && persistedToken is not null &&
                    string.Equals(persistedToken, lease!.Token, StringComparison.Ordinal) &&
                    string.Equals(lastLeaseHash, expectedHash, StringComparison.Ordinal) &&
                    lease.Attempt == attempts && (int)lease.TargetState == committedState &&
                    leaseUntil is not null && leaseUntil.Value > nowUtc)
                    deferred = true;

                verified = kind switch
                {
                    Kind.Committed => true,
                    Kind.Leased => queued && attempts is >= 1 and <= 4 &&
                        !acked && !quarantined && leaseUntil is not null &&
                        leaseUntil.Value > nowUtc &&
                        string.Equals(persistedToken, lease!.Token, StringComparison.Ordinal),
                    Kind.Acknowledged => queued && attempts is >= 1 and <= 4 &&
                        acked && !quarantined && persistedToken is null,
                    Kind.Retry => queued && attempts is >= 1 and <= 3 &&
                        !acked && !quarantined && persistedToken is null,
                    Kind.Quarantined => queued && attempts == 4 &&
                        !acked && quarantined && persistedToken is null,
                    _ => false
                };
                if (kind != Kind.Committed && (lease!.Attempt != attempts ||
                    (int)lease.TargetState != committedState ||
                    !string.Equals(lastLeaseHash, expectedHash, StringComparison.Ordinal)))
                    verified = false;
            }

            if (!verified) return SafeResult(deferred ? Status.Deferred : Status.Denied,
                kind, auditAttempt);

            // Observe is READ-ONLY: only the same-transaction trigger may write.
            // Missing journal evidence is a failure, never invented success.
            bool exists = false;
            bool matching = false;
            await using (var existing = Sql(db, tx, """
                SELECT ResultState, AuditCode, LeaseTokenHash, ReceiptKeyHash
                FROM V44C0203LifecycleAudit
                WHERE TenantId=@tenant AND ResultRevision=@revision
                  AND AuditKind=@kind AND AttemptCount=@attempt
                FOR UPDATE
                """, ("@tenant", tenantId), ("@revision", revision),
                ("@kind", (int)kind), ("@attempt", auditAttempt)))
            await using (var row = await existing.ExecuteReaderAsync(cancellationToken))
            {
                if (await row.ReadAsync(cancellationToken))
                {
                    exists = true;
                    matching = row.GetInt32(0) == committedState &&
                        string.Equals(row.GetString(1), auditCode, StringComparison.Ordinal) &&
                        string.Equals(row.GetString(3), receiptHash, StringComparison.Ordinal) &&
                        (kind == Kind.Committed ? row.IsDBNull(2) :
                            !row.IsDBNull(2) &&
                            string.Equals(row.GetString(2), expectedHash, StringComparison.Ordinal));
                }
            }
            if (!exists) return SafeResult(Status.Unavailable, kind, auditAttempt);
            cancellationToken.ThrowIfCancellationRequested();
            await tx.CommitAsync(cancellationToken);
            return SafeResult(matching ? Status.Replay : Status.Denied, kind, auditAttempt);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // Never include SQL, DSN, provider messages, tokens, tenant ids,
            // actor information or exception objects in result or telemetry.
            return SafeResult(Status.Unavailable, kind, 0);
        }
    }

    private Result SafeResult(Status status, Kind kind, int attempt)
    {
        try
        {
            // Strict, bounded structured schema. No user-generated strings.
            _logger.LogInformation(AuditEvent,
                "C0203 isolated lifecycle audit {Status} {EventKind} {Attempt}",
                status, kind, attempt);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // ILogger is NOT the durable audit: the InnoDB record is.
            // Logging failures must never authorize or retry a business write.
        }
        return new Result(status);
    }

    private static string HashToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static bool ValidHash(string? hash) =>
        hash is { Length: 64 } && hash.All(Uri.IsHexDigit);

    private static bool ValidLease(Queue.Lease? lease, int tenantId, long revision) =>
        lease is not null && lease.TenantId == tenantId && lease.Revision == revision &&
        lease.Attempt is >= 1 and <= 4 && Enum.IsDefined(lease.TargetState) &&
        lease.Token is { Length: 32 } && lease.Token.All(Uri.IsHexDigit);

    private static bool IsIsolated(DbConnection db)
    {
        if (db is not MySqlConnection sql || db.State != ConnectionState.Closed)
            return false;
        var info = new MySqlConnectionStringBuilder(sql.ConnectionString);
        const string prefix = "c0203_m0304_";
        var schema = info.Database;
        return info.Server == "127.0.0.1" && info.Port == 3306 &&
            info.UserID == "root" && schema is not null &&
            schema.Length == prefix.Length + 32 &&
            schema.StartsWith(prefix, StringComparison.Ordinal) &&
            schema[prefix.Length..].All(Uri.IsHexDigit);
    }

    private static DbCommand Sql(DbConnection db, DbTransaction tx, string statement,
        params (string Name, object Value)[] args)
    {
        var command = db.CreateCommand();
        command.Transaction = tx;
        command.CommandText = statement;
        foreach (var (name, value) in args)
        {
            var parameter = command.CreateParameter();
            parameter.ParameterName = name;
            parameter.Value = value;
            command.Parameters.Add(parameter);
        }
        return command;
    }
}
