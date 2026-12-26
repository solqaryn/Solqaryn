using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226180500_QaMotorRecuperacion")]
public sealed class QaMotorRecuperacion:Migration
{
 protected override void Up(MigrationBuilder m)
 {
  m.Sql("""
ALTER TABLE TiendaCuentasCliente ADD COLUMN VersionCredencial bigint NOT NULL DEFAULT 1,
 ADD CONSTRAINT CK_TiendaCuentasCliente_VersionCredencial CHECK(VersionCredencial>0)
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE UsuarioContactosRecuperacion ADD UNIQUE INDEX AK_UContacto_Usuario(UsuarioId,Id)
""",suppressTransaction:true);
  m.Sql("""
ALTER TABLE CuentaClienteContactosRecuperacion ADD UNIQUE INDEX AK_CContacto_Cuenta(EmpresaId,CuentaClienteId,Id)
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioRecuperacionDesafios (
  Id char(36) NOT NULL,
  UsuarioId int NOT NULL,
  ContactoId int NOT NULL,
  Canal int NOT NULL,
  TipoPrueba int NOT NULL,
  EmpresaEntradaId int NOT NULL,
  OrigenCanonicoHash binary(32) NOT NULL,
  RevisionContacto bigint NOT NULL,
  RevisionCredencial bigint NOT NULL,
  ClaveVersion int NULL,
  ComprobanteHmac binary(32) NULL,
  Estado int NOT NULL,
  SlotActivo int NULL,
  Fallos int NOT NULL,
  Revision bigint NOT NULL,
  EmitidoUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX AK_URDesafio_Usuario(UsuarioId,Id),
  UNIQUE INDEX UX_URDesafio_Activo(UsuarioId,SlotActivo),
  INDEX IX_URDesafio_Contacto(UsuarioId,ContactoId),
  INDEX IX_URDesafio_Expira(ExpiraUtc),
  CONSTRAINT FK_URDesafio_Contacto FOREIGN KEY(UsuarioId,ContactoId) REFERENCES UsuarioContactosRecuperacion(UsuarioId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_UsuarioRecuperacionDesafios_Datos CHECK(ContactoId>0 AND Canal BETWEEN 1 AND 3 AND TipoPrueba IN (1,2) AND EmpresaEntradaId>=0 AND Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND Fallos BETWEEN 0 AND 10 AND ExpiraUtc>EmitidoUtc),
  CONSTRAINT CK_UsuarioRecuperacionDesafios_Estado CHECK((Estado=1 AND SlotActivo IS NOT NULL AND SlotActivo=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND ComprobanteHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 5 AND SlotActivo IS NULL AND CerradoUtc IS NOT NULL AND CerradoUtc>=EmitidoUtc AND ClaveVersion IS NULL AND ComprobanteHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioRecuperacionOutbox (
  DesafioId char(36) NOT NULL,
  UsuarioId int NOT NULL,
  Estado int NOT NULL,
  Intentos int NOT NULL,
  Revision bigint NOT NULL,
  LeaseId char(36) NULL,
  LeaseHastaUtc datetime(6) NULL,
  NoAntesUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  ClaveVersion int NULL,
  Nonce binary(12) NULL,
  Cifrado varbinary(64) NULL,
  Tag binary(16) NULL,
  PRIMARY KEY(DesafioId),
  INDEX IX_UROutbox_Dueno(UsuarioId,DesafioId),
  INDEX IX_UROutbox_Elegible(Estado,NoAntesUtc,ExpiraUtc),
  CONSTRAINT FK_UROutbox_Desafio FOREIGN KEY(UsuarioId,DesafioId) REFERENCES UsuarioRecuperacionDesafios(UsuarioId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_UsuarioRecuperacionOutbox_Datos CHECK(Revision>0 AND Intentos BETWEEN 0 AND 10 AND NoAntesUtc<=ExpiraUtc),
  CONSTRAINT CK_UsuarioRecuperacionOutbox_Estado CHECK((Estado IN (1,2) AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND Nonce IS NOT NULL AND Cifrado IS NOT NULL AND LENGTH(Cifrado) IN (6,64) AND Tag IS NOT NULL AND ((Estado=1 AND LeaseId IS NULL AND LeaseHastaUtc IS NULL) OR (Estado=2 AND LeaseId IS NOT NULL AND LeaseHastaUtc IS NOT NULL))) OR (Estado BETWEEN 3 AND 5 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND Nonce IS NULL AND Cifrado IS NULL AND Tag IS NULL AND LeaseId IS NULL AND LeaseHastaUtc IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioRecuperacionSesiones (
  Id char(36) NOT NULL,
  DesafioId char(36) NOT NULL,
  UsuarioId int NOT NULL,
  Estado int NOT NULL,
  Revision bigint NOT NULL,
  RevisionCredencial bigint NOT NULL,
  RevisionContacto bigint NOT NULL,
  ClaveVersion int NULL,
  TokenHmac binary(32) NULL,
  EmitidaUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradaUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX UX_URSesion_Desafio(DesafioId),
  INDEX IX_URSesion_Dueno(UsuarioId,DesafioId),
  INDEX IX_URSesion_Expira(ExpiraUtc),
  CONSTRAINT FK_URSesion_Desafio FOREIGN KEY(UsuarioId,DesafioId) REFERENCES UsuarioRecuperacionDesafios(UsuarioId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_UsuarioRecuperacionSesiones_Datos CHECK(Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND ExpiraUtc>EmitidaUtc),
  CONSTRAINT CK_UsuarioRecuperacionSesiones_Estado CHECK((Estado=1 AND CerradaUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND TokenHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 4 AND CerradaUtc IS NOT NULL AND CerradaUtc>=EmitidaUtc AND ClaveVersion IS NULL AND TokenHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteRecuperacionDesafios (
  Id char(36) NOT NULL,
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  ContactoId int NOT NULL,
  Canal int NOT NULL,
  TipoPrueba int NOT NULL,
  EmpresaEntradaId int NOT NULL,
  OrigenCanonicoHash binary(32) NOT NULL,
  RevisionContacto bigint NOT NULL,
  RevisionCredencial bigint NOT NULL,
  ClaveVersion int NULL,
  ComprobanteHmac binary(32) NULL,
  Estado int NOT NULL,
  SlotActivo int NULL,
  Fallos int NOT NULL,
  Revision bigint NOT NULL,
  EmitidoUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX AK_CRDesafio_Cuenta(EmpresaId,CuentaClienteId,Id),
  UNIQUE INDEX UX_CRDesafio_Activo(EmpresaId,CuentaClienteId,SlotActivo),
  INDEX IX_CRDesafio_Contacto(EmpresaId,CuentaClienteId,ContactoId),
  INDEX IX_CRDesafio_Expira(ExpiraUtc),
  CONSTRAINT FK_CRDesafio_Contacto FOREIGN KEY(EmpresaId,CuentaClienteId,ContactoId) REFERENCES CuentaClienteContactosRecuperacion(EmpresaId,CuentaClienteId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_CuentaClienteRecuperacionDesafios_Datos CHECK(ContactoId>0 AND Canal BETWEEN 1 AND 3 AND TipoPrueba IN (1,2) AND EmpresaEntradaId>=0 AND Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND Fallos BETWEEN 0 AND 10 AND ExpiraUtc>EmitidoUtc AND EmpresaEntradaId=EmpresaId),
  CONSTRAINT CK_CuentaClienteRecuperacionDesafios_Estado CHECK((Estado=1 AND SlotActivo IS NOT NULL AND SlotActivo=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND ComprobanteHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 5 AND SlotActivo IS NULL AND CerradoUtc IS NOT NULL AND CerradoUtc>=EmitidoUtc AND ClaveVersion IS NULL AND ComprobanteHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteRecuperacionOutbox (
  DesafioId char(36) NOT NULL,
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  Estado int NOT NULL,
  Intentos int NOT NULL,
  Revision bigint NOT NULL,
  LeaseId char(36) NULL,
  LeaseHastaUtc datetime(6) NULL,
  NoAntesUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradoUtc datetime(6) NULL,
  ClaveVersion int NULL,
  Nonce binary(12) NULL,
  Cifrado varbinary(64) NULL,
  Tag binary(16) NULL,
  PRIMARY KEY(DesafioId),
  INDEX IX_CROutbox_Dueno(EmpresaId,CuentaClienteId,DesafioId),
  INDEX IX_CROutbox_Elegible(Estado,NoAntesUtc,ExpiraUtc),
  CONSTRAINT FK_CROutbox_Desafio FOREIGN KEY(EmpresaId,CuentaClienteId,DesafioId) REFERENCES CuentaClienteRecuperacionDesafios(EmpresaId,CuentaClienteId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_CuentaClienteRecuperacionOutbox_Datos CHECK(Revision>0 AND Intentos BETWEEN 0 AND 10 AND NoAntesUtc<=ExpiraUtc),
  CONSTRAINT CK_CuentaClienteRecuperacionOutbox_Estado CHECK((Estado IN (1,2) AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND Nonce IS NOT NULL AND Cifrado IS NOT NULL AND LENGTH(Cifrado) IN (6,64) AND Tag IS NOT NULL AND ((Estado=1 AND LeaseId IS NULL AND LeaseHastaUtc IS NULL) OR (Estado=2 AND LeaseId IS NOT NULL AND LeaseHastaUtc IS NOT NULL))) OR (Estado BETWEEN 3 AND 5 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND Nonce IS NULL AND Cifrado IS NULL AND Tag IS NULL AND LeaseId IS NULL AND LeaseHastaUtc IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteRecuperacionSesiones (
  Id char(36) NOT NULL,
  DesafioId char(36) NOT NULL,
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  Estado int NOT NULL,
  Revision bigint NOT NULL,
  RevisionCredencial bigint NOT NULL,
  RevisionContacto bigint NOT NULL,
  ClaveVersion int NULL,
  TokenHmac binary(32) NULL,
  EmitidaUtc datetime(6) NOT NULL,
  ExpiraUtc datetime(6) NOT NULL,
  CerradaUtc datetime(6) NULL,
  PRIMARY KEY(Id),
  UNIQUE INDEX UX_CRSesion_Desafio(DesafioId),
  INDEX IX_CRSesion_Dueno(EmpresaId,CuentaClienteId,DesafioId),
  INDEX IX_CRSesion_Expira(ExpiraUtc),
  CONSTRAINT FK_CRSesion_Desafio FOREIGN KEY(EmpresaId,CuentaClienteId,DesafioId) REFERENCES CuentaClienteRecuperacionDesafios(EmpresaId,CuentaClienteId,Id) ON DELETE RESTRICT,
  CONSTRAINT CK_CuentaClienteRecuperacionSesiones_Datos CHECK(Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND ExpiraUtc>EmitidaUtc),
  CONSTRAINT CK_CuentaClienteRecuperacionSesiones_Estado CHECK((Estado=1 AND CerradaUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND TokenHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 4 AND CerradaUtc IS NOT NULL AND CerradaUtc>=EmitidaUtc AND ClaveVersion IS NULL AND TokenHmac IS NULL))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("ALTER TABLE RegistrosAuditoria DROP CHECK CK_RegistrosAuditoria_OrigenAutorizacion",suppressTransaction:true);
  m.Sql("ALTER TABLE RegistrosAuditoria ADD CONSTRAINT CK_RegistrosAuditoria_OrigenAutorizacion CHECK(OrigenAutorizacion IS NULL OR OrigenAutorizacion IN (1,2,3,4,5))",suppressTransaction:true);
 }
 protected override void Down(MigrationBuilder m)=>throw new InvalidOperationException("AUTH03 requiere restauración verificada; no eliminar material de seguridad activo.");
}
