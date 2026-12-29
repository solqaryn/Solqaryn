using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaActivoContablePhysicalContract.MigrationId)]
public sealed class QaActivoContable : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach(var ddl in QaActivoContablePhysicalContract.Sentencias())migrationBuilder.Sql(ddl,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder migrationBuilder)=>
        throw new NotSupportedException("El historial contable patrimonial se preserva; recuperación únicamente con procedimiento institucional.");
}
