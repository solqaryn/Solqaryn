using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn03VariacionOriginalTests
{
    [Theory]
    [InlineData(100, 110, -100)]
    [InlineData(140, 110, 300)]
    [InlineData(100, 0, 1000)]
    public void Reversion_conserva_snapshot_e_invierte_variacion(int real, int estandar, int valor)
    {
        var original = VariacionCostoEstandarInventario.Crear(1, 2, 3, 10, real, estandar, "recepcion:1:confirmar:1");
        var reversa = original.Revertir(4, "recepcion:1:anular:1");
        Assert.Equal((decimal)valor, original.VariacionTotal);
        Assert.Equal(-(decimal)valor, reversa.VariacionTotal);
        Assert.Equal(original.CostoEstandarInventarioId, reversa.CostoEstandarInventarioId);
        Assert.Equal(original.CostoRealUnitario, reversa.CostoRealUnitario);
        Assert.Equal(original.CostoEstandarUnitario, reversa.CostoEstandarUnitario);
        Assert.Equal(4, reversa.MovimientoInventarioId);
        Assert.Equal(original.Cantidad, reversa.Cantidad);
    }
}
