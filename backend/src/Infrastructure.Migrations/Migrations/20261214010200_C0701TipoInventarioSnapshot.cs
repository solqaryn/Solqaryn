using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261214010200_C0701TipoInventarioSnapshot")]
public sealed class C0701TipoInventarioSnapshot : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(name: "TipoInventarioSnapshot", table: "CotizacionDetalles", type: "int", nullable: true);
        migrationBuilder.AddColumn<int>(name: "TipoInventarioSnapshot", table: "PedidoVentaDetalles", type: "int", nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        throw new InvalidOperationException("Rollback por código: conservar snapshots comerciales históricos y columnas aditivas.");
    }
}
