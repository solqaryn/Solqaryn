using System.ComponentModel.DataAnnotations;
using Solqaryn.Application.Common;

namespace Solqaryn.Application.DTOs;

public sealed record TipoActivoFijoDto(int Id,string Codigo,string Nombre,int Clase,bool ExigeSerie,bool ExigePlaca,bool Activo,long Version,int EmpresaId);
public sealed record GuardarTipoActivoFijoDto([Required,MaxLength(40)] string Codigo,[Required,MaxLength(160)]string Nombre,
    int Clase,bool ExigeSerie,bool ExigePlaca,long? Version);
public sealed record ActivoFijoDto(int Id,int TipoId,string TipoNombre,string Codigo,string Nombre,string? Serie,string? Placa,
    DateOnly FechaAdquisicion,decimal ValorAdquisicion,string Moneda,int Condicion,int SucursalId,string Sucursal,
    int? AlmacenId,string? Almacen,int? UbicacionAlmacenId,string? Ubicacion,int CustodioUsuarioId,string Custodio,
    DateOnly? GarantiaHasta,int? CompraId,string? CompraReferencia,string? ReferenciaOrigen,string? Descripcion,
    bool Activo,long Version,int EmpresaId,int EstadoCiclo=1,bool TieneHistorial=false);
public sealed record GuardarActivoFijoDto(int TipoId,[Required,MaxLength(40)]string Codigo,
    [Required,MaxLength(160)]string Nombre,[MaxLength(120)]string? Serie,[MaxLength(120)]string? Placa,
    DateOnly FechaAdquisicion,decimal ValorAdquisicion,int Condicion,int SucursalId,int? AlmacenId,
    int? UbicacionAlmacenId,int CustodioUsuarioId,DateOnly? GarantiaHasta,int? CompraId,
    [MaxLength(180)]string? ReferenciaOrigen,[MaxLength(1000)]string? Descripcion,long? Version);
public sealed record EstadoActivoFijoDto(long Version);
public sealed record OpcionActivoFijoDto(int Id,string Nombre,int? PadreId=null);
public sealed record OpcionesActivoFijoDto(IReadOnlyList<OpcionActivoFijoDto> Sucursales,
    IReadOnlyList<OpcionActivoFijoDto> Almacenes,IReadOnlyList<OpcionActivoFijoDto> Ubicaciones,
    IReadOnlyList<OpcionActivoFijoDto> Custodios,string Moneda);
public sealed record ReferenciasActivoFijoDto(PagedResult<OpcionActivoFijoDto> Pagina,OpcionActivoFijoDto? Seleccionada);
