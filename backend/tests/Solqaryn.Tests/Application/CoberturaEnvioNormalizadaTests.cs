using Solqaryn.Domain.ValueObjects;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class CoberturaEnvioNormalizadaTests
{
    [Fact] public void No_confunde_paises_con_mismos_nombres()
    {
        var d=new DireccionGeograficaSnapshot(1,"XX","QA",2,"Centro",3,"Ciudad",null,null,null,new[]{9,2});
        Assert.True(new CoberturaEnvioNormalizada(1,9,null,null,null,false).Coincide(d,null));
        Assert.False(new CoberturaEnvioNormalizada(2,9,null,null,null,false).Coincide(d,null));
        Assert.False(new CoberturaEnvioNormalizada(1,9,4,null,null,false).Coincide(d,null));
        Assert.False(new CoberturaEnvioNormalizada(null,null,null,null,null,false).Coincide(d,null));
        Assert.True(new CoberturaEnvioNormalizada(null,null,null,null,null,true).Coincide(d,null));
    }
    [Fact] public void Acepta_pais_solo_y_rechaza_localidad_sin_division()
    {
        DireccionGeograficaSnapshot.ValidarForma(new(1,null,null,null,null,null));
        Assert.Throws<InvalidOperationException>(()=>DireccionGeograficaSnapshot.ValidarForma(new(1,null,3,null,null,null)));
        Assert.Throws<InvalidOperationException>(()=>new CoberturaEnvioNormalizada(1,2,null,null,null,true).Validar());
    }
}
