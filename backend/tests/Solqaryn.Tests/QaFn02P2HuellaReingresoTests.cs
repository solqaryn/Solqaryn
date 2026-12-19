using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2HuellaReingresoTests
{
    private static ReingresoFisicoDevolucionCliente Nueva(MetodoCosteoInventario metodo=MetodoCosteoInventario.FIFO,
        int? capaOrigen=9,int? capaEntrada=12) =>
        ReingresoFisicoDevolucionCliente.Crear(7, 2, 3, 4, 5, 6, 8, 21, true, metodo, capaOrigen, capaEntrada, 2, 12.125m);

    [Fact]
    public void Conserva_entrada_salida_capa_y_destino_de_cuarentena()
    {
        var huella=Nueva();
        Assert.Equal(7, huella.EmpresaId);
        Assert.Equal(3, huella.MovimientoSalidaId);
        Assert.Equal(5, huella.MovimientoEntradaId);
        Assert.Equal<int?>(9, huella.CapaCostoOriginalId);
        Assert.Equal<int?>(12, huella.CapaCostoReingresoId);
        Assert.Equal<int?>(21, huella.UbicacionDestinoId);
        Assert.Equal(12.125m, huella.CostoUnitarioOriginal);
        Assert.True(huella.EnCuarentena);
    }

    [Fact]
    public void Reintento_de_mismo_reverso_es_idempotente_actualizarlo_no()
    {
        var huella=Nueva();
        Assert.Throws<InvalidOperationException>(()=>huella.RegistrarReversion(5));
        huella.RegistrarReversion(22);
        huella.RegistrarReversion(22);
        Assert.Throws<InvalidOperationException>(()=>huella.RegistrarReversion(23));
        Assert.Equal<int?>(22,huella.MovimientoReversionId);
    }

    [Fact]
    public void No_inventa_capas_ni_pierde_relacion_fifo()
    {
        Assert.Throws<InvalidOperationException>(()=>Nueva(capaEntrada:null));
        Assert.Throws<InvalidOperationException>(()=>Nueva(capaEntrada:9));
        Assert.Throws<InvalidOperationException>(()=>Nueva(MetodoCosteoInventario.Estandar));
        Assert.Null(Nueva(MetodoCosteoInventario.PromedioPonderado,null,null).CapaCostoReingresoId);
    }
}
