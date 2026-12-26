// AUTH04 borrador no ejecutado.
using Xunit;
using Solqaryn.Application.Security;
namespace Solqaryn.Tests;
public sealed class ResultadoTransporteCorreoSeguridadTests
{
    [Theory,InlineData(FaseEnvioSeguridad.NoIniciado),InlineData(FaseEnvioSeguridad.Conectando),
     InlineData(FaseEnvioSeguridad.Autenticando),InlineData(FaseEnvioSeguridad.Preparado)]
    public void AntesDeTransmitir_FalloCiertoReintentoSoloTransitorio(FaseEnvioSeguridad fase)
    {
        var transitorio=EvaluadorEnvioCorreoSeguridad.Clasificar(fase,true,false);
        Assert.Equal(ResultadoEnvioSeguridad.FalloCiertoReintentable,transitorio.Resultado);
        Assert.True(transitorio.FalloCierto);Assert.True(transitorio.PuedeReintentar);
        Assert.False(EvaluadorEnvioCorreoSeguridad.Clasificar(fase,false,false).PuedeReintentar);
    }
    [Fact] public void InterrupcionDuranteData_NoReenviaSinIdempotencia()
    {
        var r=EvaluadorEnvioCorreoSeguridad.Clasificar(FaseEnvioSeguridad.Transmitiendo,true,false);
        Assert.Equal(ResultadoEnvioSeguridad.EntregaIncierta,r.Resultado);Assert.False(r.PuedeReintentar);Assert.False(r.FalloCierto);
        Assert.True(EvaluadorEnvioCorreoSeguridad.Clasificar(FaseEnvioSeguridad.Transmitiendo,true,true).PuedeReintentar);
    }
    [Fact] public void AceptadoAunqueDesconexionFalle_NoDuplica()
    {
        var r=EvaluadorEnvioCorreoSeguridad.Clasificar(FaseEnvioSeguridad.Aceptado,true,false);
        Assert.Equal(ResultadoEnvioSeguridad.AceptacionSmtp,r.Resultado);Assert.True(r.AceptadoPorServidor);Assert.False(r.PuedeReintentar);
    }
}
