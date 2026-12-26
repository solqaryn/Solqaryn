namespace Solqaryn.Domain.ValueObjects;

public readonly record struct RangoDiaUtc(DateTimeOffset Inicio,DateTimeOffset FinExclusivo)
{
    public bool Contiene(DateTimeOffset instante)=>instante>=Inicio&&instante<FinExclusivo;
}

/// <summary>Calcula límites civiles usando la zona IANA suministrada por un contexto autorizado.
/// Nunca usa zona local del servidor ni modifica instantes persistidos.</summary>
public static class LimitesDiaCivil
{
    public static RangoDiaUtc Calcular(DateOnly fecha,TimeZoneInfo zona)
    {
        ArgumentNullException.ThrowIfNull(zona);
        var inicio=Limite(fecha,zona);
        var fin=Limite(fecha.AddDays(1),zona);
        if(fin<inicio)throw new InvalidOperationException("La transición horaria no es coherente.");
        return new(inicio,fin);
    }
    private static DateTimeOffset Limite(DateOnly fecha,TimeZoneInfo zona)
    {
        var civil=fecha.ToDateTime(TimeOnly.MinValue,DateTimeKind.Unspecified);
        // Algunas regiones desplazan medianoche. Busca el primer instante civil válido
        // con resolución de minuto; si un día fue omitido por completo, el rango es vacío.
        var n=0;
        while(zona.IsInvalidTime(civil))
        {
            if(++n>1440)throw new InvalidOperationException("No se pudo resolver el inicio civil.");
            civil=civil.AddMinutes(1);
        }
        var offset=zona.IsAmbiguousTime(civil)?zona.GetAmbiguousTimeOffsets(civil).Max():zona.GetUtcOffset(civil);
        return new DateTimeOffset(civil,offset).ToUniversalTime();
    }
}
