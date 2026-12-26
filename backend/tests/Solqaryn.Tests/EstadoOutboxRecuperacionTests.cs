// AUTH-03: candidato local, pendiente de validación causal en QA.
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Xunit;
namespace Solqaryn.Tests;
public sealed class EstadoOutboxRecuperacionTests
{
    static readonly DateTime T=new(2026,12,26,0,0,0,DateTimeKind.Utc);
    static readonly TimeSpan Lease=TimeSpan.FromSeconds(30);
    static EstadoOutboxRecuperacion Nuevo()=>new(EstadoEntregaRecuperacion.Pendiente,0,1,null,null,T,T.AddMinutes(5),null);
    [Fact] public void UnSoloLeaseActivo_YAutoridad()
    {
        Guid id=Guid.NewGuid();
        var a=EvaluadorOutboxRecuperacion.Adjudicar(Nuevo(),T,id,true,true,3,Lease);
        Assert.True(a.PuedeEntregar);Assert.Equal(1,a.Estado.Intentos);
        Assert.False(EvaluadorOutboxRecuperacion.Adjudicar(a.Estado,T,Guid.NewGuid(),true,true,3,Lease).Mutado);
        Assert.False(EvaluadorOutboxRecuperacion.Resultado(a.Estado,T,id,false,true,true,true,3,Lease).Mutado);
        Assert.False(EvaluadorOutboxRecuperacion.Resultado(a.Estado,T,Guid.NewGuid(),true,true,true,true,3,Lease).Mutado);
    }
    [Fact] public void TimeoutSinIdempotencia_NoReenvio()
    {
        var a=EvaluadorOutboxRecuperacion.Adjudicar(Nuevo(),T,Guid.NewGuid(),true,false,3,Lease);
        var b=EvaluadorOutboxRecuperacion.Adjudicar(a.Estado,T+Lease,Guid.NewGuid(),true,false,3,Lease);
        Assert.False(b.PuedeEntregar);Assert.Equal(EstadoEntregaRecuperacion.FalloTerminal,b.Estado.Estado);
        Assert.Equal(1,b.Estado.Intentos);Assert.Null(b.Estado.LeaseId);
    }
    [Fact] public void ProveedorIdempotente_PuedeRecuperarLeaseExpirado()
    {
        var a=EvaluadorOutboxRecuperacion.Adjudicar(Nuevo(),T,Guid.NewGuid(),true,true,3,Lease);
        Guid nuevo=Guid.NewGuid();
        var b=EvaluadorOutboxRecuperacion.Adjudicar(a.Estado,T+Lease,nuevo,true,true,3,Lease);
        Assert.True(b.PuedeEntregar);Assert.Equal(2,b.Estado.Intentos);Assert.Equal(nuevo,b.Estado.LeaseId);
        Assert.False(EvaluadorOutboxRecuperacion.Resultado(b.Estado,T+Lease,a.Estado.LeaseId!.Value,true,true,true,true,3,Lease).Mutado);
        var c=EvaluadorOutboxRecuperacion.Resultado(b.Estado,T+Lease,nuevo,true,true,true,true,3,Lease);
        Assert.Equal(EstadoEntregaRecuperacion.Entregada,c.Estado.Estado);Assert.Null(c.Estado.LeaseId);
        Assert.False(EvaluadorOutboxRecuperacion.Adjudicar(c.Estado,T+Lease,Guid.NewGuid(),true,true,3,Lease).Mutado);
    }
    [Fact] public void SinAutoridad_NoAdjudicarNiCerrar()
    {
        var a=EvaluadorOutboxRecuperacion.Adjudicar(Nuevo(),T.AddMinutes(5),Guid.NewGuid(),false,true,3,Lease);
        Assert.False(a.Mutado);Assert.Equal(Nuevo(),a.Estado);
    }
}
