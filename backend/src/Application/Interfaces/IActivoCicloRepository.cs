using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
namespace Solqaryn.Application.Interfaces;

public interface IActivoCicloRepository
{
    Task<ActivoCicloDto?> EstadoCicloAsync(int empresa,int activo,CancellationToken ct);
    Task<PagedResult<ActivoEventoDto>> HistorialAsync(int empresa,int activo,int pagina,int tamano,CancellationToken ct);
    Task<ActivoEventoDto> RegistrarEventoAsync(int empresa,int activo,int actor,RegistrarActivoEventoDto dto,
        Func<CancellationToken,Task> autorizar,Func<ActivoEventoDto,Task> auditar,CancellationToken ct);
}
