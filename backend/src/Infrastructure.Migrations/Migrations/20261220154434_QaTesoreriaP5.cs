using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

#nullable disable

namespace Solqaryn.Infrastructure.Migrations.Oracle
{
    /// <inheritdoc />
    [DbContext(typeof(AppDbContext))]
    [Migration("20261220154434_QaTesoreriaP5")]
    public sealed class QaTesoreriaP5 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ClaveTrasladoCajaHash",
                table: "MovimientosFinancieros",
                type: "varchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CobroFacturaPagoId",
                table: "MovimientosFinancieros",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PagoProveedorAplicacionId",
                table: "MovimientosFinancieros",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TrasladoCajaMovimientoId",
                table: "MovimientosFinancieros",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "EmpresaId",
                table: "Cajas",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CobroFacturaPagoId",
                table: "CajaMovimientos",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PagoProveedorAplicacionId",
                table: "CajaMovimientos",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ReversionMovimientoId",
                table: "CajaMovimientos",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_MovimientosFinancieros_ClaveTrasladoCajaHash",
                table: "MovimientosFinancieros",
                column: "ClaveTrasladoCajaHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MovimientosFinancieros_TrasladoCajaMovimientoId",
                table: "MovimientosFinancieros",
                column: "TrasladoCajaMovimientoId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_MovFin_CobroFacturaPagoId",
                table: "MovimientosFinancieros",
                column: "CobroFacturaPagoId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_MovFin_PagoProveedorAplicacionId",
                table: "MovimientosFinancieros",
                column: "PagoProveedorAplicacionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Cajas_Tesoreria_EmpresaId",
                table: "Cajas",
                column: "EmpresaId");

            migrationBuilder.CreateIndex(
                name: "IX_CajaMovimientos_CobroFacturaPagoId",
                table: "CajaMovimientos",
                column: "CobroFacturaPagoId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CajaMovimientos_PagoProveedorAplicacionId",
                table: "CajaMovimientos",
                column: "PagoProveedorAplicacionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CajaMovimientos_ReversionMovimientoId",
                table: "CajaMovimientos",
                column: "ReversionMovimientoId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_CajaMovimientos_AplicacionesCuentaPorPagar_PagoProveedorApli~",
                table: "CajaMovimientos",
                column: "PagoProveedorAplicacionId",
                principalTable: "AplicacionesCuentaPorPagar",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CajaMovimientos_CajaMovimientos_ReversionMovimientoId",
                table: "CajaMovimientos",
                column: "ReversionMovimientoId",
                principalTable: "CajaMovimientos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CajaMovimientos_FacturaPagos_CobroFacturaPagoId",
                table: "CajaMovimientos",
                column: "CobroFacturaPagoId",
                principalTable: "FacturaPagos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Cajas_Empresas_EmpresaId",
                table: "Cajas",
                column: "EmpresaId",
                principalTable: "Empresas",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MovimientosFinancieros_AplicacionesCuentaPorPagar_PagoProvee~",
                table: "MovimientosFinancieros",
                column: "PagoProveedorAplicacionId",
                principalTable: "AplicacionesCuentaPorPagar",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MovimientosFinancieros_CajaMovimientos_TrasladoCajaMovimient~",
                table: "MovimientosFinancieros",
                column: "TrasladoCajaMovimientoId",
                principalTable: "CajaMovimientos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MovimientosFinancieros_FacturaPagos_CobroFacturaPagoId",
                table: "MovimientosFinancieros",
                column: "CobroFacturaPagoId",
                principalTable: "FacturaPagos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder) =>
            throw new NotSupportedException("El retiro de Tesorería no debe descartar movimientos ni sus vínculos históricos. Use un plan de restauración verificado.");
    }
}
