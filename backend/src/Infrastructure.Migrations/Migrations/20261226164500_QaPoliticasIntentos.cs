using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226164500_QaPoliticasIntentos")]
public sealed class QaPoliticasIntentos:Migration
{
 protected override void Up(MigrationBuilder m)
 {
  m.Sql("""
CREATE TABLE PoliticasIntentosGlobales (
  Proposito int NOT NULL,
  Umbral int NOT NULL,
  VentanaSegundos int NOT NULL,
  BloqueoBaseSegundos int NOT NULL,
  BloqueoMaximoSegundos int NOT NULL,
  Revision bigint NOT NULL,
  ActualizadaUtc datetime(6) NOT NULL,
  PRIMARY KEY(Proposito),
  CONSTRAINT CK_PoliticasIntentosGlobales_Valores CHECK(Proposito BETWEEN 1 AND 4 AND Umbral IN (3,5,10) AND VentanaSegundos BETWEEN 60 AND 86400 AND BloqueoBaseSegundos>=30 AND BloqueoMaximoSegundos>=BloqueoBaseSegundos AND BloqueoMaximoSegundos<=86400 AND Revision>0)
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE PoliticasIntentosEmpresa (
  EmpresaId int NOT NULL,
  Proposito int NOT NULL,
  Umbral int NOT NULL,
  VentanaSegundos int NOT NULL,
  BloqueoBaseSegundos int NOT NULL,
  BloqueoMaximoSegundos int NOT NULL,
  Revision bigint NOT NULL,
  ActualizadaUtc datetime(6) NOT NULL,
  RevisionGlobal bigint NOT NULL,
  PRIMARY KEY(EmpresaId,Proposito),
  INDEX IX_PolIntentos_Proposito(Proposito),
  CONSTRAINT FK_PolIntentos_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
  CONSTRAINT FK_PolIntentos_PoliticaGlobal FOREIGN KEY(Proposito) REFERENCES PoliticasIntentosGlobales(Proposito) ON DELETE RESTRICT,
  CONSTRAINT CK_PoliticasIntentosEmpresa_Valores CHECK(Proposito BETWEEN 1 AND 4 AND Umbral IN (3,5,10) AND VentanaSegundos BETWEEN 60 AND 86400 AND BloqueoBaseSegundos>=30 AND BloqueoMaximoSegundos>=BloqueoBaseSegundos AND BloqueoMaximoSegundos<=86400 AND Revision>0 AND RevisionGlobal>0)
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE UsuarioEstadoIntentos (
  UsuarioId int NOT NULL,
  Proposito int NOT NULL,
  Fallos int NOT NULL,
  InicioVentanaUtc datetime(6) NULL,
  BloqueadoHastaUtc datetime(6) NULL,
  Ciclos int NOT NULL,
  RevisionGlobal bigint NOT NULL,
  Revision bigint NOT NULL,
  PRIMARY KEY(UsuarioId,Proposito),
  INDEX IX_UIntentos_Proposito(Proposito),
  CONSTRAINT FK_UIntentos_Usuario FOREIGN KEY(UsuarioId) REFERENCES Usuarios(Id) ON DELETE RESTRICT,
  CONSTRAINT FK_UIntentos_Proposito FOREIGN KEY(Proposito) REFERENCES PoliticasIntentosGlobales(Proposito) ON DELETE RESTRICT,
  CONSTRAINT CK_UsuarioEstadoIntentos_Valores CHECK(Proposito BETWEEN 1 AND 4 AND Fallos BETWEEN 0 AND 10 AND Ciclos BETWEEN 0 AND 10 AND RevisionGlobal>0 AND Revision>0),
  CONSTRAINT CK_UsuarioEstadoIntentos_Ventana CHECK((Fallos=0 AND InicioVentanaUtc IS NULL AND BloqueadoHastaUtc IS NULL AND Ciclos=0) OR (Fallos>0 AND InicioVentanaUtc IS NOT NULL AND (BloqueadoHastaUtc IS NULL OR BloqueadoHastaUtc>=InicioVentanaUtc)))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("""
CREATE TABLE CuentaClienteEstadoIntentos (
  EmpresaId int NOT NULL,
  CuentaClienteId int NOT NULL,
  Proposito int NOT NULL,
  Fallos int NOT NULL,
  InicioVentanaUtc datetime(6) NULL,
  BloqueadoHastaUtc datetime(6) NULL,
  Ciclos int NOT NULL,
  RevisionGlobal bigint NOT NULL,
  Revision bigint NOT NULL,
  RevisionEmpresa bigint NULL,
  PRIMARY KEY(EmpresaId,CuentaClienteId,Proposito),
  INDEX IX_CIntentos_Proposito(Proposito),
  CONSTRAINT FK_CIntentos_EmpresaCuenta FOREIGN KEY(EmpresaId,CuentaClienteId) REFERENCES TiendaCuentasCliente(EmpresaId,Id) ON DELETE RESTRICT,
  CONSTRAINT FK_CIntentos_Proposito FOREIGN KEY(Proposito) REFERENCES PoliticasIntentosGlobales(Proposito) ON DELETE RESTRICT,
  CONSTRAINT CK_CuentaClienteEstadoIntentos_Valores CHECK(Proposito BETWEEN 1 AND 4 AND Fallos BETWEEN 0 AND 10 AND Ciclos BETWEEN 0 AND 10 AND RevisionGlobal>0 AND Revision>0 AND (RevisionEmpresa IS NULL OR RevisionEmpresa>0)),
  CONSTRAINT CK_CuentaClienteEstadoIntentos_Ventana CHECK((Fallos=0 AND InicioVentanaUtc IS NULL AND BloqueadoHastaUtc IS NULL AND Ciclos=0) OR (Fallos>0 AND InicioVentanaUtc IS NOT NULL AND (BloqueadoHastaUtc IS NULL OR BloqueadoHastaUtc>=InicioVentanaUtc)))
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
  m.Sql("INSERT INTO PoliticasIntentosGlobales(Proposito,Umbral,VentanaSegundos,BloqueoBaseSegundos,BloqueoMaximoSegundos,Revision,ActualizadaUtc) VALUES (1,5,600,120,3600,1,UTC_TIMESTAMP(6)),(2,5,600,120,3600,1,UTC_TIMESTAMP(6)),(3,5,600,120,3600,1,UTC_TIMESTAMP(6)),(4,5,600,120,3600,1,UTC_TIMESTAMP(6))",suppressTransaction:true);
 }
 protected override void Down(MigrationBuilder m)
    =>throw new NotSupportedException("Restaurar el respaldo verificado; no eliminar estado privado de seguridad.");
}
