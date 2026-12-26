using Solqaryn.Application.Common;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class VerificacionContactoPoliticaTests
{
    private static readonly DateTime Ahora=new(2026,12,26,15,0,0,DateTimeKind.Utc);
    [Fact]
    public void VigenteSoloAceptaComprobanteAutoridadValida()
    {
        var valido=VerificacionContactoPolitica.Evaluar(EstadoDesafioContacto.Pendiente,0,Ahora.AddMinutes(1),Ahora,true,true);
        Assert.True(valido.Aceptado);Assert.Equal(EstadoDesafioContacto.Verificado,valido.Estado);
        var sinAutoridad=VerificacionContactoPolitica.Evaluar(EstadoDesafioContacto.Pendiente,0,Ahora.AddMinutes(1),Ahora,false,true);
        Assert.False(sinAutoridad.Aceptado);Assert.Equal(EstadoDesafioContacto.Revocado,sinAutoridad.Estado);
        var expirado=VerificacionContactoPolitica.Evaluar(EstadoDesafioContacto.Pendiente,0,Ahora,Ahora,true,true);
        Assert.False(expirado.Aceptado);Assert.Equal(EstadoDesafioContacto.Expirado,expirado.Estado);
    }
    [Fact]
    public void ErrorConsumeIntentoYAgotaDesafioSinResetearContador()
    {
        var error=VerificacionContactoPolitica.Evaluar(EstadoDesafioContacto.Pendiente,3,Ahora.AddMinutes(1),Ahora,true,false);
        Assert.False(error.Aceptado);Assert.Equal(4,error.Intentos);Assert.Equal(EstadoDesafioContacto.Pendiente,error.Estado);
        var agotado=VerificacionContactoPolitica.Evaluar(error.Estado,error.Intentos,Ahora.AddMinutes(1),Ahora,true,false);
        Assert.Equal(5,agotado.Intentos);Assert.Equal(EstadoDesafioContacto.Agotado,agotado.Estado);
        Assert.False(VerificacionContactoPolitica.Evaluar(agotado.Estado,agotado.Intentos,Ahora.AddMinutes(1),Ahora,true,true).Aceptado);
    }
    [Theory]
    [InlineData(EstadoDesafioContacto.Verificado)]
    [InlineData(EstadoDesafioContacto.Expirado)]
    [InlineData(EstadoDesafioContacto.Revocado)]
    [InlineData(EstadoDesafioContacto.Agotado)]
    public void EstadoTerminalNoSePuedeReactivar(EstadoDesafioContacto estado)
    {
        var r=VerificacionContactoPolitica.Evaluar(estado,2,Ahora.AddMinutes(1),Ahora,true,true);
        Assert.False(r.Aceptado);Assert.Equal(estado,r.Estado);Assert.Equal(2,r.Intentos);
    }
}
