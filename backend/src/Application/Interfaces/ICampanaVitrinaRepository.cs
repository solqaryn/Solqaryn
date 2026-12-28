using Solqaryn.Domain.Entities;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Common;
namespace Solqaryn.Application.Interfaces;

public interface ICampanaVitrinaRepository
{
    Task<IReadOnlyList<CampanaVitrina>> ListarAsync(int empresaId, CancellationToken ct=default);
    Task<CampanaVitrina?> ObtenerAsync(int empresaId, int id, CancellationToken ct=default);
    Task<PagedResult<ReferenciaCampanaVitrina>> BuscarReferenciasAsync(int empresaId,bool productos,string termino,int pagina,int tamano,CancellationToken ct=default);
    Task<IReadOnlyList<ReferenciaCampanaVitrina>> LeerReferenciasAsync(int empresaId,bool productos,IReadOnlyList<int> ids,CancellationToken ct=default);
    Task GuardarAsync(CampanaVitrina campana, long versionEsperada,
        Func<Task> auditoria, CancellationToken ct=default);
}
