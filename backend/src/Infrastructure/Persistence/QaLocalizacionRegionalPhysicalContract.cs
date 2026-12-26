using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;
public static class QaLocalizacionRegionalPhysicalContract
{
    public const string MigrationId="20261226080500_QaLocalizacionRegional";
    public const string Forma="(PaisLocalizacionId IS NULL AND IdiomaLocalizacionId IS NULL AND ZonaHorariaLocalizacionId IS NULL) OR (PaisLocalizacionId IS NOT NULL AND IdiomaLocalizacionId IS NOT NULL AND ZonaHorariaLocalizacionId IS NOT NULL)";
    public static readonly string[] Tablas=["EmpresaConfiguraciones","ConfigEmpresas","Usuarios","UsuarioEmpresas"];
    public static IEnumerable<(string Nombre,string Sql)> Triggers()
    {
        foreach(var t in Tablas)
        foreach(var op in new[]{"INSERT","UPDATE"})
        {
            var name=$"TR_{t}_Loc_{(op=="INSERT"?"BI":"BU")}";
            var cambio=op=="INSERT"?"1=1":"NOT (NEW.PaisLocalizacionId<=>OLD.PaisLocalizacionId AND NEW.IdiomaLocalizacionId<=>OLD.IdiomaLocalizacionId AND NEW.ZonaHorariaLocalizacionId<=>OLD.ZonaHorariaLocalizacionId)";
            var zonaCoherente=t is "EmpresaConfiguraciones" or "ConfigEmpresas"?"""
                IF NEW.PaisLocalizacionId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ZonasHorarias z WHERE z.Id=NEW.ZonaHorariaLocalizacionId AND z.Codigo=NEW.ZonaHoraria)
                THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Zona institucional debe corresponder al catalogo'; END IF;
                """:"";
            yield return (name,$"""
                CREATE TRIGGER `{name}` BEFORE {op} ON `{t}` FOR EACH ROW
                BEGIN
                  IF NEW.PaisLocalizacionId IS NOT NULL AND ({cambio}) THEN
                    IF NOT EXISTS(SELECT 1 FROM Paises p JOIN PaisIdiomas pi ON pi.PaisId=p.Id
                        JOIN Idiomas i ON i.Id=pi.IdiomaId JOIN PaisZonasHorarias pz ON pz.PaisId=p.Id
                        JOIN ZonasHorarias z ON z.Id=pz.ZonaHorariaId WHERE p.Id=NEW.PaisLocalizacionId
                        AND i.Id=NEW.IdiomaLocalizacionId AND z.Id=NEW.ZonaHorariaLocalizacionId
                        AND p.Activo=1 AND i.Activo=1 AND z.Activa=1)
                    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Localizacion regional no vigente'; END IF;
                  END IF;
                  {zonaCoherente}
                END
                """);
        }
    }
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var cols=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME IN
            ('PaisLocalizacionId','IdiomaLocalizacionId','ZonaHorariaLocalizacionId')
            """).ToListAsync(ct);
        var expected=Tablas.SelectMany(t=>new[]{"PaisLocalizacionId","IdiomaLocalizacionId","ZonaHorariaLocalizacionId"}.Select(c=>$"{t}:{c}:int:YES"));
        if(!cols.ToHashSet(StringComparer.Ordinal).SetEquals(expected))throw new InvalidOperationException("GEO-08: columnas incorrectas.");
        var fks=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION)) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION') AND (k.CONSTRAINT_NAME LIKE 'FK_%_LocIdioma' OR k.CONSTRAINT_NAME LIKE 'FK_%_LocZona')
            GROUP BY k.CONSTRAINT_NAME,k.TABLE_NAME,k.REFERENCED_TABLE_NAME
            """).ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(Tablas.SelectMany(t=>new[]{
            $"FK_{t}_LocIdioma:PaisLocalizacionId,IdiomaLocalizacionId->PaisIdiomas:PaisId,IdiomaId",
            $"FK_{t}_LocZona:PaisLocalizacionId,ZonaHorariaLocalizacionId->PaisZonasHorarias:PaisId,ZonaHorariaId"})))throw new InvalidOperationException("GEO-08: referencias incorrectas.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES' AND CONSTRAINT_NAME LIKE 'CK_%_LocForma'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(Tablas.Select(t=>$"CK_{t}_LocForma")))throw new InvalidOperationException("GEO-08: restricciones incorrectas.");
        var ix=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND (INDEX_NAME LIKE 'IX_%_LocIdioma' OR INDEX_NAME LIKE 'IX_%_LocZona') GROUP BY TABLE_NAME,INDEX_NAME
            """).ToListAsync(ct);
        if(!ix.ToHashSet(StringComparer.Ordinal).SetEquals(Tablas.SelectMany(t=>new[]{$"IX_{t}_LocIdioma:PaisLocalizacionId,IdiomaLocalizacionId",$"IX_{t}_LocZona:PaisLocalizacionId,ZonaHorariaLocalizacionId"})))throw new InvalidOperationException("GEO-08: índices incorrectos.");
        var tr=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'TR_%_Loc_B_'").ToListAsync(ct);
        if(!tr.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers().Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-08: disparadores incompletos.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta GEO-08 sobre datos o historial existente.");
        foreach(var t in Triggers())await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
