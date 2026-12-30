using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaAud06CuentaMonedaPhysicalContract.MigrationId)]
public sealed class QaCuentaMonedaSecundaria : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaAud06CuentaMonedaPhysicalContract.Sentencias())
            migrationBuilder.Sql(ddl,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("No reconstruir ni perder la moneda de una cuenta; restauración institucional desde respaldo.");
}
