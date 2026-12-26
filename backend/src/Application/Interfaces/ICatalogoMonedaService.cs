using Solqaryn.Application.DTOs;
namespace Solqaryn.Application.Interfaces;
public interface ICatalogoMonedaService
{
    Task<GeoPaginaDto<MonedaEspecificacionDto>> ListarMonedasVigentesAsync(int paisId,string? buscar,int pagina,int tamano,CancellationToken ct=default);
    Task<GeoPaginaDto<MonedaEspecificacionPlataformaDto>> ListarEspecificacionesAsync(int? monedaId,bool? activa,string? buscar,int pagina,int tamano,CancellationToken ct=default);
    Task<MonedaEspecificacionPlataformaDto> RegistrarEspecificacionAsync(MonedaEspecificacionGuardarDto dto,CancellationToken ct=default);
    Task<MonedaEspecificacionPlataformaDto> CambiarEstadoEspecificacionAsync(int id,bool activo,long revision,CancellationToken ct=default);
}
