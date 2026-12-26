using Solqaryn.Domain.ValueObjects;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class ConversionMonetariaTests
{
    private static readonly DateTime Desde=new(2026,12,1,0,0,0,DateTimeKind.Utc);
    private static readonly CotizacionFxVersion Tasa=new(4,1,2,8,2.535m,Desde,Desde.AddDays(1));

    [Fact] public void Conversion_de_entera_a_dos_decimales()
    {
        var s=ConversionMonetariaSnapshot.Crear(Tasa,1,2,3,0,2,Desde);
        Assert.Equal(7.61m,s.ImporteDestino);
        Assert.Equal(3,s.ImporteOrigen);
        Assert.Equal(4,s.TasaId);
    }
    [Fact] public void No_convierte_tasa_vencida_o_inversa()
    {
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa,1,2,3,0,2,Desde.AddDays(1)));
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa,2,1,3,0,2,Desde));
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa,1,2,1.5m,0,2,Desde));
    }
    [Fact] public void Rechaza_importes_fuera_de_decimal_18_2_y_destino_no_representable()
    {
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa,1,2,10000000000000000m,0,2,Desde));
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa,1,2,9999999999999999m,0,2,Desde));
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa with {DestinoPorOrigen=0.0000000001m},1,2,1,0,2,Desde));
    }

    [Fact] public void Redondeo_destino_entero_es_explicito_y_mayor_a_cero()
    {
        var s=ConversionMonetariaSnapshot.Crear(Tasa,1,2,1m,2,0,Desde);
        Assert.Equal(3m,s.ImporteDestino);
        Assert.Equal(0,s.DecimalesDestino);
        Assert.Throws<InvalidOperationException>(()=>ConversionMonetariaSnapshot.Crear(Tasa with {DestinoPorOrigen=0.49m},1,2,1,2,0,Desde));
    }
    [Theory]
    [InlineData("1e3")][InlineData("1,25")][InlineData(" 1")][InlineData("1.")][InlineData(".5")]
    [InlineData("0")][InlineData("-1")][InlineData("12345678901")][InlineData("1.00000000001")]
    public void Rechaza_tasa_que_no_es_decimal_exacto(string entrada)=>
        Assert.False(DecimalIntercambioFx.TryParse(entrada,10,10,out _));
    [Fact] public void Intercambio_no_pierde_precision_en_json()
    {
        const string original="9999999999.1234567891";
        Assert.True(DecimalIntercambioFx.TryParse(original,10,10,out var numero));
        Assert.Equal(original,DecimalIntercambioFx.Formatear(numero));
    }
    [Fact] public void Tasa_posterior_no_reescribe_snapshot()
    {
        var s=ConversionMonetariaSnapshot.Crear(Tasa,1,2,3,0,2,Desde);
        var nueva=ConversionMonetariaSnapshot.Crear(Tasa with {TasaId=5,DestinoPorOrigen=3m},1,2,3,0,2,Desde);
        Assert.Equal(7.61m,s.ImporteDestino);
        Assert.Equal(9m,nueva.ImporteDestino);
        Assert.Equal(2.535m,s.Tasa);
    }
}
