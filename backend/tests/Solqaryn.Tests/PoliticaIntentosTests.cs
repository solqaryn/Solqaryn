using Solqaryn.Domain.Security;
using Xunit;
namespace Solqaryn.Tests;
public class PoliticaIntentosTests
{
    private static readonly DateTime Ahora=new(2026,12,26,15,0,0,DateTimeKind.Utc);
    private static PoliticaIntentos P(int n=5,long ver=1)=>new(n,TimeSpan.FromMinutes(10),TimeSpan.FromMinutes(2),TimeSpan.FromHours(1),ver);
    private static EstadoIntentos E()=>new(0,null,null,0,1);
    [Theory,InlineData(3),InlineData(5),InlineData(10)]
    public void UmbralExacto_NoExtiendeBloqueo_Expira(int n)
    {
        var p=P(n);var e=E();
        for(int i=1;i<=n;i++){var r=EvaluadorIntentos.Aplicar(p,e,Ahora,false);Assert.False(r.AutorizarCredenciales);e=r.Estado;Assert.Equal(i,e.Fallos);Assert.Equal(i==n,e.BloqueadoHastaUtc.HasValue);}
        var bloqueado=e.BloqueadoHastaUtc!.Value;
        var intento=EvaluadorIntentos.Aplicar(p,e,Ahora.AddMinutes(1),false);
        Assert.False(intento.Mutado);Assert.Equal(e,intento.Estado);
        Assert.False(EvaluadorIntentos.Aplicar(p,e,bloqueado.AddTicks(-1),true).AutorizarCredenciales);
        var permitido=EvaluadorIntentos.Aplicar(p,e,bloqueado,true);
        Assert.True(permitido.AutorizarCredenciales);Assert.Null(permitido.Estado.BloqueadoHastaUtc);Assert.Equal(0,permitido.Estado.Fallos);
    }
    [Fact] public void VentanaSeReinicia_PoliticaNueva_NoExtiende()
    {
        var p=P();var e=EvaluadorIntentos.Aplicar(p,E(),Ahora,false).Estado;
        Assert.Equal(1,EvaluadorIntentos.Aplicar(p,e,Ahora.AddMinutes(10),false).Estado.Fallos);
        e=e with{Fallos=4};
        var r=EvaluadorIntentos.Aplicar(P(3,2),e,Ahora.AddSeconds(1),false);
        Assert.NotNull(r.Estado.BloqueadoHastaUtc);Assert.Equal(2,r.Estado.VersionPolitica);
        Assert.Equal(r.Estado,EvaluadorIntentos.Aplicar(P(10,3),r.Estado,Ahora.AddSeconds(2),false).Estado);
    }
    [Theory,InlineData(0),InlineData(1),InlineData(100)]
    public void PoliticaFueraDeContratoRechazada(int n)=>Assert.Throws<ArgumentException>(()=>P(n).Validar());
}
