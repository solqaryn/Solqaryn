using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn03CustodiaTrazableComercialTests
{
    private static readonly IdentidadCustodiaComercial Identidad = new(22, 101, 5, 6, 71, 80);

    [Fact]
    public void Conserva_serie_desde_recepcion_hasta_reversion_sin_duplicar()
    {
        var c = new CustodiaTrazableComercial(Identidad, 1, 1);
        var reserva = new EventoCustodiaComercial(EtapaCustodiaComercial.Reserva, 2, 1);
        Assert.True(c.Aplicar(Identidad, reserva));
        Assert.False(c.Aplicar(Identidad, reserva));
        Assert.Equal((1, 1, 0), (c.Fisico, c.Reservado, c.Disponible));
        c.Aplicar(Identidad, new(EtapaCustodiaComercial.Salida, 3, 1, DetalleReservaId: 2));
        Assert.Equal((0, 0, 0), (c.Fisico, c.Reservado, c.Disponible));
        var reversion = new EventoCustodiaComercial(EtapaCustodiaComercial.Reversion, 4, 1, DetalleSalidaOriginalId: 3);
        Assert.True(c.Aplicar(Identidad, reversion));
        Assert.False(c.Aplicar(Identidad, reversion));
        Assert.Equal((1, 0, 1), (c.Fisico, c.Reservado, c.Disponible));
        Assert.Equal(4, c.Historial.Count);
    }

    [Fact]
    public void Rechaza_sustitucion_de_identidad_sobreventa_y_segunda_reversion()
    {
        var c = new CustodiaTrazableComercial(Identidad, 17, 1);
        Assert.Throws<InvalidOperationException>(() => c.Aplicar(Identidad with { EmpresaId = 23 }, new(EtapaCustodiaComercial.Reserva, 18, 1)));
        Assert.Throws<InvalidOperationException>(() => c.Aplicar(Identidad with { SerieId = 81 }, new(EtapaCustodiaComercial.Reserva, 18, 1)));
        c.Aplicar(Identidad, new(EtapaCustodiaComercial.Reserva, 18, 1));
        Assert.Throws<InvalidOperationException>(() => c.Aplicar(Identidad, new(EtapaCustodiaComercial.Reserva, 19, 1)));
        c.Aplicar(Identidad, new(EtapaCustodiaComercial.Salida, 20, 1, DetalleReservaId: 18));
        c.Aplicar(Identidad, new(EtapaCustodiaComercial.Reversion, 21, 1, DetalleSalidaOriginalId: 20));
        Assert.Throws<InvalidOperationException>(() => c.Aplicar(Identidad, new(EtapaCustodiaComercial.Reversion, 22, 1, DetalleSalidaOriginalId: 20)));
        Assert.Equal(1, c.Disponible);
    }

    [Fact]
    public void Lote_admite_liberacion_y_reversion_parciales_con_saldo_coherente()
    {
        var lote = Identidad with { SerieId = null };
        var c = new CustodiaTrazableComercial(lote, 31, 5);
        c.Aplicar(lote, new(EtapaCustodiaComercial.Reserva, 32, 4));
        c.Aplicar(lote, new(EtapaCustodiaComercial.Liberacion, 33, 2, DetalleReservaId: 32));
        Assert.Equal((5, 2, 3), (c.Fisico, c.Reservado, c.Disponible));
        c.Aplicar(lote, new(EtapaCustodiaComercial.Salida, 34, 2, DetalleReservaId: 32));
        c.Aplicar(lote, new(EtapaCustodiaComercial.Reversion, 35, 1, DetalleSalidaOriginalId: 34));
        Assert.Equal((4, 0, 4), (c.Fisico, c.Reservado, c.Disponible));
    }
}
