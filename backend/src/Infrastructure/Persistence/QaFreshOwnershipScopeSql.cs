namespace Solqaryn.Infrastructure.Persistence;

/// <summary>
/// Immutable, fail-closed SQL plan for normalization of a fresh empty MySQL schema.
/// SQL identifiers cannot be bound as values. Only the fixed, versioned V1/V3
/// manifests create these plans; no request or database-sourced identifiers enter DDL.
/// </summary>
internal sealed class QaFreshOwnershipScopeSql
{
    internal sealed record Statement(string CountRows, string NormalizeEmptyTable);

    private readonly IReadOnlyDictionary<string, Statement> _statements;

    private QaFreshOwnershipScopeSql(IReadOnlyDictionary<string, Statement> statements) =>
        _statements = statements;

    internal static QaFreshOwnershipScopeSql Create(
        IEnumerable<(string Table, string Index, IEnumerable<string> Columns)> manifest)
    {
        var scope = Quote(QaCommercialOwnershipV1.ScopeColumn);
        var statements = new Dictionary<string, Statement>(StringComparer.Ordinal);
        foreach (var group in manifest.GroupBy(k => k.Table, StringComparer.Ordinal))
        {
            var table = Quote(group.Key);
            var keys = group.Select(k =>
            {
                var index = Quote(k.Index);
                var columns = k.Columns.Select(Quote).ToArray();
                if (columns.Length == 0)
                    throw new InvalidOperationException("Fresh ownership index requires columns.");
                return (Index: index, Columns: columns);
            }).ToArray();
            if (keys.Select(k => k.Index).Distinct(StringComparer.Ordinal).Count() != keys.Length)
                throw new InvalidOperationException("Duplicate fresh ownership index.");

            var clauses = keys.Select(k => $"DROP INDEX {k.Index}").ToList();
            clauses.Add($"DROP COLUMN {scope}");
            clauses.Add($"ADD COLUMN {QaCommercialOwnershipV1.ScopeColumnDefinition}");
            clauses.AddRange(keys.Select(k =>
                $"ADD UNIQUE INDEX {k.Index} ({string.Join(", ", new[] { scope }.Concat(k.Columns))})"));
            statements.Add(group.Key, new Statement(
                $"SELECT COUNT(*) AS Value FROM {table}",
                $"ALTER TABLE {table} {string.Join(", ", clauses)};"));
        }
        return new QaFreshOwnershipScopeSql(statements);
    }

    internal Statement ForTable(string table) =>
        _statements.TryGetValue(table, out var statement)
            ? statement
            : throw new InvalidOperationException("Table is not in the fresh ownership manifest.");

    private static string Quote(string value)
    {
        // Versioned identifiers are ASCII alphanumeric/underscore, no quoting or
        // escape characters, with MySQL's 64-character identifier limit.
        if (string.IsNullOrEmpty(value) || value.Length > 64 ||
            value.Any(c => !(c is >= 'A' and <= 'Z' or >= 'a' and <= 'z' or >= '0' and <= '9' or '_')))
            throw new InvalidOperationException("Invalid fresh ownership SQL identifier.");
        return $"`{value}`";
    }
}
