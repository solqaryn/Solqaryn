using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCom01VitrinaTests
{
    private static GuardarCampanaVitrinaDto Entrada()=>new(0,TipoSeccionVitrina.Oferta,
        EstadoCampanaVitrina.Borrador,ModoCampanaVitrina.Manual," Campaña QA ",1,5,null,null,[3,1],[2]);

    [Fact]public void NormalizaYNoReformulaPrecio()
    {
        var dto=CampanaVitrinaPolicy.Normalizar(Entrada());
        Assert.Equal("Campaña QA",dto.Titulo);
        Assert.Equal(new[]{1,3},dto.Productos);
        Assert.DoesNotContain(typeof(GuardarCampanaVitrinaDto).GetProperties(),p=>
            p.Name.Contains("Precio",StringComparison.OrdinalIgnoreCase)||p.Name.Contains("Porcentaje",StringComparison.OrdinalIgnoreCase));
        Assert.Equal(new[]{5,3,2},CampanaVitrinaPolicy.LimitarSinDuplicados([5,3,5,2,3,1],3));
    }
    [Theory]
    [InlineData(1)] [InlineData(2)] [InlineData(3)] [InlineData(4)] [InlineData(5)] [InlineData(6)]
    public void SeisTiposAceptados(int tipo)
    {
        var e=Entrada() with{Tipo=(TipoSeccionVitrina)tipo};
        if(tipo==6)e=e with{Modo=ModoCampanaVitrina.Automatico,RankingDias=30,
            RankingCanal=CanalRankingVitrina.Todos,RankingCriterio=CriterioRankingVitrina.Unidades};
        Assert.Equal((TipoSeccionVitrina)tipo,CampanaVitrinaPolicy.Normalizar(e).Tipo);
    }

    [Fact]public void RechazaEnumTituloLimitesDuplicadosYReferenciasInvalidas()
    {
        foreach(var d in new[]{
            Entrada() with{Tipo=(TipoSeccionVitrina)0},Entrada() with{Estado=(EstadoCampanaVitrina)99},
            Entrada() with{Modo=(ModoCampanaVitrina)0},Entrada() with{Titulo=" "},
            Entrada() with{Titulo=new string('a',81)},Entrada() with{Titulo="a\nb"},
            Entrada() with{Prioridad=0},Entrada() with{Prioridad=101},Entrada() with{Limite=0},Entrada() with{Limite=51},
            Entrada() with{Version=-1},Entrada() with{Productos=[1,1]},Entrada() with{Categorias=[0]},
            Entrada() with{Productos=Enumerable.Range(1,101).ToArray()},
            Entrada() with{Estado=EstadoCampanaVitrina.Publicada,Productos=[],Categorias=[]}})
            Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(d));
    }
    [Fact]public void VigenciaUtcInicioIncluidoFinalExcluidoYEstados()
    {
        var inicio=DateTimeOffset.Parse("2027-01-01T00:00:00-06:00");
        var d=CampanaVitrinaPolicy.Normalizar(Entrada() with{Inicio=inicio,Fin=inicio.AddHours(1)});
        Assert.Equal(TimeSpan.Zero,d.Inicio!.Value.Offset);
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(Entrada() with{Inicio=inicio,Fin=inicio}));
        var f=new CampanaVitrina{Estado=EstadoCampanaVitrina.Publicada,InicioUtc=d.Inicio.Value.UtcDateTime,FinUtc=d.Fin!.Value.UtcDateTime};
        Assert.False(CampanaVitrinaPolicy.Vigente(f,f.InicioUtc.Value.AddTicks(-1)));
        Assert.True(CampanaVitrinaPolicy.Vigente(f,f.InicioUtc.Value));
        Assert.False(CampanaVitrinaPolicy.Vigente(f,f.FinUtc.Value));
        foreach(var estado in new[]{EstadoCampanaVitrina.Borrador,EstadoCampanaVitrina.Pausada})
        {f.Estado=estado;Assert.False(CampanaVitrinaPolicy.Vigente(f,f.InicioUtc.Value));}
    }
}
