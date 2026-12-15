using System.Data;
using System.Data.Common;
using MySql.Data.MySqlClient;
using Rules = Solqaryn.Domain.AutomationV5.C0803GymMembershipDomainRules;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>Disposable MySQL rehearsal only. Not registered in DI, not an ERP
/// payment source, and not authority to grant access or modify a real membership.</summary>
public sealed class C0803IsolatedGymMembershipStore(Func<DbConnection> factory)
{
    public const string SchemaSql = """
        CREATE TABLE V44C0803GymMembership (
            TenantId INT NOT NULL, MemberId INT NOT NULL, PlanId INT NOT NULL,
            BranchId INT NOT NULL, MemberState INT NOT NULL, Revision BIGINT NOT NULL,
            StartsUtc DATETIME(6) NOT NULL, EndsUtc DATETIME(6) NOT NULL,
            PlanActive TINYINT NOT NULL, SuspensionActive TINYINT NOT NULL,
            CredentialRevoked TINYINT NOT NULL,
            PRIMARY KEY(TenantId, MemberId),
            CHECK(TenantId > 0 AND MemberId > 0 AND PlanId > 0 AND BranchId > 0
              AND MemberState BETWEEN 1 AND 6 AND Revision > 0 AND StartsUtc < EndsUtc
              AND PlanActive IN (0,1) AND SuspensionActive IN (0,1) AND CredentialRevoked IN (0,1))
        ) ENGINE=InnoDB
        """;

    public enum Status { Denied, Missing, Stale, Applied, AlreadyCurrent, Unavailable }
    public readonly record struct Result(Status Code, long? Revision = null);
    private const string Query = """
        SELECT TenantId, MemberId, PlanId, BranchId, MemberState, Revision,
               StartsUtc, EndsUtc, PlanActive, SuspensionActive, CredentialRevoked
        FROM V44C0803GymMembership WHERE TenantId=@tenant AND MemberId=@member AND BranchId=@branch
        """;

    private static bool IsIsolated(DbConnection db)
    {
        if (db is not MySqlConnection || db.State != ConnectionState.Closed) return false;
        var info = new MySqlConnectionStringBuilder(db.ConnectionString);
        const string prefix = "c0803_m0304_";
        return info.Server == "127.0.0.1" && info.Port == 3306 && info.UserID == "root"
            && info.Database.StartsWith(prefix, StringComparison.Ordinal)
            && Guid.TryParseExact(info.Database[prefix.Length..], "N", out _);
    }

    private static DbCommand Scoped(DbConnection db, DbTransaction? tx, string sql,
        int tenant, int member, int branch)
    {
        var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        Add(cmd, "@tenant", tenant);
        Add(cmd, "@member", member);
        Add(cmd, "@branch", branch);
        return cmd;
    }

    private static void Add(DbCommand cmd, string name, object value)
    {
        var parameter = cmd.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        cmd.Parameters.Add(parameter);
    }

    public async Task<Rules.MembershipSnapshot?> ReadAsync(int tenant, int member, int branch,
        CancellationToken token = default)
    {
        token.ThrowIfCancellationRequested();
        if (tenant <= 0 || member <= 0 || branch <= 0) return null;
        try
        {
            await using var db = factory();
            if (!IsIsolated(db)) return null;
            await db.OpenAsync(token);
            if (!db.ServerVersion.StartsWith("8.4.", StringComparison.Ordinal)) return null;
            await using var cmd = Scoped(db, null, Query, tenant, member, branch);
            await using var rows = await cmd.ExecuteReaderAsync(token);
            if (!await rows.ReadAsync(token)) return null;
            var state = (Rules.MembershipState)rows.GetInt32(4);
            if (!Enum.IsDefined(state)) return null;
            return new Rules.MembershipSnapshot(rows.GetInt32(0), rows.GetInt32(1),
                rows.GetInt32(2), rows.GetInt32(3), state, rows.GetInt64(5),
                DateTime.SpecifyKind(rows.GetDateTime(6), DateTimeKind.Utc),
                DateTime.SpecifyKind(rows.GetDateTime(7), DateTimeKind.Utc),
                rows.GetBoolean(8), rows.GetBoolean(9), rows.GetBoolean(10), false);
        }
        catch (Exception ex) when (ex is not OperationCanceledException && !token.IsCancellationRequested)
        { return null; }
    }

    // Rehearse revision-fenced suspension flag changes; no access/ERP decisions.
    // AlreadyCurrent only means converged data at expected+1, not a durable request receipt.
    public async Task<Result> SetSuspensionAsync(int tenant, int member, int branch,
        long expected, bool suspended, CancellationToken token = default)
    {
        token.ThrowIfCancellationRequested();
        if (tenant <= 0 || member <= 0 || branch <= 0 || expected <= 0 || expected == long.MaxValue)
            return new(Status.Denied);
        try
        {
            await using var db = factory();
            if (!IsIsolated(db)) return new(Status.Denied);
            await db.OpenAsync(token);
            if (!db.ServerVersion.StartsWith("8.4.", StringComparison.Ordinal)) return new(Status.Denied);
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, token);
            long revision;
            bool current;
            await using (var cmd = Scoped(db, tx, Query + " FOR UPDATE", tenant, member, branch))
            await using (var rows = await cmd.ExecuteReaderAsync(token))
            {
                if (!await rows.ReadAsync(token)) return new(Status.Missing);
                revision = rows.GetInt64(5);
                current = rows.GetBoolean(9);
            }
            if (revision == expected + 1 && current == suspended)
                return new(Status.AlreadyCurrent, revision);
            if (revision != expected) return new(Status.Stale, revision);
            await using (var cmd = Scoped(db, tx, """
                UPDATE V44C0803GymMembership SET SuspensionActive=@suspended, Revision=Revision+1
                WHERE TenantId=@tenant AND MemberId=@member AND BranchId=@branch AND Revision=@expected
                """, tenant, member, branch))
            {
                Add(cmd, "@suspended", suspended ? 1 : 0);
                Add(cmd, "@expected", expected);
                if (await cmd.ExecuteNonQueryAsync(token) != 1) return new(Status.Stale);
            }
            await tx.CommitAsync(token);
            return new(Status.Applied, expected + 1);
        }
        catch (Exception ex) when (ex is not OperationCanceledException && !token.IsCancellationRequested)
        { return new(Status.Unavailable); }
    }
}
