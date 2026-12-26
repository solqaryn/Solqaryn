using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Common;

// contacto. La política general configurable de intentos/login/reset pertenece a AUTH-02.
public static class VerificacionContactoPolitica
{
    public const int IntentosMaximos=5;
    public static readonly TimeSpan Vigencia=TimeSpan.FromMinutes(10);
    public static readonly TimeSpan ReemisionMinima=TimeSpan.FromSeconds(60);

    public sealed record Resultado(bool Aceptado,EstadoDesafioContacto Estado,int Intentos,DateTime? CerradoUtc);

    public static Resultado Evaluar(EstadoDesafioContacto estado,int intentos,DateTime expiraUtc,
        DateTime ahoraUtc,bool autoridadVigente,bool comprobanteValido)
    {
        if(intentos<0 || intentos>IntentosMaximos)throw new ArgumentOutOfRangeException(nameof(intentos));
        if(ahoraUtc.Kind!=DateTimeKind.Utc)throw new ArgumentException("Reloj UTC requerido.");
        // MySQL datetime no persiste DateTimeKind. Comparar siempre valores
        // UTC del contrato físico, no modificar ni inferir el huso local.
        if(estado!=EstadoDesafioContacto.Pendiente)
            return new(false,estado,intentos,null);
        if(!autoridadVigente)
            return new(false,EstadoDesafioContacto.Revocado,intentos,ahoraUtc);
        if(expiraUtc<=ahoraUtc)
            return new(false,EstadoDesafioContacto.Expirado,intentos,ahoraUtc);
        if(intentos>=IntentosMaximos)
            return new(false,EstadoDesafioContacto.Agotado,intentos,ahoraUtc);
        if(comprobanteValido)
            return new(true,EstadoDesafioContacto.Verificado,intentos,ahoraUtc);
        int nuevo=intentos+1;
        return nuevo==IntentosMaximos
            ?new(false,EstadoDesafioContacto.Agotado,nuevo,ahoraUtc)
            :new(false,EstadoDesafioContacto.Pendiente,nuevo,null);
    }
}
