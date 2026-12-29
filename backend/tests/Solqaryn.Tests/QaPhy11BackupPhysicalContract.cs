using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

// Explicit PHY11 revision baseline: verify the physical MySQL inventory rather than
// passing the manifest's own expected columns as if they were independently observed.
internal static class QaPhy11BackupPhysicalContract
{
    internal const int Tables = 207;
    internal const int Migrations = 160;
    internal const int ExportQueries = 148;
    internal const string Latest = "20261229155000_QaHistorialCategoria";

    public static async Task<IReadOnlyList<TenantBackupContract.Consulta>> VerificarAsync(AppDbContext db)
    {
        var observed=await db.Database.SqlQueryRaw<string>(
            "SELECT CONCAT(c.TABLE_NAME,':',c.COLUMN_NAME) AS Value FROM information_schema.columns c JOIN information_schema.tables t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME WHERE c.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE'").ToListAsync();
        var physical=observed.GroupBy(x=>x.Split(':')[0],StringComparer.Ordinal)
            .ToDictionary(g=>g.Key,g=>(IReadOnlyList<string>)g.Select(x=>x.Split(':')[1]).ToArray(),StringComparer.Ordinal);
        var migrations=(await db.Database.GetAppliedMigrationsAsync()).ToArray();
        Assert.Equal(Tables,physical.Count);
        Assert.Equal(Migrations,migrations.Length);
        Assert.Equal(Latest,migrations.Last());
        var contract=TenantBackupContract.Cargar();
        Assert.Equal(Tables,contract.Tablas);
        Assert.Equal(Latest,contract.MigracionBase);
        var consultas=contract.Preparar(physical,migrations.Last());
        Assert.Equal(ExportQueries,consultas.Count);
        return consultas;
    }
}
