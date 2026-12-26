using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;
public partial interface ICatalogoGeograficoService
{
    Task<GeoPaginaDto<GeoTerritorialPlataformaDto>> ListarTerritorialPlataformaAsync(GeoTipoTerritorial tipo,
        int paisId, int? nivelId, int? padreId, int? divisionId, string? buscar, bool? activo, int pagina, int tamano, CancellationToken ct);
    Task<GeoPaginaDto<GeoTerritorialLecturaDto>> ListarTerritorialEmpresaAsync(int empresaId, GeoTipoTerritorial tipo,
        int paisId,int? nivelId,int? padreId,int? divisionId,string? buscar,int pagina,int tamano,CancellationToken ct);
    Task<GeoTerritorialPlataformaDto> GuardarTerritorialAsync(GeoTipoTerritorial tipo,int? id,GeoTerritorialGuardarDto dto,CancellationToken ct);
    Task<GeoTerritorialPlataformaDto> CambiarEstadoTerritorialAsync(GeoTipoTerritorial tipo,int id,bool activo,long revision,CancellationToken ct);
}
