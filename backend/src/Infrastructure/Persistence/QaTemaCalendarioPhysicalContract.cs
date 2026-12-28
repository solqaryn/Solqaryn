using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaTemaCalendarioPhysicalContract
{
    public const string MigrationId="20261228090000_QaTemaCalendario";
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TemaCalendarios'").ToListAsync(ct);
        string[] esperadas=["Id:int:NO","EmpresaId:int:YES","Version:bigint:NO","ProgramacionesJson:longtext:NO","HistorialJson:longtext:NO","ActualizadaUtc:datetime(6):NO"];
        if(!columnas.ToHashSet(StringComparer.Ordinal).SetEquals(esperadas))
            throw new InvalidOperationException("VIS06: columnas del calendario no coinciden.");
        var indices=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TemaCalendarios' GROUP BY INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        if(!indices.ToHashSet(StringComparer.Ordinal).SetEquals(["PRIMARY:Id:0","IX_TemaCalendarios_EmpresaId:EmpresaId:1"]))
            throw new InvalidOperationException("VIS06: índices del calendario no coinciden.");
        var fk=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.CONSTRAINT_NAME,':',k.COLUMN_NAME,'->',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='TemaCalendarios'").ToListAsync(ct);
        if(fk.Count!=1||fk[0] is not ("FK_TemaCalendarios_Empresa:EmpresaId->Empresas:Id:RESTRICT" or "FK_TemaCalendarios_Empresa:EmpresaId->Empresas:Id:NO ACTION"))
            throw new InvalidOperationException("VIS06: titularidad del calendario no coincide.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TemaCalendarios' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(["CK_TemaCalendarios_Dueno","CK_TemaCalendarios_Version"]))
            throw new InvalidOperationException("VIS06: restricciones del calendario incompletas.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM TemaCalendarios)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("VIS06: adopción solo en esquema nuevo y vacío.");
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
