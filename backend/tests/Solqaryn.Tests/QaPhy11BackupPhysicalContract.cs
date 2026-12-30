using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

// PHY11: comprobar las tablas físicas de MySQL y las columnas observadas
// de forma independiente, sin reutilizar las columnas esperadas del manifiesto.
internal static class QaPhy11BackupPhysicalContract
{
    internal const int Tables = 207;
    // Phase7 inicializa un esquema vacío con EnsureCreated, adopción física y
    // Migrate. El historial histórico de 160 filas se verifica por separado
    // en la restauración QA, no se fabrica en la base descartable.
    internal const int FreshAppliedMigrations = 54;
    internal const int ExportQueries = 148;
    internal const string Latest = "20261230025000_QaCompraDocumentoReservaR2";

    public static async Task<IReadOnlyList<TenantBackupContract.Consulta>> VerificarAsync(AppDbContext db)
    {
        var observed=await db.Database.SqlQueryRaw<string>(
            "SELECT CONCAT(c.TABLE_NAME,':',c.COLUMN_NAME) AS Value FROM information_schema.columns c JOIN information_schema.tables t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME WHERE c.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE'").ToListAsync();
        var physical=observed.GroupBy(x=>x.Split(':')[0],StringComparer.Ordinal)
            .ToDictionary(g=>g.Key,g=>(IReadOnlyList<string>)g.Select(x=>x.Split(':')[1]).ToArray(),StringComparer.Ordinal);
        var migrations=(await db.Database.GetAppliedMigrationsAsync()).ToArray();
        Assert.Equal(Tables,physical.Count);
        Assert.Equal(FreshAppliedMigrations,migrations.Length);
        var compiled=db.Database.GetMigrations().ToArray();
        Assert.NotEmpty(compiled);
        Assert.All(compiled, migration=>Assert.Contains(migration,migrations));
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        Assert.Equal(Latest,migrations.Last());
        var contract=TenantBackupContract.Cargar();
        Assert.Equal(Tables,contract.Tablas);
        Assert.Equal(Latest,contract.MigracionBase);
        var consultas=contract.Preparar(physical,migrations.Last());
        Assert.Equal(ExportQueries,consultas.Count);
        return consultas;
    }
}
