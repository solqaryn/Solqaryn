using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface ICampanaPublicaRepository
{
    Task<IReadOnlyList<CriterioCampanaPublica>> ListarPublicasAsync(int empresaId, DateTime utc,
        CancellationToken cancellationToken = default);
}
