using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226085500_QaPerfilesFiscalesRegionales")]
public sealed class QaPerfilesFiscalesRegionales:Migration
{
 protected override void Up(MigrationBuilder m)
 {
  m.Sql("""
CREATE TABLE FuentesNormativasFiscales (
`Id` int NOT NULL AUTO_INCREMENT,
`Autoridad` varchar(120) NOT NULL,
`Documento` varchar(200) NOT NULL,
`Version` varchar(80) NOT NULL,
`UrlOficial` varchar(500) NOT NULL,
`HuellaSha256` varchar(64) NOT NULL,
`RevisadoUtc` datetime(6) NOT NULL,
PRIMARY KEY(Id)
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE PerfilesFiscalesRegionales (
`Id` int NOT NULL AUTO_INCREMENT,
`PaisId` int NOT NULL,
`FuenteId` int NOT NULL,
`CodigoRegimen` varchar(40) NOT NULL,
`Version` varchar(40) NOT NULL,
`Nombre` varchar(150) NOT NULL,
`VigenteDesdeUtc` datetime(6) NOT NULL,
`VigenteHastaUtc` datetime(6) NULL,
`Publicado` tinyint(1) NOT NULL,
`Retirado` tinyint(1) NOT NULL,
`ClavePublicada` varchar(64) NULL,
`Revision` bigint NOT NULL,
PRIMARY KEY(Id),
UNIQUE INDEX UX_PerfilFiscal_Version(`PaisId`,`CodigoRegimen`,`Version`),
UNIQUE INDEX UX_PerfilFiscal_Publicado(`ClavePublicada`),
INDEX IX_PerfilFiscal_Fuente(`FuenteId`),
CONSTRAINT FK_PerfilFiscal_Pais FOREIGN KEY(`PaisId`) REFERENCES Paises(`Id`) ON DELETE RESTRICT,
CONSTRAINT FK_PerfilFiscal_Fuente FOREIGN KEY(`FuenteId`) REFERENCES FuentesNormativasFiscales(`Id`) ON DELETE RESTRICT,
CONSTRAINT CK_PerfilFiscal_Vigencia CHECK(VigenteHastaUtc IS NULL OR VigenteHastaUtc > VigenteDesdeUtc),
CONSTRAINT CK_PerfilFiscal_Estado CHECK((Publicado=1 AND Retirado=0 AND ClavePublicada IS NOT NULL AND ClavePublicada=CONCAT(PaisId,':',CodigoRegimen)) OR (Publicado=0 AND ClavePublicada IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE ReglasImpuestoPerfilFiscal (
`Id` int NOT NULL AUTO_INCREMENT,
`PerfilFiscalId` int NOT NULL,
`Codigo` varchar(40) NOT NULL,
`Nombre` varchar(120) NOT NULL,
`Tasa` decimal(7,4) NOT NULL,
`IncluidoEnPrecio` tinyint(1) NOT NULL,
`PermiteExencion` tinyint(1) NOT NULL,
`Decimales` int NOT NULL,
`MetodoRedondeo` varchar(40) NOT NULL,
`CategoriaFiscal` varchar(40) NOT NULL,
PRIMARY KEY(Id),
UNIQUE INDEX UX_ReglaFiscal_Codigo(`PerfilFiscalId`,`Codigo`),
CONSTRAINT FK_ReglaFiscal_Perfil FOREIGN KEY(`PerfilFiscalId`) REFERENCES PerfilesFiscalesRegionales(`Id`) ON DELETE RESTRICT,
CONSTRAINT CK_ReglaFiscal_Tasa CHECK(Tasa>=0 AND Tasa<=100 AND Decimales>=0 AND Decimales<=2 AND MetodoRedondeo='AWAY_FROM_ZERO')
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE ReglasDocumentoPerfilFiscal (
`Id` int NOT NULL AUTO_INCREMENT,
`PerfilFiscalId` int NOT NULL,
`TipoDocumento` varchar(40) NOT NULL,
`RequiereIdentificacionFiscal` tinyint(1) NOT NULL,
`RequiereSucursal` tinyint(1) NOT NULL,
`RequiereSerie` tinyint(1) NOT NULL,
`RequiereAutorizacionExterna` tinyint(1) NOT NULL,
`ModalidadReferenciaExterna` varchar(40) NOT NULL,
`DocumentoTipoPaisId` int NULL,
`PrefijoInterno` varchar(20) NOT NULL,
`LongitudCorrelativo` int NOT NULL,
PRIMARY KEY(Id),
CONSTRAINT AK_ReglaDocFiscal_Perfil UNIQUE(PerfilFiscalId,Id),
UNIQUE INDEX UX_ReglaDocFiscal_Tipo(`PerfilFiscalId`,`TipoDocumento`),
INDEX IX_ReglaDocFiscal_Tipo(`DocumentoTipoPaisId`),
CONSTRAINT FK_ReglaDocFiscal_Perfil FOREIGN KEY(`PerfilFiscalId`) REFERENCES PerfilesFiscalesRegionales(`Id`) ON DELETE RESTRICT,
CONSTRAINT FK_ReglaDocFiscal_Tipo FOREIGN KEY(`DocumentoTipoPaisId`) REFERENCES TiposDocumentoPais(`Id`) ON DELETE RESTRICT,
CONSTRAINT CK_ReglaDocFiscal_Longitud CHECK(LongitudCorrelativo BETWEEN 1 AND 18)
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE ConfigEmpresas ADD COLUMN `PerfilFiscalRegionalId` int NULL,
ADD COLUMN `SucursalFiscalId` int NULL,
ADD INDEX IX_ConfigFiscal_Perfil(`PerfilFiscalRegionalId`),
ADD INDEX IX_ConfigEmpresa_SucursalFiscal(`SucursalFiscalId`),
ADD CONSTRAINT FK_ConfigFiscal_Perfil FOREIGN KEY(`PerfilFiscalRegionalId`) REFERENCES PerfilesFiscalesRegionales(`Id`) ON DELETE RESTRICT,
ADD CONSTRAINT FK_ConfigEmpresa_SucursalFiscal FOREIGN KEY(`SucursalFiscalId`) REFERENCES Sucursales(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE Impuestos ADD COLUMN `ReglaImpuestoPerfilFiscalId` int NULL,
ADD INDEX IX_Impuesto_ReglaFiscal(`ReglaImpuestoPerfilFiscalId`),
ADD CONSTRAINT FK_Impuesto_ReglaFiscal FOREIGN KEY(`ReglaImpuestoPerfilFiscalId`) REFERENCES ReglasImpuestoPerfilFiscal(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE VentaImpuestos ADD COLUMN `ReglaImpuestoPerfilFiscalId` int NULL,
ADD INDEX IX_VentaImpuesto_ReglaFiscal(`ReglaImpuestoPerfilFiscalId`),
ADD CONSTRAINT FK_VentaImpuesto_ReglaFiscal FOREIGN KEY(`ReglaImpuestoPerfilFiscalId`) REFERENCES ReglasImpuestoPerfilFiscal(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE CompraImpuestos ADD COLUMN `ReglaImpuestoPerfilFiscalId` int NULL,
ADD INDEX IX_CompraImpuesto_ReglaFiscal(`ReglaImpuestoPerfilFiscalId`),
ADD CONSTRAINT FK_CompraImpuesto_ReglaFiscal FOREIGN KEY(`ReglaImpuestoPerfilFiscalId`) REFERENCES ReglasImpuestoPerfilFiscal(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE Ventas ADD COLUMN `PerfilFiscalRegionalId` int NULL,
ADD INDEX IX_Venta_PerfilFiscal(`PerfilFiscalRegionalId`),
ADD CONSTRAINT FK_Venta_PerfilFiscal FOREIGN KEY(`PerfilFiscalRegionalId`) REFERENCES PerfilesFiscalesRegionales(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE Compras ADD COLUMN `PerfilFiscalRegionalId` int NULL,
ADD INDEX IX_Compra_PerfilFiscal(`PerfilFiscalRegionalId`),
ADD CONSTRAINT FK_Compra_PerfilFiscal FOREIGN KEY(`PerfilFiscalRegionalId`) REFERENCES PerfilesFiscalesRegionales(`Id`) ON DELETE RESTRICT
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE Facturas ADD COLUMN `PerfilFiscalRegionalId` int NULL,
ADD COLUMN `ReglaDocumentoPerfilFiscalId` int NULL,
ADD COLUMN `NumeroSerieInterna` varchar(40) NULL,
ADD COLUMN `CorrelativoInterno` bigint NULL,
ADD COLUMN `SucursalFiscalId` int NULL,
ADD UNIQUE INDEX UX_Factura_SerieInterna(`EmpresaId`,`NumeroSerieInterna`),
ADD INDEX IX_Factura_ReglaFiscal(`PerfilFiscalRegionalId`,`ReglaDocumentoPerfilFiscalId`),
ADD INDEX IX_Factura_SucursalFiscal(`SucursalFiscalId`),
ADD CONSTRAINT FK_Factura_ReglaFiscal FOREIGN KEY(`PerfilFiscalRegionalId`,`ReglaDocumentoPerfilFiscalId`) REFERENCES ReglasDocumentoPerfilFiscal(`PerfilFiscalId`,`Id`) ON DELETE RESTRICT,
ADD CONSTRAINT FK_Factura_SucursalFiscal FOREIGN KEY(`SucursalFiscalId`) REFERENCES Sucursales(`Id`) ON DELETE RESTRICT,
ADD CONSTRAINT CK_Factura_PerfilFiscal CHECK((PerfilFiscalRegionalId IS NULL AND ReglaDocumentoPerfilFiscalId IS NULL AND NumeroSerieInterna IS NULL AND CorrelativoInterno IS NULL AND SucursalFiscalId IS NULL) OR (PerfilFiscalRegionalId IS NOT NULL AND ReglaDocumentoPerfilFiscalId IS NOT NULL AND NumeroSerieInterna IS NOT NULL AND CorrelativoInterno IS NOT NULL AND CorrelativoInterno>0))
""",suppressTransaction:true);
  foreach(var t in QaFiscalRegionalPhysicalContract.Triggers())m.Sql(t.Sql,suppressTransaction:true);
 }
 protected override void Down(MigrationBuilder m)
 {
  m.Sql("CREATE TEMPORARY TABLE GEO09RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
  foreach(var t in QaFiscalRegionalPhysicalContract.TablasCatalogo)m.Sql($"INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM `{t}`",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM ConfigEmpresas WHERE PerfilFiscalRegionalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM Impuestos WHERE ReglaImpuestoPerfilFiscalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM VentaImpuestos WHERE ReglaImpuestoPerfilFiscalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM CompraImpuestos WHERE ReglaImpuestoPerfilFiscalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM Ventas WHERE PerfilFiscalRegionalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM Compras WHERE PerfilFiscalRegionalId IS NOT NULL",suppressTransaction:true);
  m.Sql("INSERT INTO GEO09RollbackGuard SELECT COUNT(*) FROM Facturas WHERE PerfilFiscalRegionalId IS NOT NULL",suppressTransaction:true);
  m.Sql("DROP TEMPORARY TABLE GEO09RollbackGuard",suppressTransaction:true);
  foreach(var t in QaFiscalRegionalPhysicalContract.Triggers().Reverse())m.Sql($"DROP TRIGGER `{t.Nombre}`",suppressTransaction:true);
  m.Sql("ALTER TABLE Facturas DROP FOREIGN KEY FK_Factura_ReglaFiscal, DROP FOREIGN KEY FK_Factura_SucursalFiscal, DROP CHECK CK_Factura_PerfilFiscal, DROP INDEX UX_Factura_SerieInterna, DROP INDEX IX_Factura_ReglaFiscal, DROP INDEX IX_Factura_SucursalFiscal, DROP COLUMN PerfilFiscalRegionalId, DROP COLUMN ReglaDocumentoPerfilFiscalId, DROP COLUMN NumeroSerieInterna, DROP COLUMN CorrelativoInterno, DROP COLUMN SucursalFiscalId",suppressTransaction:true);
  m.Sql("ALTER TABLE Compras DROP FOREIGN KEY FK_Compra_PerfilFiscal, DROP INDEX IX_Compra_PerfilFiscal, DROP COLUMN PerfilFiscalRegionalId",suppressTransaction:true);
  m.Sql("ALTER TABLE Ventas DROP FOREIGN KEY FK_Venta_PerfilFiscal, DROP INDEX IX_Venta_PerfilFiscal, DROP COLUMN PerfilFiscalRegionalId",suppressTransaction:true);
  m.Sql("ALTER TABLE CompraImpuestos DROP FOREIGN KEY FK_CompraImpuesto_ReglaFiscal, DROP INDEX IX_CompraImpuesto_ReglaFiscal, DROP COLUMN ReglaImpuestoPerfilFiscalId",suppressTransaction:true);
  m.Sql("ALTER TABLE VentaImpuestos DROP FOREIGN KEY FK_VentaImpuesto_ReglaFiscal, DROP INDEX IX_VentaImpuesto_ReglaFiscal, DROP COLUMN ReglaImpuestoPerfilFiscalId",suppressTransaction:true);
  m.Sql("ALTER TABLE Impuestos DROP FOREIGN KEY FK_Impuesto_ReglaFiscal, DROP INDEX IX_Impuesto_ReglaFiscal, DROP COLUMN ReglaImpuestoPerfilFiscalId",suppressTransaction:true);
  m.Sql("ALTER TABLE ConfigEmpresas DROP FOREIGN KEY FK_ConfigFiscal_Perfil, DROP FOREIGN KEY FK_ConfigEmpresa_SucursalFiscal, DROP INDEX IX_ConfigFiscal_Perfil, DROP INDEX IX_ConfigEmpresa_SucursalFiscal, DROP COLUMN PerfilFiscalRegionalId, DROP COLUMN SucursalFiscalId",suppressTransaction:true);
  m.Sql("DROP TABLE ReglasDocumentoPerfilFiscal",suppressTransaction:true);
  m.Sql("DROP TABLE ReglasImpuestoPerfilFiscal",suppressTransaction:true);
  m.Sql("DROP TABLE PerfilesFiscalesRegionales",suppressTransaction:true);
  m.Sql("DROP TABLE FuentesNormativasFiscales",suppressTransaction:true);
 }
}
