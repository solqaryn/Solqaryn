using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

internal static class QaNotaCreditoClientePhysicalContract
{
    internal const string MigrationId = "20261219213000_QaNotaCreditoClienteCxC";

    internal static async Task AdoptFreshAsync(AppDbContext db, CancellationToken ct)
    {
        var disposable = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(
                (SELECT COUNT(*) FROM EmisionesNotasCreditoCliente) +
                (SELECT COUNT(*) FROM AplicacionesNotasCreditoCliente) +
                (SELECT COUNT(*) FROM Facturas) AS SIGNED) AS Value
            """).SingleAsync(ct);
        if (disposable != 0)
            throw new InvalidOperationException("Solo se puede adoptar el libro de crédito en un esquema inicial vacío.");
        var fks = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE()
              AND CONSTRAINT_NAME IN ('FK_EmNotaCli_Factura','FK_EmNotaCli_Venta','FK_ApNotaCli_Factura')
            """).SingleAsync(ct);
        if (fks == 0)
        {
            await db.Database.ExecuteSqlRawAsync("""
                ALTER TABLE EmisionesNotasCreditoCliente
                ADD KEY IX_EmNotaCli_Venta (EmpresaId,VentaOrigenId),
                ADD CONSTRAINT FK_EmNotaCli_Factura FOREIGN KEY (EmpresaId,FacturaOrigenId)
                    REFERENCES Facturas(EmpresaId,Id) ON DELETE RESTRICT,
                ADD CONSTRAINT FK_EmNotaCli_Venta FOREIGN KEY (EmpresaId,VentaOrigenId)
                    REFERENCES Ventas(EmpresaId,Id) ON DELETE RESTRICT;
                """,ct);
            await db.Database.ExecuteSqlRawAsync("""
                ALTER TABLE AplicacionesNotasCreditoCliente
                ADD CONSTRAINT FK_ApNotaCli_Factura FOREIGN KEY (EmpresaId,FacturaId)
                    REFERENCES Facturas(EmpresaId,Id) ON DELETE RESTRICT;
                """,ct);
        }
        else if (fks != 3)
        {
            throw new InvalidOperationException("El esquema inicial de créditos tiene relaciones incompletas.");
        }
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }
}
