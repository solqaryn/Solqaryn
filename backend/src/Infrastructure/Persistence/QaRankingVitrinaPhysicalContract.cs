using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaRankingVitrinaPhysicalContract
{
    public const string MigrationId="20261228180000_QaRankingVitrina";

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CampanasVitrina' AND COLUMN_NAME IN ('RankingDias','RankingCanal','RankingCriterio')").ToListAsync(ct);
        if(!columnas.ToHashSet(StringComparer.Ordinal).SetEquals(["RankingDias:int:YES","RankingCanal:int:YES","RankingCriterio:int:YES"]))
            throw new InvalidOperationException("COM05: configuración de ranking incompatible.");
        var indice=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Ventas' AND INDEX_NAME='IX_Ventas_QaRankingConfirmacion' GROUP BY INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        if(indice.Count!=1||indice[0]!="EmpresaId,Estado,FechaConfirmacion,Id:1")
            throw new InvalidOperationException("COM05: índice de ranking no coincide.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM CampanasVitrina)+(SELECT COUNT(*) FROM Ventas)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("COM05: adopción solo en esquema nuevo y vacío.");
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
