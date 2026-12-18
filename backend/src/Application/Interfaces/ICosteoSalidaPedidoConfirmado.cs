using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Application.Interfaces;

public interface ICosteoSalidaPedidoConfirmado
{
    Task PrepararAsync();
    Task ValidarDocumentosReversiblesAsync(int ventaId, int facturaId);
    Task<int> ObtenerPedidoReversibleAsync(int ventaId, int facturaId);
    Task<ResultadoCosteoInventario> RevertirAsync(MovimientoInventario anulacion);
    Task<ResultadoCosteoInventario> ValorarAsync(MovimientoInventario movimiento);
}
