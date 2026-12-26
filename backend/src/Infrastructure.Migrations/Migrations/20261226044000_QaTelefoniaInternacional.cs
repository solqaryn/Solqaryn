using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226044000_QaTelefoniaInternacional")]
public sealed class QaTelefoniaInternacional : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
          CREATE TABLE ReglasTelefonicasPais (
           Id int NOT NULL AUTO_INCREMENT,PaisId int NOT NULL,PrefijoId int NOT NULL,Version int NOT NULL,FuenteId int NOT NULL,
           FechaRegistroUtc datetime(6) NOT NULL,Sellada tinyint(1) NOT NULL,Activa tinyint(1) NOT NULL,ClaveActiva int NULL,Revision bigint NOT NULL,
           PRIMARY KEY(Id), UNIQUE KEY UX_ReglaTelefonica_Version(PaisId,PrefijoId,Version),
           UNIQUE KEY UX_ReglaTelefonica_Activa(PaisId,PrefijoId,ClaveActiva), KEY IX_ReglaTelefonica_Fuente(FuenteId),
           CONSTRAINT FK_ReglaTelefonica_PaisPrefijo FOREIGN KEY(PaisId,PrefijoId) REFERENCES PaisPrefijos(PaisId,PrefijoId) ON DELETE RESTRICT,
           CONSTRAINT FK_ReglaTelefonica_Fuente FOREIGN KEY(FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
           CONSTRAINT CK_ReglaTelefonica_Version CHECK(Version > 0 AND Revision > 0),
           CONSTRAINT CK_ReglaTelefonica_Sello CHECK(Activa = 0 OR Sellada = 1),
           CONSTRAINT CK_ReglaTelefonica_Estado CHECK((Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL))
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
          """,suppressTransaction:true);
        m.Sql("""
          CREATE TABLE RangosTelefonicosNacionales (
           Id int NOT NULL AUTO_INCREMENT,ReglaId int NOT NULL,PrefijoNacional varchar(14) NOT NULL,
           LongitudMin int NOT NULL,LongitudMax int NOT NULL,Troncal varchar(5) NOT NULL,
           PRIMARY KEY(Id),UNIQUE KEY UX_RangoTelefonico_Regla(ReglaId,PrefijoNacional,LongitudMin,LongitudMax,Troncal),
           CONSTRAINT FK_RangoTelefonico_Regla FOREIGN KEY(ReglaId) REFERENCES ReglasTelefonicasPais(Id) ON DELETE RESTRICT,
           CONSTRAINT CK_RangoTelefonico_Longitud CHECK(LongitudMin > 0 AND LongitudMax >= LongitudMin AND LongitudMax <= 14 AND LENGTH(PrefijoNacional) <= LongitudMin)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
          """,suppressTransaction:true);
        foreach(var (tabla,campo) in QaTelefoniaInternacionalPhysicalContract.Contactos)
        {
            var numero=campo+"E164";var regla=campo+"ReglaId";
            m.Sql($"ALTER TABLE `{tabla}` ADD COLUMN `{numero}` varchar(16) NULL, ADD COLUMN `{regla}` int NULL, ADD KEY `IX_{tabla}_{regla}` (`{regla}`), ADD CONSTRAINT `FK_{tabla}_{regla}` FOREIGN KEY (`{regla}`) REFERENCES ReglasTelefonicasPais(Id) ON DELETE RESTRICT, ADD CONSTRAINT `CK_{tabla}_{campo}_Pareado` CHECK ((`{numero}` IS NULL AND `{regla}` IS NULL) OR (`{numero}` IS NOT NULL AND `{regla}` IS NOT NULL))",suppressTransaction:true);
        }
        m.Sql("ALTER TABLE Empresas ADD COLUMN TelefonoPublico tinyint(1) NOT NULL DEFAULT 0, ADD CONSTRAINT CK_Empresas_Telefono_Publico CHECK(TelefonoPublico=0 OR TelefonoE164 IS NOT NULL)",suppressTransaction:true);
        m.Sql("ALTER TABLE ConfiguracionesWhatsAppEmpresa ADD COLUMN TelefonoReglaId int NULL, ADD KEY IX_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId(TelefonoReglaId), ADD CONSTRAINT FK_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId FOREIGN KEY(TelefonoReglaId) REFERENCES ReglasTelefonicasPais(Id) ON DELETE RESTRICT",suppressTransaction:true);
        foreach(var t in QaTelefoniaInternacionalPhysicalContract.Triggers)m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("ALTER TABLE ConfiguracionesWhatsAppEmpresa DROP FOREIGN KEY FK_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId, DROP INDEX IX_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId, DROP COLUMN TelefonoReglaId",suppressTransaction:true);
        m.Sql("ALTER TABLE Empresas DROP CHECK CK_Empresas_Telefono_Publico, DROP COLUMN TelefonoPublico",suppressTransaction:true);
        foreach(var (tabla,campo) in QaTelefoniaInternacionalPhysicalContract.Contactos.Reverse())
        {
            var numero=campo+"E164";var regla=campo+"ReglaId";
            m.Sql($"ALTER TABLE `{tabla}` DROP FOREIGN KEY `FK_{tabla}_{regla}`, DROP INDEX `IX_{tabla}_{regla}`, DROP CHECK `CK_{tabla}_{campo}_Pareado`, DROP COLUMN `{numero}`, DROP COLUMN `{regla}`",suppressTransaction:true);
        }
        m.Sql("DROP TABLE RangosTelefonicosNacionales,ReglasTelefonicasPais",suppressTransaction:true);
    }
}
