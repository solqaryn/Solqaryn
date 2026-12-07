using System;
using System.Threading;
using System.Threading.Tasks;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class CompraDocumentoUploadCompletionTests
{
    [Theory]
    [InlineData("raw")]
    [InlineData("image")]
    public async Task ConfirmedUploadCancelledDuringProviderIo_IsCompensatedBeforeCancellation(string type)
    {
        using var cancel = new CancellationTokenSource();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "dev/solqaryn/compras/tenant-1/new", type, "application/octet-stream", 9);
        var calls = 0;
        var cleanup = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        cancel.Cancel();
        var completion = CompraDocumentoUploadCompletion.CompleteAsync(asset, candidate =>
        {
            Assert.Same(asset, candidate);
            calls++;
            return cleanup.Task;
        }, cancel.Token);
        Assert.Equal(1, calls);
        Assert.False(completion.IsCompleted);
        cleanup.SetResult();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => completion);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task UncancelledUpload_PreservesConfirmedAssetWithoutCleanup()
    {
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        var result = await CompraDocumentoUploadCompletion.CompleteAsync(
            asset, _ => throw new InvalidOperationException("Unexpected cleanup"), CancellationToken.None);
        Assert.Same(asset, result);
    }

    [Fact]
    public async Task FailedCompensation_IsNotReportedAsCompletedCancellation()
    {
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        var expected = new InvalidOperationException("Synthetic cleanup failure");
        var actual = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            CompraDocumentoUploadCompletion.CompleteAsync(asset, _ => Task.FromException(expected), cancel.Token));
        Assert.Same(expected, actual);
    }
}
