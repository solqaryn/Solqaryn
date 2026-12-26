using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>Valores matemáticos sintéticos; no representan documento o titular real.</summary>
public sealed class NormalizacionDocumentoPaisTests
{
    [Fact]
    public void ConservaCerosYNormalizaSeparadoresAutorizados()
        => Assert.Equal("AB0012",NormalizacionDocumentoPais.Normalizar("ab-0012",6,6,"AANNNN","-",null,true));

    [Theory]
    [InlineData("AB.0012")]
    [InlineData("ÁB-0012")]
    [InlineData("AB-００１２")]
    [InlineData("AB-012")]
    [InlineData("12-AB00")]
    public void RechazaFormatoNoAcreditado(string valor)
        => Assert.Throws<BusinessRuleException>(()=>NormalizacionDocumentoPais.Normalizar(valor,6,6,"AANNNN","-",null,true));

    [Fact]
    public void OpcionalNoInfiereIdentidad()
    {
        Assert.Null(NormalizacionDocumentoPais.Normalizar(null,1,30,"","",null,false));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionDocumentoPais.Normalizar(null,1,30,"","",null,true));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionDocumentoPais.Normalizar("123",1,30,"","", "UNKNOWN",false));
    }

    [Fact]
    public void LuhnSoloSiReglaExplicita()
    {
        Assert.Equal("1230",NormalizacionDocumentoPais.Normalizar("1230",4,4,"NNNN","","LUHN_DECIMAL",true));
        Assert.Equal("1231",NormalizacionDocumentoPais.Normalizar("1231",4,4,"NNNN","",null,true));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionDocumentoPais.Normalizar("1231",4,4,"NNNN","","LUHN_DECIMAL",true));
    }

    [Fact]
    public void MascaraProtegeInclusoValoresCortos()
    {
        Assert.Equal("****",NormalizacionDocumentoPais.Enmascarar("123"));
        Assert.Equal("**0012",NormalizacionDocumentoPais.Enmascarar("AB0012"));
    }
}
