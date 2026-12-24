using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaTec03SqlContractTests
{
    [Fact]
    public void Versioned_inventory_check_ddl_preserves_previous_expressions()
    {
        const string prefix = "ALTER TABLE MovimientosInventario ADD CONSTRAINT CK_MovimientosInventario_OrigenTipado_Exclusivo_N06 CHECK (";
        Assert.Equal(prefix + QaDevolucionProveedorPhysicalContract.ExclusividadOrigen + ");",
            CanonicalMySqlPhysicalContract.InventarioOriginCheckProveedorDdl);
        Assert.Equal(prefix + QaDevolucionClientePhysicalContract.ExclusividadOrigen + ");",
            CanonicalMySqlPhysicalContract.InventarioOriginCheckClienteDdl);
        Assert.NotEqual(CanonicalMySqlPhysicalContract.InventarioOriginCheckProveedorDdl,
            CanonicalMySqlPhysicalContract.InventarioOriginCheckClienteDdl);
    }

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen, "AlmacenesGalerias", "AlmacenId")]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen, "UbicacionesAlmacenGalerias", "UbicacionAlmacenId")]
    [InlineData(TipoRegistroGaleria.Proveedor, "ProveedoresGalerias", "ProveedorId")]
    public void Gallery_fixture_preserves_exact_parameterized_templates(TipoRegistroGaleria tipo, string table, string column)
    {
        var sql = QaRegistroGaleriaMySqlTests.SqlFixture(tipo);
        Assert.Equal($"INSERT INTO {table} (EmpresaId,{column},Version,ImagenesJson,PendientesRetiroJson) VALUES ({{0}},{{1}},{{2}},{{3}},'[]')", sql.Insert);
        Assert.Equal($"UPDATE {table} SET EmpresaId={{0}} WHERE {column}={{1}}", sql.ChangeOwner);
        Assert.Equal($"SELECT COUNT(*) AS Value FROM {table} WHERE EmpresaId={{0}} AND {column}={{1}}", sql.Count);
    }

    [Fact]
    public void Gallery_fixture_rejects_undefined_kind() =>
        Assert.Throws<InvalidOperationException>(() => QaRegistroGaleriaMySqlTests.SqlFixture((TipoRegistroGaleria)int.MaxValue));
}
