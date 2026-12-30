using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
namespace Solqaryn.Infrastructure.Services;

// Test seam only: copied exclusively into the disposable local CI checkout.
// No media operation returns fake success, connects externally, or touches tenant data.
public sealed class QaAud09NoExternalMediaStorage : IImageStorageService, IPerfilImagenStorageService, ICompraDocumentoStorageService
{
    private static BusinessRuleException Denied() => new("Almacenamiento externo deshabilitado en este ensayo local.");
    public Task<(string Url,string PublicId)> UploadAsync(IFormFile file) => Task.FromException<(string,string)>(Denied());
    public Task DeleteAsync(string publicId) => Task.FromException(Denied());
    public Task<(Stream Contenido,string ContentType)?> DownloadAsync(string url) => Task.FromException<(Stream,string)?>(Denied());
    Task<DocumentoAlmacenado> ICompraDocumentoStorageService.UploadAsync(IFormFile archivo) => Task.FromException<DocumentoAlmacenado>(Denied());
    public Task DeleteAsync(string publicId,string resourceType) => Task.FromException(Denied());
}
