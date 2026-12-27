using Amazon.S3;
using Amazon.S3.Model;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services.Media;
using System.Net;
using System.Security.Cryptography;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public sealed class R2PrivateGalleryStorageTests
{
    private const string Photo = "8897665544332211aabbccddeeff0000";
    private static StorageTenantContext Tenant(int id) =>
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, id, 1, "QA", true));
    private static R2TenantMediaKey Key(int tenant) => R2TenantMediaKey.Sucursal(Tenant(tenant), 4, Photo);
    private static GetObjectResponse Reply(byte[] bytes, string mime = "image/png", string? hash = null)
    {
        var reply = new GetObjectResponse
        {
            HttpStatusCode = HttpStatusCode.OK,
            ContentLength = bytes.Length,
            ResponseStream = new MemoryStream(bytes, writable: false)
        };
        reply.Headers.ContentType = mime;
        reply.Metadata["sha256"] = hash ?? Convert.ToHexString(SHA256.HashData(bytes));
        return reply;
    }

    [Fact]
    public async Task Put_is_conditional_then_verifies_exact_tenant_key_and_bytes()
    {
        var bytes = new byte[] { 1, 2, 3 };
        var s3 = new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x => x.PutObjectAsync(It.Is<PutObjectRequest>(r =>
            r.BucketName == "solqaryn-qa-media" && r.Key == Key(7).Value &&
            r.IfNoneMatch == "*" && r.ContentType == "image/png"), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PutObjectResponse { HttpStatusCode = HttpStatusCode.OK });
        s3.Setup(x => x.GetObjectAsync("solqaryn-qa-media", Key(7).Value, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => Reply(bytes));
        using var storage = new R2PrivateGalleryStorage(s3.Object);
        using var stream = new MemoryStream(bytes);
        await storage.PutVerifiedAsync(Key(7), stream, "image/png", CancellationToken.None);
        s3.VerifyAll();
        s3.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Read_of_other_tenant_uses_distinct_key_and_never_falls_back()
    {
        var s3 = new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x => x.GetObjectAsync("solqaryn-qa-media", Key(8).Value, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new AmazonS3Exception("missing") { StatusCode = HttpStatusCode.NotFound, ErrorCode = "NoSuchKey" });
        using var storage = new R2PrivateGalleryStorage(s3.Object);
        Assert.Null(await storage.GetVerifiedAsync(Key(8), "image/png", CancellationToken.None));
        s3.VerifyAll();
        s3.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Read_rejects_corrupted_hash()
    {
        var s3 = new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x => x.GetObjectAsync("solqaryn-qa-media", Key(7).Value, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => Reply([1, 2, 3], hash: new string('0', 64)));
        using var storage = new R2PrivateGalleryStorage(s3.Object);
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.GetVerifiedAsync(Key(7), "image/png", CancellationToken.None));
        s3.VerifyAll();
    }

    [Fact]
    public async Task Unauthorized_or_conflicting_upload_is_not_retried()
    {
        var s3 = new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x => x.PutObjectAsync(It.IsAny<PutObjectRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new AmazonS3Exception("forbidden") { StatusCode = HttpStatusCode.Forbidden, ErrorCode = "AccessDenied" });
        using var storage = new R2PrivateGalleryStorage(s3.Object);
        using var input = new MemoryStream([1, 2, 3]);
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.PutVerifiedAsync(Key(7), input, "image/png", CancellationToken.None));
        s3.Verify(x => x.PutObjectAsync(It.IsAny<PutObjectRequest>(), It.IsAny<CancellationToken>()), Times.Once);
        s3.VerifyNoOtherCalls();
    }
}
