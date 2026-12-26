using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226061500_QaMonedaBase")]
public sealed class QaMonedaBase:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("ALTER TABLE Monedas ADD UNIQUE KEY AK_Moneda_IdCodigo(Id,Codigo)",suppressTransaction:true);
        m.Sql("""
        CREATE TABLE MonedaEspecificaciones (
          Id int NOT NULL AUTO_INCREMENT,MonedaId int NOT NULL,Version int NOT NULL,FuenteId int NOT NULL,
          Simbolo varchar(12) NOT NULL,Decimales int NOT NULL,FechaRegistroUtc datetime(6) NOT NULL,
          Activa tinyint(1) NOT NULL,ClaveActiva int NULL,Revision bigint NOT NULL,
          PRIMARY KEY(Id), UNIQUE KEY AK_MonedaEspecificacion_MonedaId(MonedaId,Id),
          UNIQUE KEY UX_MonedaEspecificacion_Version(MonedaId,Version), UNIQUE KEY UX_MonedaEspecificacion_Activa(MonedaId,ClaveActiva),
          KEY IX_MonedaEspecificacion_Fuente(FuenteId),
          CONSTRAINT FK_MonedaEspecificacion_Moneda FOREIGN KEY(MonedaId) REFERENCES Monedas(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_MonedaEspecificacion_Fuente FOREIGN KEY(FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_MonedaEspecificacion_Version CHECK(Version > 0 AND Revision > 0),
          CONSTRAINT CK_MonedaEspecificacion_Decimales CHECK(Decimales BETWEEN 0 AND 4),
          CONSTRAINT CK_MonedaEspecificacion_Estado CHECK((Activa=1 AND ClaveActiva IS NOT NULL AND ClaveActiva=1) OR (Activa=0 AND ClaveActiva IS NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
        """,suppressTransaction:true);
        foreach(var t in QaMonedaBasePhysicalContract.Configs)
            m.Sql($"ALTER TABLE `{t}` ADD COLUMN PaisMonedaBaseId int NULL, ADD COLUMN MonedaCatalogoId int NULL, ADD COLUMN MonedaEspecificacionId int NULL, ADD KEY IX_{t}_PaisMonedaBase(PaisMonedaBaseId,MonedaCatalogoId), ADD KEY IX_{t}_MonedaCodigo(MonedaCatalogoId,Moneda), ADD KEY IX_{t}_MonedaEspecificacion(MonedaCatalogoId,MonedaEspecificacionId), ADD CONSTRAINT FK_{t}_PaisMonedaBase FOREIGN KEY(PaisMonedaBaseId,MonedaCatalogoId) REFERENCES PaisMonedas(PaisId,MonedaId) ON DELETE RESTRICT, ADD CONSTRAINT FK_{t}_MonedaCodigo FOREIGN KEY(MonedaCatalogoId,Moneda) REFERENCES Monedas(Id,Codigo) ON DELETE RESTRICT, ADD CONSTRAINT FK_{t}_MonedaEspecificacion FOREIGN KEY(MonedaCatalogoId,MonedaEspecificacionId) REFERENCES MonedaEspecificaciones(MonedaId,Id) ON DELETE RESTRICT, ADD CONSTRAINT CK_{t}_MonedaBaseSeleccion CHECK({QaMonedaBasePhysicalContract.CheckBase})",suppressTransaction:true);
        m.Sql($"ALTER TABLE CuentasBancarias ADD COLUMN MonedaCatalogoId int NULL, ADD COLUMN MonedaEspecificacionId int NULL, ADD KEY IX_CuentasBancarias_MonedaCodigo(MonedaCatalogoId,Moneda), ADD KEY IX_CuentasBancarias_MonedaEspecificacion(MonedaCatalogoId,MonedaEspecificacionId), ADD CONSTRAINT FK_CuentasBancarias_MonedaCodigo FOREIGN KEY(MonedaCatalogoId,Moneda) REFERENCES Monedas(Id,Codigo) ON DELETE RESTRICT, ADD CONSTRAINT FK_CuentasBancarias_MonedaEspecificacion FOREIGN KEY(MonedaCatalogoId,MonedaEspecificacionId) REFERENCES MonedaEspecificaciones(MonedaId,Id) ON DELETE RESTRICT, ADD CONSTRAINT CK_CuentaBancaria_Moneda_Seleccion CHECK({QaMonedaBasePhysicalContract.CheckCuenta})",suppressTransaction:true);
        foreach(var t in QaMonedaBasePhysicalContract.Triggers)m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("CREATE TEMPORARY TABLE GEO05RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
        m.Sql("INSERT INTO GEO05RollbackGuard SELECT (SELECT COUNT(*) FROM MonedaEspecificaciones)+(SELECT COUNT(*) FROM ConfigEmpresas WHERE MonedaEspecificacionId IS NOT NULL)+(SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE MonedaEspecificacionId IS NOT NULL)+(SELECT COUNT(*) FROM CuentasBancarias WHERE MonedaEspecificacionId IS NOT NULL)",suppressTransaction:true);
        m.Sql("DROP TEMPORARY TABLE GEO05RollbackGuard",suppressTransaction:true);
        foreach(var t in QaMonedaBasePhysicalContract.Triggers.Reverse())m.Sql($"DROP TRIGGER `{t.Nombre}`",suppressTransaction:true);
        m.Sql("ALTER TABLE CuentasBancarias DROP FOREIGN KEY FK_CuentasBancarias_MonedaCodigo,DROP FOREIGN KEY FK_CuentasBancarias_MonedaEspecificacion,DROP INDEX IX_CuentasBancarias_MonedaCodigo,DROP INDEX IX_CuentasBancarias_MonedaEspecificacion,DROP CHECK CK_CuentaBancaria_Moneda_Seleccion,DROP COLUMN MonedaCatalogoId,DROP COLUMN MonedaEspecificacionId",suppressTransaction:true);
        foreach(var t in QaMonedaBasePhysicalContract.Configs.Reverse())m.Sql($"ALTER TABLE `{t}` DROP FOREIGN KEY FK_{t}_PaisMonedaBase,DROP FOREIGN KEY FK_{t}_MonedaCodigo,DROP FOREIGN KEY FK_{t}_MonedaEspecificacion,DROP INDEX IX_{t}_PaisMonedaBase,DROP INDEX IX_{t}_MonedaCodigo,DROP INDEX IX_{t}_MonedaEspecificacion,DROP CHECK CK_{t}_MonedaBaseSeleccion,DROP COLUMN PaisMonedaBaseId,DROP COLUMN MonedaCatalogoId,DROP COLUMN MonedaEspecificacionId",suppressTransaction:true);
        m.Sql("DROP TABLE MonedaEspecificaciones",suppressTransaction:true);
        m.Sql("ALTER TABLE Monedas DROP INDEX AK_Moneda_IdCodigo",suppressTransaction:true);
    }
}
