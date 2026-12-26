using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>GEO-02: verifica contrato aislado y sólo adopta un esquema recién creado vacío.</summary>
public static class QaJerarquiaTerritorialPhysicalContract
{
    public const string MigrationId="20261226040000_QaJerarquiaTerritorial";
    public static readonly (string Nombre,string Sql)[] Triggers = [
        ("TR_DivisionPadreInsert", """
        CREATE TRIGGER TR_DivisionPadreInsert BEFORE INSERT ON DivisionesAdministrativas FOR EACH ROW
        BEGIN
          IF NEW.PadreId IS NOT NULL AND (NEW.PadreId=NEW.Id OR NOT EXISTS (
            SELECT 1 FROM DivisionesAdministrativas p JOIN NivelesDivisionAdministrativa np ON np.Id=p.NivelId AND np.PaisId=p.PaisId
            JOIN NivelesDivisionAdministrativa nh ON nh.Id=NEW.NivelId AND nh.PaisId=NEW.PaisId
            WHERE p.Id=NEW.PadreId AND p.PaisId=NEW.PaisId AND np.Orden=nh.Orden-1))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Jerarquia territorial invalida'; END IF;
          IF NEW.PadreId IS NULL AND NOT EXISTS (SELECT 1 FROM NivelesDivisionAdministrativa n WHERE n.Id=NEW.NivelId AND n.PaisId=NEW.PaisId AND n.Orden=1)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Raiz territorial invalida'; END IF;
        END
        """),
        ("TR_DivisionIdentidadUpdate", """
        CREATE TRIGGER TR_DivisionIdentidadUpdate BEFORE UPDATE ON DivisionesAdministrativas FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.PaisId<>OLD.PaisId OR NEW.NivelId<>OLD.NivelId OR NOT (NEW.PadreId<=>OLD.PadreId)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad territorial inmutable'; END IF;
        END
        """),
        ("TR_NivelTerritorialIdentidadUpdate", """
        CREATE TRIGGER TR_NivelTerritorialIdentidadUpdate BEFORE UPDATE ON NivelesDivisionAdministrativa FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.PaisId<>OLD.PaisId OR NEW.Orden<>OLD.Orden OR NOT (NEW.Codigo<=>OLD.Codigo)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad de nivel inmutable'; END IF;
        END
        """),
        ("TR_LocalidadIdentidadUpdate", """
        CREATE TRIGGER TR_LocalidadIdentidadUpdate BEFORE UPDATE ON LocalidadesGeograficas FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.PaisId<>OLD.PaisId OR NEW.DivisionId<>OLD.DivisionId
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad de localidad inmutable'; END IF;
        END
        """),
    ];
    private static readonly string[] Columnas = [
        "NivelesDivisionAdministrativa:Id,PaisId,Orden,Codigo,NombreSingular,NombrePlural,FuenteId,Activo,Revision",
        "DivisionesAdministrativas:Id,PaisId,NivelId,PadreId,PadreClave,CodigoOficial,CodigoNormalizado,Nombre,NombreNormalizado,FuenteId,Activa,Revision",
        "LocalidadesGeograficas:Id,PaisId,DivisionId,CodigoOficial,CodigoNormalizado,Nombre,NombreNormalizado,FuenteId,Activa,Revision"
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default,bool freshConDirecciones=false)
    {
        var cols=(await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY COLUMN_NAME SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('NivelesDivisionAdministrativa','DivisionesAdministrativas','LocalidadesGeograficas')
          GROUP BY TABLE_NAME
          """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var expected=Columnas.Select(x=>x[..x.IndexOf(':')]+":"+string.Join(",",x[(x.IndexOf(':')+1)..].Split(',').OrderBy(v=>v,StringComparer.Ordinal))).ToHashSet(StringComparer.Ordinal);
        // Use ordinal sorting of individual strings rather than relying on server collation.
        var normalized=cols.Select(x=>x[..x.IndexOf(':')]+":"+string.Join(",",x[(x.IndexOf(':')+1)..].Split(',').OrderBy(v=>v,StringComparer.Ordinal))).ToHashSet(StringComparer.Ordinal);
        if(!normalized.SetEquals(expected))throw new InvalidOperationException("GEO-02: columnas territoriales incompletas.");
        var keys=(await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('NivelesDivisionAdministrativa','DivisionesAdministrativas','LocalidadesGeograficas') AND NON_UNIQUE=0 AND SUB_PART IS NULL
          GROUP BY TABLE_NAME,INDEX_NAME
          """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        string[] uniques=["NivelesDivisionAdministrativa:Id","NivelesDivisionAdministrativa:PaisId,Id","NivelesDivisionAdministrativa:PaisId,Orden","NivelesDivisionAdministrativa:PaisId,Codigo",
            "DivisionesAdministrativas:Id","DivisionesAdministrativas:PaisId,Id","DivisionesAdministrativas:PaisId,NivelId,PadreClave,NombreNormalizado","DivisionesAdministrativas:PaisId,NivelId,PadreClave,CodigoNormalizado",
            "LocalidadesGeograficas:Id","LocalidadesGeograficas:PaisId,DivisionId,NombreNormalizado","LocalidadesGeograficas:PaisId,DivisionId,CodigoNormalizado"];
        if(freshConDirecciones||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(QaDireccionesPhysicalContract.MigrationId))
            uniques=[..uniques,"LocalidadesGeograficas:PaisId,DivisionId,Id"];
        if(!keys.SetEquals(uniques))throw new InvalidOperationException("GEO-02: claves únicas incorrectas.");
        var constraints=(await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(k.TABLE_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ','),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
          WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
          AND k.TABLE_NAME IN ('NivelesDivisionAdministrativa','DivisionesAdministrativas','LocalidadesGeograficas')
          GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME
          """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        string[] fks=["NivelesDivisionAdministrativa:PaisId->Paises:Id","NivelesDivisionAdministrativa:FuenteId->FuentesCatalogoGeografico:Id",
            "DivisionesAdministrativas:PaisId->Paises:Id","DivisionesAdministrativas:FuenteId->FuentesCatalogoGeografico:Id",
            "DivisionesAdministrativas:PaisId,NivelId->NivelesDivisionAdministrativa:PaisId,Id","DivisionesAdministrativas:PaisId,PadreId->DivisionesAdministrativas:PaisId,Id",
            "LocalidadesGeograficas:PaisId->Paises:Id","LocalidadesGeograficas:FuenteId->FuentesCatalogoGeografico:Id","LocalidadesGeograficas:PaisId,DivisionId->DivisionesAdministrativas:PaisId,Id"];
        if(!constraints.SetEquals(fks))throw new InvalidOperationException("GEO-02: referencias territoriales incorrectas.");
        var checks=await db.Database.SqlQueryRaw<long>("""
          SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
          WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
          AND CONSTRAINT_NAME IN ('CK_NivelDivision_Orden','CK_NivelDivision_Revision','CK_Division_PadreClave','CK_Division_Revision','CK_Division_CodigoPareado','CK_Localidad_Revision','CK_Localidad_CodigoPareado')
          """).SingleAsync(ct);
        if(checks!=7)throw new InvalidOperationException("GEO-02: restricciones incompletas.");
        var triggerNames=(await db.Database.SqlQueryRaw<string>("""
          SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
          AND EVENT_OBJECT_TABLE IN ('NivelesDivisionAdministrativa','DivisionesAdministrativas','LocalidadesGeograficas')
          """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        if(!triggerNames.SetEquals(Triggers.Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-02: disparadores incompletos.");
        var collation=await db.Database.SqlQueryRaw<long>("""
          SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
          AND TABLE_NAME IN ('DivisionesAdministrativas','LocalidadesGeograficas') AND COLUMN_NAME IN ('NombreNormalizado','CodigoNormalizado')
          AND COLLATION_NAME='utf8mb4_0900_as_cs'
          """).SingleAsync(ct);
        if(collation!=4)throw new InvalidOperationException("GEO-02: colación de identidad incorrecta.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var total=await db.Database.SqlQueryRaw<long>("""
          SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM Paises)+
            (SELECT COUNT(*) FROM NivelesDivisionAdministrativa)+(SELECT COUNT(*) FROM DivisionesAdministrativas)+(SELECT COUNT(*) FROM LocalidadesGeograficas)) AS Value
          """).SingleAsync(ct);
        if(total!=0 || (await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("No se adopta GEO-02 sobre datos existentes o una migración registrada.");
        // Oracle EF EnsureCreated puede omitir la colación relacional por columna.
        // Sólo en el esquema recién creado, vacío y sin marcador GEO-02, aplicar
        // exactamente la colación declarada por la migración SQL, sin relajar el verificador.
        await db.Database.ExecuteSqlRawAsync("""
          ALTER TABLE DivisionesAdministrativas
            MODIFY CodigoNormalizado varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NULL,
            MODIFY NombreNormalizado varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL
          """,ct);
        await db.Database.ExecuteSqlRawAsync("""
          ALTER TABLE LocalidadesGeograficas
            MODIFY CodigoNormalizado varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NULL,
            MODIFY NombreNormalizado varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL
          """,ct);
        foreach(var t in Triggers) await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct,freshConDirecciones:true);
        await db.Database.ExecuteSqlRawAsync("""
          INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion)
          SELECT {0},{1} WHERE NOT EXISTS (SELECT 1 FROM __EFMigrationsHistory WHERE MigrationId={0})
          """,new object[]{MigrationId,"10.0.12"},ct);
    }
}
