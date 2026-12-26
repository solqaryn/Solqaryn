using Solqaryn.Domain.Security;
using Xunit;
namespace Solqaryn.Tests;
public sealed class RecuperacionLimitesTests
{
    private static readonly DateTime Reloj=new(2026,12,26,0,0,0,DateTimeKind.Utc);
    private static PoliticaIntentos Politica()=>new(5,TimeSpan.FromMinutes(10),TimeSpan.FromMinutes(2),TimeSpan.FromHours(1),1);
    [Fact] public void CooldownBloqueaReemisionSinExtender()
    {
        var p=Politica();var e=new EstadoIntentos(0,null,null,0,1);
        Assert.True(RecuperacionLimites.PuedeEmitir(p,e,Reloj,null));
        var primera=RecuperacionLimites.ContarEmision(p,e,Reloj);
        Assert.False(RecuperacionLimites.PuedeEmitir(p,primera.Estado,Reloj.AddMinutes(1),Reloj));
        Assert.True(RecuperacionLimites.PuedeEmitir(p,primera.Estado,Reloj.AddMinutes(2),Reloj));
        Assert.Equal(1,primera.Estado.Fallos);
    }
    [Fact] public void SolicitudTrasQuinta_BloqueoExacto_SeparadoDeComprobante()
    {
        var p=Politica();var e=new EstadoIntentos(0,null,null,0,1);
        var proof=new EstadoIntentos(2,Reloj,null,0,1);
        for(int n=0;n<5;n++)e=RecuperacionLimites.ContarEmision(p,e,Reloj.AddMinutes(n*2)).Estado;
        Assert.Equal(5,e.Fallos);Assert.NotNull(e.BloqueadoHastaUtc);
        Assert.False(RecuperacionLimites.PuedeEmitir(p,e,Reloj.AddMinutes(9),Reloj.AddMinutes(8)));
        var result=RecuperacionLimites.ContarComprobante(p,proof,Reloj.AddMinutes(9),true);
        Assert.True(result.AutorizarCredenciales);Assert.Equal(0,result.Estado.Fallos);
        Assert.Equal(5,e.Fallos); // no reset de solicitud (otro propósito)
    }
}
