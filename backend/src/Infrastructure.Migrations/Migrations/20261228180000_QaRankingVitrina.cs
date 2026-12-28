using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

#nullable disable
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaRankingVitrinaPhysicalContract.MigrationId)]
public sealed class QaRankingVitrina : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // Nullable por compatibilidad: una campaña de tipo 6 preexistente no se activa
        // automáticamente ni recibe criterios inventados.
        m.Sql("ALTER TABLE CampanasVitrina ADD COLUMN RankingDias int NULL, ADD COLUMN RankingCanal int NULL, ADD COLUMN RankingCriterio int NULL;",suppressTransaction:true);
        m.Sql("CREATE INDEX IX_Ventas_QaRankingConfirmacion ON Ventas(EmpresaId,Estado,FechaConfirmacion,Id);",suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
        => throw new NotSupportedException("COM05: reversión por revisión anterior y respaldo verificado; no borrar criterios persistidos.");
}
