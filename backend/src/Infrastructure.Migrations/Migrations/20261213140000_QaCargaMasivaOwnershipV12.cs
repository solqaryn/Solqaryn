using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCargaMasivaOwnershipV12.MigrationId)]
public sealed class QaCargaMasivaOwnershipV12Migration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // DDL only. Never infer historical ownership. Rehearse on a verified restored backup.
        m.AddColumn<int>("EmpresaId", "CargasMasivas", type: "int", nullable: true);
        m.CreateIndex(QaCommercialOwnershipV1.OwnerIndex("CargasMasivas"), "CargasMasivas",
            new[] { "EmpresaId", "Id" }, unique: true);
        m.AddForeignKey(QaCommercialOwnershipV1.OwnerForeignKey("CargasMasivas"), "CargasMasivas",
            "EmpresaId", "Empresas", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
        m.Sql("ALTER TABLE `CargasMasivas` DROP INDEX `IX_CargasMasivas_Tipo_HashArchivo`, ADD COLUMN "
            + QaCommercialOwnershipV1.ScopeColumnDefinition
            + ", ADD UNIQUE INDEX `IX_CargasMasivas_Tipo_HashArchivo` (`EmpresaUnicidad`, `Tipo`, `HashArchivo`)",
            suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified pre-V12 backup; never collapse enterprise ownership.");
}
