using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>Trazabilidad del carril pedido con reserva automática. El llamador
/// conserva la transacción y el orden de locks de la operación física.</summary>
public interface IPedidoTrazabilidadComercial
{
    Task RegistrarReservaAsync(ReservaInventario reserva, IReadOnlyCollection<AsignacionReservaPedidoDto> selecciones,
        IReadOnlyDictionary<int, ProductoVariante> variantes);
    Task VerificarReintentoReservaAsync(ReservaInventario reserva, IReadOnlyCollection<AsignacionReservaPedidoDto> selecciones);
    Task RegistrarLiberacionAsync(ReservaInventario reserva);
    Task ValidarSalidaAsync(ReservaInventario reserva, IReadOnlyCollection<int> variantesTrazables);
    Task RegistrarSalidaAsync(ReservaInventarioDetalle reserva, MovimientoInventario movimiento);
    Task RegistrarReversionAsync(ReservaInventarioDetalle reserva, MovimientoInventario movimiento);
}
