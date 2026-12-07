using System.IO;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class ImageDownloadBufferTests
{
    [Fact]
    public async Task DeclaredOversize_IsRejectedWithoutReading()
    {
        using var source = new CountedStream(ImagenUploadSecurity.MaximoBytes + 1);
        using var content = new StreamContent(source);
        content.Headers.ContentLength = ImagenUploadSecurity.MaximoBytes + 1;
        Assert.Null(await ImageDownloadBuffer.ReadAsync(content, CancellationToken.None));
        Assert.Equal(0L, source.BytesRead);
    }

    [Fact]
    public async Task ExactLimitWithoutLength_IsAcceptedAndRewound()
    {
        var limit = ImagenUploadSecurity.MaximoBytes;
        using var source = new CountedStream(limit);
        using var content = new StreamContent(source);
        using var result = await ImageDownloadBuffer.ReadAsync(content, CancellationToken.None);
        Assert.NotNull(result);
        Assert.Equal(limit, result!.Length);
        Assert.Equal(0L, result.Position);
        Assert.Equal(limit, source.BytesRead);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ActualOversize_IsRejectedDespiteAbsentOrUnderdeclaredLength(bool underdeclared)
    {
        var limit = ImagenUploadSecurity.MaximoBytes;
        using var source = new CountedStream(limit + 100000);
        using var content = new StreamContent(source);
        if (underdeclared) content.Headers.ContentLength = 1;
        Assert.Null(await ImageDownloadBuffer.ReadAsync(content, CancellationToken.None));
        Assert.Equal(limit + 1, source.BytesRead);
    }

    [Fact]
    public async Task Cancellation_IsNotConvertedToMissingImage()
    {
        using var cancel = new CancellationTokenSource();
        using var source = new CountedStream(81921, cancel);
        using var content = new StreamContent(source);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            ImageDownloadBuffer.ReadAsync(content, cancel.Token));
        Assert.True(source.BytesRead > 0);
    }

    private sealed class CountedStream(long length, CancellationTokenSource? cancel = null) : Stream
    {
        public long BytesRead { get; private set; }
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override int Read(byte[] buffer, int offset, int count)
        {
            var read = (int)Math.Min(count, length - BytesRead);
            buffer.AsSpan(offset, read).Clear();
            BytesRead += read;
            if (read > 0) cancel?.Cancel();
            return read;
        }
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var read = (int)Math.Min(buffer.Length, length - BytesRead);
            buffer.Span[..read].Clear();
            BytesRead += read;
            if (read > 0) cancel?.Cancel();
            return ValueTask.FromResult(read);
        }
        public override void Flush() => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }
}
