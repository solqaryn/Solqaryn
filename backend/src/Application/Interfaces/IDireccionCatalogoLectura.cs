using Solqaryn.Application.DTOs;
namespace Solqaryn.Application.Interfaces;
public sealed record PaisDireccionDto(int Id,string Codigo,string Nombre);
public sealed record DivisionDireccionDto(int Id,int PaisId,int? PadreId,int NivelId,int Orden,string Nivel,string Nombre);
public sealed record LocalidadDireccionDto(int Id,int PaisId,int DivisionId,string Nombre);
public interface IDireccionCatalogoLectura
{
    Task<GeoPaginaDto<PaisDireccionDto>> PaisesAsync(string? buscar,int pagina,int tamano,CancellationToken ct);
    Task<GeoPaginaDto<DivisionDireccionDto>> DivisionesAsync(int paisId,int? padreId,string? buscar,int pagina,int tamano,CancellationToken ct);
    Task<GeoPaginaDto<LocalidadDireccionDto>> LocalidadesAsync(int paisId,int divisionId,string? buscar,int pagina,int tamano,CancellationToken ct);
}
