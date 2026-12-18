using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public sealed record DevolucionProveedorCambioTraza(
    int PartidaId, int DetalleId, IdentidadCustodiaComercial Identidad, EventoCustodiaComercial Evento);

public interface IDevolucionProveedorTrazabilidad
{
    Task<IReadOnlyList<DevolucionProveedorCambioTraza>> PrepararAsync(
        IReadOnlyList<DevolucionProveedorLineaFisica> lineas,
        ConfirmarDevolucionProveedorTrazableDto? seleccion,
        IReadOnlyDictionary<int, MovimientoInventario>? salidasOriginales = null);

    Task GuardarAsync(IReadOnlyList<DevolucionProveedorCambioTraza> cambios,
        IReadOnlyDictionary<int, MovimientoInventario> movimientosPorDetalle);

    Task VerificarReintentoAsync(IReadOnlyDictionary<int, MovimientoInventario> originales,
        ConfirmarDevolucionProveedorTrazableDto? seleccion);
}
