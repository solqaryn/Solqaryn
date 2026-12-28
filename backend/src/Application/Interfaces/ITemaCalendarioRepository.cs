using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;

public interface ITemaCalendarioRepository
{
    Task<TemaCalendario?> ObtenerAsync(int? empresaId, CancellationToken cancellationToken = default);
    Task GuardarAsync(TemaCalendario calendario, long versionEsperada, Func<Task> auditoria,
        CancellationToken cancellationToken = default);
}
