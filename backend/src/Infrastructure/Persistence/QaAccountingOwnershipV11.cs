using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Private accounting ownership. Unproven historical owners remain NULL.</summary>
public static class QaAccountingOwnershipV11
{
    public const string MigrationId = "20261210190000_QaAccountingOwnershipV11";
    public sealed record NaturalKey(string Table, string Index, string[] Columns);
    public static IReadOnlyList<QaCommercialOwnershipV1.Owned> Tables { get; } =
        new QaCommercialOwnershipV1.Owned[]
        {
            new(typeof(CuentaContable), "CuentasContables"),
            new(typeof(PeriodoContable), "PeriodosContables"),
            new(typeof(AsientoContable), "AsientosContables"),
            new(typeof(AsientoDetalle), "AsientoDetalles"),
            new(typeof(ConfiguracionContable), "ConfiguracionesContables"),
        };

    public static IReadOnlyList<NaturalKey> NaturalKeys { get; } = new NaturalKey[]
    {
        new("CuentasContables", "UX_CuentasContables_Codigo", new[] { "Codigo" }),
        new("PeriodosContables", "UX_PeriodosContables_Rango", new[] { "FechaInicio", "FechaFin" }),
        new("AsientosContables", "UX_AsientosContables_Numero", new[] { "Numero" }),
        new("ConfiguracionesContables", "UX_ConfiguracionesContables_Evento", new[] { "Evento" }),
    };

    public static IReadOnlyList<QaCommercialOwnershipV1.Edge> Relations { get; } =
        new QaCommercialOwnershipV1.Edge[]
        {
            new("CuentasContables", new[] { "EmpresaId", "CuentaPadreId" }, "CuentasContables", new[] { "EmpresaId", "Id" }, "IX_QAC11_01", "FK_QAC11_01", false),
            new("AsientoDetalles", new[] { "EmpresaId", "AsientoContableId" }, "AsientosContables", new[] { "EmpresaId", "Id" }, "IX_QAC11_02", "FK_QAC11_02", true),
            new("AsientoDetalles", new[] { "EmpresaId", "CuentaContableId" }, "CuentasContables", new[] { "EmpresaId", "Id" }, "IX_QAC11_03", "FK_QAC11_03", false),
            new("ConfiguracionesContables", new[] { "EmpresaId", "CuentaDebeId" }, "CuentasContables", new[] { "EmpresaId", "Id" }, "IX_QAC11_04", "FK_QAC11_04", false),
            new("ConfiguracionesContables", new[] { "EmpresaId", "CuentaHaberId" }, "CuentasContables", new[] { "EmpresaId", "Id" }, "IX_QAC11_05", "FK_QAC11_05", false),
        };

    private static string Quote(string identifier) => "`" + identifier + "`";
    private static string Columns(IEnumerable<string> columns) => string.Join(", ", columns.Select(Quote));

    public static async Task InstallFreshPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        // This path is exclusively for an empty EnsureCreated schema, never repair of LIVE.
        foreach (var table in Tables)
        {
            if (await db.Database.SqlQueryRaw<long>($"SELECT COUNT(*) AS Value FROM {Quote(table.Table)}").SingleAsync(ct) != 0)
                throw new InvalidOperationException("Fresh accounting bootstrap requires empty tables.");
        }
        foreach (var key in NaturalKeys)
        {
            if (await HasExactScopeAsync(db, key.Table, ct)) continue;
            await VerifyIndexAsync(db, key.Table, key.Index,
                new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns).ToArray(), true, ct);
            await db.Database.ExecuteSqlRawAsync(
                $"ALTER TABLE {Quote(key.Table)} DROP INDEX {Quote(key.Index)}, " +
                $"DROP COLUMN {Quote(QaCommercialOwnershipV1.ScopeColumn)}, ADD COLUMN {QaCommercialOwnershipV1.ScopeColumnDefinition}, " +
                $"ADD UNIQUE INDEX {Quote(key.Index)} ({Columns(new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns))})", ct);
        }
        foreach (var edge in Relations)
        {
            var count = await db.Database.SqlQueryRaw<long>(
                "SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME={0} AND CONSTRAINT_NAME={1}",
                edge.Child, edge.ForeignKey).SingleAsync(ct);
            if (count == 0) await db.Database.ExecuteSqlRawAsync(QaCommercialOwnershipV1.RelationDdl(edge), ct);
        }
        await VerifyPhysicalAsync(db, ct);
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { MigrationId, "10.0.12" }, ct);
    }

    public static async Task VerifyPhysicalAsync(AppDbContext db, CancellationToken ct = default)
    {
        foreach (var table in Tables)
        {
            var n = await db.Database.SqlQueryRaw<long>(
                "SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={0} AND COLUMN_NAME='EmpresaId' AND DATA_TYPE='int' AND IS_NULLABLE='YES'",
                table.Table).SingleAsync(ct);
            if (n != 1) throw new InvalidOperationException("Accounting ownership column mismatch: " + table.Table);
            await VerifyIndexAsync(db, table.Table, QaCommercialOwnershipV1.OwnerIndex(table.Table), new[] { "EmpresaId", "Id" }, true, ct);
            await VerifyFkAsync(db, table.Table, QaCommercialOwnershipV1.OwnerForeignKey(table.Table),
                new[] { "EmpresaId" }, "Empresas", new[] { "Id" }, false, ct);
        }
        foreach (var key in NaturalKeys)
        {
            if (!await HasExactScopeAsync(db, key.Table, ct)) throw new InvalidOperationException("Accounting scoped uniqueness mismatch: " + key.Table);
            await VerifyIndexAsync(db, key.Table, key.Index, new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns).ToArray(), true, ct);
        }
        foreach (var edge in Relations)
        {
            await VerifyIndexAsync(db, edge.Child, edge.Index, edge.Columns, false, ct);
            await VerifyFkAsync(db, edge.Child, edge.ForeignKey, edge.Columns, edge.Parent, edge.Principal, edge.Cascade, ct);
        }
    }

    private static async Task<bool> HasExactScopeAsync(AppDbContext db, string table, CancellationToken ct)
    {
        var rows = await db.Database.SqlQueryRaw<string>(
            "SELECT CONCAT(DATA_TYPE,':',IS_NULLABLE,':',EXTRA,':',GENERATION_EXPRESSION) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={0} AND COLUMN_NAME='EmpresaUnicidad'",
            table).ToListAsync(ct);
        static string Normalize(string value) => string.Concat(value.Where(c => !char.IsWhiteSpace(c) && c != '`')).ToLowerInvariant();
        return rows.Count == 1 && Normalize(rows[0]) == "int:no:storedgenerated:coalesce(empresaid,0)";
    }

    private static async Task VerifyIndexAsync(AppDbContext db, string table, string index, string[] columns, bool unique, CancellationToken ct)
    {
        var rows = await db.Database.SqlQueryRaw<string>(
            "SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={0} AND INDEX_NAME={1} ORDER BY SEQ_IN_INDEX",
            table, index).ToListAsync(ct);
        if (!rows.SequenceEqual(columns.Select((c, i) => $"{i + 1}:{c}:{(unique ? 0 : 1)}")))
            throw new InvalidOperationException("Accounting index mismatch: " + table + "." + index);
    }

    private static async Task VerifyFkAsync(AppDbContext db, string table, string name, string[] columns, string parent, string[] principal, bool cascade, CancellationToken ct)
    {
        var rows = await db.Database.SqlQueryRaw<string>(
            "SELECT CONCAT(k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME={0} AND k.CONSTRAINT_NAME={1} ORDER BY k.ORDINAL_POSITION",
            table, name).ToListAsync(ct);
        if (!rows.SequenceEqual(columns.Select((c, i) => $"{i + 1}:{c}:{parent}:{principal[i]}:{(cascade ? "CASCADE" : "RESTRICT")}")))
            throw new InvalidOperationException("Accounting foreign key mismatch: " + table + "." + name);
    }
}
