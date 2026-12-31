using Microsoft.Extensions.Configuration;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Correo permanente: únicamente QA acreditado, opt-in explícito y claves válidas.</summary>
internal static class CorreoPredeterminadoQa
{
    internal static bool Acreditado(IConfiguration cfg,bool qaAcreditado)
    {
        if (!qaAcreditado || CanalCorreoEnsayoQa.Configurado(cfg) ||
            cfg["RecuperacionCorreo:Proveedor"]!="MicrosoftGraph" ||
            !Activo(cfg,"RecuperacionCorreo:PredeterminadoQaHabilitado") ||
            !Activo(cfg,"RecuperacionCorreo:VerificacionContactoHabilitada") ||
            !Activo(cfg,"RecuperacionCorreo:CanalHabilitado") ||
            !Activo(cfg,"RecuperacionCorreo:TrabajadorHabilitado")) return false;
        try
        {
            var claves=new ContactoRecuperacionClaves(cfg);
            using var acreditadas=claves.Obtener(claves.VersionActiva());
            return true;
        }
        catch(InvalidOperationException) { return false; }
    }

    private static bool Activo(IConfiguration cfg,string key)
        =>bool.TryParse(cfg[key],out var valor)&&valor;
}
