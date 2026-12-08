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
            $"SELECT idempotency_key, resource_id, operation, resource_version, customer_id FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND operation=@operation AND idempotency_key_digest=@digest FOR UPDATE",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@operation", operation!), ("@digest", keyDigest));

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
        // A reduced retry limit can exhaust already-PENDING work as well as
        // expired leases. Neither may remain stranded outside the lease selector.
        // Preserve unexpired leases and every other tenant/customer's work.
        await using (var exhausted = Command(connection, transaction,
            $"UPDATE {Table} SET state='DEAD', leased_by=NULL, lease_until_utc=NULL, next_attempt_utc=NULL WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND attempts>=@max AND (state='PENDING' OR (state='LEASED' AND lease_until_utc<=@now))",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@max", maxAttempts), ("@now", nowUtc)))
        {
            await exhausted.ExecuteNonQueryAsync(cancellationToken);
        }

        await using var select = Command(connection, transaction,
            $"SELECT id, resource_id, operation, idempotency_key, resource_version, attempts FROM {Table} WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND attempts<@max AND (next_attempt_utc IS NULL OR next_attempt_utc<=@now) AND (state='PENDING' OR (state='LEASED' AND lease_until_utc<=@now)) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",
            ("@tenant", trustedTenantId), ("@customer", trustedCustomerId!), ("@now", nowUtc), ("@max", maxAttempts));

        LeasedWork? job = null;
        await using (var reader = await select.ExecuteReaderAsync(cancellationToken))
        {
            if (await reader.ReadAsync(cancellationToken))
                job = new LeasedWork(reader.GetInt64(0), trustedCustomerId!, reader.GetString(1),
                    reader.GetString(2), reader.GetString(3), reader.GetInt64(4),
                    checked(reader.GetInt32(5) + 1));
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
        await using var update = connection.CreateCommand();
        update.CommandText = $"UPDATE {Table} SET state=CASE WHEN @ack=1 THEN 'DONE' WHEN attempts>=@max THEN 'DEAD' ELSE 'PENDING' END, leased_by=NULL, lease_until_utc=NULL, next_attempt_utc=CASE WHEN @ack=1 OR attempts>=@max THEN NULL ELSE @retryAt END WHERE tenant_id=@tenant AND customer_id=@customer AND CAST(customer_id AS BINARY)=CAST(@customer AS BINARY) AND id=@id AND state='LEASED' AND CAST(leased_by AS BINARY)=CAST(@worker AS BINARY) AND attempts=@attempt AND lease_until_utc>@now";
        Add(update, "@ack", providerAcknowledged ? 1 : 0);
        Add(update, "@retryAt", RetryAt(nowUtc, expectedAttempt));
        Add(update, "@max", maxAttempts);
        Add(update, "@tenant", trustedTenantId);
        Add(update, "@customer", trustedCustomerId!);
        Add(update, "@id", workId);
        Add(update, "@worker", workerId!);
        Add(update, "@attempt", expectedAttempt);
        Add(update, "@now", nowUtc);
        return await update.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    // D07: bounded exponential retry, persisted by the lease/settlement transaction.
    // Isolated technical default: 1, 2, 4, ... up to 256 seconds; no provider policy enabled.
    private static DateTime RetryAt(DateTime utc, int attempt) =>
        utc.AddSeconds(1 << Math.Clamp(attempt - 1, 0, 8));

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
