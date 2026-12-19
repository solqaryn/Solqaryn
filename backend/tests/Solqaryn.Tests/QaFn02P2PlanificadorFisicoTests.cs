using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;
using P = Solqaryn.Application.Services.DevolucionClientePlanificadorFisico;
using C = Solqaryn.Application.Services.DevolucionClientePlanificadorReingreso;

namespace Solqaryn.Tests;

public sealed class QaFn02P2PlanificadorFisicoTests
{
    private static readonly P.Llave Origen = new(11, 12, 13);

    [Fact]
    public void Parcial_por_lote_y_costo_original_no_cambia_destino()
    {
        var salida = Salida(true, new P.Partida(8, 90, null, 3, 1), new P.Partida(9, 91, null, 2, 0));
        var plan = Assert.Single(P.Planear(7, 15, new[] { Linea(1, 1, new P.Seleccion(8, 1)) }, new[] { salida }));
        Assert.Equal(Origen, plan.Ubicacion);
        Assert.Equal(50, plan.MovimientoSalidaId);
        Assert.Equal(new P.RetornoPartida(8, 90, null, 1), Assert.Single(plan.Trazabilidad));
        Assert.Equal(10.125m, plan.CostoTotal);
    }

    [Fact]
    public void Total_sin_traza_distribuye_varias_lineas_una_sola_vez()
    {
        var s = Salida(false) with { CantidadYaReingresada = 0,
            Costos = new C.Origen[] { new(2, MetodoCosteoInventario.FIFO, 30, 3, 0, 10m),
                                      new(3, MetodoCosteoInventario.FIFO, 31, 2, 0, 14m) } };
        var a = Linea(1, 3);
        var b = Linea(2, 2);
        var plan = Assert.Single(P.Planear(7, 15, new[] { a, b }, new[] { s }));
        Assert.Equal(5, plan.Cantidad);
        Assert.Equal(58m, plan.CostoTotal);
        Assert.Empty(plan.Trazabilidad);
        Assert.Equal(new[] { 1, 2 }, plan.DetallesDevolucion);
    }

    [Fact]
    public void Serie_original_no_puede_sustituirse_ni_reingresar_dos_veces()
    {
        var s = Salida(true, new P.Partida(8, null, 42, 1, 1), new P.Partida(9, 91, null, 4, 0));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 15,
            new[] { Linea(1, 1, new P.Seleccion(8, 1)) }, new[] { s }));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 15,
            new[] { Linea(1, 1, new P.Seleccion(42, 1)) }, new[] { s }));
    }

    [Fact]
    public void Rechaza_origen_ajeno_sin_ubicacion_exceso_y_costeo_incompleto()
    {
        var s = Salida(false);
        var l = Linea(1, 1);
        Assert.Throws<BusinessRuleException>(() => P.Planear(8, 15, new[] { l }, new[] { s }));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 16, new[] { l }, new[] { s }));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 15,
            new[] { l with { Ubicacion = new(11, 0, null) } }, new[] { s }));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 15, new[] { l, Linea(2, 4) }, new[] { s }));
        Assert.Throws<BusinessRuleException>(() => P.Planear(7, 15, new[] { l }, new[] { s with { Costos = [] } }));
    }

    private static P.Linea Linea(int n, int cantidad, params P.Seleccion[] selecciones) =>
        new(n, 100 + n, 10, Origen, cantidad, 0, cantidad, selecciones);

    private static P.Salida Salida(bool trazable, params P.Partida[] partidas) =>
        new(50, 7, 15, 10, Origen, 5, 1, trazable, partidas,
            new C.Origen[] { new(2, MetodoCosteoInventario.FIFO, 30, 3, 1, 10.125m),
                             new(3, MetodoCosteoInventario.FIFO, 31, 2, 0, 14m) });
}
