using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task AUD06_liquidacion_esquema_fresh_y_ensayo_ddl_descartable()
    {
        // Exclusivamente database desechable creada para esta prueba. No usa QA activa.
        var opts=Opciones("test_qa_aud06_ddl_"+Guid.NewGuid().ToString("N"));
        var ct=CancellationToken.None;
        await using var db=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await QaAud06CuentaMonedaPhysicalContract.VerificarAsync(db,ct);
            await QaAud06LiquidacionPhysicalContract.VerificarAsync(db,ct);
            Assert.False(db.Database.HasPendingModelChanges());
            Assert.Equal(208,TenantBackupContract.Cargar().Tablas);
            Assert.Equal(QaAud06LiquidacionPhysicalContract.MigrationId,TenantBackupContract.Cargar().MigracionBase);
            long TablasEsperadas=208;
            var cantidad=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct);
            Assert.Equal(TablasEsperadas,cantidad);
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosFinancieros").SingleAsync(ct));
            // Reproduce sólo el esquema anterior vacío en el contenedor desechable.
            // No ejecuta una reversión destructiva institucional ni toca otras DBs.
            Assert.Equal(new string[]{"TR_Liquidacion_Valida_BI","TR_Liquidacion_Inmutable_BU","TR_Liquidacion_Inmutable_BD","TR_MovFin_Liquidacion_BI","TR_MovFin_Liquidacion_BU","TR_MovFin_Liquidacion_BD","TR_Match_Liquidacion_BI","TR_Match_Liquidacion_BU"},QaAud06LiquidacionPhysicalContract.Triggers.Select(t=>t.Nombre));
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_Liquidacion_Valida_BI",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_Liquidacion_Inmutable_BU",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_Liquidacion_Inmutable_BD",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_MovFin_Liquidacion_BI",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_MovFin_Liquidacion_BU",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_MovFin_Liquidacion_BD",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_Match_Liquidacion_BI",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_Match_Liquidacion_BU",ct);
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE MovimientosFinancieros DROP FOREIGN KEY FK_MovFin_Liquidacion, DROP CHECK CK_MovFin_Liquidacion_Importe, DROP INDEX UX_MovFin_Liquidacion_Tipo, DROP COLUMN LiquidacionMonetariaId, DROP COLUMN MontoCuenta",ct);
            await db.Database.ExecuteSqlRawAsync("DROP TABLE LiquidacionesMonetarias",ct);
            await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaAud06LiquidacionPhysicalContract.MigrationId}",ct);
            Assert.Equal(207L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            Assert.Equal(new[]{QaAud06LiquidacionPhysicalContract.MigrationId},await db.Database.GetPendingMigrationsAsync(ct));
            await db.Database.MigrateAsync(ct);
            await QaAud06LiquidacionPhysicalContract.VerificarAsync(db,ct);
            await QaAud06CuentaMonedaPhysicalContract.VerificarAsync(db,ct);
            Assert.False(db.Database.HasPendingModelChanges());
            Assert.Empty(await db.Database.GetPendingMigrationsAsync(ct));
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosFinancieros WHERE LiquidacionMonetariaId IS NOT NULL OR MontoCuenta IS NOT NULL").SingleAsync(ct));
        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
}
