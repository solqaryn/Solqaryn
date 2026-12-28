using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public class QaVis05TemaContrasteTests
{
    [Fact]
    public void RatiosUsanPrecisionSinRedondear()
    {
        Assert.Equal(21d,TemaContrastePolicy.Ratio("#fff","#000")!.Value, 8);
        Assert.Equal(1d,TemaContrastePolicy.Ratio("#abc","#aabbcc")!.Value, 8);
        Assert.Null(TemaContrastePolicy.Ratio("url(invalida)","#fff"));
        Assert.InRange(TemaContrastePolicy.Ratio("#6b7280","#f3f7fb")!.Value, 4.49, 4.499);
    }

    [Theory]
    [InlineData("#f3f7fb","#ffffff","#111827","#69717d","#0f172a")]
    [InlineData("#121212","#1d1d1d","#ffffff","#d1d5db","#f8fafc")]
    [InlineData("#ffffff","#000000","#757575","#757575","#757575")]
    [InlineData("#fffaf0","#ffffff","#111827","#5b6472","#0f172a")]
    public void AceptaParesSemanticosAA(string fondo,string tarjeta,string texto,string secundario,string encabezado)
    {
        var dto=new TemaVisualDto { FondoPrincipal=fondo,FondoTarjetas=tarjeta,TextoPrincipal=texto,TextoSecundario=secundario,Encabezados=encabezado };
        TemaContrastePolicy.Validar(dto);
        Assert.Equal(texto,dto.TextoPrincipal);
    }

    [Fact]
    public void RechazaTextoInlegibleYConservaValores()
    {
        var dto=new TemaVisualDto { FondoPrincipal="#fff",FondoTarjetas="#fff",TextoPrincipal="#fff",TextoSecundario="#111",Encabezados="#111" };
        Assert.Throws<BusinessRuleException>(()=>TemaContrastePolicy.Validar(dto));
        Assert.Equal("#fff",dto.TextoPrincipal);
    }

    [Fact]
    public void PredeterminadoNoRequiereSustitucionDeTexto()
    {
        var t=new TemaVisual();
        TemaContrastePolicy.Validar(new TemaVisualDto { FondoPrincipal=t.FondoPrincipal,FondoTarjetas=t.FondoTarjetas,TextoPrincipal=t.TextoPrincipal,TextoSecundario=t.TextoSecundario,Encabezados=t.Encabezados });
    }
}
