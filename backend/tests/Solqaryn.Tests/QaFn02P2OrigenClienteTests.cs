using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2OrigenClienteTests
{
    [Fact]
    public void MovimientoCliente_IdentificaElDocumentoSinConfundirLaVenta()
    {
        var m = new MovimientoInventario { DevolucionClienteId = 73, Causa = CausaMovimientoInventario.DevolucionCliente };
        Assert.Equal(TipoOrigenMovimientoInventario.DevolucionCliente, m.OrigenTipado!.Tipo);
        Assert.Equal(73, m.OrigenTipado.DevolucionClienteId);
        Assert.Null(m.OrigenTipado.VentaId);
        Assert.Null(m.OrigenTipado.DevolucionProveedorId);
    }

    [Fact]
    public void MovimientoCliente_RechazaOrigenProveedorOVentaConcurrente()
    {
        Assert.Throws<InvalidOperationException>(() => OrigenMovimientoInventario.DesdeIds(null, 1, null, devolucionClienteId: 42));
        Assert.Throws<InvalidOperationException>(() => OrigenMovimientoInventario.DesdeIds(null, null, null, devolucionProveedorId: 1, devolucionClienteId: 42));
    }

    [Fact]
    public void MovimientoCliente_RechazaIdentidadInvalida()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => OrigenMovimientoInventario.DesdeDevolucionCliente(0));
    }
}
