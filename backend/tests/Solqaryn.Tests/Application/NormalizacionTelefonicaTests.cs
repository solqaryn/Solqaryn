using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests;
public sealed class NormalizacionTelefonicaTests
{
    // Reglas sintéticas deliberadas; ningún contacto ni recurso público es consultado.
    private static readonly RangoTelefonicoDto[] Uno=[new("2",8,8,"0")];
    private static readonly RangoTelefonicoDto[] Dos=[new("8",9,9,null)];
    [Theory]
    [InlineData("21234567")]
    [InlineData("021234567")]
    [InlineData("+7721234567")]
    [InlineData("+77 (2123) 4567")]
    public void NormalizaNacionalEInternacionalNoDuplicaPrefijo(string entrada)
        => Assert.Equal("+7721234567",NormalizacionTelefonica.Normalizar(entrada,"77",Uno,true));

    [Theory]
    [InlineData("77+21234567")]
    [InlineData("+77021234567")]
    [InlineData("+5521234567")]
    [InlineData("+777721234567")]
    [InlineData("2123456")]
    [InlineData("２1234567")]
    [InlineData("21234567 ext 1")]
    [InlineData("(21234567")]
    [InlineData("21234567)")]
    [InlineData("0000000000000000")]
    public void RechazaEntradaNoValida(string entrada)
        => Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.Normalizar(entrada,"77",Uno,true));

    [Fact]
    public void PrefijoCompartidoNoIdentificaPaisNiAdmiteOtraRegla()
    {
        Assert.Equal("+77812345678",NormalizacionTelefonica.Normalizar("812345678","77",Dos,true));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.Normalizar("+7721234567","77",Dos,true));
    }

    [Fact]
    public void ConservaCeroSignificativoYRechazaInterpretacionAmbigua()
    {
        RangoTelefonicoDto[] cero=[new("0",9,9,null)];
        Assert.Equal("+55012345678",NormalizacionTelefonica.Normalizar("012345678","55",cero,true));
        Assert.Equal("+55012345678",NormalizacionTelefonica.Normalizar("+55012345678","55",cero,true));
        RangoTelefonicoDto[] ambiguo=[new("0",9,9,"0"),new("2",8,8,"0")];
        Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.Normalizar("021234567","77",ambiguo,true));
    }
    [Fact]
    public void OpcionalNoInventaValorYReglaDuplicadaRechazada()
    {
        Assert.Null(NormalizacionTelefonica.Normalizar(null,"77",Uno,false));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.Normalizar(null,"77",Uno,true));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.ValidarRegla("77",[Uno[0],Uno[0]]));
        Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.ValidarRegla("77",[new("",1,int.MaxValue,null)]));
    }
}
