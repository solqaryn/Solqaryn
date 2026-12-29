using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaHistorialCategoriaPhysicalContract.MigrationId)]
public sealed class QaHistorialCategoria : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaHistorialCategoriaPhysicalContract.Sentencias()) migrationBuilder.Sql(ddl,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("Preservar la evidencia histórica; recuperación mediante procedimiento institucional.");
}
