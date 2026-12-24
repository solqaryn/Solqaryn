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
        migrationBuilder.AddColumn<string>("ClaveIdempotencia", "CajaMovimientos", type: "char(36)", maxLength: 36, fixedLength: true, nullable: true);
        migrationBuilder.CreateIndex("UX_CajaMovimientos_Sesion_Clave", "CajaMovimientos", new[] { "CajaSesionId", "ClaveIdempotencia" }, unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // The rollback removes only this additive metadata, not financial movements.
        migrationBuilder.DropIndex("UX_CajaMovimientos_Sesion_Clave", "CajaMovimientos");
        migrationBuilder.DropColumn("ClaveIdempotencia", "CajaMovimientos");
    }
}
