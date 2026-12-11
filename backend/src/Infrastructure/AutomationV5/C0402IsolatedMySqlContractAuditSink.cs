using System.Data;
using System.Data.Common;
using MySql.Data.MySqlClient;
using Solqaryn.Application.AutomationV5;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// C04-02.M03.06: isolated durable preflight audit only. It is not registered
/// in production DI, cannot reach Aiven, and never authorizes contract writes.
/// </summary>
public sealed class C0402IsolatedMySqlContractAuditSink(Func<DbConnection> factory)
    : IC0402ContractAuditSink
{
    private readonly Func<DbConnection> _factory = factory ??
        throw new ArgumentNullException(nameof(factory));

    public async ValueTask<bool> AppendAsync(
        C0402ContractAuditEntry entry, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (entry is null ||
            entry.EventCode != "C0402_CONTRACT_PREFLIGHT" ||
            !Guid.TryParseExact(entry.EventId, "N", out var eventId) || eventId == Guid.Empty ||
            !IsAllowedOutcome(entry.OutcomeCode))
            return false;

        // The audit outcome is server-controlled; a hostile or buggy caller
        // cannot persist a synthetic positive candidate for a denied request,
        // or disguise a candidate as a denial. Audit data is not authorization.
        const string candidateCode =
            "REAL_AUTHORIZED_ATOMIC_TRANSACTION_AND_POLICY_STILL_REQUIRED";
        if (entry.IsDomainCandidateOnly !=
            string.Equals(entry.OutcomeCode, candidateCode, StringComparison.Ordinal))
            return false;

        try
        {
            await using var db = _factory();
            token.ThrowIfCancellationRequested();
            if (db is not MySqlConnection mysql ||
                mysql.State != ConnectionState.Closed ||
                !IsIsolated(mysql.ConnectionString))
                return false;
            // The isolated audit must use a fresh physical session. A pooled
            // session can retain a same-name TEMPORARY table when reset is
            // disabled; information_schema would describe the permanent table
            // while INSERT/readback could address the temporary substitute.
            var settings = new MySqlConnectionStringBuilder(mysql.ConnectionString)
            {
                Pooling = false
            };
            var expectedSchema = settings.Database;
            mysql.ConnectionString = settings.ConnectionString;
            await db.OpenAsync(token);
            token.ThrowIfCancellationRequested();
            await using (var identity = db.CreateCommand())
            {
                identity.CommandText = "SELECT DATABASE()";
                var actual = await identity.ExecuteScalarAsync(token);
                token.ThrowIfCancellationRequested();
                if (actual is not string schema ||
                    !string.Equals(schema, expectedSchema, StringComparison.Ordinal))
                    return false;
            }
            await using var tx = await db.BeginTransactionAsync(
                IsolationLevel.ReadCommitted, token);
            // Pin table metadata before checking the storage contract; concurrent
            // DDL must not replace the engine, replay key or trigger contract before INSERT.
            // Triggers are outside this isolated append-only storage contract: even a
            // rollback cannot undo a trigger's write to a nontransactional table.
            await using (var pin = db.CreateCommand())
            {
                pin.Transaction = tx;
                pin.CommandText = "SELECT EventId FROM V23C0402ContractAuditIsolated LIMIT 0";
                await using var reader = await pin.ExecuteReaderAsync(token);
            }
            token.ThrowIfCancellationRequested();
            await using (var storage = db.CreateCommand())
            {
                storage.Transaction = tx;
                storage.CommandText = """
                    SELECT ENGINE
                    FROM information_schema.TABLES
                    WHERE BINARY TABLE_SCHEMA = BINARY DATABASE()
                      AND BINARY TABLE_NAME = BINARY 'V23C0402ContractAuditIsolated'
                      AND TABLE_TYPE = 'BASE TABLE'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM information_schema.TRIGGERS
                          WHERE BINARY EVENT_OBJECT_SCHEMA = BINARY DATABASE()
                            AND BINARY EVENT_OBJECT_TABLE = BINARY 'V23C0402ContractAuditIsolated'
                      )
                      AND EXISTS (
                          SELECT 1
                          FROM information_schema.COLUMNS
                          WHERE BINARY TABLE_SCHEMA = BINARY DATABASE()
                            AND BINARY TABLE_NAME = BINARY 'V23C0402ContractAuditIsolated'
                            AND BINARY COLUMN_NAME = BINARY 'OccurredUtc'
                            AND DATA_TYPE = 'datetime'
                            AND DATETIME_PRECISION = 6
                            AND IS_NULLABLE = 'NO'
                      )
                      AND (
                          SELECT CASE
                              WHEN COUNT(*) = 1 AND COUNT(CASE
                                  WHEN BINARY COLUMN_NAME = BINARY 'EventId'
                                   AND SEQ_IN_INDEX = 1
                                   AND NON_UNIQUE = 0
                                   AND SUB_PART IS NULL
                                  THEN 1 END) = 1 THEN 1
                              ELSE 0 END
                          FROM information_schema.STATISTICS
                          WHERE BINARY TABLE_SCHEMA = BINARY DATABASE()
                            AND BINARY TABLE_NAME = BINARY 'V23C0402ContractAuditIsolated'
                            AND BINARY INDEX_NAME = BINARY 'PRIMARY'
                      ) = 1
                    """;
                var engine = await storage.ExecuteScalarAsync(token);
                token.ThrowIfCancellationRequested();
                if (engine is not string name ||
                    !string.Equals(name, "InnoDB", StringComparison.OrdinalIgnoreCase))
                    return false;
            }

            await using var cmd = db.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = """
                INSERT INTO V23C0402ContractAuditIsolated
                (EventId, EventCode, OutcomeCode, IsDomainCandidateOnly, OccurredUtc)
                VALUES (@id, @event, @outcome, @candidate, @utc)
                """;
            void Add(string name, object value)
            {
                var p = cmd.CreateParameter();
                p.ParameterName = name;
                p.Value = value;
                cmd.Parameters.Add(p);
            }
            Add("@id", entry.EventId);
            Add("@event", entry.EventCode);
            Add("@outcome", entry.OutcomeCode);
            Add("@candidate", entry.IsDomainCandidateOnly);
            // DATETIME(6) stores microseconds, whereas .NET ticks are 100 ns.
            // Compare the exact representable UTC timestamp on a new insert.
            var occurredUtc = DateTime.UtcNow;
            occurredUtc = occurredUtc.AddTicks(-(occurredUtc.Ticks % 10));
            Add("@utc", occurredUtc);
            var insertedNew = false;
            try
            {
                var inserted = await cmd.ExecuteNonQueryAsync(token);
                token.ThrowIfCancellationRequested();
                if (inserted != 1)
                    return false;
                insertedNew = true;
            }
            catch (MySqlException ex) when (ex.Number == 1062)
            {
                // A lost acknowledgement can be recovered only by an exact
                // existing record. Never rewrite audit history.
            }

            // Check the actual values before acknowledging either a fresh
            // INSERT or replay. A permissive schema/provider must not silently
            // coerce an event into different durable evidence. SQL's explicit
            // integer cast avoids treating any nonzero TINYINT as boolean true.
            await using (var existing = db.CreateCommand())
            {
                existing.Transaction = tx;
                existing.CommandText = """
                    SELECT EventId, EventCode, OutcomeCode,
                           CAST(IsDomainCandidateOnly AS SIGNED), OccurredUtc
                    FROM V23C0402ContractAuditIsolated
                    WHERE EventId = @existingId
                    """;
                var parameter = existing.CreateParameter();
                parameter.ParameterName = "@existingId";
                parameter.Value = entry.EventId;
                existing.Parameters.Add(parameter);
                await using var reader = await existing.ExecuteReaderAsync(token);
                var matches = await reader.ReadAsync(token) &&
                    string.Equals(reader.GetString(0), entry.EventId, StringComparison.Ordinal) &&
                    string.Equals(reader.GetString(1), entry.EventCode, StringComparison.Ordinal) &&
                    string.Equals(reader.GetString(2), entry.OutcomeCode, StringComparison.Ordinal) &&
                    !reader.IsDBNull(3) &&
                    reader.GetInt64(3) == (entry.IsDomainCandidateOnly ? 1L : 0L) &&
                    !reader.IsDBNull(4) &&
                    (!insertedNew || reader.GetDateTime(4).Ticks == occurredUtc.Ticks) &&
                    !await reader.ReadAsync(token);
                token.ThrowIfCancellationRequested();
                if (!matches)
                    return false;
            }
            await tx.CommitAsync(token);
            // A committed audit may remain if the caller cancels here; never
            // convert that cancellation into an acknowledged preflight.
            token.ThrowIfCancellationRequested();
            return true;
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // A provider may surface a non-cancellation error when the caller
            // token has already been cancelled. Preserve caller cancellation.
            token.ThrowIfCancellationRequested();
            // Never reveal SQL, connection strings, tenant, actor or raw payload.
            return false;
        }
    }

    // Formatting alone does not prevent caller data from entering durable audit.
    // Only the fixed server preflight outcomes are permitted.
    private static bool IsAllowedOutcome(string? code) => code is
        "CLIENT_AUTHORITY_OR_SIDE_EFFECT_DENIED" or
        "CLIENT_CONTRACT_INTENT_INVALID" or
        "CLIENT_TENANT_HINT_MISMATCH" or
        "D01_D02_APPROVAL_REQUIRED" or
        "D04_RENEWAL_POLICY_OR_FUTURE_PERIOD_REQUIRED" or
        "D07_D08_APPROVAL_REQUIRED" or
        "EXPIRY_NOT_SUPPORTED_BY_PERIOD" or
        "INVALID_STATE_TRANSITION" or
        "JWT_RBAC_MEMBERSHIP_DENIED" or
        "LIVE_SERVER_JWT_RBAC_MEMBERSHIP_REQUIRED" or
        "MOROSITY_OR_TIMEOUT_NOT_VERIFIED" or
        "REACTIVATION_RECONCILIATION_REQUIRED" or
        "REAL_AUTHORIZED_ATOMIC_TRANSACTION_AND_POLICY_STILL_REQUIRED" or
        "RETROACTIVE_TRANSITION_DENIED" or
        "SAFE_CAUSE_REQUIRED" or
        "SERVER_ACTOR_SOURCE_UNAVAILABLE" or
        "SERVER_CONTRACT_SOURCE_UNAVAILABLE" or
        "SERVER_PREFLIGHT_UNAVAILABLE" or
        "STALE_OR_INVALID_CONTRACT_VERSION" or
        "TENANT_OR_RESOURCE_OWNERSHIP_DENIED" or
        "TERMINAL_CONTRACT_DENIED" or
        "UNKNOWN_STATE_OR_OPERATION_DENIED" or
        "UTC_PERIOD_EVIDENCE_INVALID" or
        "VERIFIED_OWNED_CONTRACT_VERSION_AND_POLICY_REQUIRED" or
        "VERIFIED_SERVER_CONTEXT_REQUIRED";

    private static bool IsIsolated(string connectionString)
    {
        try
        {
            var info = new MySqlConnectionStringBuilder(connectionString);
            const string prefix = "c0402_m0306_";
            var schema = info.Database;
            return (info.Server is "127.0.0.1" or "localhost") &&
                info.Port == 3306 && info.UserID == "root" &&
                schema is not null && schema.Length == prefix.Length + 32 &&
                schema.StartsWith(prefix, StringComparison.Ordinal) &&
                schema[prefix.Length..].All(Uri.IsHexDigit);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            return false;
        }
    }
}
