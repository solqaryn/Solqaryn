using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;
public partial interface ICatalogoGeograficoService
{
    Task<GeoPaginaDto<GeoPaisPlataformaDto>> ListarPlataformaAsync(string? buscar, bool? activo, int pagina, int tamano, CancellationToken ct);
    Task<GeoPaginaDto<GeoPaisLecturaDto>> ListarEmpresaAsync(int empresaId, string? buscar, int pagina, int tamano, CancellationToken ct);
    Task<GeoPaisPlataformaDto> GuardarPaisAsync(int? id, GeoPaisGuardarDto dto, CancellationToken ct);
    Task<GeoPaisPlataformaDto> CambiarEstadoPaisAsync(int id, bool activo, long revision, CancellationToken ct);
    Task<GeoPaginaDto<GeoFuenteDto>> ListarFuentesAsync(string? buscar, int pagina, int tamano, CancellationToken ct);
    Task<GeoFuenteDto> RegistrarFuenteAsync(GeoFuenteRegistroDto dto, CancellationToken ct);
    Task<GeoPaginaDto<GeoReferenciaPlataformaDto>> ListarReferenciasAsync(GeoTipoReferencia tipo, string? buscar, bool? activo, int pagina, int tamano, CancellationToken ct);
    Task<GeoReferenciaPlataformaDto> GuardarReferenciaAsync(GeoTipoReferencia tipo,int? id,GeoReferenciaGuardarDto dto,CancellationToken ct);
    Task<GeoReferenciaPlataformaDto> CambiarEstadoReferenciaAsync(GeoTipoReferencia tipo,int id,bool activo,long revision,CancellationToken ct);
}
