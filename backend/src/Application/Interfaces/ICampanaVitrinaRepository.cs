using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;

public interface ICampanaVitrinaRepository
{
    Task<IReadOnlyList<CampanaVitrina>> ListarAsync(int empresaId, CancellationToken ct=default);
    Task<CampanaVitrina?> ObtenerAsync(int empresaId, int id, CancellationToken ct=default);
    Task GuardarAsync(CampanaVitrina campana, long versionEsperada,
        Func<Task> auditoria, CancellationToken ct=default);
}
