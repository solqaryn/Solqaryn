using System;
using System.IO;
using System.Net.Http;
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

    private sealed class ProbeStream(
        long length, CancellationTokenSource? cancel = null, bool atEof = false,
        bool failAfterFirstRead = false) : Stream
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
            return ValueTask.FromResult(ReadCore(buffer.Span));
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
