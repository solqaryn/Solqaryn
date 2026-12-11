using System;
using System.IO;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Materializa contenido HTTP ya autorizado, sin transferir un resultado parcial.</summary>
public static class BoundedHttpDownloadBuffer
{
    public static async Task<MemoryStream?> ReadAsync(
        HttpContent content, long limit, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(content);
        if (limit <= 0 || limit >= int.MaxValue)
            throw new ArgumentOutOfRangeException(nameof(limit));

        cancellationToken.ThrowIfCancellationRequested();
        if (content.Headers.ContentLength is long declared && declared > limit)
            return null;

        var memory = new MemoryStream();
        var completed = false;
        try
        {
            await using (var remote = await content.ReadAsStreamAsync(cancellationToken))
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
            }

            // No entregar bytes si el cliente cancelo al llegar a EOF o al cerrar el stream.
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
