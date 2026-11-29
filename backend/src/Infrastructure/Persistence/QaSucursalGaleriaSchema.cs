using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaSucursalGaleriaSchema
{
    public const string MigrationId = "20261129152000_QaSucursalGaleriaV8";
    public const string EstadoCheck = "CHAR_LENGTH(`Version`) = 32 AND JSON_VALID(`ImagenesJson`) AND JSON_TYPE(`ImagenesJson`) = 'ARRAY' AND JSON_LENGTH(`ImagenesJson`) <= 5 AND JSON_VALID(`PendientesRetiroJson`) AND JSON_TYPE(`PendientesRetiroJson`) = 'ARRAY' AND JSON_LENGTH(`PendientesRetiroJson`) <= 50";
    public const string CompositeForeignKeyDdl = "ALTER TABLE `SucursalesGalerias` ADD CONSTRAINT `FK_SucursalesGalerias_Owner` FOREIGN KEY (`EmpresaId`, `SucursalId`) REFERENCES `Sucursales` (`EmpresaId`, `Id`) ON DELETE RESTRICT ON UPDATE RESTRICT";

    // Sólo para el bootstrap de una base nueva creada con EnsureCreated.
    // El migrador de una base existente usa V8, nunca este helper.
    public static async Task InstallFreshPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM SucursalesGalerias").SingleAsync(ct) != 0)
            throw new InvalidOperationException("Fresh branch gallery bootstrap requires an empty table.");
        var fk = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias'
                AND CONSTRAINT_NAME='FK_SucursalesGalerias_Owner'
            """).SingleAsync(ct);
        if (fk == 0)
            await db.Database.ExecuteSqlRawAsync(CompositeForeignKeyDdl, ct);
        await VerifyPhysicalAsync(db, ct);
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }

    public static async Task VerifyPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        var columns = await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
                AND TABLE_NAME='SucursalesGalerias'
            """).ToListAsync(ct);
        if (!columns.OrderBy(x => x, StringComparer.Ordinal).SequenceEqual(new[]
            { "EmpresaId:int:NO", "ImagenesJson:longtext:NO", "PendientesRetiroJson:longtext:NO", "SucursalId:int:NO", "Version:varchar(32):NO" }))
            throw new InvalidOperationException("Branch gallery columns mismatch.");
        var primary = await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
              AND TABLE_NAME='SucursalesGalerias' AND INDEX_NAME='PRIMARY'
            """).ToListAsync(ct);
        var owner = await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
              AND TABLE_NAME='Sucursales' AND INDEX_NAME='UX_Sucursales_EmpresaId_Id'
            """).ToListAsync(ct);
        if (!primary.OrderBy(x => x).SequenceEqual(new[] { "1:EmpresaId:0", "2:SucursalId:0" }) ||
            !owner.OrderBy(x => x).SequenceEqual(new[] { "1:EmpresaId:0", "2:Id:0" }))
            throw new InvalidOperationException("Branch gallery keys mismatch.");
        var fks = await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',
                k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
                ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='SucursalesGalerias'
            """).ToListAsync(ct);
        var expected = new[]
        {
            "FK_SucursalesGalerias_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT",
            "FK_SucursalesGalerias_Owner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT",
            "FK_SucursalesGalerias_Owner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT",
            "FK_SucursalesGalerias_Sucursales_SucursalId:1:SucursalId:Sucursales:Id:RESTRICT:RESTRICT"
        };
        // Oracle/EnsureCreated puede materializar NO ACTION para la acción
        // predeterminada de actualización. En MySQL equivale a RESTRICT.
        if (!fks.Select(x => x.EndsWith(":NO ACTION", StringComparison.Ordinal)
                    ? x[..^9] + "RESTRICT" : x).OrderBy(x => x, StringComparer.Ordinal)
                .SequenceEqual(expected.OrderBy(x => x, StringComparer.Ordinal)))
            throw new InvalidOperationException("Branch gallery foreign keys mismatch.");
        var check = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias'
                AND CONSTRAINT_NAME='CK_SucursalesGalerias_Estado' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
            """).SingleAsync(ct);
        var engine = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()
                AND TABLE_NAME='SucursalesGalerias' AND ENGINE='InnoDB'
            """).SingleAsync(ct);
        if (check != 1 || engine != 1)
            throw new InvalidOperationException("Branch gallery physical contract mismatch.");
    }
}
