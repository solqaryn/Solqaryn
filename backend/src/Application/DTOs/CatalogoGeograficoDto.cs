namespace Solqaryn.Application.DTOs;

// The public-facing tenant contract contains global reference data only.
public sealed record GeoReferenciaDto(int Id, string Codigo, string Nombre);
public sealed record GeoPaisLecturaDto(int Id, string IsoAlfa2, string IsoAlfa3, string Nombre,
    GeoReferenciaDto Region, IReadOnlyList<GeoReferenciaDto> Prefijos,
    IReadOnlyList<GeoReferenciaDto> Idiomas, IReadOnlyList<GeoReferenciaDto> Monedas,
    IReadOnlyList<GeoReferenciaDto> ZonasHorarias);
public sealed record GeoPaisPlataformaDto(GeoPaisLecturaDto Pais, bool Activo, long Revision, int FuenteId,
    IReadOnlyList<GeoVinculoDto> Prefijos, IReadOnlyList<GeoVinculoDto> Idiomas,
    IReadOnlyList<GeoVinculoDto> Monedas, IReadOnlyList<GeoVinculoDto> ZonasHorarias);
public sealed record GeoFuenteDto(int Id, string Proveedor, string Version, string Documento,
    string Licencia, string Sha256, DateTime FechaRegistroUtc);
public sealed record GeoFuenteRegistroDto(string Proveedor, string Version, string Documento,
    string Licencia, string Sha256);
public sealed record GeoVinculoDto(int ReferenciaId, int FuenteId);
public sealed record GeoPaisGuardarDto(string IsoAlfa2, string IsoAlfa3, string Nombre, int RegionId,
    int FuenteId, long? Revision, IReadOnlyList<GeoVinculoDto> Prefijos, IReadOnlyList<GeoVinculoDto> Idiomas,
    IReadOnlyList<GeoVinculoDto> Monedas, IReadOnlyList<GeoVinculoDto> ZonasHorarias);
public sealed record GeoEstadoDto(long Revision);
public enum GeoTipoReferencia { Region = 1, Prefijo = 2, Idioma = 3, Moneda = 4, ZonaHoraria = 5 }
public sealed record GeoReferenciaPlataformaDto(int Id, string Codigo, string Nombre, bool Activo,
    long Revision, int FuenteId);
public sealed record GeoReferenciaGuardarDto(string Codigo, string? Nombre, int FuenteId, long? Revision);
public sealed record GeoPaginaDto<T>(IReadOnlyList<T> Items, int Total, int Pagina, int Tamano);
