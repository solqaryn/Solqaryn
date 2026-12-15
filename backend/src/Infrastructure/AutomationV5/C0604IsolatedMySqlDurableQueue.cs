using System.Data.Common;
using System.Security.Cryptography;
using System.Text;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// C06-04.M03.05 isolated InnoDB queue; deliberately not registered in DI.
/// This class does not authenticate a JWT or authorize a tenant, and has no provider.
/// A future server-side adapter must verify its caller and resolve both tenant and customer before invoking this store.
/// </summary>
public sealed class C0604IsolatedMySqlDurableQueue
{
    private const string Table = "v22_c0604_portal_work";
    private const string QuotaTable = "v22_c0604_portal_quota_scope";
    private readonly Func<DbConnection> _factory;
    private readonly Func<int, string, int> _maximumOutstandingForScope;

    // Capacity must be supplied by a trusted server policy. This isolated store
    // has no default or authorization to enable a commercial policy.
    public C0604IsolatedMySqlDurableQueue(Func<DbConnection> factory, Func<int, string, int> maximumOutstandingForScope)
    {
        _factory = factory ?? throw new ArgumentNullException(nameof(factory));
        _maximumOutstandingForScope = maximumOutstandingForScope ?? throw new ArgumentNullException(nameof(maximumOutstandingForScope));
    }

    public enum Reservation { Rejected, Stored, Duplicate, Conflict, CapacityExceeded }

    public sealed record LeasedWork(
        long Id, string CustomerId, string ResourceId, string Operation, string IdempotencyKey,
        long ResourceVersion, int Attempt);

    public async Task<Reservation> ReserveAsync(
        int trustedTenantId, string? trustedCustomerId, string? resourceId, string? operation,
        string? idempotencyKey, long resourceVersion,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (trustedTenantId <= 0 || !SafeId(trustedCustomerId, 128) || !SafeId(resourceId, 128) ||
            operation is not ("customer-preference-sync" or "customer-reservation-confirmation") ||
            !SafeId(idempotencyKey, 64) || idempotencyKey!.Length < 8 ||
            resourceVersion <= 0)
            return Reservation.Rejected;

        var maximumOutstanding = _maximumOutstandingForScope(trustedTenantId, operation!);
        if (maximumOutstanding <= 0) return Reservation.Rejected;

        // Preserve the existing fail-closed policy for case aliases. The digest
        // defines the reservation bucket; an exact ordinal match of the original
        // key and immutable payload is still required to report Duplicate.
        var keyDigest = SHA256.HashData(Encoding.ASCII.GetBytes(idempotencyKey!.ToUpperInvariant()));

        await using var connection = _factory();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await RequireTransactionalStorageAsync(connection, transaction, includeQuota: true, cancellationToken);
        // D08: serialize reservations across all customers of this tenant/operation.
        // The InnoDB unique scope row is locked by the upsert until commit/rollback.
        // A different tenant or operation has an independent scope.
        await using (var scope = Command(connection, transaction,
            $"INSERT INTO {QuotaTable} (tenant_id, operation) VALUES (@tenant,@operation) ON DUPLICATE KEY UPDATE tenant_id=@tenant",
            ("@tenant", trustedTenantId), ("@operation", operation!)))
        {
            await scope.ExecuteNonQueryAsync(cancellationToken);
        }

        await using var insert = Command(connection, transaction,
            $"INSERT IGNORE INTO {Table} (tenant_id, customer_id, resource_id, operation, idempotency_key, idempotency_key_digest, resource_version, state, attempts) VALUES (@tenant,@customer,@resource,@operation,@key,@digest,@version,'PENDING',0)",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@resource", resourceId!),
            ("@operation", operation!), ("@key", idempotencyKey!), ("@digest", keyDigest),
            ("@version", resourceVersion));
        var inserted = await insert.ExecuteNonQueryAsync(cancellationToken);
        await using var read = Command(connection, transaction,
            $"SELECT idempotency_key, resource_id, operation, resource_version, customer_id, state, attempts, leased_by, lease_until_utc, next_attempt_utc FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND operation=@operation AND idempotency_key_digest=@digest FOR UPDATE",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@operation", operation!), ("@digest", keyDigest));

        if (inserted is not (0 or 1)) throw new InvalidOperationException("Ambiguous queue insertion.");
        Reservation result;
        await using (var reader = await read.ExecuteReaderAsync(cancellationToken))
        {
            if (!await reader.ReadAsync(cancellationToken))
                throw new InvalidOperationException("Durable queue readback unavailable.");
            // Case aliases intentionally share a digest; they are not exact replays.
            // Only an ordinal match of the ORIGINAL key is an idempotent replay.
            var identical = string.Equals(reader.GetString(4), trustedCustomerId, StringComparison.Ordinal) &&
                            string.Equals(reader.GetString(0), idempotencyKey, StringComparison.Ordinal) &&
                            string.Equals(reader.GetString(1), resourceId, StringComparison.Ordinal) &&
                            string.Equals(reader.GetString(2), operation, StringComparison.Ordinal) &&
                            reader.GetInt64(3) == resourceVersion;
            // An inserted but altered row must not survive a rejected reservation.
            if (inserted == 1 && !identical)
                throw new InvalidOperationException("Durable queue inserted a different payload.");
            // A matching immutable payload does not prove a valid lifecycle.
            // Only inspect lifecycle for the exact owner/payload; conflicts stay opaque.
            if (identical)
            {
                var state = reader.GetString(5);
                var attempts = reader.GetInt32(6);
                var noLease = reader.IsDBNull(7) && reader.IsDBNull(8);
                var validState = state switch
                {
                    "PENDING" => noLease,
                    "LEASED" => attempts > 0 && !reader.IsDBNull(7) &&
                        SafeId(reader.GetString(7), 64) && !reader.IsDBNull(8),
                    "DONE" or "DEAD" => attempts > 0 && noLease && reader.IsDBNull(9),
                    _ => false
                };
                if (attempts is < 0 or > 10 || !validState ||
                    (inserted == 1 && (state != "PENDING" || attempts != 0 || !reader.IsDBNull(9))))
                    throw new InvalidOperationException("Invalid durable queue reservation state.");
            }
            if (await reader.ReadAsync(cancellationToken))
                throw new InvalidOperationException("Ambiguous durable queue readback.");
            result = !identical ? Reservation.Conflict :
                inserted == 1 ? Reservation.Stored : Reservation.Duplicate;
        }
        // Replays and conflicts keep their established result even when full.
        // Only a newly inserted PENDING row consumes additional capacity. A
        // locking current read sees the committed work plus this transaction's
        // insertion; a rejection rolls back the insertion and leaves no work.
        if (result == Reservation.Stored)
        {
            long outstanding = 0;
            await using (var count = Command(connection, transaction,
                $"SELECT id FROM {Table} WHERE tenant_id=@tenant AND operation=@operation AND state IN ('PENDING','LEASED') LIMIT @limit FOR UPDATE",
                ("@tenant", trustedTenantId), ("@operation", operation!), ("@limit", (long)maximumOutstanding + 1)))
            {
                await using var reader = await count.ExecuteReaderAsync(cancellationToken);
                while (await reader.ReadAsync(cancellationToken)) outstanding++;
            }
            if (outstanding > maximumOutstanding)
            {
                await transaction.RollbackAsync(cancellationToken);
                return Reservation.CapacityExceeded;
            }
        }
        cancellationToken.ThrowIfCancellationRequested();
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    public async Task<LeasedWork?> TryLeaseAsync(
        int trustedTenantId, string? trustedCustomerId, string? workerId, DateTime nowUtc,
        int leaseMinutes, int maxAttempts, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (trustedTenantId <= 0 || !SafeId(trustedCustomerId, 128) || !SafeId(workerId, 64) ||
            nowUtc.Kind != DateTimeKind.Utc || leaseMinutes is < 1 or > 30 ||
            maxAttempts is < 1 or > 10)
            return null;

        await using var connection = _factory();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await RequireTransactionalStorageAsync(connection, transaction, includeQuota: false, cancellationToken);
        // A reduced retry limit can exhaust already-PENDING work as well as
        // expired leases. Neither may remain stranded outside the lease selector.
        // Preserve unexpired leases and every other tenant/customer's work.
        // Exhaustion is also a durable state transition. Validate the exact
        // locked candidates before classifying them as terminal, rather than
        // silently legitimizing corrupt envelopes or lifecycle metadata.
        // Discover collation aliases too, just as the non-exhausted selector does.
        // The ordinal validation below rejects them; the UPDATE retains its binary fence.
        var exhaustedIds = new List<long>();
        await using (var exhausted = Command(connection, transaction,
            $"SELECT id, resource_id, operation, idempotency_key, resource_version, idempotency_key_digest, state, attempts, leased_by, lease_until_utc FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND attempts>=@max AND (state='PENDING' OR (state='LEASED' AND lease_until_utc<=@now)) ORDER BY id FOR UPDATE",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@max", maxAttempts), ("@now", nowUtc)))
        await using (var reader = await exhausted.ExecuteReaderAsync(cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                var id = reader.GetInt64(0);
                var resource = reader.GetString(1);
                var operation = reader.GetString(2);
                var key = reader.GetString(3);
                var version = reader.GetInt64(4);
                var digest = reader.GetFieldValue<byte[]>(5);
                var state = reader.GetString(6);
                var attempts = reader.GetInt32(7);
                var validState = state == "PENDING"
                    ? reader.IsDBNull(8) && reader.IsDBNull(9)
                    : state == "LEASED" && !reader.IsDBNull(8) &&
                      SafeId(reader.GetString(8), 64) && !reader.IsDBNull(9);
                if (id <= 0 || !SafeId(resource, 128) ||
                    operation is not ("customer-preference-sync" or "customer-reservation-confirmation") ||
                    !SafeId(key, 64) || key.Length < 8 || version <= 0 ||
                    attempts < maxAttempts || attempts > 10 || !validState ||
                    !digest.SequenceEqual(SHA256.HashData(Encoding.ASCII.GetBytes(key.ToUpperInvariant()))))
                    throw new InvalidOperationException("Invalid durable queue exhaustion contract.");
                exhaustedIds.Add(id);
            }
        }
        // Update only IDs actually validated under row lock. A concurrently
        // introduced eligible row must not bypass the validation above.
        foreach (var id in exhaustedIds)
        {
            await using var markDead = Command(connection, transaction,
                $"UPDATE {Table} SET state='DEAD', leased_by=NULL, lease_until_utc=NULL, next_attempt_utc=NULL WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND id=@id AND attempts>=@max AND (CAST(state AS BINARY)='PENDING' OR (CAST(state AS BINARY)='LEASED' AND lease_until_utc<=@now))",
                ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@id", id), ("@max", maxAttempts), ("@now", nowUtc));
            if (await markDead.ExecuteNonQueryAsync(cancellationToken) != 1)
                throw new InvalidOperationException("Queue exhaustion fence failed.");
        }

        await using var select = Command(connection, transaction,
            $"SELECT id, resource_id, operation, idempotency_key, resource_version, attempts, idempotency_key_digest, state, leased_by, lease_until_utc FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND attempts<@max AND (next_attempt_utc IS NULL OR next_attempt_utc<=@now) AND (state='PENDING' OR (state='LEASED' AND lease_until_utc<=@now)) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@now", nowUtc), ("@max", maxAttempts));

        LeasedWork? job = null;
        await using (var reader = await select.ExecuteReaderAsync(cancellationToken))
        {
            if (await reader.ReadAsync(cancellationToken))
            {
                // Stored work is not itself authority. Reject a malformed durable
                // record before granting a lease or disclosing it to the consumer.
                var id = reader.GetInt64(0);
                var resource = reader.GetString(1);
                var operation = reader.GetString(2);
                var key = reader.GetString(3);
                var version = reader.GetInt64(4);
                var attempts = reader.GetInt32(5);
                var digest = reader.GetFieldValue<byte[]>(6);
                var state = reader.GetString(7);
                var validState = state == "PENDING"
                    ? reader.IsDBNull(8) && reader.IsDBNull(9)
                    : state == "LEASED" && attempts > 0 && !reader.IsDBNull(8) &&
                      SafeId(reader.GetString(8), 64) && !reader.IsDBNull(9);
                if (id <= 0 || !SafeId(resource, 128) ||
                    operation is not ("customer-preference-sync" or "customer-reservation-confirmation") ||
                    !SafeId(key, 64) || key.Length < 8 || version <= 0 ||
                    attempts < 0 || attempts >= maxAttempts || !validState ||
                    !digest.SequenceEqual(SHA256.HashData(Encoding.ASCII.GetBytes(key.ToUpperInvariant()))))
                    throw new InvalidOperationException("Invalid durable queue work contract.");
                job = new LeasedWork(id, trustedCustomerId!, resource, operation, key, version, attempts + 1);
            }
        }
        if (job is null)
        {
            await transaction.CommitAsync(cancellationToken);
            return null;
        }

        await using var update = Command(connection, transaction,
            $"UPDATE {Table} SET state='LEASED', attempts=attempts+1, leased_by=@worker, lease_until_utc=@until, next_attempt_utc=@retryAfterExpiry WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND id=@id",
            ("@worker", workerId!), ("@until", nowUtc.AddMinutes(leaseMinutes)),
            ("@retryAfterExpiry", RetryAt(nowUtc.AddMinutes(leaseMinutes), job.Attempt)),
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@id", job.Id));
        if (await update.ExecuteNonQueryAsync(cancellationToken) != 1)
            throw new InvalidOperationException("Lease CAS failed.");
        cancellationToken.ThrowIfCancellationRequested();
        await transaction.CommitAsync(cancellationToken);
        return job;
    }

    public async Task<bool> SettleAsync(
        int trustedTenantId, string? trustedCustomerId, long workId, string? workerId, int expectedAttempt, DateTime nowUtc,
        bool providerAcknowledged, int maxAttempts,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (trustedTenantId <= 0 || !SafeId(trustedCustomerId, 128) || workId <= 0 || !SafeId(workerId, 64) ||
            nowUtc.Kind != DateTimeKind.Utc || maxAttempts is < 1 or > 10 ||
            expectedAttempt is < 1 or > 10)
            return false;

        // Retry policy may shrink after the worker acquired its lease. The
        // exact tenant/customer/worker/attempt/expiry fence rejects stale settlements;
        // a valid ACK must settle DONE, and a valid NACK at the new limit DEAD.
        await using var connection = _factory();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await RequireTransactionalStorageAsync(connection, transaction, includeQuota: false, cancellationToken);
        // An ACK/NACK must not legitimize a corrupted durable envelope.
        // Lock the exact live lease, using the same ordinal fences as settlement.
        // A missing/stale/cross-scope lease stays an opaque false; no payload is read
        // for a different tenant, customer, worker or attempt.
        await using (var current = Command(connection, transaction,
            $"SELECT resource_id, operation, idempotency_key, resource_version, idempotency_key_digest FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND id=@id AND CAST(state AS BINARY)='LEASED' AND CAST(leased_by AS BINARY)=CAST(@worker AS BINARY) AND attempts=@attempt AND lease_until_utc>@now FOR UPDATE",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@id", workId),
            ("@worker", workerId!), ("@attempt", expectedAttempt), ("@now", nowUtc)))
        await using (var reader = await current.ExecuteReaderAsync(cancellationToken))
        {
            if (!await reader.ReadAsync(cancellationToken)) return false;
            var resource = reader.GetString(0);
            var operation = reader.GetString(1);
            var key = reader.GetString(2);
            var version = reader.GetInt64(3);
            var digest = reader.GetFieldValue<byte[]>(4);
            if (!SafeId(resource, 128) ||
                operation is not ("customer-preference-sync" or "customer-reservation-confirmation") ||
                !SafeId(key, 64) || key.Length < 8 || version <= 0 ||
                !digest.SequenceEqual(SHA256.HashData(Encoding.ASCII.GetBytes(key.ToUpperInvariant()))) ||
                await reader.ReadAsync(cancellationToken))
                throw new InvalidOperationException("Invalid durable queue settlement contract.");
        }
        cancellationToken.ThrowIfCancellationRequested();

        await using var update = connection.CreateCommand();
        update.Transaction = transaction;
        update.CommandText = $"UPDATE {Table} SET state=CASE WHEN @ack=1 THEN 'DONE' WHEN attempts>=@max THEN 'DEAD' ELSE 'PENDING' END, leased_by=NULL, lease_until_utc=NULL, next_attempt_utc=CASE WHEN @ack=1 OR attempts>=@max THEN NULL ELSE @retryAt END WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND id=@id AND CAST(state AS BINARY)='LEASED' AND CAST(leased_by AS BINARY)=CAST(@worker AS BINARY) AND attempts=@attempt AND lease_until_utc>@now";
        Add(update, "@ack", providerAcknowledged ? 1 : 0);
        Add(update, "@retryAt", RetryAt(nowUtc, expectedAttempt));
        Add(update, "@max", maxAttempts);
        Add(update, "@tenant", trustedTenantId);
        Add(update, "@customer", trustedCustomerId!);
        Add(update, "@id", workId);
        Add(update, "@worker", workerId!);
        Add(update, "@attempt", expectedAttempt);
        Add(update, "@now", nowUtc);
        var affected = await update.ExecuteNonQueryAsync(cancellationToken);
        if (affected > 1) throw new InvalidOperationException("Ambiguous queue settlement.");
        cancellationToken.ThrowIfCancellationRequested();
        await transaction.CommitAsync(cancellationToken);
        return affected == 1;
    }

    // D07: bounded exponential retry, persisted by the lease/settlement transaction.
    // Isolated technical default: 1, 2, 4, ... up to 256 seconds; no provider policy enabled.
    private static DateTime RetryAt(DateTime utc, int attempt) =>
        utc.AddSeconds(1 << Math.Clamp(attempt - 1, 0, 8));

    // These operations depend on transactional rollback, exact unique fences and
    // the absence of triggers that can rewrite a reservation or perform external
    // side effects. The isolated fixture must satisfy that contract before DML.
    // A transaction-scoped read pins metadata until commit/rollback, preventing
    // a concurrent DDL change between validation and the protected operation.
    private static async Task RequireTransactionalStorageAsync(
        DbConnection connection, DbTransaction transaction, bool includeQuota,
        CancellationToken cancellationToken)
    {
        var tables = includeQuota ? new[] { QuotaTable, Table } : new[] { Table };
        foreach (var table in tables)
        {
            var column = table == QuotaTable ? "tenant_id" : "id";
            await using (var pin = Command(connection, transaction,
                $"SELECT {column} FROM {table} LIMIT 0"))
            await using (var reader = await pin.ExecuteReaderAsync(cancellationToken))
            {
                if (await reader.ReadAsync(cancellationToken))
                    throw new InvalidOperationException("Unexpected queue metadata pin result.");
            }

            await using (var contract = Command(connection, transaction,
                "SELECT COUNT(*) FROM information_schema.TABLES " +
                "WHERE TABLE_SCHEMA=DATABASE() AND BINARY TABLE_NAME=BINARY @table " +
                "AND TABLE_TYPE='BASE TABLE' AND ENGINE='InnoDB' " +
                "AND NOT EXISTS (SELECT 1 FROM information_schema.TRIGGERS " +
                "WHERE TRIGGER_SCHEMA=DATABASE() AND BINARY EVENT_OBJECT_TABLE=BINARY @table)",
                ("@table", table)))
            {
                if (Convert.ToInt64(await contract.ExecuteScalarAsync(cancellationToken)) != 1)
                    throw new InvalidOperationException("Queue requires trigger-free InnoDB base tables.");
            }

            if (table == QuotaTable)
            {
                await RequireUniqueFenceAsync(connection, transaction, table,
                    "tenant_id,operation", true, cancellationToken);
            }
            else
            {
                await RequireUniqueFenceAsync(connection, transaction, table,
                    "id", true, cancellationToken);
                await RequireUniqueFenceAsync(connection, transaction, table,
                    "tenant_id,customer_id,operation,idempotency_key_digest", false, cancellationToken);
            }
        }
    }

    private static async Task RequireUniqueFenceAsync(DbConnection connection,
        DbTransaction transaction, string table, string columns, bool primary,
        CancellationToken cancellationToken)
    {
        await using var query = Command(connection, transaction,
            "SELECT COUNT(*) FROM (SELECT INDEX_NAME FROM information_schema.STATISTICS " +
            "WHERE TABLE_SCHEMA=DATABASE() AND BINARY TABLE_NAME=BINARY @table " +
            "AND (@primary=0 OR INDEX_NAME='PRIMARY') GROUP BY INDEX_NAME " +
            "HAVING SUM(CASE WHEN NON_UNIQUE=0 AND SUB_PART IS NULL AND COLUMN_NAME IS NOT NULL " +
            "THEN 0 ELSE 1 END)=0 " +
            "AND BINARY GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')=BINARY @columns) AS fences",
            ("@table", table), ("@primary", primary ? 1 : 0), ("@columns", columns));
        if (Convert.ToInt64(await query.ExecuteScalarAsync(cancellationToken)) < 1)
            throw new InvalidOperationException("Queue requires an exact unique storage fence.");
    }

    private static DbCommand Command(DbConnection connection, DbTransaction transaction,
        string sql, params (string Name, object Value)[] values)
    {
        var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = sql;
        foreach (var (name, value) in values) Add(command, name, value);
        return command;
    }

    private static void Add(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }

    private static bool SafeId(string? value, int limit) =>
        value is { Length: > 0 } && value.Length <= limit &&
        value.All(c => (c >= 'a' && c <= 'z') ||
                       (c >= 'A' && c <= 'Z') ||
                       (c >= '0' && c <= '9') || c is '-' or '_' or '.');
}
