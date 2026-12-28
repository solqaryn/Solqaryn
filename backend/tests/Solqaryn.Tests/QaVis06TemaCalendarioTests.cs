using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaVis06TemaCalendarioTests
{
    private static TemaVisualDto Paleta(string primario="#0369a1")=>new(){
        ColorPrimario=primario,ColorSecundario="#075985",ColorAcento="#f97316",FondoPrincipal="#f3f7fb",FondoTarjetas="#ffffff",
        MenuLateral="#08131f",BarraSuperior="#ffffff",Encabezados="#0f172a",BotonesPrincipales=primario,
        TextoPrincipal="#111827",TextoSecundario="#5b6472",ColorExito="#059669",ColorAdvertencia="#d97706",ColorError="#dc2626",ColorInformacion="#2563eb"};
    private static TemaProgramacionEntradaDto Entrada(string ini="2027-01-01T00:00",string fin="2027-01-05T00:00",
        int prioridad=1,string zona="America/Tegucigalpa",bool activa=true,TemaVisualDto? tema=null)=>new(){
            Id=Guid.NewGuid(),Nombre="Temporada QA",InicioLocal=ini,FinLocal=fin,Prioridad=prioridad,ZonaHoraria=zona,Activa=activa,Tema=tema??Paleta()};
    private static List<TemaProgramacionDto> Norm(params TemaProgramacionEntradaDto[] p)=>TemaCalendarioPolicy.Normalizar(p.ToList(),"America/Tegucigalpa",[]);

    [Fact]public void InicioIncluidoFinExcluidoYPrioridad()
    {
        var a=Entrada();var b=Entrada("2027-01-02T00:00","2027-01-03T00:00",7,tema:Paleta("#991b1b"));
        var items=Norm(a,b);
        var inicio=DateTimeOffset.Parse("2027-01-01T06:00:00Z");
        Assert.Null(TemaCalendarioPolicy.Vigente(items,inicio.AddTicks(-1)));
        Assert.Equal(a.Id,TemaCalendarioPolicy.Vigente(items,inicio)?.Id);
        Assert.Equal(b.Id,TemaCalendarioPolicy.Vigente(items,inicio.AddDays(1))?.Id);
        Assert.Equal(a.Id,TemaCalendarioPolicy.Vigente(items,inicio.AddDays(2))?.Id);
        Assert.Null(TemaCalendarioPolicy.Vigente(items,inicio.AddDays(4)));
        Assert.Equal(inicio.AddDays(1),TemaCalendarioPolicy.ProximoCambio(items,inicio));
        Assert.Null(TemaCalendarioPolicy.ProximoCambio(items,inicio.AddDays(4)));
    }
    [Fact]public void SolapamientoIgualPrioridadRechazadoYAdyacenteValido()
    {
        Assert.Throws<BusinessRuleException>(()=>Norm(Entrada(),Entrada()));
        Assert.Equal(2,Norm(Entrada(),Entrada("2027-01-05T00:00","2027-01-06T00:00")).Count);
        Assert.Equal(2,Norm(Entrada(),Entrada(activa:false)).Count);
    }
    [Theory]
    [InlineData("2027-03-14T02:30","2027-03-15T00:00")]
    [InlineData("2027-11-07T01:30","2027-11-08T00:00")]
    public void RechazaHorasDstInexistentesYAmbiguas(string inicio,string fin)
    {
        Assert.Throws<BusinessRuleException>(()=>TemaCalendarioPolicy.Normalizar([Entrada(inicio,fin,zona:"America/New_York")],"America/New_York",[]));
    }
    [Fact]public void ZonaVigenteYVersionAnteriorNoSeReinterpretan()
    {
        var e=Entrada();var p=Norm(e);
        Assert.Throws<BusinessRuleException>(()=>TemaCalendarioPolicy.Normalizar([e],"America/New_York",[]));
        Assert.Equal(p[0].InicioUtc,TemaCalendarioPolicy.Normalizar([e],"America/New_York",p)[0].InicioUtc);
        e.InicioLocal="2027-01-01T01:00";
        Assert.Throws<BusinessRuleException>(()=>TemaCalendarioPolicy.Normalizar([e],"America/New_York",p));
    }
    [Theory]
    [InlineData("2027-01-01T00:00","2027-01-01T00:00",1)]
    [InlineData("2027-01-01T00:00","2029-01-01T00:00",1)]
    [InlineData("2027-01-01T00:00","2027-01-05T00:00",0)]
    [InlineData("no-fecha","2027-01-05T00:00",1)]
    public void RechazaRangoYPrioridadInvalidos(string i,string f,int p)=>Assert.Throws<BusinessRuleException>(()=>Norm(Entrada(i,f,p)));
    [Fact]public void RechazaHexInyeccionContrasteYLimites()
    {
        Assert.Throws<BusinessRuleException>(()=>Norm(Entrada(tema:Paleta("url(https://mal.invalid)"))));
        var t=Paleta();t.TextoPrincipal="#ffffff";
        Assert.Throws<BusinessRuleException>(()=>Norm(Entrada(tema:t)));
        var e=Entrada();
        Assert.Throws<BusinessRuleException>(()=>Norm(e,e));
        Assert.Throws<BusinessRuleException>(()=>Norm(Enumerable.Range(1,13).Select(_=>Entrada(activa:false)).ToArray()));
    }
    [Fact]public void HerenciaPreservaOverrideYCalendarioTenantTienePrecedencia()
    {
        var global=Norm(Entrada(tema:Paleta("#991b1b")))[0];
        var propio=Norm(Entrada(tema:Paleta("#166534")))[0];
        var plataforma=Paleta();
        var tenant=new TemaVisualDto{ColorPrimario="#112233"};
        var result=TemaCalendarioPolicy.Combinar(tenant,plataforma,global,null);
        Assert.Equal("#112233",result.ColorPrimario);Assert.Equal(global.Tema.ColorAcento,result.ColorAcento);
        Assert.Equal("#166534",TemaCalendarioPolicy.Combinar(tenant,plataforma,global,propio).ColorPrimario);
        Assert.Equal("#112233",TemaCalendarioPolicy.Combinar(tenant,plataforma,null,null).ColorPrimario);
        Assert.Empty(tenant.FondoPrincipal);
    }
    [Fact]public void HerenciaIncompatibleRetrocedeABaseSinMutacion()
    {
        var t=Paleta("#991b1b");t.FondoPrincipal="#121212";t.FondoTarjetas="#1d1d1d";t.TextoPrincipal="#ffffff";t.TextoSecundario="#d1d5db";t.Encabezados="#f8fafc";
        var global=Norm(Entrada(tema:t))[0];var tenant=new TemaVisualDto{TextoPrincipal="#111827"};
        var baseTema=Paleta();var result=TemaCalendarioPolicy.Combinar(tenant,baseTema,global,null);
        Assert.Equal(baseTema.FondoPrincipal,result.FondoPrincipal);
        Assert.Equal("#111827",tenant.TextoPrincipal);Assert.Equal("#121212",global.Tema.FondoPrincipal);
    }
}
