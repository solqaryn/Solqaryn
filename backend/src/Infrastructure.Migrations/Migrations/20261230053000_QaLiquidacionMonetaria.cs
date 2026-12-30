using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaAud06LiquidacionPhysicalContract.MigrationId)]
public sealed class QaLiquidacionMonetaria : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaAud06LiquidacionPhysicalContract.Sentencias())
            migrationBuilder.Sql(ddl,suppressTransaction:true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
        => throw new NotSupportedException("No se eliminan liquidaciones ni patas históricas. Usar restauración institucional acreditada.");
}
