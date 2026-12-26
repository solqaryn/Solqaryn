namespace Solqaryn.Application.DTOs;

public enum GeoTipoTerritorial { Nivel = 1, Division = 2, Localidad = 3 }

public sealed record GeoTerritorialLecturaDto(int Id, int PaisId, int? NivelId, int? PadreId,
    int? DivisionId, int? Orden, string? Codigo, string Nombre, string? NombrePlural);
public sealed record GeoTerritorialPlataformaDto(GeoTerritorialLecturaDto Registro,
    bool Activo, long Revision, int FuenteId);
public sealed record GeoTerritorialGuardarDto(int PaisId, int? NivelId, int? PadreId, int? DivisionId,
    int? Orden, string? Codigo, string Nombre, string? NombrePlural, int FuenteId, long? Revision);
