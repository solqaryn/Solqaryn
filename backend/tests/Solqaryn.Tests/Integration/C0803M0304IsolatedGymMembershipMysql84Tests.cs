using MySqlConnector;
using Xunit;
using OracleConnection = MySql.Data.MySqlClient.MySqlConnection;
using Store = Solqaryn.Infrastructure.AutomationV5.C0803IsolatedGymMembershipStore;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0803M0304IsolatedGymMembershipMysql84Tests
{
    [Fact]
    public async Task TenantBranchRevisionConcurrencyAndRollbackRemainIsolated()
    {
        var raw = Environment.GetEnvironmentVariable("C1502_M0503_MYSQL_TEST")
            ?? throw new InvalidOperationException("MYSQL84_EPHEMERAL_REQUIRED");
        var info = new MySqlConnectionStringBuilder(raw);
        if (info.Server != "127.0.0.1" || info.Port != 3306 ||
            info.Database != "solqaryn_c1502_m0503" || info.UserID != "root" ||
            info.SslMode != MySqlSslMode.Disabled)
            throw new InvalidOperationException("MYSQL84_LOOPBACK_ONLY");

        var schema = "c0803_m0304_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync()));
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = "CREATE DATABASE " + schema;
            await create.ExecuteNonQueryAsync();
        }
        try
        {
            info.Database = schema;
            var native = new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(raw)
                { Database = schema, Pooling = false }.ConnectionString;
            await using var fixture = new MySqlConnection(info.ConnectionString);
            await fixture.OpenAsync();
            async Task Sql(string sql)
            {
                await using var cmd = fixture.CreateCommand();
                cmd.CommandText = sql;
                await cmd.ExecuteNonQueryAsync();
            }

            await Sql(Store.SchemaSql);
            await Sql("""
                INSERT INTO V44C0803GymMembership VALUES
                (10,1,3,7,3,1,'2026-01-01','2027-01-01',1,0,0),
                (20,1,4,7,3,1,'2026-01-01','2027-01-01',1,0,0)
                """);
            var store = new Store(() => new OracleConnection(native));
            var a = Assert.IsType<Solqaryn.Domain.AutomationV5.C0803GymMembershipDomainRules.MembershipSnapshot>(
                await store.ReadAsync(10,1,7));
            Assert.Equal(10,a.TenantEmpresaId);
            Assert.Equal(3,a.PlanId);
            Assert.Equal(DateTimeKind.Utc,a.StartsAtUtc.Kind);
            Assert.False(a.ErpPaymentReconciled);
            Assert.Null(await store.ReadAsync(10,1,8));
            Assert.Null(await store.ReadAsync(30,1,7));
            Assert.Null(await new Store(() => new OracleConnection(raw)).ReadAsync(10,1,7));

            Assert.Equal(Store.Status.Denied,(await store.SetSuspensionAsync(0,1,7,1,true)).Code);
            Assert.Equal(Store.Status.Missing,(await store.SetSuspensionAsync(10,1,8,1,true)).Code);
            var results = await Task.WhenAll(store.SetSuspensionAsync(10,1,7,1,true),
                store.SetSuspensionAsync(10,1,7,1,true));
            Assert.Single(results, x => x.Code == Store.Status.Applied);
            Assert.Single(results, x => x.Code == Store.Status.AlreadyCurrent);
            Assert.Equal(Store.Status.Stale,(await store.SetSuspensionAsync(10,1,7,1,false)).Code);
            Assert.Equal(2L,(await store.ReadAsync(10,1,7))!.Version);
            Assert.True((await store.ReadAsync(10,1,7))!.SuspensionActive);
            Assert.Equal(1L,(await store.ReadAsync(20,1,7))!.Version);
            Assert.False((await store.ReadAsync(20,1,7))!.SuspensionActive);

            await Sql("""
                CREATE TRIGGER c0803_reject_update BEFORE UPDATE ON V44C0803GymMembership
                FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='fixture failure'
                """);
            Assert.Equal(Store.Status.Unavailable,(await store.SetSuspensionAsync(10,1,7,2,false)).Code);
            Assert.Equal(2L,(await store.ReadAsync(10,1,7))!.Version);
            Assert.True((await store.ReadAsync(10,1,7))!.SuspensionActive);
            await Sql("DROP TRIGGER c0803_reject_update");
            Assert.Equal(Store.Status.Applied,(await store.SetSuspensionAsync(10,1,7,2,false)).Code);
            Assert.False((await store.ReadAsync(10,1,7))!.SuspensionActive);
            Assert.Equal(3L,(await store.ReadAsync(10,1,7))!.Version);
        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = "DROP DATABASE " + schema;
            await drop.ExecuteNonQueryAsync();
        }
    }
}
