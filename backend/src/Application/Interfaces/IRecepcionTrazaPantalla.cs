using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IRecepcionTrazaPantalla
{
    Task ComplementarAsync(RecepcionCompraDto recepcion, CancellationToken cancellationToken = default);
    Task<RecepcionIdentificadorDto?> BuscarAsync(int recepcionId, int detalleId, string tipo, string codigo,
        CancellationToken cancellationToken = default);
}
