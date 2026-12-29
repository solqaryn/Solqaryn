using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration(QaLoteExpedientePhysicalContract.MigrationId)]
public sealed class QaLoteExpediente : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach(var sql in QaLoteExpedientePhysicalContract.Sentencias())m.Sql(sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("PHY03: conservar historial y anexos; no borrar automáticamente.");
}
