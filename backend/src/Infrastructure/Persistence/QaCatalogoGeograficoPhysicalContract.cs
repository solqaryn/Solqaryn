using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Adopta exclusivamente un esquema desechable recién materializado por EnsureCreated.
/// En una base existente GEO-11 aplica la migración después del respaldo y ensayo autorizados.</summary>
public static class QaCatalogoGeograficoPhysicalContract
{
    public const string MigrationId = "20261226030000_QaCatalogoGeografico";
    private static readonly IReadOnlyDictionary<string, string[]> Columnas = new Dictionary<string, string[]>
    {
        ["FuentesCatalogoGeografico"] = ["Id","Proveedor","Version","Documento","Licencia","Sha256","FechaRegistroUtc"],
        ["RegionesGeograficas"] = ["Id","Codigo","Nombre","FuenteId","Activa","Revision"],
        ["PrefijosInternacionales"] = ["Id","Codigo","FuenteId","Activo","Revision"],
        ["Idiomas"] = ["Id","Codigo","Nombre","FuenteId","Activo","Revision"],
        ["Monedas"] = ["Id","Codigo","Nombre","FuenteId","Activa","Revision"],
        ["ZonasHorarias"] = ["Id","Codigo","FuenteId","Activa","Revision"],
        ["Paises"] = ["Id","IsoAlfa2","IsoAlfa3","Nombre","RegionId","FuenteId","Activo","Revision"],
        ["PaisPrefijos"] = ["PaisId","PrefijoId","FuenteId"],
        ["PaisIdiomas"] = ["PaisId","IdiomaId","FuenteId"],
        ["PaisMonedas"] = ["PaisId","MonedaId","FuenteId"],
        ["PaisZonasHorarias"] = ["PaisId","ZonaHorariaId","FuenteId"]
    };

    public static async Task VerificarAsync(AppDbContext db, CancellationToken ct = default)
    {
        // SQL constants only, never request parameters or tenant-supplied identifiers.
        var columnas = (await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,'.',COLUMN_NAME,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
            'FuentesCatalogoGeografico','RegionesGeograficas','PrefijosInternacionales','Idiomas','Monedas','ZonasHorarias','Paises','PaisPrefijos','PaisIdiomas','PaisMonedas','PaisZonasHorarias')
            """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var esperadas = Columnas.SelectMany(t => t.Value.Select(c => t.Key+"."+c+":NO")).ToHashSet(StringComparer.Ordinal);
        if (!columnas.SetEquals(esperadas)) throw new InvalidOperationException("GEO-01: columnas físicas incompatibles.");
        var tipos = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
            'RegionesGeograficas','PrefijosInternacionales','Idiomas','Monedas','ZonasHorarias','Paises','FuentesCatalogoGeografico')
            AND ((COLUMN_NAME='Id' AND DATA_TYPE='int' AND EXTRA LIKE '%auto_increment%')
              OR (COLUMN_NAME='Revision' AND DATA_TYPE='bigint'))
            """).SingleAsync(ct);
        if (tipos != 13) throw new InvalidOperationException("GEO-01: identidad o revisión incompatible.");
        var indices = (await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
            'FuentesCatalogoGeografico','RegionesGeograficas','PrefijosInternacionales','Idiomas','Monedas','ZonasHorarias','Paises','PaisPrefijos','PaisIdiomas','PaisMonedas','PaisZonasHorarias')
            AND NON_UNIQUE=0 AND SUB_PART IS NULL GROUP BY TABLE_NAME,INDEX_NAME
            """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        string[] llaves = [
            "FuentesCatalogoGeografico:Id","FuentesCatalogoGeografico:Proveedor,Version,Documento",
            "RegionesGeograficas:Id","RegionesGeograficas:Codigo","PrefijosInternacionales:Id","PrefijosInternacionales:Codigo",
            "Idiomas:Id","Idiomas:Codigo","Monedas:Id","Monedas:Codigo","ZonasHorarias:Id","ZonasHorarias:Codigo",
            "Paises:Id","Paises:IsoAlfa2","Paises:IsoAlfa3","PaisPrefijos:PaisId,PrefijoId",
            "PaisIdiomas:PaisId,IdiomaId","PaisMonedas:PaisId,MonedaId","PaisZonasHorarias:PaisId,ZonaHorariaId"];
        // GEO-05 agrega exactamente una clave alternativa a Monedas para la FK
        // compuesta de código. La adopción fresca comprueba GEO-01 antes de
        // registrar GEO-05; el estado físico (no un marcador prematuro) distingue
        // ambos contratos. No admitir claves adicionales arbitrarias.
        var geo05 = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MonedaEspecificaciones'
            """).SingleAsync(ct);
        var llavesEsperadas=llaves.ToHashSet(StringComparer.Ordinal);
        if(geo05==1)
        {
            var clave=await db.Database.SqlQueryRaw<string>("""
                SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS Value
                FROM INFORMATION_SCHEMA.STATISTICS
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Monedas' AND INDEX_NAME='AK_Moneda_IdCodigo'
                  AND NON_UNIQUE=0 AND SUB_PART IS NULL GROUP BY INDEX_NAME
                """).ToListAsync(ct);
            if(clave.Count!=1||clave[0]!="Id,Codigo")throw new InvalidOperationException("GEO-05: clave alternativa de moneda incompleta.");
            llavesEsperadas.Add("Monedas:Id,Codigo");
        }
        if (!indices.SetEquals(llavesEsperadas)) throw new InvalidOperationException("GEO-01: claves únicas incompletas.");
        var fks = (await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(k.TABLE_NAME,'.',k.COLUMN_NAME,'->',k.REFERENCED_TABLE_NAME,'.',k.REFERENCED_COLUMN_NAME) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
            AND k.TABLE_NAME IN ('FuentesCatalogoGeografico','RegionesGeograficas','PrefijosInternacionales','Idiomas','Monedas','ZonasHorarias','Paises','PaisPrefijos','PaisIdiomas','PaisMonedas','PaisZonasHorarias')
            """).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var referencias = Columnas.Where(x => x.Value.Contains("FuenteId")).Select(x => x.Key+".FuenteId->FuentesCatalogoGeografico.Id").ToHashSet(StringComparer.Ordinal);
        referencias.UnionWith(["Paises.RegionId->RegionesGeograficas.Id","PaisPrefijos.PaisId->Paises.Id","PaisPrefijos.PrefijoId->PrefijosInternacionales.Id",
            "PaisIdiomas.PaisId->Paises.Id","PaisIdiomas.IdiomaId->Idiomas.Id","PaisMonedas.PaisId->Paises.Id","PaisMonedas.MonedaId->Monedas.Id",
            "PaisZonasHorarias.PaisId->Paises.Id","PaisZonasHorarias.ZonaHorariaId->ZonasHorarias.Id"]);
        if (!fks.SetEquals(referencias)) throw new InvalidOperationException("GEO-01: dependencias restrictivas incompletas.");
        var checks = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()
            AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES' AND CONSTRAINT_NAME IN
            ('CK_Paises_Iso2','CK_Paises_Iso3','CK_Paises_Revision','CK_RegionesGeograficas_Revision','CK_PrefijosInternacionales_Revision','CK_Idiomas_Revision','CK_Monedas_Revision','CK_ZonasHorarias_Revision')
            """).SingleAsync(ct);
        if (checks != 8) throw new InvalidOperationException("GEO-01: restricciones de dominio ausentes.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db, CancellationToken ct)
    {
        await VerificarAsync(db, ct);
        var total = await db.Database.SqlQueryRaw<long>("""
            SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM FuentesCatalogoGeografico)+
              (SELECT COUNT(*) FROM RegionesGeograficas)+(SELECT COUNT(*) FROM PrefijosInternacionales)+(SELECT COUNT(*) FROM Idiomas)+
              (SELECT COUNT(*) FROM Monedas)+(SELECT COUNT(*) FROM ZonasHorarias)+(SELECT COUNT(*) FROM Paises)+
              (SELECT COUNT(*) FROM PaisPrefijos)+(SELECT COUNT(*) FROM PaisIdiomas)+(SELECT COUNT(*) FROM PaisMonedas)+(SELECT COUNT(*) FROM PaisZonasHorarias)) AS Value
            """).SingleAsync(ct);
        if (total != 0) throw new InvalidOperationException("No se adopta GEO-01 sobre datos existentes.");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion)
            SELECT {0},{1} WHERE NOT EXISTS (SELECT 1 FROM __EFMigrationsHistory WHERE MigrationId={0})
            """, new object[]{MigrationId,"10.0.12"}, ct);
    }
}
