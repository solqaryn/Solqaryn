using Solqaryn.Domain.Security;
using Xunit;
namespace Solqaryn.Tests;
public sealed class DesafioRecuperacionEstadoTests
{
    private static readonly DateTime Inicio=new(2026,12,26,0,0,0,DateTimeKind.Utc);
    private static DesafioRecuperacionEstado Nuevo()=>new(EstadoRecuperacion.Pendiente,Inicio,Inicio.AddMinutes(10),null,0,1,4,7);
    [Theory,InlineData(1),InlineData(10),InlineData(15)] public void OtroContexto_NoConsume_NoAlteraIntentos(int minutos)
    {
        var original=Nuevo();
        var r=EvaluadorDesafioRecuperacion.Confirmar(original,Inicio.AddMinutes(minutos),false,true,3);
        Assert.Equal(original,r.Estado);Assert.False(r.Mutado);Assert.Equal(DecisionRecuperacion.RechazoNeutro,r.Decision);
    }
    [Fact] public void PruebaCorrecta_UnaVez_SesionRestringida()
    {
        var r=EvaluadorDesafioRecuperacion.Confirmar(Nuevo(),Inicio.AddMinutes(1),true,true,5);
        Assert.Equal(DecisionRecuperacion.EmitirSesionRestringida,r.Decision);Assert.Equal(EstadoRecuperacion.Consumido,r.Estado.Estado);
        var replay=EvaluadorDesafioRecuperacion.Confirmar(r.Estado,Inicio.AddMinutes(1),true,true,5);
        Assert.Equal(DecisionRecuperacion.RechazoNeutro,replay.Decision);Assert.False(replay.Mutado);Assert.Equal(r.Estado,replay.Estado);
    }
    [Fact] public void ExpiracionExacta_NoSesion()
    {
        var r=EvaluadorDesafioRecuperacion.Confirmar(Nuevo(),Inicio.AddMinutes(10),true,true,5);
        Assert.Equal(EstadoRecuperacion.Expirado,r.Estado.Estado);Assert.Equal(DecisionRecuperacion.RechazoNeutro,r.Decision);
    }
    [Theory,InlineData(3),InlineData(5),InlineData(10)] public void AgotamientoExacto_NoSeReabre(int limite)
    {
        var s=Nuevo();
        for(int i=0;i<limite;i++)s=EvaluadorDesafioRecuperacion.Confirmar(s,Inicio.AddMinutes(1),true,false,limite).Estado;
        Assert.Equal(limite,s.Fallos);Assert.Equal(EstadoRecuperacion.Agotado,s.Estado);
        Assert.False(EvaluadorDesafioRecuperacion.Confirmar(s,Inicio.AddMinutes(2),true,true,limite).Mutado);
    }
    [Fact] public void ReemisionInvalidaAnterior()
    {
        var invalido=EvaluadorDesafioRecuperacion.Invalidar(Nuevo(),Inicio.AddMinutes(2));
        Assert.Equal(EstadoRecuperacion.Invalidado,invalido.Estado);
        Assert.Equal(DecisionRecuperacion.RechazoNeutro,EvaluadorDesafioRecuperacion.Confirmar(invalido,Inicio.AddMinutes(3),true,true,3).Decision);
    }
}
