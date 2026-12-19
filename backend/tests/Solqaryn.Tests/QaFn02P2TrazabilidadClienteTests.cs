using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2TrazabilidadClienteTests
{
    [Fact]
    public void DevuelveMismoLoteEnDosDisposicionesSinReponerMercanciaDanada()
    {
        var identidad = new IdentidadCustodiaComercial(1, 2, 3, null, 4, null);
        var partida = new CustodiaTrazableComercial(identidad, 51, 2);
        partida.Aplicar(identidad, new(EtapaCustodiaComercial.Reserva, 60, 2));
        partida.Aplicar(identidad, new(EtapaCustodiaComercial.Salida, 70, 2, DetalleReservaId: 60));
        partida.Aplicar(identidad, new(EtapaCustodiaComercial.DevolucionClienteApta, 80, 1, DetalleSalidaOriginalId: 70));
        partida.Aplicar(identidad, new(EtapaCustodiaComercial.DevolucionClienteCuarentena, 80, 1, DetalleSalidaOriginalId: 70));
        Assert.Equal(1, partida.Disponible);
        Assert.Equal(0, partida.CantidadReingresableDeSalida(70));
        Assert.Throws<InvalidOperationException>(() => partida.Aplicar(identidad,
            new(EtapaCustodiaComercial.DevolucionClienteApta, 81, 1, DetalleSalidaOriginalId: 70)));

        var anulaCuarentena = new EventoCustodiaComercial(EtapaCustodiaComercial.AnulacionDevolucionClienteCuarentena,
            80, 1, DetalleSalidaOriginalId: 70);
        Assert.True(partida.Aplicar(identidad, anulaCuarentena));
        Assert.False(partida.Aplicar(identidad, anulaCuarentena));
        Assert.Equal(1, partida.Disponible);
        partida.Aplicar(identidad, new(EtapaCustodiaComercial.AnulacionDevolucionClienteApta, 80, 1, DetalleSalidaOriginalId: 70));
        Assert.Equal(0, partida.Disponible);
        Assert.Equal(2, partida.CantidadReingresableDeSalida(70));
    }
}
