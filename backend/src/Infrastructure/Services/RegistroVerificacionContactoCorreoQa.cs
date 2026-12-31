using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services;

public static class RegistroVerificacionContactoCorreoQa
{
    public static IServiceCollection RegistrarVerificacionContactoCorreoQa(this IServiceCollection services,
        IConfiguration cfg,bool qaAcreditado)
    {
        if(qaAcreditado&&cfg.GetValue<bool>("RecuperacionCorreo:VerificacionContactoHabilitada")&&
            cfg["RecuperacionCorreo:Proveedor"]=="MicrosoftGraph")
            return services.AddScoped<IEntregaVerificacionContacto,ColaCorreoVerificacionContacto>();
        return services.AddSingleton<IEntregaVerificacionContacto,EntregaVerificacionContactoDeshabilitada>();
    }
}
