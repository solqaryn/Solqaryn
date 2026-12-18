using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface IDependenciasAnulacionCompra
{
    Task ValidarOrdenAsync(int ordenId);
    Task ValidarFacturaAsync(int facturaId);
    Task ValidarRecepcionAsync(RecepcionCompra recepcion);
    Task ValidarDevolucionAsync(int devolucionId);
}
