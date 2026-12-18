using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn03TrazabilidadAsignacionTests
{
    [Fact]
    public void Conserva_lote_y_series_independientemente_del_orden_y_rechaza_sustitucion()
    {
        var a = AsignacionTrazabilidadComercial.Crear(true, true, 2, [new(10, 91, 1), new(10, 92, 1)]);
        var b = AsignacionTrazabilidadComercial.Crear(true, true, 2, [new(10, 92, 1), new(10, 91, 1)]);
        var c = AsignacionTrazabilidadComercial.Crear(true, true, 2, [new(10, 91, 1), new(10, 93, 1)]);
        Assert.True(a.SonLasMismasPartidas(b));
        Assert.False(a.SonLasMismasPartidas(c));
    }

    [Fact]
    public void Rechaza_serie_duplicada_o_con_cantidad_mayor_a_uno()
    {
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(true, true, 2,
            [new(10, 91, 1), new(12, 91, 1)]));
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(false, true, 2,
            [new(null, 91, 2)]));
    }

    [Fact]
    public void Exige_cantidad_completa_y_lote_cuando_la_politica_lo_pide()
    {
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(true, false, 3, [new(10, null, 2)]));
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(true, true, 1, [new(null, 91, 1)]));
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(true, false, 2,
            [new(10, null, 1), new(10, null, 1)]));
        Assert.Empty(AsignacionTrazabilidadComercial.Crear(false, false, 3, []).Partidas);
        Assert.Throws<InvalidOperationException>(() => AsignacionTrazabilidadComercial.Crear(false, false, 3, [new(10, null, 3)]));
    }
}
