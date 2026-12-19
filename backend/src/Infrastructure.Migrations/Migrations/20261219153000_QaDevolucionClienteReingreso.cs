using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaDevolucionClientePhysicalContract.MigrationId)]
public sealed class QaDevolucionClienteReingresoMigration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("SET SESSION lock_wait_timeout = 5;", suppressTransaction: true);
        m.Sql($"""
            ALTER TABLE `MovimientosInventario`
                ADD COLUMN `DevolucionClienteId` int NULL,
                DROP CHECK `CK_MovimientosInventario_OrigenTipado_Exclusivo_N06`,
                ADD CONSTRAINT `CK_MovimientosInventario_OrigenTipado_Exclusivo_N06`
                    CHECK ({QaDevolucionClientePhysicalContract.ExclusividadOrigen}),
                ADD UNIQUE KEY `UX_MovInv_DevolucionCliente_Correlacion` (`DevolucionClienteId`, `CorrelationId`),
                ADD CONSTRAINT `FK_MovInv_DevolucionesCliente_Origen`
                    FOREIGN KEY (`DevolucionClienteId`) REFERENCES `DevolucionesCliente` (`Id`) ON DELETE RESTRICT,
                ADD CONSTRAINT `CK_MovInv_DevolucionCliente_Origen`
                    CHECK ({QaDevolucionClientePhysicalContract.OrigenCliente});
            """, suppressTransaction: true);
        m.Sql("""
            CREATE TABLE `ReingresosFisicosDevolucionCliente` (
                `Id` int NOT NULL AUTO_INCREMENT,
                `EmpresaId` int NOT NULL,
                `DevolucionDetalleId` int NOT NULL,
                `MovimientoSalidaId` int NOT NULL,
                `AsignacionCostoSalidaId` int NOT NULL,
                `MovimientoEntradaId` int NOT NULL,
                `MovimientoReversionId` int NULL,
                `ProductoVarianteId` int NOT NULL,
                `AlmacenDestinoId` int NOT NULL,
                `UbicacionDestinoId` int NULL,
                `EnCuarentena` tinyint(1) NOT NULL,
                `MetodoOriginal` int NOT NULL,
                `CapaCostoOriginalId` int NULL,
                `CapaCostoReingresoId` int NULL,
                `Cantidad` int NOT NULL,
                `CostoUnitarioOriginal` decimal(18,4) NOT NULL,
                PRIMARY KEY (`Id`),
                UNIQUE KEY `UX_ReingresosCliente_TramoEntrada` (`DevolucionDetalleId`,`AsignacionCostoSalidaId`,`MovimientoEntradaId`),
                KEY `IX_ReingresosCliente_SalidaActiva` (`EmpresaId`,`MovimientoSalidaId`,`MovimientoReversionId`),
                UNIQUE KEY `UX_ReingresosCliente_CapaReingreso` (`CapaCostoReingresoId`),
                CONSTRAINT `FK_ReingresosCliente_Empresa` FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_Detalle` FOREIGN KEY (`DevolucionDetalleId`) REFERENCES `DevolucionClienteDetalles` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_KardexSalida` FOREIGN KEY (`MovimientoSalidaId`) REFERENCES `MovimientosInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_AsignacionSalida` FOREIGN KEY (`AsignacionCostoSalidaId`) REFERENCES `AsignacionesCostoMovimientoInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_KardexEntrada` FOREIGN KEY (`MovimientoEntradaId`) REFERENCES `MovimientosInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_KardexReversion` FOREIGN KEY (`MovimientoReversionId`) REFERENCES `MovimientosInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_Variante` FOREIGN KEY (`ProductoVarianteId`) REFERENCES `ProductoVariantes` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_AlmacenDestino` FOREIGN KEY (`AlmacenDestinoId`) REFERENCES `Almacenes` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_UbicacionDestino` FOREIGN KEY (`AlmacenDestinoId`,`UbicacionDestinoId`) REFERENCES `UbicacionesAlmacen` (`AlmacenId`,`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_CapaOriginal` FOREIGN KEY (`ProductoVarianteId`,`CapaCostoOriginalId`) REFERENCES `CapasCostoInventario` (`ProductoVarianteId`,`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_ReingresosCliente_CapaReingreso` FOREIGN KEY (`ProductoVarianteId`,`CapaCostoReingresoId`) REFERENCES `CapasCostoInventario` (`ProductoVarianteId`,`Id`) ON DELETE RESTRICT,
                CONSTRAINT `CK_ReingresosCliente_CantidadCosto` CHECK (`Cantidad` > 0 AND `CostoUnitarioOriginal` >= 0),
                CONSTRAINT `CK_ReingresosCliente_Movimientos` CHECK (`MovimientoSalidaId` <> `MovimientoEntradaId` AND (`MovimientoReversionId` IS NULL OR (`MovimientoReversionId` <> `MovimientoEntradaId` AND `MovimientoReversionId` <> `MovimientoSalidaId`))),
                CONSTRAINT `CK_ReingresosCliente_MetodoCapas` CHECK ((`MetodoOriginal` = 2 AND `CapaCostoOriginalId` IS NOT NULL AND `CapaCostoReingresoId` IS NOT NULL AND `CapaCostoOriginalId` <> `CapaCostoReingresoId`) OR (`MetodoOriginal` IN (1, 3) AND `CapaCostoOriginalId` IS NULL AND `CapaCostoReingresoId` IS NULL))
            ) ENGINE=InnoDB;
            """, suppressTransaction: true);
        m.Sql("""
            ALTER TABLE `TransicionesTrazabilidadComercial`
                DROP CHECK `CK_TransicionTraza_Origen`,
                ADD CONSTRAINT `CK_TransicionTraza_Origen` CHECK (Cantidad > 0 AND DetalleOrigenId > 0 AND ((Etapa IN (1, 4, 5, 6, 7, 8, 9, 10, 11, 12) AND MovimientoInventarioId IS NOT NULL) OR (Etapa IN (2, 3) AND MovimientoInventarioId IS NULL)) AND (Etapa NOT IN (9, 10, 11, 12) OR (DetalleSalidaOriginalId IS NOT NULL AND DetalleReservaId IS NULL)));
            """, suppressTransaction: true);
        m.Sql("SET SESSION lock_wait_timeout = DEFAULT;", suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new System.NotSupportedException("No descartar ni mutar el Kardex de devoluciones. Revertir la aplicación y conservar los datos.");
}
