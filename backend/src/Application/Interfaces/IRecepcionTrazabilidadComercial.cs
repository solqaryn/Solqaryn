using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public sealed record EntradaRecepcionTrazable(int DetalleId, int ProductoVarianteId,
    int AlmacenId, int? UbicacionId, AsignacionTrazabilidadComercial Asignacion);

/// <summary>Opera sobre la transacción existente de recepción; no confirma ni inicia una propia.</summary>
public interface IRecepcionTrazabilidadComercial
{
    Task<IReadOnlyList<EntradaRecepcionTrazable>> ValidarYBloquearEntradaAsync(
        RecepcionCompra recepcion, ConfirmarRecepcionTrazableDto? solicitud);
    Task VerificarReintentoAsync(RecepcionCompra recepcion, ConfirmarRecepcionTrazableDto? solicitud);
    Task RegistrarEntradaAsync(RecepcionCompra recepcion, IReadOnlyList<EntradaRecepcionTrazable> entradas);
    Task ValidarYBloquearAnulacionAsync(RecepcionCompra recepcion);
    Task RegistrarAnulacionAsync(RecepcionCompra recepcion);
}
