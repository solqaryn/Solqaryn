using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaCentroCostoOwnershipV10
{
    public const string MigrationId = "20261201124500_QaCentroCostoOwnershipV10";
    public const string CompositeForeignKeyDdl = "ALTER TABLE `CentrosCosto` ADD CONSTRAINT `FK_CentrosCosto_SucursalOwner` FOREIGN KEY (`EmpresaId`, `SucursalId`) REFERENCES `Sucursales` (`EmpresaId`, `Id`) ON DELETE RESTRICT ON UPDATE RESTRICT";

    public static async Task InstallFreshPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM CentrosCosto").SingleAsync(ct) != 0)
            throw new InvalidOperationException("Fresh cost-center bootstrap requires an empty table.");
        var fk = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND CONSTRAINT_NAME='FK_CentrosCosto_SucursalOwner'").SingleAsync(ct);
        if (fk == 0) await db.Database.ExecuteSqlRawAsync(CompositeForeignKeyDdl, ct);
        await VerifyPhysicalAsync(db, ct);
        await db.Database.ExecuteSqlRawAsync("INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})", new object[] { MigrationId, "10.0.12" }, ct);
    }

    public static async Task VerifyPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        var columns = await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME IN ('EmpresaId','CodigoActivoUnico')").ToListAsync(ct);
        if (!columns.OrderBy(x => x, StringComparer.Ordinal).SequenceEqual(new[] { "CodigoActivoUnico:varchar(64):YES", "EmpresaId:int:YES" }))
            throw new InvalidOperationException("Cost-center owner columns mismatch.");
        var key = await db.Database.SqlQueryRaw<string>("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND INDEX_NAME='UX_CentrosCosto_Codigo_Activo'").ToListAsync(ct);
        if (!key.SequenceEqual(new[] { "1:CodigoActivoUnico:0" })) throw new InvalidOperationException("Cost-center unique key mismatch.");
        var fks = await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='CentrosCosto'").ToListAsync(ct);
        var expected = new[] { "FK_CentrosCosto_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT", "FK_CentrosCosto_SucursalOwner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT", "FK_CentrosCosto_SucursalOwner:2:SucursalId:Sucursales:Id:RESTRICT" };
        if (expected.Any(x => !fks.Contains(x))) throw new InvalidOperationException("Cost-center foreign keys mismatch.");
    }
}
