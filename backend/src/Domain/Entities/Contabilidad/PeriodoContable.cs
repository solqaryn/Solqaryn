using Solqaryn.Domain.Common;

namespace Solqaryn.Domain.Entities.Contabilidad;

public enum EstadoPeriodoContable
{
    Abierto = 1,
    Cerrado = 2
}

/// <summary>Accounting period with UTC boundaries and a fail-closed lifecycle.</summary>
public sealed class PeriodoContable : AuditableEntity
{
    public DateTime FechaInicio { get; private set; }
    public DateTime FechaFin { get; private set; }
    public EstadoPeriodoContable Estado { get; private set; } = EstadoPeriodoContable.Abierto;
    public DateTime? CerradoEnUtc { get; private set; }

    private PeriodoContable() { }

    public PeriodoContable(DateTime fechaInicio, DateTime fechaFin)
    {
        var inicio = NormalizeUtc(fechaInicio, nameof(fechaInicio));
        var fin = NormalizeUtc(fechaFin, nameof(fechaFin));
        if (fin < inicio)
            throw new ArgumentException("La fecha final del período contable no puede ser anterior a la fecha inicial.");
        FechaInicio = inicio;
        FechaFin = fin;
    }

    public void Cerrar(DateTime cerradoEnUtc)
    {
        ValidateState();
        if (Estado == EstadoPeriodoContable.Cerrado)
            throw new InvalidOperationException("El período contable ya está cerrado.");
        if (cerradoEnUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("La fecha de cierre debe expresarse en UTC.", nameof(cerradoEnUtc));
        Estado = EstadoPeriodoContable.Cerrado;
        CerradoEnUtc = cerradoEnUtc;
    }

    public void ValidarCambio(DateTime fechaOperacion, bool autorizadoCambioRetroactivo)
    {
        ValidateState();
        var fecha = NormalizeUtc(fechaOperacion, nameof(fechaOperacion));
        if (fecha < FechaInicio || fecha > FechaFin)
            throw new InvalidOperationException("La operación está fuera del período contable.");
        if (Estado == EstadoPeriodoContable.Cerrado && !autorizadoCambioRetroactivo)
            throw new InvalidOperationException("El período contable está cerrado; el cambio retroactivo requiere autorización explícita.");
    }

    private void ValidateState()
    {
        if (!Enum.IsDefined(Estado) ||
            (Estado == EstadoPeriodoContable.Cerrado) != CerradoEnUtc.HasValue || FechaFin < FechaInicio)
            throw new InvalidOperationException("El estado del período contable es inconsistente.");
    }

    private static DateTime NormalizeUtc(DateTime value, string parameter) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => throw new ArgumentException("Las fechas del período contable deben tener zona horaria explícita.", parameter)
    };
}
