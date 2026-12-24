using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261224233000_QaCajaMovimientoIdempotencia")]
public sealed class QaCajaMovimientoIdempotencia : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Historical and system-generated entries remain NULL; never infer identities.
        migrationBuilder.AddColumn<string>("ClaveIdempotencia", "CajaMovimientos", type: "varchar(36)", maxLength: 36, nullable: true);
        migrationBuilder.CreateIndex("UX_CajaMovimientos_Sesion_Clave", "CajaMovimientos", new[] { "CajaSesionId", "ClaveIdempotencia" }, unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("No se deben descartar claves de movimientos ya registrados. Use rollback aplicativo compatible o restauración verificada.");
}
