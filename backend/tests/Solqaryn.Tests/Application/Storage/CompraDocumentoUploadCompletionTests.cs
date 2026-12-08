using System;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Solqaryn.Application.Exceptions;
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

    [Theory]
    [InlineData("raw", ResourceType.Raw)]
    [InlineData("image", ResourceType.Image)]
    [InlineData("RAW", ResourceType.Raw)]
    public void DeletionUsesOnlyExplicitPurchaseDocumentResourceTypes(string input, ResourceType expected)
    {
        Assert.Equal(expected, CompraDocumentoDeletionPolicy.ResolveResourceType(input));
    }

    [Theory]
    [InlineData("video")]
    [InlineData("unknown")]
    [InlineData(" image ")]
    [InlineData("")]
    [InlineData(null)]
    public void InvalidResourceTypeCannotFallBackToImage(string? input)
    {
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoDeletionPolicy.ResolveResourceType(input));
    }

    [Fact]
    public void ConfirmedProviderDeletionAcceptsExactOk()
    {
        CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(new DeletionResult { Result = "ok" });
    }

    [Theory]
    [InlineData("not found")]
    [InlineData("unexpected")]
    [InlineData("")]
    [InlineData(null)]
    public async Task UnconfirmedProviderDeletionCannotCompleteCancellation(string? result)
    {
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            CompraDocumentoUploadCompletion.CompleteAsync(asset, _ =>
            {
                CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(new DeletionResult { Result = result! });
                return Task.CompletedTask;
            }, cancel.Token));
    }

    [Fact]
    public void MissingProviderResponseCannotConfirmDeletion()
    {
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(null));
    }
    [Theory]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("image", "file", "image/upload/v123/dev/solqaryn/compras/tenant-1/file.jpg")]
    [InlineData("image", "file.name", "image/upload/dev/solqaryn/compras/tenant-1/file.name.png")]
    [InlineData("raw", "nested/file.pdf", "raw/upload/dev/solqaryn/compras/tenant-1/nested/file.pdf")]
    public void UploadLocatorAcceptsSameCanonicalAsset(string type, string id, string path)
    {
        var asset = new DocumentoAlmacenado(
            "https://res.cloudinary.com/demo-test/" + path,
            "dev/solqaryn/compras/tenant-1/" + id, type, "application/octet-stream", 9);
        CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
            asset, "demo-test", "dev/solqaryn/compras/tenant-1");
    }

    [Theory]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/other.pdf")]
    [InlineData("image", "dev/solqaryn/compras/tenant-1/file", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/other.jpg")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-2/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-2/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/foreign/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("image", "dev/solqaryn/compras/tenant-1/file", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/file")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf?token=x")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file%2F.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "http://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    public void UploadLocatorRejectsUnboundOrForeignProviderResponse(string type, string id, string url)
    {
        var asset = new DocumentoAlmacenado(url, id, type, "application/octet-stream", 9);
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
            asset, "demo-test", "dev/solqaryn/compras/tenant-1"));
    }
}
