using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaDevolucionClientePhysicalContract
{
    public const string MigrationId = "20261219153000_QaDevolucionClienteReingreso";
    public const string OrigenCliente = """
        (`DevolucionClienteId` IS NULL AND `Causa` NOT IN (15,16) AND CAST(`ReferenciaTipo` AS BINARY) <> CAST('DevolucionCliente' AS BINARY)) OR (`DevolucionClienteId` IS NOT NULL AND `DevolucionClienteId` = `ReferenciaId` AND CAST(`ReferenciaTipo` AS BINARY) = CAST('DevolucionCliente' AS BINARY) AND `EmpresaId` IS NOT NULL AND `AlmacenId` IS NOT NULL AND `ProductoVarianteId` IS NOT NULL AND CHAR_LENGTH(`CorrelationId`) > 0 AND `CompraId` IS NULL AND `VentaId` IS NULL AND `ConsumoInsumoId` IS NULL AND `AjusteInventarioId` IS NULL AND `TransferenciaInventarioId` IS NULL AND `RecepcionCompraId` IS NULL AND `DevolucionProveedorId` IS NULL AND `Cantidad` > 0 AND ((`Causa` = 15 AND `Tipo` = 'Entrada' AND `StockNuevo` - `StockAnterior` = `Cantidad`) OR (`Causa` = 16 AND `Tipo` = 'Salida' AND `StockAnterior` - `StockNuevo` = `Cantidad`)))
        """;
    public const string ExclusividadOrigen =
        "(DevolucionClienteId IS NULL AND (" + QaDevolucionProveedorPhysicalContract.ExclusividadOrigen + ")) OR " +
        "(DevolucionClienteId IS NOT NULL AND (" + OrigenCliente + "))";

    public static async Task<bool> TieneColumnaAsync(AppDbContext db, CancellationToken ct) =>
        await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario'
              AND COLUMN_NAME='DevolucionClienteId'
            """).SingleAsync(ct) == 1;

    // Se ejecuta sólo en el contrato de bootstrap fresco. Nunca marca una
    // base con historial de inventario/devoluciones para saltar su migración.
    public static async Task AdoptFreshAsync(AppDbContext db, CancellationToken ct)
    {
        if (!await TieneColumnaAsync(db, ct)) return;
        Task<long> Contar(string sql) => db.Database.SqlQueryRaw<long>(sql).SingleAsync(ct);
        var ledger = await Contar("""
            SELECT COUNT(*) AS Value FROM information_schema.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='ReingresosFisicosDevolucionCliente'
              AND DELETE_RULE='RESTRICT'
            """);
        var mov = await Contar("""
            SELECT COUNT(*) AS Value FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND ENFORCED='YES'
            AND CONSTRAINT_NAME IN ('CK_MovInv_DevolucionCliente_Origen','FK_MovInv_DevolucionesCliente_Origen',
              'UX_MovInv_DevolucionCliente_Correlacion')
            """);
        var clausulas = await Contar("""
            SELECT COUNT(*) AS Value FROM information_schema.CHECK_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND (
              (CONSTRAINT_NAME='CK_MovimientosInventario_OrigenTipado_Exclusivo_N06'
               AND CHECK_CLAUSE LIKE '%DevolucionClienteId%' AND CHECK_CLAUSE LIKE '%DevolucionProveedorId%')
              OR (CONSTRAINT_NAME='CK_TransicionTraza_Origen'
               AND CHECK_CLAUSE LIKE '%DetalleSalidaOriginalId%' AND CHECK_CLAUSE LIKE '%12%'))
            """);
        var filas = await Contar("""
            SELECT (SELECT COUNT(*) FROM MovimientosInventario) + (SELECT COUNT(*) FROM DevolucionesCliente)
                + (SELECT COUNT(*) FROM ReingresosFisicosDevolucionCliente) AS Value
            """);
        if (ledger != 11 || mov != 3 || clausulas != 2 || filas != 0)
            throw new InvalidOperationException("El bootstrap fresco no acredita el esquema vacío de devolución de cliente.");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO __EFMigrationsHistory (MigrationId, ProductVersion)
            SELECT '20261219153000_QaDevolucionClienteReingreso', '10.0.12'
            WHERE NOT EXISTS (SELECT 1 FROM __EFMigrationsHistory WHERE MigrationId='20261219153000_QaDevolucionClienteReingreso');
            """, ct);
    }
}
