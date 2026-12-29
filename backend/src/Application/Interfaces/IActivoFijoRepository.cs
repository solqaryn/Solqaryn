using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

/// <summary>Persiste exclusivamente activos fijos. Cambios y auditoría en la misma transacción por empresa.</summary>
public interface IActivoFijoRepository
{
    Task<TipoActivoFijoDto?> ObtenerTipoAsync(int empresa,int id,CancellationToken ct);
    Task<PagedResult<TipoActivoFijoDto>> TiposAsync(int empresa,int pagina,int tamano,string termino,CancellationToken ct);
    Task<PagedResult<ActivoFijoDto>> PaginaAsync(int empresa,int pagina,int tamano,string termino,CancellationToken ct);
    Task<ActivoFijoDto?> ObtenerAsync(int empresa,int id,CancellationToken ct);
    Task<ReferenciasActivoFijoDto> ReferenciasAsync(int empresa,string clase,int? padre,int? seleccionado,int pagina,int tamano,string termino,CancellationToken ct);
    Task<OpcionesActivoFijoDto> OpcionesAsync(int empresa,CancellationToken ct);
    Task<TipoActivoFijoDto> GuardarTipoAsync(int empresa,int? id,GuardarTipoActivoFijoDto dto,
        Func<CancellationToken,Task> autorizar,Func<TipoActivoFijoDto?,TipoActivoFijoDto,Task> auditar,CancellationToken ct);
    Task<TipoActivoFijoDto> EstadoTipoAsync(int empresa,int id,bool activo,long version,
        Func<CancellationToken,Task> autorizar,Func<TipoActivoFijoDto?,TipoActivoFijoDto,Task> auditar,CancellationToken ct);
    Task<ActivoFijoDto> GuardarAsync(int empresa,int? id,GuardarActivoFijoDto dto,
        Func<CancellationToken,Task> autorizar,Func<ActivoFijoDto?,ActivoFijoDto,Task> auditar,CancellationToken ct);
    Task<ActivoFijoDto> EstadoAsync(int empresa,int id,bool activo,long version,
        Func<CancellationToken,Task> autorizar,Func<ActivoFijoDto?,ActivoFijoDto,Task> auditar,CancellationToken ct);
}
