using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

// PHY11: comprobar las tablas físicas de MySQL y las columnas observadas
// de forma independiente, sin reutilizar las columnas esperadas del manifiesto.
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
