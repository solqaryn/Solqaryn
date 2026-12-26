using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

/// <summary>Catálogo global — escrituras exclusivamente plataforma y auditar versión/fuente.</summary>
public interface ICatalogoDocumentoPaisService
{
    Task<GeoPaginaDto<ReglaDocumentoPublicaDto>> ListarVigentesAsync(int? paisId,bool? fiscal,bool? personal,string? buscar,
        int pagina,int tamano,CancellationToken ct=default);
    Task<GeoPaginaDto<ReglaDocumentoPlataformaDto>> ListarPlataformaAsync(int? paisId,int? tipoId,bool? activa,string? buscar,
        int pagina,int tamano,CancellationToken ct=default);
    Task<GeoPaginaDto<TipoDocumentoPublicoDto>> ListarTiposAsync(string? buscar,int pagina,int tamano,CancellationToken ct=default);
    Task<TipoDocumentoPublicoDto> RegistrarTipoAsync(TipoDocumentoGuardarDto dto,CancellationToken ct=default);
    Task<ReglaDocumentoPlataformaDto> RegistrarReglaAsync(ReglaDocumentoGuardarDto dto,CancellationToken ct=default);
    Task<ReglaDocumentoPlataformaDto> CambiarEstadoAsync(int reglaId,bool activa,long revision,CancellationToken ct=default);
}
