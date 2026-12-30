using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCompraDocumentoReservaPhysicalContract.MigrationId)]
public sealed class QaCompraDocumentoReservaR2 : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaCompraDocumentoReservaPhysicalContract.Sentencias())
            migrationBuilder.Sql(ddl,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("Preservar reservas y tombstones; recuperación institucional desde respaldo.");
}
