using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration(QaActivoFijoPhysicalContract.MigrationId)]
public sealed class QaActivoFijo : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach(var sql in QaActivoFijoPhysicalContract.Sentencias())m.Sql(sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("PHY05: no borrar registros patrimoniales ni documentos; preservar historia.");
}
