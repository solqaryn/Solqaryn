using Solqaryn.Domain.Services;
using Xunit;
using Liquidacion = Solqaryn.Domain.Services.LiquidacionNotaCreditoCliente;

namespace Solqaryn.Tests;

public sealed class QaFn02NotaCreditoClienteSaldoTests
{
    [Theory]
    [InlineData("100.005","100.01")]
    [InlineData("100.004","100.00")]
    [InlineData("0.005","0.01")]
    public void EmisionRedondeaUnaVez(string importe, string esperado)
    {
        Assert.Equal(Parse(esperado), Liquidacion.NormalizarEmision(Parse(importe)));
    }

    [Fact]
    public void NotaSubcentavoNoGeneraSaldo()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Liquidacion.NormalizarEmision(0.0049m));
    }

    [Fact]
    public void TopeDeEmisionEsAcumuladoYAdmiteElLimiteExacto()
    {
        Liquidacion.ValidarEmision(100m, 60m, 40m);
        Assert.Throws<InvalidOperationException>(() => Liquidacion.ValidarEmision(100m, 60m, 40.01m));
    }

    [Fact]
    public void AplicacionParcialYTotalNoNacenComoCobroYSeReviertenDesdeElLibro()
    {
        var inicial = Liquidacion.ConciliarFactura(100m, 35m, 0m);
        var nota = Liquidacion.ConciliarNota(80m, 0m);
        Liquidacion.ValidarAplicacion(nota, inicial, 25m, "HNL", "HNL");
        var intermedio = Liquidacion.ConciliarFactura(100m, 35m, 25m);
        Assert.Equal(40m, intermedio.Pendiente);
        Liquidacion.ValidarAplicacion(Liquidacion.ConciliarNota(80m, 25m), intermedio, 40m, "HNL", "HNL");
        var final = Liquidacion.ConciliarFactura(100m, 35m, 65m);
        Assert.Equal(0m, final.Pendiente);
        Assert.Equal(35m, final.Cobrado);
        Assert.Equal(15m, Liquidacion.ConciliarNota(80m, 65m).Disponible);
        Assert.Equal(inicial, Liquidacion.ConciliarFactura(100m, 35m, 0m));
        Assert.Equal(nota, Liquidacion.ConciliarNota(80m, 0m));
    }

    [Fact]
    public void FacturaPagadaNoAbsorbeUnaNotaNiFabricaUnReembolso()
    {
        var pagada = Liquidacion.ConciliarFactura(100m, 100m, 0m);
        var nota = Liquidacion.ConciliarNota(30m, 0m);
        Liquidacion.ValidarEmision(100m, 0m, 30m);
        Assert.Throws<InvalidOperationException>(() => Liquidacion.ValidarAplicacion(nota, pagada, 0.01m, "HNL", "HNL"));
        Assert.Equal(30m, nota.Disponible);
        Assert.Equal(100m, pagada.Cobrado);
        Assert.Equal(0m, pagada.Pendiente);
    }

    [Fact]
    public void ExcesoMonedaAjenaYFraccionesPersistidasNoSeAceptan()
    {
        var factura = Liquidacion.ConciliarFactura(100m, 0m, 0m);
        var nota = Liquidacion.ConciliarNota(20m, 0m);
        Assert.Throws<InvalidOperationException>(() => Liquidacion.ValidarAplicacion(nota, factura, 20.01m, "HNL", "HNL"));
        Assert.Throws<InvalidOperationException>(() => Liquidacion.ValidarAplicacion(nota, factura, 1m, "USD", "HNL"));
        Assert.Throws<InvalidOperationException>(() => Liquidacion.ConciliarFactura(100m, 65m, 35.01m));
        Assert.Throws<ArgumentOutOfRangeException>(() => Liquidacion.ValidarAplicacion(nota, factura, 1.005m, "HNL", "HNL"));
    }

    private static decimal Parse(string value) => decimal.Parse(value, System.Globalization.CultureInfo.InvariantCulture);
}
