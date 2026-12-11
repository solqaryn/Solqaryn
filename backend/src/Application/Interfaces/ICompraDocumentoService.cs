using Solqaryn.Application.DTOs;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.Interfaces;

public interface ICompraDocumentoService
{
    Task<List<CompraDocumentoDto>> GetByCompraAsync(int compraId);
    Task<CompraDocumentoDto> UploadAsync(int compraId, IFormFile archivo);
    Task<(Stream Contenido, string ContentType, string NombreArchivo)?> DownloadAsync(int compraId, int documentoId);
    // Internal read model; no HTTP endpoint or provider action is authorized by this result.
    Task<CompraDocumentoEvidenciaSql> LeerEvidenciaOperacionAsync(int compraId, string operacionId) =>
        throw new NotSupportedException("La lectura de evidencia no está implementada.");
    // Internal read-only observation, not a public endpoint or authorization to repair.
    Task<CompraDocumentoObservacionCarga> ObservarCargaAsync(int compraId, string operacionId) =>
        throw new NotSupportedException("La observación de carga no está implementada.");
    Task<bool> DeleteAsync(int compraId, int documentoId);
}
