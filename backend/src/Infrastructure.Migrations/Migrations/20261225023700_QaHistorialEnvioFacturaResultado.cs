using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261225023700_QaHistorialEnvioFacturaResultado")]
public sealed class QaHistorialEnvioFacturaResultado : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Los estados de handoff de WhatsApp son parte del contrato de auditoría;
        // no truncar ni reinterpretar los estados históricos.
        migrationBuilder.AlterColumn<string>(
            name: "Resultado", table: "HistorialEnviosFactura",
            type: "varchar(50)", maxLength: 50, nullable: false,
            oldClrType: typeof(string), oldType: "varchar(20)", oldMaxLength: 20);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("No se deben truncar resultados de auditoría ya registrados. Use rollback aplicativo compatible o restauración verificada.");
}
