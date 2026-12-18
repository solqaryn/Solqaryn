using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface ICosteoDevolucionProveedor
{
    Task PrepararAsync();
    Task ValorarAsync(MovimientoInventario movimiento);
    Task RevertirAsync(MovimientoInventario original, MovimientoInventario reversion);
}
