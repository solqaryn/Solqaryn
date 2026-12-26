using Solqaryn.Domain.ValueObjects;
using Xunit;

namespace Solqaryn.Tests.Application;
public sealed class PresentacionRegionalTests
{
    [Fact]
    public void Presentacion_conserva_codigo_precision_e_instante()
    {
        var es=new PresentacionRegional("es-ES","Europe/Madrid");
        var en=new PresentacionRegional("en-US","America/New_York");
        Assert.Equal("1.234,50 HNL",es.Importe(1234.5m,"HNL",2));
        Assert.Equal("1,234.50 HNL",en.Importe(1234.5m,"HNL",2));
        Assert.Equal("1,234 JPY",en.Importe(1234m,"JPY",0));
        var instante=DateTimeOffset.Parse("2026-01-01T03:00:00+00:00");
        Assert.Contains("+01:00",es.Instante(instante));
        Assert.Contains("-05:00",en.Instante(instante));
        Assert.Throws<ArgumentException>(()=>new PresentacionRegional("es","Europe/Madrid"));
        Assert.Throws<ArgumentException>(()=>new PresentacionRegional("en-US","Eastern Standard Time"));
        Assert.Throws<ArgumentException>(()=>es.Importe(1m,"",2));
    }
    [Theory]
    [InlineData("1.25",true)]
    [InlineData("1,25",false)]
    [InlineData("1,000.25",false)]
    [InlineData("1e3",false)]
    public void Intercambio_decimal_no_confunde_separadores(string texto,bool valido)
    {
        Assert.Equal(valido,PresentacionRegional.TryDecimalIntercambio(texto,out var monto));
        if(valido)Assert.Equal(1.25m,monto);
    }
}
