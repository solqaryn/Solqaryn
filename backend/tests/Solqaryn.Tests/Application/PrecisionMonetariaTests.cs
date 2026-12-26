using System.Globalization;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Xunit;
namespace Solqaryn.Tests;

public sealed class PrecisionMonetariaTests
{
    [Fact]
    public void ReglaExplicitaDistingueMonedasConCeroYDosDecimales()
    {
        Assert.Equal(124m,PrecisionMonetaria.Redondear(123.50m,0));
        Assert.Equal(123.50m,PrecisionMonetaria.Redondear(123.50m,2));
        Assert.Equal(12.35m,PrecisionMonetaria.Redondear(12.345m,2));
        Assert.Equal(-12.35m,PrecisionMonetaria.Redondear(-12.345m,2));
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.ExigirImporte(123.50m,0));
        Assert.Equal(123.50m,PrecisionMonetaria.ExigirImporte(123.50m,2));
    }

    [Fact]
    public void NoInventaCodigoNiTruncaPrecisionNoRepresentable()
    {
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.CodigoCanonico("XX"));
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.CodigoCanonico("00X"));
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.CodigoCanonico("usd"));
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.Redondear(15.125m,3));
        Assert.Throws<BusinessRuleException>(()=>PrecisionMonetaria.ValidarRegla("<svg>",2));
        Assert.Equal("L 123.50 HNL",PrecisionMonetaria.Formato(123.5m,"HNL","L",2,CultureInfo.InvariantCulture));
    }
}
