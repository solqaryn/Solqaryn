using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaActivoCicloPhysicalContract.MigrationId)]
public sealed class QaActivoCiclo : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaActivoCicloPhysicalContract.Sentencias())migrationBuilder.Sql(ddl,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder migrationBuilder)=>
        throw new NotSupportedException("El historial patrimonial no se elimina. Requiere recuperación institucional respaldada.");
}
