using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn01CustodiaDevolucionProveedorTests
{
    [Fact]
    public void Sale_y_vuelve_la_misma_serie_una_vez()
    {
        var origen = new IdentidadCustodiaComercial(10, 20, 30, 40, 50, 60);
        var partida = new CustodiaTrazableComercial(origen, 70, 1);
        var salida = new EventoCustodiaComercial(EtapaCustodiaComercial.DevolucionProveedor, 80, 1);
        var anulacion = new EventoCustodiaComercial(EtapaCustodiaComercial.AnulacionDevolucionProveedor, 80, 1,
            DetalleSalidaOriginalId: 80);
        Assert.True(partida.Aplicar(origen, salida));
        Assert.Equal(0, partida.Disponible);
        Assert.False(partida.Aplicar(origen, salida));
        Assert.Throws<InvalidOperationException>(() => partida.Aplicar(origen with { SerieId = 61 }, anulacion));
        Assert.True(partida.Aplicar(origen, anulacion));
        Assert.False(partida.Aplicar(origen, anulacion));
        Assert.Equal(1, partida.Disponible);
        Assert.Equal(3, partida.Historial.Count);
    }

    [Fact]
    public void No_usa_reserva_ajena_ni_revierte_parcialmente_una_linea()
    {
        var origen = new IdentidadCustodiaComercial(10, 20, 30, null, 50, null);
        var partida = new CustodiaTrazableComercial(origen, 70, 4);
        Assert.True(partida.Aplicar(origen, new(EtapaCustodiaComercial.Reserva, 75, 2)));
        Assert.Throws<InvalidOperationException>(() => partida.Aplicar(origen, new(EtapaCustodiaComercial.DevolucionProveedor, 80, 3)));
        Assert.True(partida.Aplicar(origen, new(EtapaCustodiaComercial.DevolucionProveedor, 80, 2)));
        Assert.Throws<InvalidOperationException>(() => partida.Aplicar(origen,
            new(EtapaCustodiaComercial.AnulacionDevolucionProveedor, 80, 1, DetalleSalidaOriginalId: 80)));
        Assert.Equal(2, partida.Reservado);
        Assert.Equal(0, partida.Disponible);
    }
}
