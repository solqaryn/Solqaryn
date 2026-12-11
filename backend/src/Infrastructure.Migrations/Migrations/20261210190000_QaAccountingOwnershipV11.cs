using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaAccountingOwnershipV11.MigrationId)]
public sealed class QaAccountingOwnershipV11Migration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // MySQL DDL commits implicitly. Rehearse on a verified restored copy first.
        // No UPDATE, DELETE, owner inference or business/IAM data reassignment.
        foreach (var table in QaAccountingOwnershipV11.Tables)
        {
            m.AddColumn<int>("EmpresaId", table.Table, type: "int", nullable: true);
            m.CreateIndex(QaCommercialOwnershipV1.OwnerIndex(table.Table), table.Table, new[] { "EmpresaId", "Id" }, unique: true);
            m.AddForeignKey(QaCommercialOwnershipV1.OwnerForeignKey(table.Table), table.Table, "EmpresaId", "Empresas",
                principalColumn: "Id", onDelete: ReferentialAction.Restrict);
        }
        foreach (var key in QaAccountingOwnershipV11.NaturalKeys)
        {
            var columns = string.Join(", ", new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns).Select(c => "`" + c + "`"));
            m.Sql($"ALTER TABLE `{key.Table}` DROP INDEX `{key.Index}`, ADD COLUMN {QaCommercialOwnershipV1.ScopeColumnDefinition}, ADD UNIQUE INDEX `{key.Index}` ({columns})",
                suppressTransaction: true);
        }
        foreach (var edge in QaAccountingOwnershipV11.Relations)
        {
            m.CreateIndex(edge.Index, edge.Child, edge.Columns);
            m.Sql(QaCommercialOwnershipV1.RelationDdl(edge), suppressTransaction: true);
        }
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified pre-V11 backup; never collapse accounting ownership.");
}
