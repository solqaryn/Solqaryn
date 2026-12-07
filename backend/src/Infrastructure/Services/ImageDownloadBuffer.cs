using System.IO;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Materializa una respuesta de imagen ya autorizada sin exceder el limite de bytes de imagen.</summary>
public static class ImageDownloadBuffer
{
    public static async Task<MemoryStream?> ReadAsync(HttpContent content, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var limit = ImagenUploadSecurity.MaximoBytes;
        if (content.Headers.ContentLength is long declared && declared > limit)
            return null;

        using var remote = await content.ReadAsStreamAsync(cancellationToken);
        var memory = new MemoryStream();
        var completed = false;
        try
        {
            var buffer = new byte[81920];
            while (true)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var remaining = limit - memory.Length;
                var requested = (int)Math.Min(buffer.Length, remaining + 1);
                var read = await remote.ReadAsync(buffer.AsMemory(0, requested), cancellationToken);
                if (read == 0) break;
                if (read > remaining) return null;
                await memory.WriteAsync(buffer.AsMemory(0, read), cancellationToken);
            }

            cancellationToken.ThrowIfCancellationRequested();
            memory.Position = 0;
            completed = true;
            return memory;
        }
        finally
        {
            if (!completed) await memory.DisposeAsync();
        }
    }
}
