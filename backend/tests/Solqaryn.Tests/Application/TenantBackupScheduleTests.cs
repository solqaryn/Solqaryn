using Solqaryn.Domain.Entities;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class TenantBackupScheduleTests
{
    private static readonly DateTime Now=new(2026,12,25,19,0,0,DateTimeKind.Utc);
    [Fact]
    public void SemanaEstableYAgendaNoDuplicaPeriodo()
    {
        var a=new AgendaRespaldoEmpresa(12,5,20,true);
        var monday=new DateTime(2026,12,21,0,0,0,DateTimeKind.Utc);
        Assert.Equal(monday,AgendaRespaldoEmpresa.Periodo(Now));
        Assert.Equal(new DateTime(2026,12,25,20,0,0,DateTimeKind.Utc),a.Vencimiento(Now));
        var v=a.Version;a.Configurar(6,3,true);Assert.NotEqual(v,a.Version);
        Assert.Equal(monday,new TrabajoRespaldoEmpresa(12,Now).PeriodoUtc);
    }
    [Fact]
    public void LeaseConcurrenteAjenoOVencidoNoPuedeCompletar()
    {
        var t=new TrabajoRespaldoEmpresa(12,Now);var lease=t.Tomar(Now,TimeSpan.FromMinutes(5));t.PrepararCifrado(lease,Now,"v1");
        Assert.Throws<InvalidOperationException>(()=>t.Tomar(Now.AddMinutes(1),TimeSpan.FromMinutes(5)));
        Assert.Throws<InvalidOperationException>(()=>t.Completar("ajeno",Now.AddMinutes(1),10,new string('a',64),"v1",Now.AddDays(7)));
        Assert.Throws<InvalidOperationException>(()=>t.Completar(lease,Now.AddMinutes(5),10,new string('a',64),"v1",Now.AddDays(7)));
        var next=t.Tomar(Now.AddMinutes(5),TimeSpan.FromMinutes(5));
        Assert.Throws<InvalidOperationException>(()=>t.PrepararCifrado(next,Now.AddMinutes(6),"v2"));
        t.Completar(next,Now.AddMinutes(6),10,new string('a',64),"v1",Now.AddDays(7));
        Assert.Equal(EstadoRespaldoEmpresa.Disponible,t.Estado);Assert.Null(t.Lease);
        Assert.Throws<InvalidOperationException>(()=>t.Vencer(Now));t.Vencer(Now.AddDays(7));Assert.Equal(EstadoRespaldoEmpresa.Vencido,t.Estado);t.ConfirmarRetiro(Now.AddDays(7));Assert.Equal(Now.AddDays(7),t.ArchivoEliminadoUtc);
    }
    [Fact]
    public void TercerLeaseSoloPermiteConciliacionNoCuartoIntento()
    {
        var t=new TrabajoRespaldoEmpresa(12,Now);var lease=t.Tomar(Now,TimeSpan.FromMinutes(1));
        t.PrepararCifrado(lease,Now,"v1");
        t.Tomar(Now.AddMinutes(1),TimeSpan.FromMinutes(1));
        t.Tomar(Now.AddMinutes(2),TimeSpan.FromMinutes(1));
        Assert.Throws<InvalidOperationException>(()=>t.Tomar(Now.AddMinutes(3),TimeSpan.FromMinutes(1)));
        var final=t.TomarParaConciliar(Now.AddMinutes(3),TimeSpan.FromMinutes(1));
        Assert.Equal(3,t.Intentos);t.Completar(final,Now.AddMinutes(3),10,new string('a',64),"v1",Now.AddDays(1));
        Assert.Equal(EstadoRespaldoEmpresa.Disponible,t.Estado);
    }
    [Fact]
    public void AgotadoSinArchivoFinalNoSigueEnProceso()
    {
        var t=new TrabajoRespaldoEmpresa(12,Now);
        t.Tomar(Now,TimeSpan.FromMinutes(1));t.Tomar(Now.AddMinutes(1),TimeSpan.FromMinutes(1));t.Tomar(Now.AddMinutes(2),TimeSpan.FromMinutes(1));
        Assert.Throws<InvalidOperationException>(()=>t.AgotarLease(Now.AddMinutes(2)));
        t.AgotarLease(Now.AddMinutes(3));Assert.Equal(EstadoRespaldoEmpresa.Fallido,t.Estado);Assert.Null(t.Lease);
    }
}
