using System.IO;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Materializa una respuesta de imagen ya autorizada sin exceder el limite de bytes de imagen.</summary>
public static class ImageDownloadBuffer
{
    public static Task<MemoryStream?> ReadAsync(HttpContent content, CancellationToken cancellationToken)
        => BoundedHttpDownloadBuffer.ReadAsync(content, ImagenUploadSecurity.MaximoBytes, cancellationToken);
}
