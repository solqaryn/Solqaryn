using System.ComponentModel.DataAnnotations;
using Solqaryn.Domain.Common;
namespace Solqaryn.Application.DTOs;

public sealed record RegistrarActivoEventoDto(
    [Required,MaxLength(32)] string OperacionId, long Version, int Tipo, DateOnly Fecha,
    [Required,MaxLength(1000)] string Motivo,
    int? SucursalId,int? AlmacenId,int? UbicacionAlmacenId,int? CustodioUsuarioId,
    int? Condicion,DateOnly? GarantiaHasta,decimal? Kilometros,decimal? Horas,
    DateOnly? ProximaFecha,decimal? ProximosKilometros,decimal? ProximasHoras,decimal? Costo,
    [MaxLength(32)] string? DocumentoId);
public sealed record ActivoCicloDto(ActivoFijoDto Activo,ActivoCicloPolicy.Proyeccion Proyeccion,
    DateOnly? UltimoEvento,bool MantenimientoVencido);
public sealed record ActivoEventoDto(long Id,int EmpresaId,int ActivoFijoId,int Tipo,DateOnly Fecha,
    string Motivo,int UsuarioId,string Responsable,string OperacionId,long VersionOrigen,long VersionResultado,
    string? DocumentoId,string? DocumentoNombre,string? DocumentoSha256,decimal? Costo,string Moneda,DateTime FechaRegistroUtc,
    ActivoCicloPolicy.Proyeccion ProyeccionAnterior,ActivoCicloPolicy.Proyeccion ProyeccionNueva,
    ActivoFijoDto FichaAnterior,ActivoFijoDto FichaNueva);
