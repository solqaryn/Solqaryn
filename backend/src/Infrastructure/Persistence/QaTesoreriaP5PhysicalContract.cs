using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Verifica únicamente un esquema nuevo antes de reconocer Tesorería ya materializada por EF.</summary>
internal static class QaTesoreriaP5PhysicalContract
{
    internal const string MigrationId = "20261220154434_QaTesoreriaP5";

    internal static async Task AdoptFreshAsync(AppDbContext db, CancellationToken ct)
    {
        var empty = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST((SELECT COUNT(*) FROM Cajas) + (SELECT COUNT(*) FROM CajaMovimientos) +
                (SELECT COUNT(*) FROM MovimientosFinancieros) AS SIGNED) AS Value
            """).SingleAsync(ct);
        if (empty != 0)
            throw new InvalidOperationException("No se reconoce Tesorería como esquema inicial si ya contiene datos.");

        var columns = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND IS_NULLABLE='YES' AND COLUMN_DEFAULT IS NULL AND (
                   (TABLE_NAME='Cajas' AND COLUMN_NAME='EmpresaId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='CajaMovimientos' AND COLUMN_NAME='CobroFacturaPagoId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='CajaMovimientos' AND COLUMN_NAME='PagoProveedorAplicacionId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='CajaMovimientos' AND COLUMN_NAME='ReversionMovimientoId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='MovimientosFinancieros' AND COLUMN_NAME='ClaveTrasladoCajaHash' AND COLUMN_TYPE='varchar(64)')
               OR (TABLE_NAME='MovimientosFinancieros' AND COLUMN_NAME='CobroFacturaPagoId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='MovimientosFinancieros' AND COLUMN_NAME='PagoProveedorAplicacionId' AND COLUMN_TYPE='int')
               OR (TABLE_NAME='MovimientosFinancieros' AND COLUMN_NAME='TrasladoCajaMovimientoId' AND COLUMN_TYPE='int')
            )
            """).SingleAsync(ct);
        var indexes = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM (
                SELECT TABLE_NAME,INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
                WHERE TABLE_SCHEMA=DATABASE() AND (
                   (TABLE_NAME='Cajas' AND INDEX_NAME='IX_Cajas_Tesoreria_EmpresaId')
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_CobroFacturaPagoId')
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_PagoProveedorAplicacionId')
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_ReversionMovimientoId')
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='IX_MovimientosFinancieros_ClaveTrasladoCajaHash')
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_CobroFacturaPagoId')
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_PagoProveedorAplicacionId')
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='IX_MovimientosFinancieros_TrasladoCajaMovimientoId')
                )
                GROUP BY TABLE_NAME,INDEX_NAME
                HAVING COUNT(*)=1 AND SUM(CASE WHEN SUB_PART IS NULL AND SEQ_IN_INDEX=1 AND (
                   (TABLE_NAME='Cajas' AND INDEX_NAME='IX_Cajas_Tesoreria_EmpresaId' AND COLUMN_NAME='EmpresaId' AND NON_UNIQUE=1)
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_CobroFacturaPagoId' AND COLUMN_NAME='CobroFacturaPagoId' AND NON_UNIQUE=0)
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_PagoProveedorAplicacionId' AND COLUMN_NAME='PagoProveedorAplicacionId' AND NON_UNIQUE=0)
               OR (TABLE_NAME='CajaMovimientos' AND INDEX_NAME='IX_CajaMovimientos_ReversionMovimientoId' AND COLUMN_NAME='ReversionMovimientoId' AND NON_UNIQUE=0)
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='IX_MovimientosFinancieros_ClaveTrasladoCajaHash' AND COLUMN_NAME='ClaveTrasladoCajaHash' AND NON_UNIQUE=0)
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_CobroFacturaPagoId' AND COLUMN_NAME='CobroFacturaPagoId' AND NON_UNIQUE=0)
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_PagoProveedorAplicacionId' AND COLUMN_NAME='PagoProveedorAplicacionId' AND NON_UNIQUE=0)
               OR (TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='IX_MovimientosFinancieros_TrasladoCajaMovimientoId' AND COLUMN_NAME='TrasladoCajaMovimientoId' AND NON_UNIQUE=0)
                ) THEN 1 ELSE 0 END)=1
            ) matched_indexes
            """).SingleAsync(ct);
        var relations = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(COUNT(*) AS SIGNED) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
            JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS f
              ON f.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND f.TABLE_NAME=k.TABLE_NAME
              AND f.CONSTRAINT_NAME=k.CONSTRAINT_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
              AND k.REFERENCED_COLUMN_NAME='Id' AND k.ORDINAL_POSITION=1
              AND f.DELETE_RULE IN ('RESTRICT','NO ACTION')
              AND NOT EXISTS (
                SELECT 1 FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE extra
                WHERE extra.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND extra.TABLE_NAME=k.TABLE_NAME
                  AND extra.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND extra.ORDINAL_POSITION>1)
              AND (
                   (k.TABLE_NAME='Cajas' AND k.COLUMN_NAME='EmpresaId' AND k.REFERENCED_TABLE_NAME='Empresas')
               OR (k.TABLE_NAME='CajaMovimientos' AND k.COLUMN_NAME='CobroFacturaPagoId' AND k.REFERENCED_TABLE_NAME='FacturaPagos')
               OR (k.TABLE_NAME='CajaMovimientos' AND k.COLUMN_NAME='PagoProveedorAplicacionId' AND k.REFERENCED_TABLE_NAME='AplicacionesCuentaPorPagar')
               OR (k.TABLE_NAME='CajaMovimientos' AND k.COLUMN_NAME='ReversionMovimientoId' AND k.REFERENCED_TABLE_NAME='CajaMovimientos')
               OR (k.TABLE_NAME='MovimientosFinancieros' AND k.COLUMN_NAME='CobroFacturaPagoId' AND k.REFERENCED_TABLE_NAME='FacturaPagos')
               OR (k.TABLE_NAME='MovimientosFinancieros' AND k.COLUMN_NAME='PagoProveedorAplicacionId' AND k.REFERENCED_TABLE_NAME='AplicacionesCuentaPorPagar')
               OR (k.TABLE_NAME='MovimientosFinancieros' AND k.COLUMN_NAME='TrasladoCajaMovimientoId' AND k.REFERENCED_TABLE_NAME='CajaMovimientos')
              )
            """).SingleAsync(ct);
        if (columns != 8 || indexes != 8 || relations != 7)
            throw new InvalidOperationException(
                $"Tesorería inicial incompleta: columnas={columns}/8, índices={indexes}/8, relaciones={relations}/7.");

        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }
}
