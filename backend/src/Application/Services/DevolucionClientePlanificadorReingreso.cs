using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>Plan puro para devolver una porción de una salida ya valorizada.
/// El adaptador debe leer y bloquear las asignaciones y sus aplicaciones activas
/// en la misma transacción de la devolución. Este cálculo no cambia existencias.</summary>
public static class DevolucionClientePlanificadorReingreso
{
    public sealed record Origen(int AsignacionId, MetodoCosteoInventario Metodo, int? CapaId,
        int CantidadOriginal, int CantidadYaReintegrada, decimal CostoUnitarioOriginal);

    public sealed record Tramo(int AsignacionId, MetodoCosteoInventario Metodo, int? CapaId,
        int Cantidad, decimal CostoUnitario)
    {
        public decimal CostoTotal => Cantidad * CostoUnitario;
    }

    // El orden es el de la salida original. No es el método vigente de la empresa.
    public static IReadOnlyList<Tramo> Planear(IReadOnlyList<Origen> asignacionesOrdenadas, int cantidad)
    {
        ArgumentNullException.ThrowIfNull(asignacionesOrdenadas);
        if (cantidad <= 0)
            throw new BusinessRuleException("La cantidad física por reingresar debe ser positiva.");

        var identidades = new HashSet<int>();
        foreach (var o in asignacionesOrdenadas)
        {
            if (o.AsignacionId <= 0 || !identidades.Add(o.AsignacionId) || o.CantidadOriginal <= 0 ||
                o.CantidadYaReintegrada < 0 || o.CantidadYaReintegrada > o.CantidadOriginal ||
                o.CostoUnitarioOriginal < 0 || !Enum.IsDefined(o.Metodo) ||
                (o.Metodo == MetodoCosteoInventario.FIFO ? o.CapaId is not > 0 : o.CapaId.HasValue))
                throw new BusinessRuleException("La evidencia de costo de la salida original no es válida.");
        }

        var tramos = new List<Tramo>();
        var pendiente = cantidad;
        foreach (var o in asignacionesOrdenadas)
        {
            if (pendiente == 0) break;
            var tomar = Math.Min(pendiente, o.CantidadOriginal - o.CantidadYaReintegrada);
            if (tomar == 0) continue;
            tramos.Add(new(o.AsignacionId, o.Metodo, o.CapaId, tomar, o.CostoUnitarioOriginal));
            pendiente -= tomar;
        }

        if (pendiente != 0)
            throw new BusinessRuleException("No hay suficiente costo verificable en la salida original.");
        return tramos.AsReadOnly();
    }
}
