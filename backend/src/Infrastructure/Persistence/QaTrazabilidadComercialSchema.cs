using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaTrazabilidadComercialSchema
{
    public const string MigrationId = "20261218151000_QaTrazabilidadComercial";

    public static async Task VerifyPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        async Task<long> Count(string sql) => await db.Database.SqlQueryRaw<long>(sql).SingleAsync(ct);
        var tablas = await Count("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA=DATABASE() AND ENGINE='InnoDB' AND TABLE_NAME IN
                ('PartidasTrazabilidadComercial','TransicionesTrazabilidadComercial')
            """);
        var referencias = await Count("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND DELETE_RULE='RESTRICT' AND TABLE_NAME IN
                ('PartidasTrazabilidadComercial','TransicionesTrazabilidadComercial')
            """);
        var checks = await Count("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()
            AND ENFORCED='YES' AND ((TABLE_NAME='PartidasTrazabilidadComercial' AND CONSTRAINT_NAME='CK_PartidaTraza_Identidad')
              OR (TABLE_NAME='TransicionesTrazabilidadComercial' AND CONSTRAINT_NAME='CK_TransicionTraza_Origen'))
            """);
        var empresaCompuesta = await Count("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TransicionesTrazabilidadComercial'
                AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='PartidasTrazabilidadComercial'
                AND ((COLUMN_NAME='EmpresaId' AND REFERENCED_COLUMN_NAME='EmpresaId' AND ORDINAL_POSITION=1)
                     OR (COLUMN_NAME='PartidaTrazabilidadComercialId' AND REFERENCED_COLUMN_NAME='Id' AND ORDINAL_POSITION=2))
            """);
        var indiceOrigen = await Count("""
            SELECT COUNT(*) AS Value FROM (
              SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columnas
              FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
                AND TABLE_NAME='TransicionesTrazabilidadComercial'
                AND INDEX_NAME='UX_TransicionTraza_Origen' AND NON_UNIQUE=0
              GROUP BY INDEX_NAME
            ) i WHERE columnas='EmpresaId,PartidaTrazabilidadComercialId,Etapa,DetalleOrigenId'
            """);
        if (tablas != 2 || referencias != 9 || checks != 2 || empresaCompuesta != 2 || indiceOrigen != 1)
            throw new InvalidOperationException("El contrato físico de trazabilidad comercial no coincide con el esquema autorizado.");
    }

    // Solo bootstrap fresh: EnsureCreated ya creó las dos tablas; no duplicar DDL ni marcar una base con datos.
    public static async Task AdoptFreshPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        await VerifyPhysicalAsync(db, ct);
        var filas = await db.Database.SqlQueryRaw<long>("""
            SELECT (SELECT COUNT(*) FROM PartidasTrazabilidadComercial)
                 + (SELECT COUNT(*) FROM TransicionesTrazabilidadComercial) AS Value
            """).SingleAsync(ct);
        if (filas != 0)
            throw new InvalidOperationException("La adopción fresh de trazabilidad exige ambas tablas vacías.");
        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }
}
