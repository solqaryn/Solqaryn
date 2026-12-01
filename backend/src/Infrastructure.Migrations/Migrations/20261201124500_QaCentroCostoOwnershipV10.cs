using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCentroCostoOwnershipV10.MigrationId)]
public sealed class QaCentroCostoOwnershipV10Migration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // DDL commits implicitly. Authorized restored backup rehearsal is mandatory.
        m.Sql("""
            ALTER TABLE CentrosCosto ADD COLUMN EmpresaId int NULL,
              DROP INDEX UX_CentrosCosto_Codigo_Activo,
              MODIFY COLUMN CodigoActivoUnico varchar(64) GENERATED ALWAYS AS (IF(Eliminado = 0, CONCAT(IF(EmpresaId IS NULL, 'LEGACY', CONCAT('E:', EmpresaId)), ':', UPPER(TRIM(Codigo))), NULL)) STORED,
              ADD UNIQUE INDEX UX_CentrosCosto_Codigo_Activo (CodigoActivoUnico),
              ADD INDEX IX_CentrosCosto_EmpresaId (EmpresaId),
              ADD INDEX IX_CentrosCosto_EmpresaId_SucursalId (EmpresaId,SucursalId),
              ADD CONSTRAINT FK_CentrosCosto_Empresas_EmpresaId FOREIGN KEY (EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT
            """, suppressTransaction: true);
        m.Sql(QaCentroCostoOwnershipV10.CompositeForeignKeyDdl, suppressTransaction: true);
        // Only an existing branch relation supplies deterministic ownership.
        // Other legacy rows remain unassigned and invisible to HTTP tenants.
        m.Sql("""
            UPDATE CentrosCosto c JOIN Sucursales s ON s.Id=c.SucursalId
            SET c.EmpresaId=s.EmpresaId WHERE c.Tipo=1 AND c.EmpresaId IS NULL AND s.EmpresaId IS NOT NULL
            """, suppressTransaction: true);
    }
    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified pre-V10 backup; never discard tenant ownership.");
}
