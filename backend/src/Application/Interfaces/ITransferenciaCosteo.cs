using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface ITransferenciaCosteo
{
    Task<bool> PrepararAsync(TransferenciaInventario transferencia, bool cierre);
    Task DespacharAsync(TransferenciaInventario transferencia);
    Task CompletarAsync(TransferenciaInventario transferencia, bool cancelar);
}
