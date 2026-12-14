using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261214090000_C0701VentaFacturaTipoInventarioSnapshot")]
public sealed class C0701VentaFacturaTipoInventarioSnapshot : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(name: "TipoInventarioSnapshot", table: "VentaDetalles", type: "int", nullable: true);
        migrationBuilder.AddColumn<int>(name: "TipoInventarioSnapshot", table: "FacturaDetalles", type: "int", nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        throw new InvalidOperationException("Rollback por código: conservar snapshots comerciales históricos y columnas aditivas.");
    }
}
