using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;
public interface ICosteoCompraConfirmada
{
    Task PrepararAsync();
    Task RevertirEntradaAsync(MovimientoInventario movimiento, string correlacionOriginal);
    Task ValorarEntradaAsync(MovimientoInventario movimiento);
}
