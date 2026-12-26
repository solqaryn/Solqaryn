using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226153000_QaContactosRecuperacion")]
public sealed class QaContactosRecuperacion:Migration
{
 protected override void Up(MigrationBuilder m)
 {
  m.Sql("""
ALTER TABLE TiendaCuentasCliente ADD CONSTRAINT AK_TiendaCuenta_Recuperacion UNIQUE(EmpresaId,Id)
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE TiendaSesionesCliente ADD CONSTRAINT AK_TiendaSesion_Recuperacion UNIQUE(CuentaClienteId,Id)
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioContactosRecuperacion (
  Id int NOT NULL AUTO_INCREMENT,
  UsuarioId int NOT NULL,
  Canal int NOT NULL,
  Proposito int NOT NULL,
  ClaveVersion int NULL,
  DestinoNonce binary(12) NULL,
  DestinoTag binary(16) NULL,
  DestinoCifrado varbinary(320) NULL,
  Version bigint NOT NULL,
  ConsentimientoUtc datetime(6) NOT NULL,
  ConsentimientoVersion varchar(40) NOT NULL,
  VerificadoUtc datetime(6) NOT NULL,
  RevocadoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX UX_UContacto_PropietarioCanal(UsuarioId,Canal,Proposito),
  CONSTRAINT FK_UContacto_Usuario FOREIGN KEY(UsuarioId) REFERENCES Usuarios(Id) ON DELETE RESTRICT,
  CONSTRAINT CK_UsuarioContactosRecuperacion_Datos CHECK(Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND ConsentimientoUtc<=VerificadoUtc),
  CONSTRAINT CK_UsuarioContactosRecuperacion_Cifrado CHECK((RevocadoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0) OR (RevocadoUtc IS NOT NULL AND RevocadoUtc>=VerificadoUtc AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteContactosRecuperacion (
  Id int NOT NULL AUTO_INCREMENT,
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  Canal int NOT NULL,
  Proposito int NOT NULL,
  ClaveVersion int NULL,
  DestinoNonce binary(12) NULL,
  DestinoTag binary(16) NULL,
  DestinoCifrado varbinary(320) NULL,
  Version bigint NOT NULL,
  ConsentimientoUtc datetime(6) NOT NULL,
  ConsentimientoVersion varchar(40) NOT NULL,
  VerificadoUtc datetime(6) NOT NULL,
  RevocadoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX UX_CContacto_PropietarioCanal(EmpresaId,CuentaClienteId,Canal,Proposito),
  CONSTRAINT FK_CContacto_CuentaEmpresa FOREIGN KEY(EmpresaId,CuentaClienteId) REFERENCES TiendaCuentasCliente(EmpresaId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_CuentaClienteContactosRecuperacion_Datos CHECK(Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND ConsentimientoUtc<=VerificadoUtc),
  CONSTRAINT CK_CuentaClienteContactosRecuperacion_Cifrado CHECK((RevocadoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0) OR (RevocadoUtc IS NOT NULL AND RevocadoUtc>=VerificadoUtc AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioDesafiosContacto (
  Id char(36) NOT NULL,
  UsuarioId int NOT NULL,
  VersionSesion int NOT NULL,
  Canal int NOT NULL,
  Proposito int NOT NULL,
  Estado int NOT NULL,
  Intentos int NOT NULL,
  ClaveVersion int NULL,
  DestinoNonce binary(12) NULL,
  DestinoTag binary(16) NULL,
  DestinoCifrado varbinary(320) NULL,
  Version bigint NOT NULL,
  ConsentimientoUtc datetime(6) NOT NULL,
  ConsentimientoVersion varchar(40) NOT NULL,
  ComprobanteHmac binary(32) NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  INDEX IX_UDesafio_Contexto(UsuarioId,Canal,Proposito,Estado,ExpiraUtc),
  INDEX IX_UDesafio_Expira(ExpiraUtc),
  CONSTRAINT FK_UDesafio_Usuario FOREIGN KEY(UsuarioId) REFERENCES Usuarios(Id) ON DELETE RESTRICT,
  CONSTRAINT CK_UDesafio_VersionSesion CHECK(VersionSesion>0),
  CONSTRAINT CK_UsuarioDesafiosContacto_Datos CHECK(Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 5 AND ExpiraUtc>ConsentimientoUtc AND (CerradoUtc IS NULL OR CerradoUtc>=ConsentimientoUtc)),
  CONSTRAINT CK_UsuarioDesafiosContacto_Cifrado CHECK((Estado=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0 AND ComprobanteHmac IS NOT NULL) OR (Estado<>1 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL AND ComprobanteHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteDesafiosContacto (
  Id char(36) NOT NULL,
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  SesionClienteId int NOT NULL,
  Canal int NOT NULL,
  Proposito int NOT NULL,
  Estado int NOT NULL,
  Intentos int NOT NULL,
  ClaveVersion int NULL,
  DestinoNonce binary(12) NULL,
  DestinoTag binary(16) NULL,
  DestinoCifrado varbinary(320) NULL,
  Version bigint NOT NULL,
  ConsentimientoUtc datetime(6) NOT NULL,
  ConsentimientoVersion varchar(40) NOT NULL,
  ComprobanteHmac binary(32) NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  INDEX IX_CDesafio_Contexto(EmpresaId,CuentaClienteId,Canal,Proposito,Estado,ExpiraUtc),
  INDEX IX_CDesafio_Expira(ExpiraUtc),
  INDEX IX_CDesafio_Sesion(CuentaClienteId,SesionClienteId),
  CONSTRAINT FK_CDesafio_CuentaEmpresa FOREIGN KEY(EmpresaId,CuentaClienteId) REFERENCES TiendaCuentasCliente(EmpresaId,Id) ON DELETE RESTRICT,
  CONSTRAINT FK_CDesafio_SesionCuenta FOREIGN KEY(CuentaClienteId,SesionClienteId) REFERENCES TiendaSesionesCliente(CuentaClienteId,Id) ON DELETE CASCADE,
  CONSTRAINT CK_CuentaClienteDesafiosContacto_Datos CHECK(Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 5 AND ExpiraUtc>ConsentimientoUtc AND (CerradoUtc IS NULL OR CerradoUtc>=ConsentimientoUtc)),
  CONSTRAINT CK_CuentaClienteDesafiosContacto_Cifrado CHECK((Estado=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0 AND ComprobanteHmac IS NOT NULL) OR (Estado<>1 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL AND ComprobanteHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE RegistrosAuditoria DROP CHECK CK_RegistrosAuditoria_OrigenAutorizacion
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE RegistrosAuditoria ADD CONSTRAINT CK_RegistrosAuditoria_OrigenAutorizacion CHECK(OrigenAutorizacion IS NULL OR OrigenAutorizacion IN (1,2,3,4))
""",suppressTransaction:true);
 }
 protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("Rollback aplicativo compatible o restauración verificada; no descartar contactos ni evidencia de seguridad.");
}
