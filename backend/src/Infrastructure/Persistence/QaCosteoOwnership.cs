using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Private costing policy ownership; legacy configurations remain unassigned.</summary>
public static class QaCosteoOwnership
{
    public const string MigrationId = "20261214140000_QaCosteoOwnership";
    public const string VigenteExpression = "CASE WHEN `VigenteHastaUtc` IS NULL THEN `EmpresaId` ELSE NULL END";
    public const string AmbitoCheck = "(`EmpresaId` IS NULL AND `EmpresaConfiguracionId` IS NOT NULL) OR (`EmpresaId` IS NOT NULL AND `EmpresaConfiguracionId` IS NULL)";
    public const string Ddl = """
        ALTER TABLE `PoliticasCosteoInventario`
            MODIFY COLUMN `EmpresaConfiguracionId` int NULL,
            ADD COLUMN `EmpresaId` int NULL,
            ADD COLUMN `EmpresaVigenteId` int GENERATED ALWAYS AS (CASE WHEN `VigenteHastaUtc` IS NULL THEN `EmpresaId` ELSE NULL END) STORED,
            ADD UNIQUE INDEX `UX_PoliticasCosteo_EmpresaId_Vigente` (`EmpresaVigenteId`),
            ADD UNIQUE INDEX `UX_QACT_PoliticasCosteoInventario_OwnerId` (`EmpresaId`,`Id`),
            ADD INDEX `IX_PoliticasCosteo_EmpresaId_Vigencia` (`EmpresaId`,`VigenteDesdeUtc`),
            ADD CONSTRAINT `FK_QACT_PoliticasCosteoInventario_Empresa` FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
            ADD CONSTRAINT `CK_PoliticasCosteo_Ambito` CHECK ((`EmpresaId` IS NULL AND `EmpresaConfiguracionId` IS NOT NULL) OR (`EmpresaId` IS NOT NULL AND `EmpresaConfiguracionId` IS NULL));
        """;

    public static async Task ValidateWritesAsync(AppDbContext db, CancellationToken ct)
    {
        if (!db.CommercialRequestRequiresTenant) return;
        foreach (var entry in db.ChangeTracker.Entries<PoliticaCosteoInventario>().Where(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var owner = db.AuthorizedEmpresaId;
            if (owner is not > 0 || entry.Entity.EmpresaId != owner || entry.Entity.EmpresaConfiguracionId is not null ||
                entry.State == EntityState.Deleted)
                throw new ForbiddenAccessException("La política requiere propiedad empresarial y no puede eliminarse.");
            if (entry.State == EntityState.Modified)
            {
                var stored = await entry.GetDatabaseValuesAsync(ct);
                if (stored is null || stored[nameof(PoliticaCosteoInventario.EmpresaId)] is not int previous || previous != owner ||
                    stored[nameof(PoliticaCosteoInventario.EmpresaConfiguracionId)] is not null ||
                    stored[nameof(PoliticaCosteoInventario.VigenteHastaUtc)] is not null ||
                    entry.Entity.VigenteHastaUtc is null)
                    throw new ForbiddenAccessException("Sólo puede cerrarse una política vigente propia.");
                foreach (var property in entry.Properties.Where(p => p.IsModified))
                    if (property.Metadata.Name is not (nameof(PoliticaCosteoInventario.VigenteHastaUtc) or
                        nameof(PoliticaCosteoInventario.FechaActualizacion) or nameof(PoliticaCosteoInventario.ActualizadoPorUsuarioId) or
                        nameof(PoliticaCosteoInventario.ActualizadoPorNombreUsuario)))
                        throw new ForbiddenAccessException("No se permite modificar la historia de una política.");
            }
        }
    }

    public static async Task InstallFreshPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Set<PoliticaCosteoInventario>().AnyAsync(ct))
            throw new InvalidOperationException("Costeo fresh bootstrap requires empty policies.");
        await VerifyPhysicalAsync(db, ct);
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }

    public static async Task VerifyPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        async Task<long> Count(string query) => await db.Database.SqlQueryRaw<long>(query).SingleAsync(ct);
        if (await Count("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND COLUMN_NAME IN ('EmpresaId','EmpresaConfiguracionId','EmpresaVigenteId') AND DATA_TYPE='int' AND IS_NULLABLE='YES'") != 3 ||
            await Count("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME='UX_PoliticasCosteo_EmpresaId_Vigente' AND COLUMN_NAME='EmpresaVigenteId' AND NON_UNIQUE=0") != 1 ||
            await Count("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='FK_QACT_PoliticasCosteoInventario_Empresa' AND COLUMN_NAME='EmpresaId' AND REFERENCED_TABLE_NAME='Empresas' AND REFERENCED_COLUMN_NAME='Id'") != 1 ||
            await Count("SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='CK_PoliticasCosteo_Ambito' AND ENFORCED='YES'") != 1)
            throw new InvalidOperationException("Costeo physical ownership mismatch.");
    }
}
