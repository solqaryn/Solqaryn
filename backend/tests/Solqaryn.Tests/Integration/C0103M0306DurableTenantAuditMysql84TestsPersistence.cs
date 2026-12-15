using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Integration;

// Separate persistence criterion C01-03.M05.03. HTTP authorization is tested
// in the existing signed JWT A/B fixture, not replaced by this repository test.
[Trait("Category", "Integration")]
public sealed class C0103M0306DurableTenantAuditMysql84TestsPersistence
{
    [Fact]
    public async Task ConfigurationCommitAndRollbackAreIsolatedByTenant()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var root = new MySqlConnectionStringBuilder(raw);
        if (root.Server is not ("localhost" or "127.0.0.1") ||
            root.Port != 3306 || root.UserID != "root")
            throw new InvalidOperationException("MYSQL_LOOPBACK_ONLY");
        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c0103_m0503_" + Guid.NewGuid().ToString("N")
        };
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated.ConnectionString,
                x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int a, b;
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var first = new Empresa("M0503 A");
                var second = new Empresa("M0503 B");
                db.Set<Empresa>().AddRange(first, second);
                await db.SaveChangesAsync();
                a = first.Id;
                b = second.Id;
                db.Set<ConfigEmpresa>().AddRange(new ConfigEmpresa(a),
                    new ConfigEmpresa(b) { Moneda = "USD" });
                await db.SaveChangesAsync();
            }

            async Task Verify(string currencyA, long versionA)
            {
                await using var db = new AppDbContext(options);
                var repository = new EmpresaConfiguracionRepository(db);
                var rowA = await repository.GetTenantAsync(a);
                var rowB = await repository.GetTenantAsync(b);
                Assert.NotNull(rowA);
                Assert.NotNull(rowB);
                Assert.Equal(a, rowA.EmpresaId);
                Assert.Equal(b, rowB.EmpresaId);
                Assert.Equal(currencyA, rowA.Moneda);
                Assert.Equal(versionA, rowA.Version);
                Assert.Equal("USD", rowB.Moneda);
                Assert.Equal(1L, rowB.Version);
                Assert.Equal(2, await db.Set<ConfigEmpresa>().CountAsync());
            }

            await Verify("HNL", 1);
            await using (var db = new AppDbContext(options))
            {
                var repository = new EmpresaConfiguracionRepository(db);
                var uow = new UnitOfWork(db);
                var failure = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    uow.ExecuteInTransactionAsync(async () =>
                    {
                        var row = (await repository.GetTenantAsync(a))!;
                        row.Moneda = "EUR";
                        row.Version++;
                        repository.UpdateTenant(row);
                        Assert.True(await repository.SaveChangesAsync());
                        Assert.Equal("EUR", (await repository.GetTenantAsync(a))!.Moneda);
                        throw new InvalidOperationException("FIXTURE_ROLLBACK_AFTER_SAVE");
                    }));
                Assert.Equal("FIXTURE_ROLLBACK_AFTER_SAVE", failure.Message);
            }
            // New context and new SQL query; not the rolled-back change tracker.
            await Verify("HNL", 1);

            await using (var db = new AppDbContext(options))
            {
                var repository = new EmpresaConfiguracionRepository(db);
                await new UnitOfWork(db).ExecuteInTransactionAsync(async () =>
                {
                    var row = (await repository.GetTenantAsync(a))!;
                    row.Moneda = "EUR";
                    row.Version++;
                    repository.UpdateTenant(row);
                    Assert.True(await repository.SaveChangesAsync());
                });
            }
            await Verify("EUR", 2);
        }
        finally
        {
            await using var admin = new MySqlConnection(raw);
            await admin.OpenAsync();
            await using var drop = admin.CreateCommand();
            drop.CommandText = "DROP DATABASE IF EXISTS " + (char)96 +
                isolated.Database + (char)96;
            await drop.ExecuteNonQueryAsync();
        }
    }
}
