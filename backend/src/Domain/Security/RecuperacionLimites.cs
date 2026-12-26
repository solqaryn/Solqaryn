// AUTH-03: candidato local, pendiente de validación causal en QA.
namespace Solqaryn.Domain.Security;

public static class RecuperacionLimites
{
    // Límites de seguridad del artefacto de recuperación, no valores de negocio.
    // Nunca extender por error o retry. El cooldown es derivado explícitamente de
    // la política administrable SolicitudRecuperacion, no de la política Login.
    public static readonly TimeSpan VigenciaDesafioMaxima=TimeSpan.FromMinutes(10);
    public static readonly TimeSpan VigenciaSesionRestringidaMaxima=TimeSpan.FromMinutes(5);
    public static TimeSpan Cooldown(PoliticaIntentos solicitud)
    {
        solicitud.Validar();
        return solicitud.BloqueoBase<VigenciaDesafioMaxima?solicitud.BloqueoBase:VigenciaDesafioMaxima;
    }
    public static bool PuedeEmitir(PoliticaIntentos solicitud,EstadoIntentos estado,DateTime ahoraUtc,
        DateTime? ultimaEmisionUtc)
    {
        solicitud.Validar();
        if(ahoraUtc.Kind!=DateTimeKind.Utc)throw new ArgumentException("Reloj no acreditado.");
        if(estado.BloqueadoHastaUtc is DateTime hasta&&hasta>ahoraUtc)return false;
        return ultimaEmisionUtc is not DateTime fecha||fecha+Cooldown(solicitud)<=ahoraUtc;
    }
    // Ejecutar sólo al crear efectivamente un desafío elegible. El N-ésimo
    // request autorizado inicia el bloqueo para futuras emisiones. No resetear
    // el propósito de comprobación, ni enviar otro desafío por retry neutro.
    public static DecisionIntento ContarEmision(PoliticaIntentos solicitud,EstadoIntentos anterior,DateTime ahoraUtc)
        =>EvaluadorIntentos.Aplicar(solicitud,anterior,ahoraUtc,correcto:false);
    public static DecisionIntento ContarComprobante(PoliticaIntentos comprobacion,EstadoIntentos anterior,
        DateTime ahoraUtc,bool comprobanteYAutoridadValidos)
        =>EvaluadorIntentos.Aplicar(comprobacion,anterior,ahoraUtc,comprobanteYAutoridadValidos);
}
