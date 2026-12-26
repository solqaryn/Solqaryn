namespace Solqaryn.Application.DTOs;
public sealed record LocalizacionRegionalEntrada(int PaisId,int IdiomaId,int ZonaHorariaId);
public sealed record LocalizacionRegionalResumen(int? PaisId,int? IdiomaId,int? ZonaHorariaId,string? Locale,
    string? ZonaHoraria,string? PaisNombre,string? IdiomaNombre,bool Legado);
public sealed record LocalizacionOpcionesDto(IReadOnlyList<LocalizacionIdiomaDto> Idiomas,IReadOnlyList<LocalizacionZonaDto> Zonas);
public sealed record LocalizacionIdiomaDto(int Id,string Nombre,string Locale);
public sealed record LocalizacionZonaDto(int Id,string Codigo);
