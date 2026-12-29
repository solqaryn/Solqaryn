using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration(QaSerieExpedientePhysicalContract.MigrationId)]
public sealed class QaSerieExpediente : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach(var sql in QaSerieExpedientePhysicalContract.Sentencias())m.Sql(sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("PHY04: conservar historial y anexos; no borrar automáticamente.");
}
