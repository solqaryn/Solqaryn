using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261225202000_QaRespaldoEmpresa")]
public sealed class QaRespaldoEmpresa:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
        CREATE TABLE AgendasRespaldoEmpresa (
          EmpresaId int NOT NULL, Activa tinyint(1) NOT NULL, DiaUtc int NOT NULL, HoraUtc int NOT NULL, Version varchar(32) NOT NULL,
          CONSTRAINT PK_AgendasRespaldoEmpresa PRIMARY KEY (EmpresaId),
          CONSTRAINT FK_AgendasRespaldoEmpresa_Empresas_EmpresaId FOREIGN KEY (EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_AgendasRespaldoEmpresa_Horario CHECK (DiaUtc BETWEEN 0 AND 6 AND HoraUtc BETWEEN 0 AND 23)
        ) ENGINE=InnoDB;
        """,suppressTransaction:true);
        m.Sql("""
        CREATE TABLE TrabajosRespaldoEmpresa (
          Id varchar(32) NOT NULL, EmpresaId int NOT NULL, PeriodoUtc datetime(6) NOT NULL, CreadoUtc datetime(6) NOT NULL,
          Estado int NOT NULL, InicioUtc datetime(6) NULL, FinalUtc datetime(6) NULL, ExpiraUtc datetime(6) NULL, ArchivoEliminadoUtc datetime(6) NULL,
          Lease varchar(32) NULL, LeaseHastaUtc datetime(6) NULL, Intentos int NOT NULL, Bytes bigint NULL,
          Sha256 varchar(64) NULL, CodigoError varchar(40) NULL, ClaveVersion varchar(40) NULL, Version varchar(32) NOT NULL,
          CONSTRAINT PK_TrabajosRespaldoEmpresa PRIMARY KEY (Id),
          CONSTRAINT FK_TrabajosRespaldoEmpresa_Empresas_EmpresaId FOREIGN KEY (EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_TrabajosRespaldoEmpresa_Estado CHECK (Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 3),
          CONSTRAINT CK_TrabajosRespaldoEmpresa_Lease CHECK ((Estado=2 AND Lease IS NOT NULL AND LeaseHastaUtc IS NOT NULL) OR (Estado<>2 AND Lease IS NULL AND LeaseHastaUtc IS NULL)),
          UNIQUE KEY IX_TrabajosRespaldoEmpresa_EmpresaId_PeriodoUtc(EmpresaId,PeriodoUtc),
          KEY IX_TrabajosRespaldoEmpresa_Estado_CreadoUtc(Estado,CreadoUtc),
          KEY IX_TrabajosRespaldoEmpresa_EmpresaId_ExpiraUtc(EmpresaId,ExpiraUtc)
        ) ENGINE=InnoDB;
        """,suppressTransaction:true);
        // Capacidades empresariales con datos privados y una capacidad de
        // configuración de contratos global. Nunca se conceden grants de revisión.
        m.Sql("""
            INSERT INTO Permisos(Codigo,Nombre,Modulo,Accion,Ambito,EsSistema,Activo,Eliminado,FechaCreacion)
            SELECT x.Codigo,x.Nombre,x.Modulo,x.Accion,x.Ambito,1,1,0,UTC_TIMESTAMP(6)
            FROM (
                SELECT 'CONFIGURACION.VERRESPALDOS' Codigo,'Configuracion - VerRespaldos' Nombre,13 Modulo,30 Accion,1 Ambito
                UNION ALL SELECT 'CONFIGURACION.GESTIONARRESPALDOS','Configuracion - GestionarRespaldos',13,31,1
                UNION ALL SELECT 'CONFIGURACION.DESCARGARRESPALDO','Configuracion - DescargarRespaldo',13,32,1
                UNION ALL SELECT 'CONFIGURACIONPLATAFORMA.GESTIONARRESPALDOS','ConfiguracionPlataforma - GestionarRespaldos',32,31,2
            ) x WHERE NOT EXISTS(SELECT 1 FROM Permisos p WHERE p.Modulo=x.Modulo AND p.Accion=x.Accion)
            """);
        m.Sql("""
            INSERT INTO RolPermisos(RolId,PermisoId)
            SELECT r.Id,p.Id FROM Roles r CROSS JOIN Permisos p
            WHERE r.EmpresaId IS NULL AND r.EsSistema=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0
              AND (SELECT COUNT(*) FROM Roles z WHERE z.Ambito=r.Ambito AND z.EmpresaId IS NULL AND z.EsSistema=1 AND z.EsAdministrador=1 AND z.Activo=1 AND z.Eliminado=0)=1
              AND p.Ambito=r.Ambito AND p.Activo=1 AND p.Eliminado=0
              AND ((r.Ambito=1 AND p.Modulo=13 AND p.Accion IN (30,31,32)) OR (r.Ambito=2 AND p.Modulo=32 AND p.Accion=31))
              AND EXISTS(SELECT 1 FROM RolPermisos rp JOIN Permisos q ON q.Id=rp.PermisoId
                         WHERE rp.RolId=r.Id AND q.Modulo=p.Modulo AND q.Accion=3 AND q.Ambito=r.Ambito AND q.Activo=1 AND q.Eliminado=0)
              AND NOT EXISTS(SELECT 1 FROM RolPermisos rp WHERE rp.RolId=r.Id AND rp.PermisoId=p.Id)
            """);
    }
    protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("Restauración coordinada: historial y programación de respaldos no se descartan.");
}
