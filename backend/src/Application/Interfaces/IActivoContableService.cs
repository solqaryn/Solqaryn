using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IActivoContableService
{
    Task<ActivoContableOpcionesDto> OpcionesAsync(int empresa,int activo,CancellationToken ct);
    Task<PagedResult<ReferenciaActivoContableDto>> ReferenciasAsync(int empresa,int activo,string clase,string? q,int pagina,int tamano,CancellationToken ct);
    Task<ActivoContableDto?> ObtenerAsync(int empresa,int activo,CancellationToken ct);
    Task<PagedResult<ActivoContableEventoDto>> HistorialAsync(int empresa,int activo,int pagina,int tamano,CancellationToken ct);
    Task<ActivoContableDto> ConfigurarAsync(int empresa,int activo,ConfigurarActivoContableDto dto,CancellationToken ct);
    Task<ActivoContableEventoDto> DepreciarAsync(int empresa,int activo,RegistrarDepreciacionActivoDto dto,CancellationToken ct);
    Task<ActivoContableEventoDto> DisponerAsync(int empresa,int activo,RegistrarBajaContableActivoDto dto,CancellationToken ct);
    Task<ActivoContableEventoDto> RevertirAsync(int empresa,int activo,RevertirActivoContableDto dto,CancellationToken ct);
}
