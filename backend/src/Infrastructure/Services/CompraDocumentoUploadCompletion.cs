using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Completes a confirmed remote upload or compensates it before propagating cancellation.</summary>
public static class CompraDocumentoUploadCompletion
{
    public static async Task<DocumentoAlmacenado> CompleteAsync(
        DocumentoAlmacenado uploaded,
        Func<DocumentoAlmacenado, Task> compensate,
        CancellationToken cancellationToken)
    {
        if (!cancellationToken.IsCancellationRequested)
            return uploaded;

        // The caller supplies a cleanup restricted to the newly returned tenant locator.
        // Do not report cancellation as successful cleanup if compensation itself fails.
        await compensate(uploaded);
        cancellationToken.ThrowIfCancellationRequested();
        return uploaded;
    }
}
