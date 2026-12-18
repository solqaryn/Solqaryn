using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Application.Services;

/// <summary>
/// Determina la valoración sin escribir saldos ni elegir la empresa.
/// El llamador transaccional deberá acreditar empresa, política y saldo bajo bloqueo,
/// y persistir las asignaciones junto al movimiento que las origina.
/// </summary>
public static class PlanificadorCosteoInventario
{
    public static ResultadoCosteoInventario ValorarSalida(
        MetodoCosteoInventario metodo,
        int varianteId,
        int almacenId,
        int? ubicacionId,
        int cantidad,
        int cantidadDisponible,
        DateTime fechaUtc,
        decimal? promedioVigente,
        CostoEstandarInventario? estandar,
        IReadOnlyCollection<CapaCostoInventario> capas)
    {
        if (varianteId <= 0 || almacenId <= 0 || ubicacionId is <= 0 ||
            cantidad <= 0 || cantidadDisponible < cantidad || fechaUtc.Kind != DateTimeKind.Utc)
            throw new BusinessRuleException("La salida requiere una existencia válida, saldo suficiente y fecha UTC.");

        switch (metodo)
        {
            case MetodoCosteoInventario.PromedioPonderado:
                if (promedioVigente is not decimal promedio || promedio < 0m)
                    throw new BusinessRuleException("No hay costo promedio válido para valorar la salida.");
                return ImporteUnitario(metodo, cantidad, promedio);

            case MetodoCosteoInventario.Estandar:
                if (estandar is null || estandar.Id <= 0 || estandar.ProductoVarianteId != varianteId ||
                    estandar.VigenteDesdeUtc > fechaUtc ||
                    (estandar.VigenteHastaUtc is DateTime hasta && hasta <= fechaUtc))
                    throw new BusinessRuleException("No hay un costo estándar vigente para la variante.");
                return ImporteUnitario(metodo, cantidad, estandar.CostoUnitario);

            case MetodoCosteoInventario.FIFO:
                return PlanFifo(varianteId, almacenId, ubicacionId, cantidad, fechaUtc, capas);

            default:
                throw new BusinessRuleException("El método de costeo de la salida no es válido.");
        }
    }

    private static ResultadoCosteoInventario ImporteUnitario(
        MetodoCosteoInventario metodo, int cantidad, decimal costoUnitario)
        => ResultadoCosteoInventario.Crear(metodo, cantidad,
            new[] { AsignacionCostoInventario.Crear(cantidad, costoUnitario) });

    private static ResultadoCosteoInventario PlanFifo(
        int varianteId, int almacenId, int? ubicacionId, int cantidad, DateTime fechaUtc,
        IReadOnlyCollection<CapaCostoInventario> capas)
    {
        ArgumentNullException.ThrowIfNull(capas);
        if (capas.Any(c => c.Id <= 0 || c.ProductoVarianteId != varianteId || c.AlmacenId != almacenId ||
            c.UbicacionAlmacenId != ubicacionId || c.FechaOrigenUtc > fechaUtc) ||
            capas.Select(c => c.Id).Distinct().Count() != capas.Count)
            throw new BusinessRuleException("Las capas de costo no corresponden a la existencia o a la fecha de la salida.");

        var faltante = cantidad;
        var asignaciones = new List<AsignacionCostoInventario>();
        foreach (var capa in capas.OrderBy(c => c.FechaOrigenUtc).ThenBy(c => c.Id))
        {
            if (faltante == 0)
                break;
            var asignada = Math.Min(faltante, capa.CantidadRestante);
            if (asignada <= 0)
                continue;
            asignaciones.Add(AsignacionCostoInventario.Crear(asignada, capa.CostoUnitario, capa.Id));
            faltante -= asignada;
        }
        if (faltante != 0)
            throw new BusinessRuleException("No hay capas de costo suficientes para valorar la salida FIFO.");

        return ResultadoCosteoInventario.Crear(MetodoCosteoInventario.FIFO, cantidad, asignaciones);
    }

    /// <summary>
    /// Reconstruye una reversión completa desde evidencia persistida. No consulta
    /// la política vigente ni altera las asignaciones del movimiento original.
    /// </summary>
    public static ResultadoCosteoInventario ReconstruirReversion(
        int movimientoOriginalId, int varianteId, int cantidad,
        IReadOnlyCollection<AsignacionCostoMovimientoInventario> asignacionesOriginales)
    {
        ArgumentNullException.ThrowIfNull(asignacionesOriginales);
        if (movimientoOriginalId <= 0 || varianteId <= 0 || cantidad <= 0 || asignacionesOriginales.Count == 0 ||
            asignacionesOriginales.Any(a => a.Id <= 0 || a.MovimientoInventarioId != movimientoOriginalId ||
                a.ProductoVarianteId != varianteId) ||
            asignacionesOriginales.Select(a => a.Id).Distinct().Count() != asignacionesOriginales.Count)
            throw new BusinessRuleException("No hay evidencia original íntegra para revertir el costo.");

        var metodo = asignacionesOriginales.First().Metodo;
        if (asignacionesOriginales.Any(a => a.Metodo != metodo) ||
            asignacionesOriginales.Sum(a => (long)a.Cantidad) != cantidad)
            throw new BusinessRuleException("La reversión no coincide con el método y la cantidad del movimiento original.");

        return ResultadoCosteoInventario.Crear(metodo, cantidad,
            asignacionesOriginales.OrderBy(a => a.Id)
                .Select(a => AsignacionCostoInventario.Crear(a.Cantidad, a.CostoUnitario, a.CapaCostoInventarioId)));
    }
}
