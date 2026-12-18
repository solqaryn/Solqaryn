using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaDevolucionProveedorPhysicalContract
{
    public const string MigrationId = "20261218174500_QaDevolucionProveedorKardex";
    public const string ExclusividadOrigen = """
        (
                        DevolucionProveedorId IS NULL AND CAST(ReferenciaTipo AS BINARY) <> CAST('DevolucionProveedor' AS BINARY)
                        AND (((CompraId IS NOT NULL) + (VentaId IS NOT NULL) + (ConsumoInsumoId IS NOT NULL) + (AjusteInventarioId IS NOT NULL) + (TransferenciaInventarioId IS NOT NULL) + (RecepcionCompraId IS NOT NULL) <= 1)
                        AND
                        (
                            (CAST(ReferenciaTipo AS BINARY) IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY)) AND CompraId = ReferenciaId AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                            OR (CAST(ReferenciaTipo AS BINARY) IN (CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY)) AND VentaId = ReferenciaId AND CompraId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                            OR (CAST(ReferenciaTipo AS BINARY) = CAST('ConsumoInsumo' AS BINARY) AND ConsumoInsumoId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                            OR (CAST(ReferenciaTipo AS BINARY) = CAST('AjusteInventario' AS BINARY) AND AjusteInventarioId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                            OR (CAST(ReferenciaTipo AS BINARY) = CAST('TransferenciaInventario' AS BINARY) AND TransferenciaInventarioId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND RecepcionCompraId IS NULL)
                            OR (CAST(ReferenciaTipo AS BINARY) = CAST('RecepcionCompra' AS BINARY) AND RecepcionCompraId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL)
                            OR (CAST(Tipo AS BINARY) = CAST('Ajuste' AS BINARY) AND CAST(ReferenciaTipo AS BINARY) NOT IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY), CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY), CAST('ConsumoInsumo' AS BINARY), CAST('AjusteInventario' AS BINARY), CAST('TransferenciaInventario' AS BINARY), CAST('RecepcionCompra' AS BINARY)) AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                        ))
                    ) OR (
                        DevolucionProveedorId IS NOT NULL AND DevolucionProveedorId = ReferenciaId
                        AND CAST(ReferenciaTipo AS BINARY) = CAST('DevolucionProveedor' AS BINARY)
                        AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL
                        AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL
                    )
        """;

    public static async Task<bool> TieneColumnaAsync(AppDbContext db, CancellationToken cancellationToken) =>
        await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario'
              AND COLUMN_NAME='DevolucionProveedorId'
            """).SingleAsync(cancellationToken) == 1;

    public static async Task AdoptFreshAsync(AppDbContext db, CancellationToken cancellationToken)
    {
        if (!await TieneColumnaAsync(db, cancellationToken)) return;
        var restricciones = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND ENFORCED='YES' AND (
                (TABLE_NAME='MovimientosInventario' AND CONSTRAINT_NAME IN (
                    'CK_MovInv_DevolucionProveedor_Origen','UX_MovInv_DevolucionProveedor_Correlacion',
                    'CK_MovimientosInventario_OrigenTipado_Exclusivo_N06','FK_MovInv_DevolucionesProveedor_Origen'))
                OR (TABLE_NAME='TransicionesTrazabilidadComercial' AND CONSTRAINT_NAME='CK_TransicionTraza_Origen')
            )
            """).SingleAsync(cancellationToken);
        var clausulas = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM information_schema.CHECK_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA=DATABASE() AND (
                (CONSTRAINT_NAME='CK_MovimientosInventario_OrigenTipado_Exclusivo_N06'
                 AND CHECK_CLAUSE LIKE '%DevolucionProveedorId%')
                OR (CONSTRAINT_NAME='CK_TransicionTraza_Origen' AND CHECK_CLAUSE LIKE '%7%8%')
            )
            """).SingleAsync(cancellationToken);
        var movimientos = await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM MovimientosInventario").SingleAsync(cancellationToken);
        var devoluciones = await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM DevolucionesProveedor").SingleAsync(cancellationToken);
        if (restricciones != 5 || clausulas != 2 || movimientos != 0 || devoluciones != 0)
            throw new InvalidOperationException("No se puede adoptar un esquema de devolución fuera del bootstrap fresco verificado.");

        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO __EFMigrationsHistory (MigrationId, ProductVersion)
            SELECT '20261218174500_QaDevolucionProveedorKardex', '10.0.12'
            WHERE NOT EXISTS (SELECT 1 FROM __EFMigrationsHistory WHERE MigrationId='20261218174500_QaDevolucionProveedorKardex');
            """, cancellationToken);
    }
}
