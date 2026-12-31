using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Xunit;
namespace Solqaryn.Tests;

// Sólo una base desechable AUTH con el contrato actual acreditado; no cambia el modelo.
internal static class QaAuth10EsquemaActual
{
    internal static async Task VerificarAsync(AppDbContext db,CancellationToken ct)
    {
        string schema=db.Database.GetDbConnection().Database;
        Assert.Matches(@"^test_qa_auth0[134]_[a-f0-9]{32}$",schema);
        var ids=(await db.Database.GetAppliedMigrationsAsync(ct)).ToArray();
        Assert.Equal(163,ids.Length);
        Assert.Equal("20261230053000_QaLiquidacionMonetaria",ids.Last());
        foreach(var id in new[]{QaContactosRecuperacionPhysicalContract.MigrationId,QaPoliticasIntentosPhysicalContract.MigrationId,QaMotorRecuperacionPhysicalContract.MigrationId})
            Assert.Single(ids.Where(x=>x==id));
        Assert.Empty(await db.Database.GetPendingMigrationsAsync(ct));
        Assert.False(db.Database.HasPendingModelChanges());
        Assert.Equal(208L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
    }
}
