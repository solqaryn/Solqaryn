using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class RegistroVerificacionContactoCorreoQaTests
{
    [Theory]
    [InlineData(false,true,"MicrosoftGraph",false)]
    [InlineData(true,false,"MicrosoftGraph",false)]
    [InlineData(true,true,"Smtp",false)]
    [InlineData(true,true,"MicrosoftGraph",true)]
    public void SoloQaAcreditadoOptInGraphRegistraColaSinTransporte(bool qa,bool flag,string proveedor,bool esperado)
    {
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["EnsayoCorreoQa:Activo"]="true",
            ["RecuperacionCorreo:VerificacionContactoHabilitada"]=flag.ToString(),
            ["RecuperacionCorreo:Proveedor"]=proveedor
        }).Build();
        var servicios=new ServiceCollection();
        servicios.RegistrarVerificacionContactoCorreoQa(cfg,qa);
        var desc=Assert.Single(servicios,x=>x.ServiceType==typeof(IEntregaVerificacionContacto));
        Assert.Equal(esperado?typeof(ColaCorreoVerificacionContacto):typeof(EntregaVerificacionContactoDeshabilitada),desc.ImplementationType);
        Assert.Equal(esperado?ServiceLifetime.Scoped:ServiceLifetime.Singleton,desc.Lifetime);
        Assert.DoesNotContain(servicios,x=>x.ServiceType==typeof(ITransporteCorreoRecuperacion));
    }
}
