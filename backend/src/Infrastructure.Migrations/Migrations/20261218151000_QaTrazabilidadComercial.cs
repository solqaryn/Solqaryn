using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261218151000_QaTrazabilidadComercial")]
public sealed class QaTrazabilidadComercialMigration : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("SET SESSION lock_wait_timeout = 5;", suppressTransaction: true);
        m.Sql("""
            CREATE TABLE `PartidasTrazabilidadComercial` (
                `Id` int NOT NULL AUTO_INCREMENT,
                `EmpresaId` int NOT NULL,
                `ProductoVarianteId` int NOT NULL,
                `AlmacenId` int NOT NULL,
                `RecepcionCompraDetalleId` int NOT NULL,
                `CantidadInicial` int NOT NULL,
                `UbicacionAlmacenId` int NULL,
                `LoteInventarioId` int NULL,
                `SerieInventarioId` int NULL,
                `FechaCreacion` datetime(6) NOT NULL,
                `FechaActualizacion` datetime(6) NOT NULL,
                `CreadoPorUsuarioId` int NULL,
                `ActualizadoPorUsuarioId` int NULL,
                `CreadoPorNombreUsuario` varchar(150) NULL,
                `ActualizadoPorNombreUsuario` varchar(150) NULL,
                PRIMARY KEY (`Id`),
                UNIQUE KEY `AK_PartidaTraza_Empresa_Id` (`EmpresaId`, `Id`),
                KEY `IX_PartidaTraza_AmbitoFisico` (`EmpresaId`, `ProductoVarianteId`, `AlmacenId`, `UbicacionAlmacenId`),
                KEY `IX_PartidaTraza_Recepcion` (`EmpresaId`, `RecepcionCompraDetalleId`),
                KEY `IX_PartidasTrazabilidadComercial_AlmacenId_UbicacionAlmacenId` (`AlmacenId`, `UbicacionAlmacenId`),
                KEY `IX_PartidasTrazabilidadComercial_RecepcionCompraDetalleId` (`RecepcionCompraDetalleId`),
                KEY `IX_PartidasTrazabilidadComercial_ProductoVarianteId_LoteInventa~` (`ProductoVarianteId`, `LoteInventarioId`),
                KEY `IX_PartidasTrazabilidadComercial_SerieInventarioId` (`SerieInventarioId`),
                CONSTRAINT `FK_PartidasTrazabilidadComercial_Empresas_EmpresaId` FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_ProductoVariantes_ProductoVari~` FOREIGN KEY (`ProductoVarianteId`) REFERENCES `ProductoVariantes` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_Almacenes_AlmacenId` FOREIGN KEY (`AlmacenId`) REFERENCES `Almacenes` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_UbicacionesAlmacen_AlmacenId_U~` FOREIGN KEY (`AlmacenId`, `UbicacionAlmacenId`) REFERENCES `UbicacionesAlmacen` (`AlmacenId`, `Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_RecepcionCompraDetalles_Recepc~` FOREIGN KEY (`RecepcionCompraDetalleId`) REFERENCES `RecepcionCompraDetalles` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_LotesInventario_ProductoVarian~` FOREIGN KEY (`ProductoVarianteId`, `LoteInventarioId`) REFERENCES `LotesInventario` (`ProductoVarianteId`, `Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_PartidasTrazabilidadComercial_SeriesInventario_SerieInventar~` FOREIGN KEY (`SerieInventarioId`) REFERENCES `SeriesInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `CK_PartidaTraza_Identidad` CHECK (CantidadInicial > 0 AND (LoteInventarioId IS NOT NULL OR SerieInventarioId IS NOT NULL) AND (SerieInventarioId IS NULL OR CantidadInicial = 1))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """, suppressTransaction: true);
        m.Sql("""
            CREATE TABLE `TransicionesTrazabilidadComercial` (
                `Id` int NOT NULL AUTO_INCREMENT,
                `EmpresaId` int NOT NULL,
                `PartidaTrazabilidadComercialId` int NOT NULL,
                `Etapa` int NOT NULL,
                `DetalleOrigenId` int NOT NULL,
                `Cantidad` int NOT NULL,
                `DetalleReservaId` int NULL,
                `DetalleSalidaOriginalId` int NULL,
                `MovimientoInventarioId` int NULL,
                `FechaCreacion` datetime(6) NOT NULL,
                `FechaActualizacion` datetime(6) NOT NULL,
                `CreadoPorUsuarioId` int NULL,
                `ActualizadoPorUsuarioId` int NULL,
                `CreadoPorNombreUsuario` varchar(150) NULL,
                `ActualizadoPorNombreUsuario` varchar(150) NULL,
                PRIMARY KEY (`Id`),
                UNIQUE KEY `UX_TransicionTraza_Origen` (`EmpresaId`, `PartidaTrazabilidadComercialId`, `Etapa`, `DetalleOrigenId`),
                KEY `IX_TransicionesTrazabilidadComercial_MovimientoInventarioId` (`MovimientoInventarioId`),
                CONSTRAINT `FK_TransicionesTrazabilidadComercial_PartidasTrazabilidadComerc~` FOREIGN KEY (`EmpresaId`, `PartidaTrazabilidadComercialId`) REFERENCES `PartidasTrazabilidadComercial` (`EmpresaId`, `Id`) ON DELETE RESTRICT,
                CONSTRAINT `FK_TransicionesTrazabilidadComercial_MovimientosInventario_Movi~` FOREIGN KEY (`MovimientoInventarioId`) REFERENCES `MovimientosInventario` (`Id`) ON DELETE RESTRICT,
                CONSTRAINT `CK_TransicionTraza_Origen` CHECK (Cantidad > 0 AND DetalleOrigenId > 0 AND ((Etapa IN (1, 4, 5, 6) AND MovimientoInventarioId IS NOT NULL) OR (Etapa IN (2, 3) AND MovimientoInventarioId IS NULL)))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """, suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restaurar el respaldo verificado: no descartar el historial de trazabilidad.");
}
