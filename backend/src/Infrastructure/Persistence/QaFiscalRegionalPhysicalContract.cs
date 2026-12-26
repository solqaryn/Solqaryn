using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;
public static class QaFiscalRegionalPhysicalContract
{
 public const string MigrationId="20261226085500_QaPerfilesFiscalesRegionales";
 public static readonly string[] TablasCatalogo=["FuentesNormativasFiscales",
"PerfilesFiscalesRegionales",
"ReglasImpuestoPerfilFiscal",
"ReglasDocumentoPerfilFiscal"];
 public static IEnumerable<(string Nombre,string Sql)> Triggers()
 {
  yield return ("TR_G09_FuentesNormativasFiscales_BU","CREATE TRIGGER `TR_G09_FuentesNormativasFiscales_BU` BEFORE UPDATE ON `FuentesNormativasFiscales` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.FuenteId=OLD.Id AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_FuentesNormativasFiscales_BD","CREATE TRIGGER `TR_G09_FuentesNormativasFiscales_BD` BEFORE DELETE ON `FuentesNormativasFiscales` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.FuenteId=OLD.Id AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ReglasImpuestoPerfilFiscal_BU","CREATE TRIGGER `TR_G09_ReglasImpuestoPerfilFiscal_BU` BEFORE UPDATE ON `ReglasImpuestoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=OLD.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) OR EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=NEW.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ReglasImpuestoPerfilFiscal_BD","CREATE TRIGGER `TR_G09_ReglasImpuestoPerfilFiscal_BD` BEFORE DELETE ON `ReglasImpuestoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=OLD.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ReglasImpuestoPerfilFiscal_BI","CREATE TRIGGER `TR_G09_ReglasImpuestoPerfilFiscal_BI` BEFORE INSERT ON `ReglasImpuestoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=NEW.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reglas de version publicada inmutables'; END IF; END");
  yield return ("TR_G09_ReglasDocumentoPerfilFiscal_BU","CREATE TRIGGER `TR_G09_ReglasDocumentoPerfilFiscal_BU` BEFORE UPDATE ON `ReglasDocumentoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=OLD.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) OR EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=NEW.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ReglasDocumentoPerfilFiscal_BD","CREATE TRIGGER `TR_G09_ReglasDocumentoPerfilFiscal_BD` BEFORE DELETE ON `ReglasDocumentoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=OLD.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ReglasDocumentoPerfilFiscal_BI","CREATE TRIGGER `TR_G09_ReglasDocumentoPerfilFiscal_BI` BEFORE INSERT ON `ReglasDocumentoPerfilFiscal` FOR EACH ROW BEGIN IF EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p WHERE p.Id=NEW.PerfilFiscalId AND (p.Publicado=1 OR p.Retirado=1)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reglas de version publicada inmutables'; END IF; END");
  yield return ("TR_G09_PerfilesFiscalesRegionales_BU","CREATE TRIGGER `TR_G09_PerfilesFiscalesRegionales_BU` BEFORE UPDATE ON `PerfilesFiscalesRegionales` FOR EACH ROW BEGIN IF OLD.Retirado=1 OR (OLD.Publicado=1 AND NOT (NEW.Publicado=0 AND NEW.Retirado=1 AND NEW.ClavePublicada IS NULL AND NEW.Revision=OLD.Revision+1 AND NEW.Id<=>OLD.Id AND NEW.PaisId<=>OLD.PaisId AND NEW.FuenteId<=>OLD.FuenteId AND NEW.CodigoRegimen<=>OLD.CodigoRegimen AND NEW.Version<=>OLD.Version AND NEW.Nombre<=>OLD.Nombre AND NEW.VigenteDesdeUtc<=>OLD.VigenteDesdeUtc AND NEW.VigenteHastaUtc<=>OLD.VigenteHastaUtc)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_PerfilesFiscalesRegionales_BD","CREATE TRIGGER `TR_G09_PerfilesFiscalesRegionales_BD` BEFORE DELETE ON `PerfilesFiscalesRegionales` FOR EACH ROW BEGIN IF OLD.Publicado=1 OR OLD.Retirado=1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Prohibido borrar version fiscal historica'; END IF; END");
  yield return ("TR_G09_PerfilesFiscalesRegionales_BI","CREATE TRIGGER `TR_G09_PerfilesFiscalesRegionales_BI` BEFORE INSERT ON `PerfilesFiscalesRegionales` FOR EACH ROW BEGIN IF NEW.Publicado=1 OR NEW.Retirado=1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Registrar borrador antes de publicar'; END IF; END");
  yield return ("TR_G09_Ventas_BU","CREATE TRIGGER `TR_G09_Ventas_BU` BEFORE UPDATE ON `Ventas` FOR EACH ROW BEGIN IF OLD.Estado<>'Borrador' AND NOT (NEW.PerfilFiscalRegionalId<=>OLD.PerfilFiscalRegionalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Perfil fiscal de documento historico inmutable'; END IF; END");
  yield return ("TR_G09_Compras_BU","CREATE TRIGGER `TR_G09_Compras_BU` BEFORE UPDATE ON `Compras` FOR EACH ROW BEGIN IF OLD.Estado<>'Borrador' AND NOT (NEW.PerfilFiscalRegionalId<=>OLD.PerfilFiscalRegionalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Perfil fiscal de documento historico inmutable'; END IF; END");
  yield return ("TR_G09_Facturas_BU","CREATE TRIGGER `TR_G09_Facturas_BU` BEFORE UPDATE ON `Facturas` FOR EACH ROW BEGIN IF NOT (NEW.PerfilFiscalRegionalId<=>OLD.PerfilFiscalRegionalId AND NEW.ReglaDocumentoPerfilFiscalId<=>OLD.ReglaDocumentoPerfilFiscalId AND NEW.NumeroSerieInterna<=>OLD.NumeroSerieInterna AND NEW.CorrelativoInterno<=>OLD.CorrelativoInterno AND NEW.SucursalFiscalId<=>OLD.SucursalFiscalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Referencia fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_VentaImpuestos_BU","CREATE TRIGGER `TR_G09_VentaImpuestos_BU` BEFORE UPDATE ON `VentaImpuestos` FOR EACH ROW BEGIN IF NOT (NEW.ReglaImpuestoPerfilFiscalId<=>OLD.ReglaImpuestoPerfilFiscalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Referencia fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_CompraImpuestos_BU","CREATE TRIGGER `TR_G09_CompraImpuestos_BU` BEFORE UPDATE ON `CompraImpuestos` FOR EACH ROW BEGIN IF NOT (NEW.ReglaImpuestoPerfilFiscalId<=>OLD.ReglaImpuestoPerfilFiscalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Referencia fiscal historica inmutable'; END IF; END");
  yield return ("TR_G09_ConfigEmpresas_BI","CREATE TRIGGER `TR_G09_ConfigEmpresas_BI` BEFORE INSERT ON `ConfigEmpresas` FOR EACH ROW BEGIN IF NEW.PerfilFiscalRegionalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p JOIN Paises c ON c.Id=p.PaisId WHERE p.Id=NEW.PerfilFiscalRegionalId AND p.Publicado=1 AND p.Retirado=0 AND c.Activo=1 AND p.VigenteDesdeUtc<=UTC_TIMESTAMP(6) AND (p.VigenteHastaUtc IS NULL OR p.VigenteHastaUtc>UTC_TIMESTAMP(6))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Perfil fiscal no vigente'; END IF; END");
  yield return ("TR_G09_ConfigEmpresas_BU","CREATE TRIGGER `TR_G09_ConfigEmpresas_BU` BEFORE UPDATE ON `ConfigEmpresas` FOR EACH ROW BEGIN IF NEW.PerfilFiscalRegionalId IS NOT NULL AND NOT (NEW.PerfilFiscalRegionalId<=>OLD.PerfilFiscalRegionalId) AND NOT EXISTS(SELECT 1 FROM PerfilesFiscalesRegionales p JOIN Paises c ON c.Id=p.PaisId WHERE p.Id=NEW.PerfilFiscalRegionalId AND p.Publicado=1 AND p.Retirado=0 AND c.Activo=1 AND p.VigenteDesdeUtc<=UTC_TIMESTAMP(6) AND (p.VigenteHastaUtc IS NULL OR p.VigenteHastaUtc>UTC_TIMESTAMP(6))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Perfil fiscal no vigente'; END IF; END");
  yield return ("TR_G09_ConfigEmpresas_Sucursal_BI","CREATE TRIGGER `TR_G09_ConfigEmpresas_Sucursal_BI` BEFORE INSERT ON `ConfigEmpresas` FOR EACH ROW BEGIN IF (TRUE) AND ((NEW.SucursalFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM Sucursales s WHERE s.Id=NEW.SucursalFiscalId AND s.EmpresaId=NEW.EmpresaId AND s.Activa=1 AND s.Eliminado=0)) OR (NEW.PerfilFiscalRegionalId IS NOT NULL AND EXISTS(SELECT 1 FROM ReglasDocumentoPerfilFiscal r WHERE r.PerfilFiscalId=NEW.PerfilFiscalRegionalId AND r.TipoDocumento='FACTURA' AND r.RequiereSucursal=1) AND NEW.SucursalFiscalId IS NULL)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sucursal fiscal no autorizada o requerida'; END IF; END");
  yield return ("TR_G09_Impuestos_BI","CREATE TRIGGER `TR_G09_Impuestos_BI` BEFORE INSERT ON `Impuestos` FOR EACH ROW BEGIN IF (TRUE) AND ((NEW.ReglaImpuestoPerfilFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c JOIN ReglasImpuestoPerfilFiscal r ON r.PerfilFiscalId=c.PerfilFiscalRegionalId WHERE c.EmpresaId=NEW.EmpresaId AND r.Id=NEW.ReglaImpuestoPerfilFiscalId AND r.Tasa=NEW.Tasa AND r.IncluidoEnPrecio=NEW.IncluidoEnPrecio)) OR (NEW.Activo=1 AND NEW.ReglaImpuestoPerfilFiscalId IS NULL AND EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId AND c.PerfilFiscalRegionalId IS NOT NULL))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla tributaria no coincide con perfil empresarial'; END IF; END");
  yield return ("TR_G09_ConfigEmpresas_Sucursal_BU","CREATE TRIGGER `TR_G09_ConfigEmpresas_Sucursal_BU` BEFORE UPDATE ON `ConfigEmpresas` FOR EACH ROW BEGIN IF (NOT (NEW.SucursalFiscalId<=>OLD.SucursalFiscalId AND NEW.PerfilFiscalRegionalId<=>OLD.PerfilFiscalRegionalId)) AND ((NEW.SucursalFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM Sucursales s WHERE s.Id=NEW.SucursalFiscalId AND s.EmpresaId=NEW.EmpresaId AND s.Activa=1 AND s.Eliminado=0)) OR (NEW.PerfilFiscalRegionalId IS NOT NULL AND EXISTS(SELECT 1 FROM ReglasDocumentoPerfilFiscal r WHERE r.PerfilFiscalId=NEW.PerfilFiscalRegionalId AND r.TipoDocumento='FACTURA' AND r.RequiereSucursal=1) AND NEW.SucursalFiscalId IS NULL)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sucursal fiscal no autorizada o requerida'; END IF; END");
  yield return ("TR_G09_Impuestos_BU","CREATE TRIGGER `TR_G09_Impuestos_BU` BEFORE UPDATE ON `Impuestos` FOR EACH ROW BEGIN IF (NOT (NEW.ReglaImpuestoPerfilFiscalId<=>OLD.ReglaImpuestoPerfilFiscalId AND NEW.Activo<=>OLD.Activo AND NEW.Tasa<=>OLD.Tasa AND NEW.IncluidoEnPrecio<=>OLD.IncluidoEnPrecio)) AND ((NEW.ReglaImpuestoPerfilFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c JOIN ReglasImpuestoPerfilFiscal r ON r.PerfilFiscalId=c.PerfilFiscalRegionalId WHERE c.EmpresaId=NEW.EmpresaId AND r.Id=NEW.ReglaImpuestoPerfilFiscalId AND r.Tasa=NEW.Tasa AND r.IncluidoEnPrecio=NEW.IncluidoEnPrecio)) OR (NEW.Activo=1 AND NEW.ReglaImpuestoPerfilFiscalId IS NULL AND EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId AND c.PerfilFiscalRegionalId IS NOT NULL))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla tributaria no coincide con perfil empresarial'; END IF; END");
  yield return ("TR_G09_VentaImpuestos_BI","CREATE TRIGGER `TR_G09_VentaImpuestos_BI` BEFORE INSERT ON `VentaImpuestos` FOR EACH ROW BEGIN IF NEW.ReglaImpuestoPerfilFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM Ventas d JOIN ReglasImpuestoPerfilFiscal r ON r.PerfilFiscalId=d.PerfilFiscalRegionalId WHERE d.Id=NEW.VentaId AND d.EmpresaId<=>NEW.EmpresaId AND r.Id=NEW.ReglaImpuestoPerfilFiscalId AND r.Tasa=NEW.TasaSnapshot AND r.IncluidoEnPrecio=NEW.IncluidoEnPrecioSnapshot) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Snapshot tributario no corresponde a documento'; END IF; END");
  yield return ("TR_G09_CompraImpuestos_BI","CREATE TRIGGER `TR_G09_CompraImpuestos_BI` BEFORE INSERT ON `CompraImpuestos` FOR EACH ROW BEGIN IF NEW.ReglaImpuestoPerfilFiscalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM Compras d JOIN ReglasImpuestoPerfilFiscal r ON r.PerfilFiscalId=d.PerfilFiscalRegionalId WHERE d.Id=NEW.CompraId AND d.EmpresaId<=>NEW.EmpresaId AND r.Id=NEW.ReglaImpuestoPerfilFiscalId AND r.Tasa=NEW.TasaSnapshot AND r.IncluidoEnPrecio=NEW.IncluidoEnPrecioSnapshot) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Snapshot tributario no corresponde a documento'; END IF; END");
  yield return ("TR_G09_Facturas_BI","CREATE TRIGGER `TR_G09_Facturas_BI` BEFORE INSERT ON `Facturas` FOR EACH ROW BEGIN IF NEW.PerfilFiscalRegionalId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM Ventas v JOIN ConfigEmpresas c ON c.EmpresaId=v.EmpresaId WHERE v.Id=NEW.VentaId AND v.EmpresaId=NEW.EmpresaId AND v.PerfilFiscalRegionalId=NEW.PerfilFiscalRegionalId AND c.PerfilFiscalRegionalId=NEW.PerfilFiscalRegionalId AND c.SucursalFiscalId<=>NEW.SucursalFiscalId) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Factura fiscal no corresponde a empresa y venta'; END IF; END");
 }
 public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
 {
  var expected=new string[]{"FuentesNormativasFiscales:Id:int:NO",
"FuentesNormativasFiscales:Autoridad:varchar(120):NO",
"FuentesNormativasFiscales:Documento:varchar(200):NO",
"FuentesNormativasFiscales:Version:varchar(80):NO",
"FuentesNormativasFiscales:UrlOficial:varchar(500):NO",
"FuentesNormativasFiscales:HuellaSha256:varchar(64):NO",
"FuentesNormativasFiscales:RevisadoUtc:datetime(6):NO",
"PerfilesFiscalesRegionales:Id:int:NO",
"PerfilesFiscalesRegionales:PaisId:int:NO",
"PerfilesFiscalesRegionales:FuenteId:int:NO",
"PerfilesFiscalesRegionales:CodigoRegimen:varchar(40):NO",
"PerfilesFiscalesRegionales:Version:varchar(40):NO",
"PerfilesFiscalesRegionales:Nombre:varchar(150):NO",
"PerfilesFiscalesRegionales:VigenteDesdeUtc:datetime(6):NO",
"PerfilesFiscalesRegionales:VigenteHastaUtc:datetime(6):YES",
"PerfilesFiscalesRegionales:Publicado:tinyint(1):NO",
"PerfilesFiscalesRegionales:Retirado:tinyint(1):NO",
"PerfilesFiscalesRegionales:ClavePublicada:varchar(64):YES",
"PerfilesFiscalesRegionales:Revision:bigint:NO",
"ReglasImpuestoPerfilFiscal:Id:int:NO",
"ReglasImpuestoPerfilFiscal:PerfilFiscalId:int:NO",
"ReglasImpuestoPerfilFiscal:Codigo:varchar(40):NO",
"ReglasImpuestoPerfilFiscal:Nombre:varchar(120):NO",
"ReglasImpuestoPerfilFiscal:Tasa:decimal(7,4):NO",
"ReglasImpuestoPerfilFiscal:IncluidoEnPrecio:tinyint(1):NO",
"ReglasImpuestoPerfilFiscal:PermiteExencion:tinyint(1):NO",
"ReglasImpuestoPerfilFiscal:Decimales:int:NO",
"ReglasImpuestoPerfilFiscal:MetodoRedondeo:varchar(40):NO",
"ReglasImpuestoPerfilFiscal:CategoriaFiscal:varchar(40):NO",
"ReglasDocumentoPerfilFiscal:Id:int:NO",
"ReglasDocumentoPerfilFiscal:PerfilFiscalId:int:NO",
"ReglasDocumentoPerfilFiscal:TipoDocumento:varchar(40):NO",
"ReglasDocumentoPerfilFiscal:RequiereIdentificacionFiscal:tinyint(1):NO",
"ReglasDocumentoPerfilFiscal:RequiereSucursal:tinyint(1):NO",
"ReglasDocumentoPerfilFiscal:RequiereSerie:tinyint(1):NO",
"ReglasDocumentoPerfilFiscal:RequiereAutorizacionExterna:tinyint(1):NO",
"ReglasDocumentoPerfilFiscal:ModalidadReferenciaExterna:varchar(40):NO",
"ReglasDocumentoPerfilFiscal:DocumentoTipoPaisId:int:YES",
"ReglasDocumentoPerfilFiscal:PrefijoInterno:varchar(20):NO",
"ReglasDocumentoPerfilFiscal:LongitudCorrelativo:int:NO",
"ConfigEmpresas:PerfilFiscalRegionalId:int:YES",
"ConfigEmpresas:SucursalFiscalId:int:YES",
"Impuestos:ReglaImpuestoPerfilFiscalId:int:YES",
"VentaImpuestos:ReglaImpuestoPerfilFiscalId:int:YES",
"CompraImpuestos:ReglaImpuestoPerfilFiscalId:int:YES",
"Ventas:PerfilFiscalRegionalId:int:YES",
"Compras:PerfilFiscalRegionalId:int:YES",
"Facturas:PerfilFiscalRegionalId:int:YES",
"Facturas:ReglaDocumentoPerfilFiscalId:int:YES",
"Facturas:NumeroSerieInterna:varchar(40):YES",
"Facturas:CorrelativoInterno:bigint:YES",
"Facturas:SucursalFiscalId:int:YES"};
  var cols=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()").ToListAsync(ct);
  if(!expected.All(x=>cols.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("GEO-09: columnas fiscales incorrectas.");
  var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.TABLE_NAME,':',k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION)) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION') GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME").ToListAsync(ct);
  string[] expectedFks=["PerfilesFiscalesRegionales:FK_PerfilFiscal_Pais:PaisId->Paises:Id",
"PerfilesFiscalesRegionales:FK_PerfilFiscal_Fuente:FuenteId->FuentesNormativasFiscales:Id",
"ReglasImpuestoPerfilFiscal:FK_ReglaFiscal_Perfil:PerfilFiscalId->PerfilesFiscalesRegionales:Id",
"ReglasDocumentoPerfilFiscal:FK_ReglaDocFiscal_Perfil:PerfilFiscalId->PerfilesFiscalesRegionales:Id",
"ReglasDocumentoPerfilFiscal:FK_ReglaDocFiscal_Tipo:DocumentoTipoPaisId->TiposDocumentoPais:Id",
"ConfigEmpresas:FK_ConfigFiscal_Perfil:PerfilFiscalRegionalId->PerfilesFiscalesRegionales:Id",
"Facturas:FK_Factura_ReglaFiscal:PerfilFiscalRegionalId,ReglaDocumentoPerfilFiscalId->ReglasDocumentoPerfilFiscal:PerfilFiscalId,Id",
"ConfigEmpresas:FK_ConfigEmpresa_SucursalFiscal:SucursalFiscalId->Sucursales:Id",
"Facturas:FK_Factura_SucursalFiscal:SucursalFiscalId->Sucursales:Id",
"Ventas:FK_Venta_PerfilFiscal:PerfilFiscalRegionalId->PerfilesFiscalesRegionales:Id",
"Compras:FK_Compra_PerfilFiscal:PerfilFiscalRegionalId->PerfilesFiscalesRegionales:Id",
"Impuestos:FK_Impuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId->ReglasImpuestoPerfilFiscal:Id",
"VentaImpuestos:FK_VentaImpuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId->ReglasImpuestoPerfilFiscal:Id",
"CompraImpuestos:FK_CompraImpuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId->ReglasImpuestoPerfilFiscal:Id"];
  if(!expectedFks.All(x=>fks.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("GEO-09: referencias fiscales incorrectas.");
  var ix=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
  string[] expectedIx=["PerfilesFiscalesRegionales:UX_PerfilFiscal_Version:PaisId,CodigoRegimen,Version:0",
"PerfilesFiscalesRegionales:UX_PerfilFiscal_Publicado:ClavePublicada:0",
"ReglasImpuestoPerfilFiscal:UX_ReglaFiscal_Codigo:PerfilFiscalId,Codigo:0",
"ReglasDocumentoPerfilFiscal:UX_ReglaDocFiscal_Tipo:PerfilFiscalId,TipoDocumento:0",
"Facturas:UX_Factura_SerieInterna:EmpresaId,NumeroSerieInterna:0",
"PerfilesFiscalesRegionales:IX_PerfilFiscal_Fuente:FuenteId:1",
"ReglasDocumentoPerfilFiscal:IX_ReglaDocFiscal_Tipo:DocumentoTipoPaisId:1",
"ConfigEmpresas:IX_ConfigFiscal_Perfil:PerfilFiscalRegionalId:1",
"Facturas:IX_Factura_ReglaFiscal:PerfilFiscalRegionalId,ReglaDocumentoPerfilFiscalId:1",
"ConfigEmpresas:IX_ConfigEmpresa_SucursalFiscal:SucursalFiscalId:1",
"Facturas:IX_Factura_SucursalFiscal:SucursalFiscalId:1",
"Ventas:IX_Venta_PerfilFiscal:PerfilFiscalRegionalId:1",
"Compras:IX_Compra_PerfilFiscal:PerfilFiscalRegionalId:1",
"Impuestos:IX_Impuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId:1",
"VentaImpuestos:IX_VentaImpuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId:1",
"CompraImpuestos:IX_CompraImpuesto_ReglaFiscal:ReglaImpuestoPerfilFiscalId:1"];
  if(!expectedIx.All(x=>ix.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("GEO-09: indices fiscales incorrectos.");
  var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
  string[] expectedChecks=["CK_PerfilFiscal_Vigencia",
"CK_PerfilFiscal_Estado",
"CK_ReglaFiscal_Tasa",
"CK_ReglaDocFiscal_Longitud",
"CK_Factura_PerfilFiscal"];
  if(!expectedChecks.All(x=>checks.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("GEO-09: comprobaciones fiscales incorrectas.");
  var tr=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'TR_G09_%'").ToListAsync(ct);
  if(!tr.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers().Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-09: triggers fiscales incorrectos.");
 }
 public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
 {
  var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct);
  if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta GEO-09 sobre datos o historial existente.");
  foreach(var t in Triggers())await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
  await VerificarAsync(db,ct);
  await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
 }
}
