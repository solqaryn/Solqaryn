using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration(QaCajaGaleriaPhysicalContract.MigrationId)]
public sealed class QaCajaGaleria : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach(var sql in QaCajaGaleriaPhysicalContract.Sentencias())m.Sql(sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m) => throw new NotSupportedException("PHY02: conservar relaciones y fotos privadas; no borrar mediante rollback automático.");
}
