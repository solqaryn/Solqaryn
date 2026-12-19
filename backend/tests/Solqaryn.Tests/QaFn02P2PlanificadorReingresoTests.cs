using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;
using Origin = Solqaryn.Application.Services.DevolucionClientePlanificadorReingreso.Origen;
using Planner = Solqaryn.Application.Services.DevolucionClientePlanificadorReingreso;

namespace Solqaryn.Tests;

public sealed class QaFn02P2PlanificadorReingresoTests
{
    [Fact]
    public void Parcial_fifo_respeta_saldos_capas_y_costos_originales()
    {
        var tramos = Planner.Planear(
            new Origin[] { new(9, MetodoCosteoInventario.FIFO, 7, 5, 4, 10.125m),
                           new(12, MetodoCosteoInventario.FIFO, 8, 4, 1, 14.75m) }, 3);
        Assert.Collection(tramos,
            x => { Assert.Equal(9, x.AsignacionId); Assert.Equal<int?>(7, x.CapaId); Assert.Equal(1, x.Cantidad); },
            x => { Assert.Equal(12, x.AsignacionId); Assert.Equal<int?>(8, x.CapaId); Assert.Equal(2, x.Cantidad); });
        Assert.Equal(39.625m, tramos.Sum(x=>x.CostoTotal));
    }

    [Theory]
    [InlineData(MetodoCosteoInventario.PromedioPonderado)]
    [InlineData(MetodoCosteoInventario.Estandar)]
    public void Metodo_no_fifo_conserva_costo_y_no_inventa_capa(MetodoCosteoInventario metodo)
    {
        var tramo = Assert.Single(Planner.Planear(new Origin[] { new(2, metodo, null, 4, 2, 21.9m) }, 2));
        Assert.Equal(metodo, tramo.Metodo);
        Assert.Null(tramo.CapaId);
        Assert.Equal(43.8m, tramo.CostoTotal);
    }

    [Fact]
    public void No_excede_ni_confirma_parte_del_plan_si_falta_evidencia()
    {
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(
            new Origin[] { new(2, MetodoCosteoInventario.FIFO, 11, 4, 3, 21.9m) }, 2));
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(Array.Empty<Origin>(), 1));
    }

    [Fact]
    public void Rechaza_asignaciones_repetidas_danadas_o_sin_capa_fifo()
    {
        var a = new Origin(3, MetodoCosteoInventario.FIFO, 12, 5, 0, 40m);
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(new[] { a, a }, 1));
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(new[] { a with { CapaId = null } }, 1));
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(new[] { a with { CantidadYaReintegrada = 6 } }, 1));
        Assert.Throws<BusinessRuleException>(() => Planner.Planear(new[] { a with { CostoUnitarioOriginal = -1m } }, 1));
    }
}
