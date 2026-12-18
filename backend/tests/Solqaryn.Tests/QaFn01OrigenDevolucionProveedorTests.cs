using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn01OrigenDevolucionProveedorTests
{
    [Fact]
    public void Movimiento_proyecta_devolucion_distinta_de_su_recepcion()
    {
        var movimiento = new MovimientoInventario { DevolucionProveedorId = 81 };
        Assert.NotNull(movimiento.OrigenTipado);
        Assert.Equal(TipoOrigenMovimientoInventario.DevolucionProveedor, movimiento.OrigenTipado!.Tipo);
        Assert.Equal(81, movimiento.OrigenTipado.DocumentoId);
        Assert.Null(movimiento.OrigenTipado.RecepcionCompraId);
    }

    [Fact]
    public void No_permite_origen_multiple_ni_id_invalido()
    {
        var mezclado = new MovimientoInventario { DevolucionProveedorId = 81, RecepcionCompraId = 9 };
        Assert.Throws<InvalidOperationException>(() => _ = mezclado.OrigenTipado);
        Assert.Throws<ArgumentOutOfRangeException>(() => OrigenMovimientoInventario.DesdeDevolucionProveedor(0));
    }

    [Fact]
    public void Selecciona_fk_tipado_no_snapshot_legacy()
    {
        var movimiento = new MovimientoInventario { ReferenciaTipo = "DevolucionProveedor", ReferenciaId = 81 };
        Assert.Null(movimiento.OrigenTipado);
    }
}
