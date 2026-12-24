using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFreshOwnershipScopeSqlTests
{
    [Fact]
    public void V1_and_V3_match_the_exact_versioned_ddl()
    {
        Check(QaCommercialOwnershipV1.FreshScopeSql, QaCommercialOwnershipV1.NaturalKeys.Select(k =>
            (k.Table, k.Index, Columns: (IEnumerable<string>)new[] { k.Column })));
        Check(QaCommercialOwnershipV3.FreshScopeSql, QaCommercialOwnershipV3.NaturalKeys.Select(k =>
            (k.Table, k.Index, Columns: (IEnumerable<string>)k.Columns)));
    }

    [Fact]
    public void V11_and_V12_match_the_versioned_ddl_and_guard_every_owned_table()
    {
        Check(QaAccountingOwnershipV11.FreshScopeSql, QaAccountingOwnershipV11.NaturalKeys.Select(k =>
            (k.Table, k.Index, Columns: (IEnumerable<string>)k.Columns)));
        Check(QaCargaMasivaOwnershipV12.FreshScopeSql, QaCargaMasivaOwnershipV12.NaturalKeys.Select(k =>
            (k.Table, k.Index, Columns: (IEnumerable<string>)k.Columns)));
        foreach (var table in QaAccountingOwnershipV11.Tables)
            Assert.Equal($"SELECT COUNT(*) AS Value FROM `{table.Table}`", QaAccountingOwnershipV11.FreshScopeSql.CountRowsForTable(table.Table));
        foreach (var table in QaCargaMasivaOwnershipV12.Tables)
            Assert.Equal($"SELECT COUNT(*) AS Value FROM `{table.Table}`", QaCargaMasivaOwnershipV12.FreshScopeSql.CountRowsForTable(table.Table));
        Assert.Throws<InvalidOperationException>(() => QaAccountingOwnershipV11.FreshScopeSql.ForTable("AsientoDetalles"));
        Assert.Throws<InvalidOperationException>(() => QaAccountingOwnershipV11.FreshScopeSql.CountRowsForTable("UnknownTable"));
    }

    [Fact]
    public void explicit_empty_table_manifest_rejects_missing_ddl_table_and_invalid_identifier()
    {
        var keys = new[] { ("Table", "Index", (IEnumerable<string>)new[] { "Column" }) };
        Assert.Throws<InvalidOperationException>(() => QaFreshOwnershipScopeSql.Create(keys, new[] { "Other" }));
        Assert.Throws<InvalidOperationException>(() => QaFreshOwnershipScopeSql.Create(keys, new[] { "Table", "Bad;Name" }));
    }

    private static void Check(QaFreshOwnershipScopeSql plan,
        IEnumerable<(string Table, string Index, IEnumerable<string> Columns)> manifest)
    {
        foreach (var group in manifest.GroupBy(k => k.Table))
        {
            var sql = plan.ForTable(group.Key);
            Assert.Equal($"SELECT COUNT(*) AS Value FROM `{group.Key}`", sql.CountRows);
            var clauses = group.Select(k => $"DROP INDEX `{k.Index}`").ToList();
            clauses.Add("DROP COLUMN `EmpresaUnicidad`");
            clauses.Add("ADD COLUMN `EmpresaUnicidad` int GENERATED ALWAYS AS (COALESCE(`EmpresaId`, 0)) STORED NOT NULL");
            clauses.AddRange(group.Select(k => $"ADD UNIQUE INDEX `{k.Index}` (`EmpresaUnicidad`, {string.Join(", ", k.Columns.Select(c => $"`{c}`"))})"));
            Assert.Equal($"ALTER TABLE `{group.Key}` {string.Join(", ", clauses)};", sql.NormalizeEmptyTable);
        }
        Assert.Throws<InvalidOperationException>(() => plan.ForTable("UnknownTable"));
        Assert.Throws<InvalidOperationException>(() => plan.ForTable("Productos`; DROP TABLE Empresas; --"));
    }

    [Theory]
    [InlineData("Bad table")]
    [InlineData("Bad`Name")]
    [InlineData("Bad;Name")]
    [InlineData("")]
    [InlineData("á")]
    public void rejects_invalid_identifiers_in_every_manifest_position(string value)
    {
        Assert.Throws<InvalidOperationException>(() => QaFreshOwnershipScopeSql.Create(new[]
            { (value, "Index", (IEnumerable<string>)new[] { "Column" }) }));
        Assert.Throws<InvalidOperationException>(() => QaFreshOwnershipScopeSql.Create(new[]
            { ("Table", value, (IEnumerable<string>)new[] { "Column" }) }));
        Assert.Throws<InvalidOperationException>(() => QaFreshOwnershipScopeSql.Create(new[]
            { ("Table", "Index", (IEnumerable<string>)new[] { value }) }));
    }

    [Fact]
    public void plan_does_not_change_when_source_columns_are_mutated()
    {
        string[] columns = ["Column"];
        var plan = QaFreshOwnershipScopeSql.Create(new[] { ("Table", "Index", (IEnumerable<string>)columns) });
        var original = plan.ForTable("Table");
        columns[0] = "Other";
        Assert.Equal(original, plan.ForTable("Table"));
        Assert.NotEqual(original.NormalizeEmptyTable, QaFreshOwnershipScopeSql.Create(
            new[] { ("Table", "Index", (IEnumerable<string>)columns) }).ForTable("Table").NormalizeEmptyTable);
    }
}
