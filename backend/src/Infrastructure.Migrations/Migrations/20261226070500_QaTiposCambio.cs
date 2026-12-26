using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226070500_QaTiposCambio")]
public sealed class QaTiposCambio:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
        CREATE TABLE ParesTipoCambio (
          Id int NOT NULL AUTO_INCREMENT,OrigenEspecificacionId int NOT NULL,DestinoEspecificacionId int NOT NULL,Revision bigint NOT NULL,
          PRIMARY KEY(Id),UNIQUE KEY UX_ParTipoCambio_Direccion(OrigenEspecificacionId,DestinoEspecificacionId),
          KEY IX_ParTipoCambio_Destino(DestinoEspecificacionId),
          CONSTRAINT FK_ParTipoCambio_Origen FOREIGN KEY(OrigenEspecificacionId) REFERENCES MonedaEspecificaciones(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ParTipoCambio_Destino FOREIGN KEY(DestinoEspecificacionId) REFERENCES MonedaEspecificaciones(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_ParTipoCambio_Unidades CHECK(OrigenEspecificacionId <> DestinoEspecificacionId AND Revision > 0)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
        """,suppressTransaction:true);
        m.Sql($"""
        CREATE TABLE TiposCambioReferencia (
          Id int NOT NULL AUTO_INCREMENT,ParTipoCambioId int NOT NULL,FuenteId int NOT NULL,Version int NOT NULL,
          DestinoPorOrigen decimal(20,10) NOT NULL,DesdeUtc datetime(6) NOT NULL,HastaUtc datetime(6) NOT NULL,FechaRegistroUtc datetime(6) NOT NULL,
          PublicadaUtc datetime(6) NULL,RetiradaUtc datetime(6) NULL,ClavePublicada int NULL,Revision bigint NOT NULL,
          PRIMARY KEY(Id),UNIQUE KEY UX_TipoCambioReferencia_Version(ParTipoCambioId,Version),
          UNIQUE KEY UX_TipoCambioReferencia_Publicada(ParTipoCambioId,ClavePublicada),
          UNIQUE KEY UX_TipoCambioReferencia_Identidad(ParTipoCambioId,FuenteId,DestinoPorOrigen,DesdeUtc,HastaUtc),
          KEY IX_TipoCambioReferencia_Fuente(FuenteId),KEY IX_TipoCambioReferencia_Vigencia(ParTipoCambioId,DesdeUtc,HastaUtc),
          CONSTRAINT FK_TipoCambioReferencia_Par FOREIGN KEY(ParTipoCambioId) REFERENCES ParesTipoCambio(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_TipoCambioReferencia_Fuente FOREIGN KEY(FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_TipoCambioReferencia_Valor CHECK(DestinoPorOrigen > 0 AND Version > 0 AND Revision > 0),
          CONSTRAINT CK_TipoCambioReferencia_Vigencia CHECK(DesdeUtc < HastaUtc),
          CONSTRAINT CK_TipoCambioReferencia_Estado CHECK({QaTiposCambioPhysicalContract.Estado})
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
        """,suppressTransaction:true);
        foreach(var t in QaTiposCambioPhysicalContract.Triggers)m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("CREATE TEMPORARY TABLE GEO06RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
        m.Sql("INSERT INTO GEO06RollbackGuard SELECT (SELECT COUNT(*) FROM ParesTipoCambio)+(SELECT COUNT(*) FROM TiposCambioReferencia)",suppressTransaction:true);
        m.Sql("DROP TEMPORARY TABLE GEO06RollbackGuard",suppressTransaction:true);
        foreach(var t in QaTiposCambioPhysicalContract.Triggers.Reverse())m.Sql($"DROP TRIGGER `{t.Nombre}`",suppressTransaction:true);
        m.Sql("DROP TABLE TiposCambioReferencia",suppressTransaction:true);
        m.Sql("DROP TABLE ParesTipoCambio",suppressTransaction:true);
    }
}
