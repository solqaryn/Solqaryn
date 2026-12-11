using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading;
using System.Threading.Tasks;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class BoundedHttpDownloadBufferTests
{
    private const int Limit = 10 * 1024 * 1024;

    [Fact]
    public async Task DeclaredOversize_IsRejectedBeforeReading()
    {
        using var source = new ProbeStream(Limit + 1);
        using var content = new StreamContent(source);
        content.Headers.ContentLength = Limit + 1;
        Assert.Null(await BoundedHttpDownloadBuffer.ReadAsync(content, Limit, CancellationToken.None));
        Assert.Equal(0L, source.BytesRead);
    }

    [Fact]
    public async Task ExactLimit_IsRewoundAndIndependentOfDisposedSource()
    {
        using var source = new ProbeStream(Limit);
        using var content = new StreamContent(source);
        using var result = await BoundedHttpDownloadBuffer.ReadAsync(content, Limit, CancellationToken.None);
        Assert.NotNull(result);
        Assert.True(source.Disposed);
        Assert.Equal((long)Limit, result!.Length);
        Assert.Equal(0L, result.Position);
        Assert.Equal(42, result.ReadByte());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Oversize_ReadsAtMostOneExtraByteAndDiscards(bool underdeclared)
    {
        using var source = new ProbeStream(Limit + 81920);
        using var content = new StreamContent(source);
        if (underdeclared) content.Headers.ContentLength = 1;
        Assert.Null(await BoundedHttpDownloadBuffer.ReadAsync(content, Limit, CancellationToken.None));
        Assert.Equal((long)Limit + 1, source.BytesRead);
        Assert.True(source.Disposed);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CancellationDuringDataOrAtEof_DoesNotReturnPartialOrCompleteBytes(bool atEof)
    {
        using var cancel = new CancellationTokenSource();
        using var source = new ProbeStream(32, cancel, atEof);
        using var content = new StreamContent(source);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            BoundedHttpDownloadBuffer.ReadAsync(content, Limit, cancel.Token));
        Assert.True(source.Disposed);
        Assert.Equal(32L, source.BytesRead);
    }

    [Fact]
    public async Task InterruptedRead_PropagatesFailureAndDisposesSource()
    {
        using var source = new ProbeStream(Limit, failAfterFirstRead: true);
        using var content = new StreamContent(source);
        await Assert.ThrowsAsync<IOException>(() =>
            BoundedHttpDownloadBuffer.ReadAsync(content, Limit, CancellationToken.None));
        Assert.True(source.Disposed);
        Assert.True(source.BytesRead > 0);
    }

    [Theory]
    [InlineData(32, 64)]
    [InlineData(64, 32)]
    [InlineData(0, 0)]
    public async Task IncompleteOrEmptyBody_IsNotReturned(int actual, int declared)
    {
        using var source = new ProbeStream(actual);
        using var content = new StreamContent(source);
        content.Headers.ContentLength = declared;
        Assert.Null(await BoundedHttpDownloadBuffer.ReadAsync(content, Limit, CancellationToken.None));
    }

    [Theory]
    [InlineData(HttpStatusCode.PartialContent, false)]
    [InlineData(HttpStatusCode.NoContent, false)]
    [InlineData(HttpStatusCode.Created, false)]
    [InlineData(HttpStatusCode.OK, true)]
    [InlineData(HttpStatusCode.Found, false)]
    public async Task NotAFullRepresentation_IsRejectedWithoutReading(HttpStatusCode status, bool contentRange)
    {
        using var source = new ProbeStream(32);
        using var content = new StreamContent(source);
        if (contentRange) content.Headers.ContentRange = new ContentRangeHeaderValue(0, 31, 64);
        using var client = Client(status, content);
        var result = await BoundedHttpDownloadBuffer.DownloadAsync(
            client, "https://example.invalid/asset", Limit, CancellationToken.None);
        Assert.Null(result);
        Assert.Equal(0L, source.BytesRead);
        Assert.True(source.Disposed);
    }

    [Fact]
    public async Task FullRepresentation_IsReturnedRewoundWithMediaType()
    {
        using var source = new ProbeStream(32);
        using var content = new StreamContent(source);
        content.Headers.ContentLength = 32;
        content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var client = Client(HttpStatusCode.OK, content);
        var result = await BoundedHttpDownloadBuffer.DownloadAsync(
            client, "https://example.invalid/asset", Limit, CancellationToken.None);
        Assert.NotNull(result);
        using var memory = result!.Value.Contenido;
        Assert.Equal("application/pdf", result.Value.ContentType);
        Assert.Equal(32L, memory.Length);
        Assert.Equal(0L, memory.Position);
        Assert.Equal(42, memory.ReadByte());
        Assert.True(source.Disposed);
    }

    [Fact]
    public async Task DeadlineCoversStalledBodyAndDiscardsPartialBytes()
    {
        using var source = new ProbeStream(32, stallAfterFirstRead: true);
        using var content = new StreamContent(source);
        using var client = Client(HttpStatusCode.OK, content);
        client.Timeout = TimeSpan.FromMilliseconds(500);
        var result = await BoundedHttpDownloadBuffer.DownloadAsync(
            client, "https://example.invalid/asset", Limit, CancellationToken.None)
            .WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Null(result);
        Assert.Equal(32L, source.BytesRead);
        Assert.True(source.Disposed);
    }

    [Fact]
    public async Task CallerCancellationIsNotMisreportedAsProviderTimeout()
    {
        using var cancel = new CancellationTokenSource();
        using var source = new ProbeStream(32, cancel, atEof: true);
        using var content = new StreamContent(source);
        using var client = Client(HttpStatusCode.OK, content);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            BoundedHttpDownloadBuffer.DownloadAsync(
                client, "https://example.invalid/asset", Limit, cancel.Token));
        Assert.True(source.Disposed);
    }

    private static HttpClient Client(HttpStatusCode status, HttpContent content) =>
        new(new ResponseHandler(status, content));

    private sealed class ResponseHandler(HttpStatusCode status, HttpContent content) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Null(request.Headers.Range);
            cancellationToken.ThrowIfCancellationRequested();
            return Task.FromResult(new HttpResponseMessage(status) { Content = content });
        }
    }

    private sealed class ProbeStream(
        long length, CancellationTokenSource? cancel = null, bool atEof = false,
        bool failAfterFirstRead = false, bool stallAfterFirstRead = false) : Stream
    {
        public long BytesRead { get; private set; }
        public bool Disposed { get; private set; }
        public override bool CanRead => !Disposed;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override int Read(byte[] buffer, int offset, int count)
            => ReadCore(buffer.AsSpan(offset, count));
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (stallAfterFirstRead && BytesRead > 0)
                return new ValueTask<int>(WaitForCancellationAsync(cancellationToken));
            return ValueTask.FromResult(ReadCore(buffer.Span));
        }
        private static async Task<int> WaitForCancellationAsync(CancellationToken cancellationToken)
        {
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return 0;
        }
        private int ReadCore(Span<byte> buffer)
        {
            if (Disposed) throw new ObjectDisposedException(nameof(ProbeStream));
            if (failAfterFirstRead && BytesRead > 0) throw new IOException("simulated read failure");
            var read = (int)Math.Min(buffer.Length, length - BytesRead);
            buffer[..read].Fill(42);
            BytesRead += read;
            if (atEof ? read == 0 : read > 0) cancel?.Cancel();
            return read;
        }
        protected override void Dispose(bool disposing)
        {
            Disposed = true;
            base.Dispose(disposing);
        }
        public override void Flush() => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }
}
