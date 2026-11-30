using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaRegistroGaleriaSchema.MigrationId)]
public sealed class QaRegistroGaleriaV9 : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // MySQL DDL has implicit commits. Never pretend this delta is atomic.
        // Run only after exact rehearsal and a verified backup; partial DDL
        // requires reconciliation, not a blind retry or destructive Down.
        foreach (var ddl in QaRegistroGaleriaSchema.SentenciasV9())
            m.Sql(ddl, suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified backup through the authorized QA recovery plan. Do not discard gallery metadata or private object references.");
}
