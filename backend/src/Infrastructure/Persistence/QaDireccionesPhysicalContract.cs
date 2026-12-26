using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;
public static class QaDireccionesPhysicalContract
{
    public const string MigrationId="20261226073000_QaDireccionesLogistica";
    public const string FormaDireccion="(PaisDireccionId IS NULL AND DivisionDireccionId IS NULL AND LocalidadDireccionId IS NULL AND ZonaDireccion IS NULL AND CodigoPostalDireccion IS NULL) OR (PaisDireccionId IS NOT NULL AND (LocalidadDireccionId IS NULL OR DivisionDireccionId IS NOT NULL))";
    public const string FormaCobertura="(PaisCoberturaId IS NULL AND DivisionCoberturaId IS NULL AND LocalidadCoberturaId IS NULL) OR (PaisCoberturaId IS NOT NULL AND EsPredeterminado=0 AND (LocalidadCoberturaId IS NULL OR DivisionCoberturaId IS NOT NULL))";
    public static readonly string[] Tablas=["Empresas","EmpresaConfiguraciones","Clientes","Proveedores","Sucursales","TiendaDireccionesCliente","CostosEnvio"];
    public static string Prefijo(string tabla)=>tabla=="CostosEnvio"?"Cobertura":"Direccion";
    public static string Clave(string tabla)=>tabla=="CostosEnvio"?"CostoEnvio_Cobertura":tabla+"_Dir";
    public static IEnumerable<(string Nombre,string Sql)> Triggers()
    {
        foreach(var tabla in Tablas)
        {
            var sufijo=Prefijo(tabla);var clave=Clave(tabla);
            foreach(var operacion in new[]{"INSERT","UPDATE"})
            {
                var nombre=$"TR_{clave}_{(operacion=="INSERT"?"BI":"BU")}";
                var cambiaron=operacion=="INSERT"?"1=1":$"NOT (NEW.Pais{sufijo}Id<=>OLD.Pais{sufijo}Id AND NEW.Division{sufijo}Id<=>OLD.Division{sufijo}Id AND NEW.Localidad{sufijo}Id<=>OLD.Localidad{sufijo}Id)";
                yield return (nombre,$"""
                    CREATE TRIGGER `{nombre}` BEFORE {operacion} ON `{tabla}` FOR EACH ROW
                    BEGIN
                      DECLARE siguiente int;
                      DECLARE padre int;
                      DECLARE nivel int;
                      DECLARE esperado int DEFAULT NULL;
                      DECLARE pasos int DEFAULT 0;
                      IF NEW.Pais{sufijo}Id IS NOT NULL AND ({cambiaron}) THEN
                        IF NOT EXISTS(SELECT 1 FROM Paises WHERE Id=NEW.Pais{sufijo}Id AND Activo=1)
                          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pais no vigente'; END IF;
                        SET siguiente=NEW.Division{sufijo}Id;
                        WHILE siguiente IS NOT NULL DO
                          SET pasos=pasos+1;
                          IF pasos>50 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Jerarquia territorial invalida'; END IF;
                          IF NOT EXISTS(SELECT 1 FROM DivisionesAdministrativas d JOIN NivelesDivisionAdministrativa n ON n.Id=d.NivelId
                            WHERE d.Id=siguiente AND d.PaisId=NEW.Pais{sufijo}Id AND n.PaisId=d.PaisId AND d.Activa=1 AND n.Activo=1)
                            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Division no vigente para el pais'; END IF;
                          SELECT d.PadreId,n.Orden INTO padre,nivel FROM DivisionesAdministrativas d JOIN NivelesDivisionAdministrativa n ON n.Id=d.NivelId WHERE d.Id=siguiente;
                          IF (esperado IS NOT NULL AND esperado<>nivel) OR (padre IS NULL AND nivel<>1) OR (padre IS NOT NULL AND nivel<=1)
                            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Jerarquia territorial incoherente'; END IF;
                          SET esperado=nivel-1; SET siguiente=padre;
                        END WHILE;
                        IF NEW.Localidad{sufijo}Id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM LocalidadesGeograficas
                            WHERE Id=NEW.Localidad{sufijo}Id AND PaisId=NEW.Pais{sufijo}Id AND DivisionId=NEW.Division{sufijo}Id AND Activa=1)
                          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Localidad no vigente para la division'; END IF;
                      END IF;
                    END
                    """);
            }
        }
    }
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var columnas=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME IN
            ('PaisDireccionId','DivisionDireccionId','LocalidadDireccionId','ZonaDireccion','CodigoPostalDireccion','PaisCoberturaId','DivisionCoberturaId','LocalidadCoberturaId')
            """).ToListAsync(ct);
        var esperadas=new List<string>();var claves=new List<string>();var fks=new List<string>();var checks=new List<string>();
        foreach(var tabla in Tablas)
        {
            var s=Prefijo(tabla);var c=Clave(tabla);
            foreach(var k in new[]{"Pais","Division","Localidad"})esperadas.Add($"{tabla}:{k}{s}Id:int:YES");
            if(s=="Direccion"){esperadas.Add($"{tabla}:ZonaDireccion:varchar(150):YES");esperadas.Add($"{tabla}:CodigoPostalDireccion:varchar(32):YES");}
            fks.Add($"FK_{c}Pais:{tabla}:Pais{s}Id->Paises:Id");
            fks.Add($"FK_{c}Division:{tabla}:Pais{s}Id,Division{s}Id->DivisionesAdministrativas:PaisId,Id");
            fks.Add($"FK_{c}Localidad:{tabla}:Pais{s}Id,Division{s}Id,Localidad{s}Id->LocalidadesGeograficas:PaisId,DivisionId,Id");
            checks.Add($"CK_{c}Forma");
            claves.Add($"{tabla}:IX_{c}Localidad:Pais{s}Id,Division{s}Id,Localidad{s}Id");
        }
        if(!columnas.ToHashSet(StringComparer.Ordinal).SetEquals(esperadas))throw new InvalidOperationException("GEO-07: columnas incorrectas.");
        var fk=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(k.CONSTRAINT_NAME,':',k.TABLE_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION)) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION') AND (k.CONSTRAINT_NAME LIKE 'FK_%_Dir%' OR k.CONSTRAINT_NAME LIKE 'FK_CostoEnvio_Cobertura%')
              AND k.REFERENCED_TABLE_NAME IN ('Paises','DivisionesAdministrativas','LocalidadesGeograficas')
            GROUP BY k.CONSTRAINT_NAME,k.TABLE_NAME,k.REFERENCED_TABLE_NAME
            """).ToListAsync(ct);
        if(!fk.ToHashSet(StringComparer.Ordinal).SetEquals(fks))throw new InvalidOperationException("GEO-07: referencias incorrectas.");
        var indices=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND (INDEX_NAME LIKE 'IX_%_DirLocalidad' OR INDEX_NAME='IX_CostoEnvio_CoberturaLocalidad')
            GROUP BY TABLE_NAME,INDEX_NAME
            """).ToListAsync(ct);
        if(!indices.ToHashSet(StringComparer.Ordinal).SetEquals(claves))throw new InvalidOperationException("GEO-07: índices incorrectos.");
        var ck=await db.Database.SqlQueryRaw<string>("""
            SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES' AND (CONSTRAINT_NAME LIKE 'CK_%_DirForma' OR CONSTRAINT_NAME='CK_CostoEnvio_CoberturaForma')
            """).ToListAsync(ct);
        if(!ck.ToHashSet(StringComparer.Ordinal).SetEquals(checks))throw new InvalidOperationException("GEO-07: restricciones incorrectas.");
        var tr=await db.Database.SqlQueryRaw<string>("""
            SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND (TRIGGER_NAME LIKE 'TR_%_Dir_B_' OR TRIGGER_NAME LIKE 'TR_CostoEnvio_Cobertura_B_')
            """).ToListAsync(ct);
        if(!tr.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers().Select(t=>t.Nombre)))throw new InvalidOperationException("GEO-07: disparadores incompletos.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta GEO-07 sobre datos ni historial previo.");
        foreach(var t in Triggers())await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
