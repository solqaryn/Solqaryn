using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class CambioMonedaBaseTests
{
    [Fact]
    public void Adopcion_expresa_de_la_misma_unidad_conserva_historicos()
    {
        var anterior=new MonedaBaseResumenDto(null,null,"HNL","HNL",2,true);
        var nueva=new MonedaBaseResumenDto(1,12,"HNL","L",2,false);
        Assert.False(CambioMonedaBase.RequiereCambioDeUnidad(anterior,nueva));
        CambioMonedaBase.ExigirCambioPermitido(anterior,nueva,true);
    }

    [Theory]
    [InlineData("HNL",0)]
    [InlineData("USD",2)]
    public void Cambio_de_unidad_bloqueado_con_datos_historicos(string codigo,int decimales)
    {
        var anterior=new MonedaBaseResumenDto(1,12,"HNL","L",2,false);
        var nueva=new MonedaBaseResumenDto(2,13,codigo,codigo,decimales,false);
        Assert.Throws<ConflictException>(()=>CambioMonedaBase.ExigirCambioPermitido(anterior,nueva,true));
        CambioMonedaBase.ExigirCambioPermitido(anterior,nueva,false);
    }

    [Fact]
    public void No_admite_codigo_libre_o_regla_sin_referencia()
    {
        Assert.Throws<BusinessRuleException>(()=>CambioMonedaBase.ExigirSinCambioLibre("HNL","USD"));
        var legado=new MonedaBaseResumenDto(null,null,"HNL","HNL",2,true);
        Assert.Throws<BusinessRuleException>(()=>CambioMonedaBase.ExigirCambioPermitido(legado,legado,false));
    }
}
