using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226053000_QaDocumentosPais")]
public sealed class QaDocumentosPais : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
         CREATE TABLE TiposDocumentoPais (
          Id int NOT NULL AUTO_INCREMENT,PaisId int NOT NULL,Codigo varchar(32) NOT NULL,Nombre varchar(150) NOT NULL,
          Fiscal tinyint(1) NOT NULL,Personal tinyint(1) NOT NULL,FuenteId int NOT NULL,
          PRIMARY KEY(Id), UNIQUE KEY UX_TipoDocumento_PaisCodigo(PaisId,Codigo), KEY IX_TipoDocumento_Fuente(FuenteId),
          CONSTRAINT FK_TipoDocumento_Pais FOREIGN KEY(PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_TipoDocumento_Fuente FOREIGN KEY(FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_TipoDocumento_Categoria CHECK(Fiscal=1 OR Personal=1)
         ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
         """,suppressTransaction:true);
        m.Sql("""
         CREATE TABLE ReglasDocumentoPais (
          Id int NOT NULL AUTO_INCREMENT,TipoDocumentoId int NOT NULL,Version int NOT NULL,FuenteId int NOT NULL,
          MascaraCanonica varchar(50) NOT NULL,Separadores varchar(3) NOT NULL,LongitudMin int NOT NULL,LongitudMax int NOT NULL,
          AlgoritmoChecksum varchar(40) NULL,ObligatorioEnTramiteFiscal tinyint(1) NOT NULL,FechaRegistroUtc datetime(6) NOT NULL,
          Activa tinyint(1) NOT NULL,ClaveActiva int NULL,Revision bigint NOT NULL,
          PRIMARY KEY(Id), UNIQUE KEY AK_ReglaDocumento_TipoId(TipoDocumentoId,Id),
          UNIQUE KEY UX_ReglaDocumento_Version(TipoDocumentoId,Version), UNIQUE KEY UX_ReglaDocumento_Activa(TipoDocumentoId,ClaveActiva),
          KEY IX_ReglaDocumento_Fuente(FuenteId),
          CONSTRAINT FK_ReglaDocumento_Tipo FOREIGN KEY(TipoDocumentoId) REFERENCES TiposDocumentoPais(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ReglaDocumento_Fuente FOREIGN KEY(FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_ReglaDocumento_Version CHECK(Version > 0 AND Revision > 0),
          CONSTRAINT CK_ReglaDocumento_Longitud CHECK(LongitudMin BETWEEN 1 AND 50 AND LongitudMax BETWEEN LongitudMin AND 50),
          CONSTRAINT CK_ReglaDocumento_Estado CHECK((Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL))
         ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
         """,suppressTransaction:true);
        foreach(var (tabla,tenant,legado) in QaDocumentosPaisPhysicalContract.Contactos)
        {
            var ambito=tenant?"EmpresaId":"Id";
            var check=QaDocumentosPaisPhysicalContract.Check(tenant,legado);
            m.Sql($"ALTER TABLE `{tabla}` ADD COLUMN DocumentoTipoId int NULL, ADD COLUMN DocumentoReglaId int NULL, ADD COLUMN DocumentoVersionClave int NULL, ADD COLUMN DocumentoNonce varbinary(12) NULL, ADD COLUMN DocumentoCifrado varbinary(50) NULL, ADD COLUMN DocumentoTag varbinary(16) NULL, ADD COLUMN DocumentoHuella varbinary(32) NULL, ADD KEY IX_{tabla}_Documento_Regla(DocumentoTipoId,DocumentoReglaId), ADD UNIQUE KEY UX_{tabla}_Documento_Tipado({ambito},DocumentoTipoId,DocumentoHuella), ADD CONSTRAINT FK_{tabla}_Documento_Regla FOREIGN KEY(DocumentoTipoId,DocumentoReglaId) REFERENCES ReglasDocumentoPais(TipoDocumentoId,Id) ON DELETE RESTRICT, ADD CONSTRAINT CK_{tabla}_Documento_Protegido CHECK({check})",suppressTransaction:true);
        }
        foreach(var t in QaDocumentosPaisPhysicalContract.Triggers)m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        // Bloqueo explícito: no destruir documentos protegidos existentes en downgrade.
        m.Sql("CREATE TEMPORARY TABLE GEO04RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
        m.Sql("INSERT INTO GEO04RollbackGuard SELECT (SELECT COUNT(*) FROM Clientes WHERE DocumentoTipoId IS NOT NULL)+(SELECT COUNT(*) FROM Proveedores WHERE DocumentoTipoId IS NOT NULL)+(SELECT COUNT(*) FROM Empresas WHERE DocumentoTipoId IS NOT NULL)+(SELECT COUNT(*) FROM Usuarios WHERE DocumentoTipoId IS NOT NULL)+(SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE DocumentoTipoId IS NOT NULL)",suppressTransaction:true);
        m.Sql("DROP TEMPORARY TABLE GEO04RollbackGuard",suppressTransaction:true);
        foreach(var (tabla,_,_) in QaDocumentosPaisPhysicalContract.Contactos.Reverse())
            m.Sql($"ALTER TABLE `{tabla}` DROP FOREIGN KEY FK_{tabla}_Documento_Regla, DROP INDEX IX_{tabla}_Documento_Regla, DROP INDEX UX_{tabla}_Documento_Tipado, DROP CHECK CK_{tabla}_Documento_Protegido, DROP COLUMN DocumentoTipoId, DROP COLUMN DocumentoReglaId, DROP COLUMN DocumentoVersionClave, DROP COLUMN DocumentoNonce, DROP COLUMN DocumentoCifrado, DROP COLUMN DocumentoTag, DROP COLUMN DocumentoHuella",suppressTransaction:true);
        m.Sql("DROP TABLE ReglasDocumentoPais,TiposDocumentoPais",suppressTransaction:true);
    }
}
