using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Materializa contenido HTTP ya autorizado, sin transferir un resultado parcial.</summary>
public static class BoundedHttpDownloadBuffer
{
    // Caller has already authorized the URL. The caller must supply a client
    // with redirects disabled. ResponseHeadersRead does not extend HttpClient's
    // timeout to the body, so use the same configured budget for the whole transfer.
    public static async Task<(Stream Contenido, string ContentType)?> DownloadAsync(
        HttpClient client, string url, long limit, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(client.Timeout);
        MemoryStream? memory = null;
        var transferred = false;
        try
        {
            string contentType;
            using (var response = await client.GetAsync(
                url, HttpCompletionOption.ResponseHeadersRead, deadline.Token))
            {
                // A successful range or other 2xx is not a full representation.
                if (response.StatusCode != HttpStatusCode.OK ||
                    response.Content.Headers.ContentRange is not null)
                    return null;

                contentType = response.Content.Headers.ContentType?.MediaType
                    ?? "application/octet-stream";
                memory = await ReadAsync(response.Content, limit, deadline.Token);
                if (memory is null) return null;
            }

            deadline.Token.ThrowIfCancellationRequested();
            transferred = true;
            return (memory, contentType);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Provider deadline is not a caller cancellation or a completed download.
            return null;
        }
        finally
        {
            if (!transferred && memory is not null) await memory.DisposeAsync();
        }
    }

    public static async Task<MemoryStream?> ReadAsync(
        HttpContent content, long limit, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(content);
        if (limit <= 0 || limit >= int.MaxValue)
            throw new ArgumentOutOfRangeException(nameof(limit));

        cancellationToken.ThrowIfCancellationRequested();
        var declared = content.Headers.ContentLength;
        if (declared is long length && (length <= 0 || length > limit))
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
            if (memory.Length == 0 || (declared.HasValue && declared.Value != memory.Length))
                return null;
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
