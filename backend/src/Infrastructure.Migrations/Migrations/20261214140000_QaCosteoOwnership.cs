using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCosteoOwnership.MigrationId)]
public sealed class QaCosteoOwnershipMigration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // Fail quickly on contention; never drain or kill unrelated QA sessions.
        m.Sql("SET SESSION lock_wait_timeout = 5", suppressTransaction: true);
        m.Sql(QaCosteoOwnership.Ddl, suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified pre-costeo backup; never collapse enterprise ownership.");
}
