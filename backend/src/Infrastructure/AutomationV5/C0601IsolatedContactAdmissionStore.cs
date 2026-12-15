using System.Data;
using System.Data.Common;
using MySql.Data.MySqlClient;
using Solqaryn.Application.AutomationV5;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// Physical admission fixture only, with no live DI or deployment migration.
/// A single InnoDB guard serializes nonce and quota decisions across workers.
/// Retention timestamps are recorded but no automatic purge or nonce reuse is
/// authorized. No raw request data or commercial side effect enters this store.
/// </summary>
public sealed class C0601IsolatedContactAdmissionStore(Func<DbConnection> connectionFactory)
    : IC0601ContactAdmissionStore
{
    private readonly Func<DbConnection> _factory =
        connectionFactory ?? throw new ArgumentNullException(nameof(connectionFactory));
    private const string Prefix = "c0601_contact_";

    public async ValueTask<C0601ContactReservationResult> ReserveAsync(
        C0601ContactReservation request, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (request is null || !Digest(request.PartitionDigest) || !Digest(request.NonceDigest) ||
            !Utc(request.WindowStartUtc) || !Utc(request.CreatedUtc) || !Utc(request.ExpiresUtc) ||
            request.WindowStartUtc >= request.CreatedUtc || request.CreatedUtc >= request.ExpiresUtc ||
            request.MaxPerPartition <= 0 || request.MaxGlobal < request.MaxPerPartition)
            return C0601ContactReservationResult.Unavailable;

        try
        {
            await using var db = _factory();
            cancellationToken.ThrowIfCancellationRequested();
            if (!C0601IsolatedLandingConnectionFence.AllowsClosedConnection(db, Prefix) ||
                db is not MySqlConnection mysql)
                return C0601ContactReservationResult.Unavailable;
            // A fresh session prevents temporary-table substitution on pooled connections.
            var settings = new MySqlConnectionStringBuilder(mysql.ConnectionString) { Pooling = false };
            var schema = settings.Database;
            mysql.ConnectionString = settings.ConnectionString;
            await db.OpenAsync(cancellationToken);
            await using (var identity = db.CreateCommand())
            {
                identity.CommandText = "SELECT DATABASE()";
                if (!string.Equals(await identity.ExecuteScalarAsync(cancellationToken) as string,
                    schema, StringComparison.Ordinal))
                    return C0601ContactReservationResult.Unavailable;
            }

            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
            // Pin both tables before inspecting their transactional contract.
            foreach (var sql in new[] { "SELECT GuardId FROM ContactAdmissionGuard LIMIT 0",
                                       "SELECT NonceDigest FROM ContactAdmissionNonce LIMIT 0" })
            {
                await using var pin = Command(db, tx, sql);
                await using var reader = await pin.ExecuteReaderAsync(cancellationToken);
            }
            var engines = await Scalar(db, tx, """
                SELECT COUNT(*) FROM information_schema.TABLES
                WHERE BINARY TABLE_SCHEMA=BINARY DATABASE()
                  AND TABLE_NAME IN ('ContactAdmissionGuard','ContactAdmissionNonce')
                  AND TABLE_TYPE='BASE TABLE' AND ENGINE='InnoDB'
                """, cancellationToken);
            var triggers = await Scalar(db, tx, """
                SELECT COUNT(*) FROM information_schema.TRIGGERS
                WHERE BINARY EVENT_OBJECT_SCHEMA=BINARY DATABASE()
                  AND EVENT_OBJECT_TABLE IN ('ContactAdmissionGuard','ContactAdmissionNonce')
                """, cancellationToken);
            var keys = await Scalar(db, tx, """
                SELECT COUNT(*) FROM information_schema.STATISTICS
                WHERE BINARY TABLE_SCHEMA=BINARY DATABASE()
                  AND TABLE_NAME IN ('ContactAdmissionGuard','ContactAdmissionNonce')
                  AND INDEX_NAME='PRIMARY'
                """, cancellationToken);
            var correctKeys = await Scalar(db, tx, """
                SELECT COUNT(*) FROM information_schema.STATISTICS
                WHERE BINARY TABLE_SCHEMA=BINARY DATABASE()
                  AND INDEX_NAME='PRIMARY' AND SEQ_IN_INDEX=1 AND NON_UNIQUE=0 AND SUB_PART IS NULL
                  AND ((TABLE_NAME='ContactAdmissionGuard' AND COLUMN_NAME='GuardId')
                    OR (TABLE_NAME='ContactAdmissionNonce' AND COLUMN_NAME='NonceDigest'))
                """, cancellationToken);
            var columns = await Scalar(db, tx, """
                SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE BINARY TABLE_SCHEMA=BINARY DATABASE()
                  AND TABLE_NAME='ContactAdmissionNonce' AND IS_NULLABLE='NO'
                  AND ((COLUMN_NAME IN ('NonceDigest','PartitionDigest') AND DATA_TYPE='char'
                        AND CHARACTER_MAXIMUM_LENGTH=64 AND COLLATION_NAME='ascii_bin')
                    OR (COLUMN_NAME IN ('CreatedUtc','ExpiresUtc') AND DATA_TYPE='datetime'
                        AND DATETIME_PRECISION=6))
                """, cancellationToken);
            if (Count(engines) != 2 || Count(triggers) != 0 || Count(keys) != 2 ||
                Count(correctKeys) != 2 || Count(columns) != 4)
                return C0601ContactReservationResult.Unavailable;

            var guard = await Scalar(db, tx,
                "SELECT GuardId FROM ContactAdmissionGuard WHERE GuardId=1 FOR UPDATE", cancellationToken);
            if (Count(guard) != 1) return C0601ContactReservationResult.Unavailable;

            // A malformed persisted digest would evade the binary partition or
            // nonce lookup. Reject the entire isolated admission history before
            // counting quotas or accepting a replay; never normalize stored rows.
            var malformed = await Scalar(db, tx, """
                SELECT COUNT(*) FROM ContactAdmissionNonce
                WHERE NOT REGEXP_LIKE(NonceDigest, '^[0-9a-f]{64}
                cancellationToken);
            if (latest is DateTime last && last.Ticks > request.CreatedUtc.Ticks)
                return C0601ContactReservationResult.Unavailable;
            if (latest is not null && latest is not DBNull && latest is not DateTime)
                return C0601ContactReservationResult.Unavailable;

            var duplicate = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE NonceDigest=@nonce",
                cancellationToken, ("@nonce", request.NonceDigest));
            if (Count(duplicate) != 0) return C0601ContactReservationResult.Duplicate;

            var global = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start",
                cancellationToken, ("@start", request.WindowStartUtc));
            var partition = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start AND PartitionDigest=@partition",
                cancellationToken, ("@start", request.WindowStartUtc), ("@partition", request.PartitionDigest));
            if (Count(global) < 0 || Count(partition) < 0)
                return C0601ContactReservationResult.Unavailable;
            if (Count(global) >= request.MaxGlobal || Count(partition) >= request.MaxPerPartition)
                return C0601ContactReservationResult.RateLimited;

            await using (var insert = Command(db, tx, """
                INSERT INTO ContactAdmissionNonce (NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc)
                VALUES (@nonce,@partition,@now,@expiry)
                """, ("@nonce", request.NonceDigest), ("@partition", request.PartitionDigest),
                ("@now", request.CreatedUtc), ("@expiry", request.ExpiresUtc)))
            {
                if (await insert.ExecuteNonQueryAsync(cancellationToken) != 1)
                    return C0601ContactReservationResult.Unavailable;
            }
            // Confirm exact durable representation before acknowledging the transaction.
            await using (var verify = Command(db, tx, """
                SELECT NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc
                FROM ContactAdmissionNonce WHERE NonceDigest=@nonce
                """, ("@nonce", request.NonceDigest)))
            await using (var row = await verify.ExecuteReaderAsync(cancellationToken))
            {
                if (!await row.ReadAsync(cancellationToken) ||
                    !string.Equals(row.GetString(0), request.NonceDigest, StringComparison.Ordinal) ||
                    !string.Equals(row.GetString(1), request.PartitionDigest, StringComparison.Ordinal) ||
                    row.GetDateTime(2).Ticks != request.CreatedUtc.Ticks ||
                    row.GetDateTime(3).Ticks != request.ExpiresUtc.Ticks ||
                    await row.ReadAsync(cancellationToken))
                    return C0601ContactReservationResult.Unavailable;
            }
            cancellationToken.ThrowIfCancellationRequested();
            await tx.CommitAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Reserved;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Unavailable;
        }
    }

    private static bool Utc(DateTime value) => value.Kind == DateTimeKind.Utc &&
        value.Year >= 1000 && value.Ticks % 10 == 0;
    private static bool Digest(string? value) => value is { Length: 64 } &&
        value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
    private static long Count(object? value) => value is null or DBNull ? -1 : Convert.ToInt64(value);
    private static DbCommand Command(DbConnection db, DbTransaction tx, string sql,
        params (string Name, object Value)[] parameters)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        foreach (var (name, value) in parameters)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = name;
            p.Value = value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }
    private static async Task<object?> Scalar(DbConnection db, DbTransaction tx, string sql,
        CancellationToken token, params (string Name, object Value)[] parameters)
    {
        await using var cmd = Command(db, tx, sql, parameters);
        return await cmd.ExecuteScalarAsync(token);
    }
}
, 'c')
                   OR NOT REGEXP_LIKE(PartitionDigest, '^[0-9a-f]{64}
                cancellationToken);
            if (latest is DateTime last && last.Ticks > request.CreatedUtc.Ticks)
                return C0601ContactReservationResult.Unavailable;
            if (latest is not null && latest is not DBNull && latest is not DateTime)
                return C0601ContactReservationResult.Unavailable;

            var duplicate = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE NonceDigest=@nonce",
                cancellationToken, ("@nonce", request.NonceDigest));
            if (Count(duplicate) != 0) return C0601ContactReservationResult.Duplicate;

            var global = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start",
                cancellationToken, ("@start", request.WindowStartUtc));
            var partition = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start AND PartitionDigest=@partition",
                cancellationToken, ("@start", request.WindowStartUtc), ("@partition", request.PartitionDigest));
            if (Count(global) < 0 || Count(partition) < 0)
                return C0601ContactReservationResult.Unavailable;
            if (Count(global) >= request.MaxGlobal || Count(partition) >= request.MaxPerPartition)
                return C0601ContactReservationResult.RateLimited;

            await using (var insert = Command(db, tx, """
                INSERT INTO ContactAdmissionNonce (NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc)
                VALUES (@nonce,@partition,@now,@expiry)
                """, ("@nonce", request.NonceDigest), ("@partition", request.PartitionDigest),
                ("@now", request.CreatedUtc), ("@expiry", request.ExpiresUtc)))
            {
                if (await insert.ExecuteNonQueryAsync(cancellationToken) != 1)
                    return C0601ContactReservationResult.Unavailable;
            }
            // Confirm exact durable representation before acknowledging the transaction.
            await using (var verify = Command(db, tx, """
                SELECT NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc
                FROM ContactAdmissionNonce WHERE NonceDigest=@nonce
                """, ("@nonce", request.NonceDigest)))
            await using (var row = await verify.ExecuteReaderAsync(cancellationToken))
            {
                if (!await row.ReadAsync(cancellationToken) ||
                    !string.Equals(row.GetString(0), request.NonceDigest, StringComparison.Ordinal) ||
                    !string.Equals(row.GetString(1), request.PartitionDigest, StringComparison.Ordinal) ||
                    row.GetDateTime(2).Ticks != request.CreatedUtc.Ticks ||
                    row.GetDateTime(3).Ticks != request.ExpiresUtc.Ticks ||
                    await row.ReadAsync(cancellationToken))
                    return C0601ContactReservationResult.Unavailable;
            }
            cancellationToken.ThrowIfCancellationRequested();
            await tx.CommitAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Reserved;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Unavailable;
        }
    }

    private static bool Utc(DateTime value) => value.Kind == DateTimeKind.Utc &&
        value.Year >= 1000 && value.Ticks % 10 == 0;
    private static bool Digest(string? value) => value is { Length: 64 } &&
        value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
    private static long Count(object? value) => value is null or DBNull ? -1 : Convert.ToInt64(value);
    private static DbCommand Command(DbConnection db, DbTransaction tx, string sql,
        params (string Name, object Value)[] parameters)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        foreach (var (name, value) in parameters)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = name;
            p.Value = value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }
    private static async Task<object?> Scalar(DbConnection db, DbTransaction tx, string sql,
        CancellationToken token, params (string Name, object Value)[] parameters)
    {
        await using var cmd = Command(db, tx, sql, parameters);
        return await cmd.ExecuteScalarAsync(token);
    }
}
, 'c')
                   OR CreatedUtc >= ExpiresUtc
                """, cancellationToken);
            if (Count(malformed) != 0) return C0601ContactReservationResult.Unavailable;

            var latest = await Scalar(db, tx, "SELECT MAX(CreatedUtc) FROM ContactAdmissionNonce",
                cancellationToken);
            if (latest is DateTime last && last.Ticks > request.CreatedUtc.Ticks)
                return C0601ContactReservationResult.Unavailable;
            if (latest is not null && latest is not DBNull && latest is not DateTime)
                return C0601ContactReservationResult.Unavailable;

            var duplicate = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE NonceDigest=@nonce",
                cancellationToken, ("@nonce", request.NonceDigest));
            if (Count(duplicate) != 0) return C0601ContactReservationResult.Duplicate;

            var global = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start",
                cancellationToken, ("@start", request.WindowStartUtc));
            var partition = await Scalar(db, tx,
                "SELECT COUNT(*) FROM ContactAdmissionNonce WHERE CreatedUtc>@start AND PartitionDigest=@partition",
                cancellationToken, ("@start", request.WindowStartUtc), ("@partition", request.PartitionDigest));
            if (Count(global) < 0 || Count(partition) < 0)
                return C0601ContactReservationResult.Unavailable;
            if (Count(global) >= request.MaxGlobal || Count(partition) >= request.MaxPerPartition)
                return C0601ContactReservationResult.RateLimited;

            await using (var insert = Command(db, tx, """
                INSERT INTO ContactAdmissionNonce (NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc)
                VALUES (@nonce,@partition,@now,@expiry)
                """, ("@nonce", request.NonceDigest), ("@partition", request.PartitionDigest),
                ("@now", request.CreatedUtc), ("@expiry", request.ExpiresUtc)))
            {
                if (await insert.ExecuteNonQueryAsync(cancellationToken) != 1)
                    return C0601ContactReservationResult.Unavailable;
            }
            // Confirm exact durable representation before acknowledging the transaction.
            await using (var verify = Command(db, tx, """
                SELECT NonceDigest,PartitionDigest,CreatedUtc,ExpiresUtc
                FROM ContactAdmissionNonce WHERE NonceDigest=@nonce
                """, ("@nonce", request.NonceDigest)))
            await using (var row = await verify.ExecuteReaderAsync(cancellationToken))
            {
                if (!await row.ReadAsync(cancellationToken) ||
                    !string.Equals(row.GetString(0), request.NonceDigest, StringComparison.Ordinal) ||
                    !string.Equals(row.GetString(1), request.PartitionDigest, StringComparison.Ordinal) ||
                    row.GetDateTime(2).Ticks != request.CreatedUtc.Ticks ||
                    row.GetDateTime(3).Ticks != request.ExpiresUtc.Ticks ||
                    await row.ReadAsync(cancellationToken))
                    return C0601ContactReservationResult.Unavailable;
            }
            cancellationToken.ThrowIfCancellationRequested();
            await tx.CommitAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Reserved;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return C0601ContactReservationResult.Unavailable;
        }
    }

    private static bool Utc(DateTime value) => value.Kind == DateTimeKind.Utc &&
        value.Year >= 1000 && value.Ticks % 10 == 0;
    private static bool Digest(string? value) => value is { Length: 64 } &&
        value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
    private static long Count(object? value) => value is null or DBNull ? -1 : Convert.ToInt64(value);
    private static DbCommand Command(DbConnection db, DbTransaction tx, string sql,
        params (string Name, object Value)[] parameters)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        foreach (var (name, value) in parameters)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = name;
            p.Value = value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }
    private static async Task<object?> Scalar(DbConnection db, DbTransaction tx, string sql,
        CancellationToken token, params (string Name, object Value)[] parameters)
    {
        await using var cmd = Command(db, tx, sql, parameters);
        return await cmd.ExecuteScalarAsync(token);
    }
}
