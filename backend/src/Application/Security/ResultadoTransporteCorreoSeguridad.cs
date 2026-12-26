// AUTH04: transport-neutral outcome; provider acceptance is not inbox delivery.
namespace Solqaryn.Application.Security;

public enum FaseEnvioSeguridad { NoIniciado=0, Conectando=1, Autenticando=2, Preparado=3, Transmitiendo=4, Aceptado=5 }
public enum ResultadoEnvioSeguridad { RechazoDefinitivo=1, FalloCiertoReintentable=2, AceptacionSmtp=3, EntregaIncierta=4, AceptacionGraph=5, AceptacionWhatsApp=6, AceptacionSms=7 }

public sealed record TransicionCorreoSeguridad(ResultadoEnvioSeguridad Resultado,
    bool FalloCierto,bool PuedeReintentar,bool AceptadoPorServidor);

public static class EvaluadorEnvioCorreoSeguridad
{
    // No admitir excepciones, destinos, códigos o payloads en el resultado.
    // Se conserva información suficiente para manejar lease/reintento y auditoría.
    public static TransicionCorreoSeguridad Clasificar(FaseEnvioSeguridad fase,bool errorTransitorio,bool proveedorIdempotente)
    {
        if(!Enum.IsDefined(fase))throw new ArgumentException("Fase SMTP no acreditada.");
        if(fase==FaseEnvioSeguridad.Aceptado)
            return new(ResultadoEnvioSeguridad.AceptacionSmtp,false,false,true);
        if(fase==FaseEnvioSeguridad.Transmitiendo)
            // Una caída durante DATA/ACK no prueba que no se envió. SMTP ordinario
            // no acredita deduplicación por Message-ID. Prohibir reenvío ciego.
            return new(ResultadoEnvioSeguridad.EntregaIncierta,false,proveedorIdempotente,false);
        return errorTransitorio?new(ResultadoEnvioSeguridad.FalloCiertoReintentable,true,true,false):
            new(ResultadoEnvioSeguridad.RechazoDefinitivo,true,false,false);
    }
}
