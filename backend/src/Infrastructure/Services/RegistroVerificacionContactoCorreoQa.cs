using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services;

public static class RegistroVerificacionContactoCorreoQa
{
    public static IServiceCollection RegistrarVerificacionContactoCorreoQa(this IServiceCollection services,
        IConfiguration cfg,bool qaAcreditado)
    {
        if(qaAcreditado&&bool.TryParse(cfg["RecuperacionCorreo:VerificacionContactoHabilitada"],out var habilitada)&&habilitada&&
            cfg["RecuperacionCorreo:Proveedor"]=="MicrosoftGraph"&&
            (CanalCorreoEnsayoQa.Configurado(cfg)||CorreoPredeterminadoQa.Acreditado(cfg,qaAcreditado)))
            return services.AddScoped<IEntregaVerificacionContacto,ColaCorreoVerificacionContacto>();
        return services.AddSingleton<IEntregaVerificacionContacto,EntregaVerificacionContactoDeshabilitada>();
    }
}
