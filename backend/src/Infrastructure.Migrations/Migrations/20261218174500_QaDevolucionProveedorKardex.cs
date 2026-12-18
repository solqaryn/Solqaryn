using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261218174500_QaDevolucionProveedorKardex")]
public sealed class QaDevolucionProveedorKardexMigration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("SET SESSION lock_wait_timeout = 5;", suppressTransaction: true);
        m.Sql($"""
            ALTER TABLE `MovimientosInventario`
                ADD COLUMN `DevolucionProveedorId` int NULL,
                DROP CHECK `CK_MovimientosInventario_OrigenTipado_Exclusivo_N06`,
                ADD CONSTRAINT `CK_MovimientosInventario_OrigenTipado_Exclusivo_N06`
                    CHECK ({QaDevolucionProveedorPhysicalContract.ExclusividadOrigen}),
                ADD UNIQUE KEY `UX_MovInv_DevolucionProveedor_Correlacion` (`DevolucionProveedorId`, `CorrelationId`),
                ADD CONSTRAINT `FK_MovInv_DevolucionesProveedor_Origen` FOREIGN KEY (`DevolucionProveedorId`) REFERENCES `DevolucionesProveedor` (`Id`) ON DELETE RESTRICT,
                ADD CONSTRAINT `CK_MovInv_DevolucionProveedor_Origen` CHECK ((`DevolucionProveedorId` IS NULL AND `Causa` NOT IN (13,14)) OR (`DevolucionProveedorId` IS NOT NULL AND `Causa` IN (13,14) AND `EmpresaId` IS NOT NULL AND `AlmacenId` IS NOT NULL AND `ProductoVarianteId` IS NOT NULL AND CHAR_LENGTH(`CorrelationId`) > 0 AND `CompraId` IS NULL AND `VentaId` IS NULL AND `ConsumoInsumoId` IS NULL AND `AjusteInventarioId` IS NULL AND `TransferenciaInventarioId` IS NULL AND `RecepcionCompraId` IS NULL AND ((`Causa` = 13 AND `Tipo` = 'Salida' AND `StockAnterior` - `StockNuevo` = `Cantidad`) OR (`Causa` = 14 AND `Tipo` = 'Entrada' AND `StockNuevo` - `StockAnterior` = `Cantidad`)) AND `Cantidad` > 0));
            """, suppressTransaction: true);
        m.Sql("""
            ALTER TABLE `TransicionesTrazabilidadComercial`
                DROP CHECK `CK_TransicionTraza_Origen`,
                ADD CONSTRAINT `CK_TransicionTraza_Origen` CHECK (
                    Cantidad > 0 AND DetalleOrigenId > 0 AND
                    ((Etapa IN (1,4,5,6,7,8) AND MovimientoInventarioId IS NOT NULL) OR
                     (Etapa IN (2,3) AND MovimientoInventarioId IS NULL)));
            """, suppressTransaction: true);
        m.Sql("SET SESSION lock_wait_timeout = DEFAULT;", suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new System.NotSupportedException("No descartar el origen ni el Kardex histórico de devoluciones. Revertir la aplicación, conservando el esquema y los datos.");
}
