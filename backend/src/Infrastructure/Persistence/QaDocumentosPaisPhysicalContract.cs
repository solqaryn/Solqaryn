using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaDocumentosPaisPhysicalContract
{
    public const string MigrationId="20261226053000_QaDocumentosPais";
    public static readonly (string Tabla,bool Tenant,string? Legado)[] Contactos=[
        ("Clientes",true,"IdentidadORTN"),("Proveedores",true,"Documento"),("Empresas",false,"Rtn"),
        ("Usuarios",false,null),("EmpresaConfiguraciones",false,"RTN")];
    public static readonly string[] Campos=["DocumentoTipoId","DocumentoReglaId","DocumentoVersionClave","DocumentoNonce","DocumentoCifrado","DocumentoTag","DocumentoHuella"];
    public static string Check(bool tenant,string? legado)=>
        "(DocumentoTipoId IS NULL AND DocumentoReglaId IS NULL AND DocumentoVersionClave IS NULL AND DocumentoNonce IS NULL AND DocumentoCifrado IS NULL AND DocumentoTag IS NULL AND DocumentoHuella IS NULL) OR "+
        "(DocumentoTipoId IS NOT NULL AND DocumentoReglaId IS NOT NULL AND DocumentoVersionClave IS NOT NULL AND DocumentoVersionClave > 0 "+
        "AND DocumentoNonce IS NOT NULL AND OCTET_LENGTH(DocumentoNonce)=12 AND DocumentoCifrado IS NOT NULL AND OCTET_LENGTH(DocumentoCifrado) BETWEEN 1 AND 50 "+
        "AND DocumentoTag IS NOT NULL AND OCTET_LENGTH(DocumentoTag)=16 AND DocumentoHuella IS NOT NULL AND OCTET_LENGTH(DocumentoHuella)=32"+
        (tenant?" AND EmpresaId IS NOT NULL AND EmpresaId>0":"")+(legado is null?"":$" AND {legado} IS NULL")+")";
    public static readonly (string Nombre,string Sql)[] Triggers=[
        ("TR_TipoDocumento_Inmutable_BU","""
         CREATE TRIGGER TR_TipoDocumento_Inmutable_BU BEFORE UPDATE ON TiposDocumentoPais FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tipo documental estable; registre otro tipo'
         """),
        ("TR_TipoDocumento_Inmutable_BD","""
         CREATE TRIGGER TR_TipoDocumento_Inmutable_BD BEFORE DELETE ON TiposDocumentoPais FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tipo documental historico protegido'
         """),
        ("TR_ReglaDocumento_Nueva_BI","""
         CREATE TRIGGER TR_ReglaDocumento_Nueva_BI BEFORE INSERT ON ReglasDocumentoPais FOR EACH ROW
         BEGIN IF NEW.Activa<>0 OR NEW.Revision<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla nueva inicia inactiva'; END IF; END
         """),
        ("TR_ReglaDocumento_Inmutable_BU","""
         CREATE TRIGGER TR_ReglaDocumento_Inmutable_BU BEFORE UPDATE ON ReglasDocumentoPais FOR EACH ROW
         BEGIN
         IF NEW.Id<>OLD.Id OR NEW.TipoDocumentoId<>OLD.TipoDocumentoId OR NEW.FuenteId<>OLD.FuenteId
            OR NEW.Version<>OLD.Version OR NEW.FechaRegistroUtc<>OLD.FechaRegistroUtc
            OR BINARY NEW.MascaraCanonica<>BINARY OLD.MascaraCanonica OR BINARY NEW.Separadores<>BINARY OLD.Separadores
            OR NOT(BINARY NEW.AlgoritmoChecksum <=> BINARY OLD.AlgoritmoChecksum)
            OR NEW.LongitudMin<>OLD.LongitudMin OR NEW.LongitudMax<>OLD.LongitudMax
            OR NEW.ObligatorioEnTramiteFiscal<>OLD.ObligatorioEnTramiteFiscal OR
            (NEW.Activa=OLD.Activa AND NEW.Revision<>OLD.Revision) OR (NEW.Activa<>OLD.Activa AND NEW.Revision<>OLD.Revision+1)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contenido de la regla inmutable'; END IF;
         END
         """),
        ("TR_ReglaDocumento_Inmutable_BD","""
         CREATE TRIGGER TR_ReglaDocumento_Inmutable_BD BEFORE DELETE ON ReglasDocumentoPais FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla historica protegida'
         """)
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("""
         SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME) AS Value FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('Clientes','Proveedores','Empresas','Usuarios','EmpresaConfiguraciones')
         AND COLUMN_NAME IN ('DocumentoTipoId','DocumentoReglaId','DocumentoVersionClave','DocumentoNonce','DocumentoCifrado','DocumentoTag','DocumentoHuella')
         AND IS_NULLABLE='YES' AND ((COLUMN_NAME IN ('DocumentoTipoId','DocumentoReglaId','DocumentoVersionClave') AND DATA_TYPE='int') OR (COLUMN_NAME='DocumentoNonce' AND COLUMN_TYPE='varbinary(12)') OR (COLUMN_NAME='DocumentoCifrado' AND COLUMN_TYPE='varbinary(50)') OR (COLUMN_NAME='DocumentoTag' AND COLUMN_TYPE='varbinary(16)') OR (COLUMN_NAME='DocumentoHuella' AND COLUMN_TYPE='varbinary(32)'))
         """).ToListAsync(ct);
        if(!campos.ToHashSet(StringComparer.Ordinal).SetEquals(Contactos.SelectMany(t=>Campos.Select(c=>$"{t.Tabla}:{c}"))))
            throw new InvalidOperationException("GEO-04: contrato de protección incompleto.");
        var checks=await db.Database.SqlQueryRaw<string>("""
         SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
         WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
         AND (TABLE_NAME IN ('TiposDocumentoPais','ReglasDocumentoPais') OR CONSTRAINT_NAME LIKE 'CK%Documento%Protegido')
         """).ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(Contactos.Select(x=>$"CK_{x.Tabla}_Documento_Protegido").Concat([
            "CK_TipoDocumento_Categoria","CK_ReglaDocumento_Version","CK_ReglaDocumento_Longitud","CK_ReglaDocumento_Estado"])))
            throw new InvalidOperationException("GEO-04: restricciones documentales incompletas.");
        var triggers=await db.Database.SqlQueryRaw<string>("""
         SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
         AND EVENT_OBJECT_TABLE IN ('TiposDocumentoPais','ReglasDocumentoPais')
         """).ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers.Select(x=>x.Nombre)))
            throw new InvalidOperationException("GEO-04: protección del catálogo incompleta.");
        var fks=await db.Database.SqlQueryRaw<string>("""
         SELECT CONCAT(k.TABLE_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ','),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ',')) AS Value
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
          ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
         WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
          AND (k.TABLE_NAME IN ('TiposDocumentoPais','ReglasDocumentoPais') OR k.REFERENCED_TABLE_NAME='ReglasDocumentoPais')
         GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME
         """).ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(Contactos.Select(t=>$"{t.Tabla}:DocumentoTipoId,DocumentoReglaId->ReglasDocumentoPais:TipoDocumentoId,Id").Concat([
            "TiposDocumentoPais:PaisId->Paises:Id","TiposDocumentoPais:FuenteId->FuentesCatalogoGeografico:Id",
            "ReglasDocumentoPais:TipoDocumentoId->TiposDocumentoPais:Id","ReglasDocumentoPais:FuenteId->FuentesCatalogoGeografico:Id"])))
            throw new InvalidOperationException("GEO-04: vínculos documentales incompletos.");
        var indices=await db.Database.SqlQueryRaw<string>("""
         SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')) AS Value
         FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND SUB_PART IS NULL
         AND (TABLE_NAME IN ('TiposDocumentoPais','ReglasDocumentoPais') OR INDEX_NAME LIKE 'UX%Documento%Tipado')
         GROUP BY TABLE_NAME,INDEX_NAME
         """).ToListAsync(ct);
        if(!indices.ToHashSet(StringComparer.Ordinal).SetEquals(Contactos.Select(t=>$"{t.Tabla}:{(t.Tenant?"EmpresaId":"Id")},DocumentoTipoId,DocumentoHuella").Concat([
            "TiposDocumentoPais:Id","TiposDocumentoPais:PaisId,Codigo","ReglasDocumentoPais:Id",
            "ReglasDocumentoPais:TipoDocumentoId,Id","ReglasDocumentoPais:TipoDocumentoId,Version","ReglasDocumentoPais:TipoDocumentoId,ClaveActiva"])))
            throw new InvalidOperationException("GEO-04: índices documentales incompletos.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("""
         SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM TiposDocumentoPais)+(SELECT COUNT(*) FROM ReglasDocumentoPais)) AS Value
         """).SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("No se adopta GEO-04 sobre esquema con datos o marcador previo.");
        foreach(var t in Triggers)await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
