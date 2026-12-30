using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services.Media;
using System.Net;
using System.Security.Cryptography;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public sealed class QaAud05CompraDocumentoR2Tests
{
    private const string Bucket = "solqaryn-qa-media";
    private const string Id = "8897665544332211aabbccddeeff0000";
    private static StorageTenantContext Tenant(int id) =>
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, id, 1, "QA synthetic", true));
    private static FormFile File(byte[] bytes, string mime, string name) =>
        new(new MemoryStream(bytes, false), 0, bytes.Length, "archivo", name)
        { Headers = new HeaderDictionary(), ContentType = mime };
    private static GetObjectResponse Reply(byte[] bytes, string mime, string? sha = null)
    {
        var response = new GetObjectResponse
        {
            HttpStatusCode = HttpStatusCode.OK, ContentLength = bytes.Length,
            ResponseStream = new MemoryStream(bytes, false)
        };
        response.Headers.ContentType = mime;
        response.Metadata["sha256"] = sha ?? Convert.ToHexString(SHA256.HashData(bytes));
        return response;
    }
    private static R2PurchaseDocumentStorage Adapter(R2PrivateGalleryStorage storage) =>
        new(storage, new HttpContextAccessor(), Mock.Of<IUsuarioScopeService>());

    public static IEnumerable<object[]> Signatures()
    {
        yield return new object[]{"application/pdf","qa.pdf","pdf","%PDF-1.4 QA synthetic"u8.ToArray()};
        yield return new object[]{"image/png","qa.png","png",new byte[]{137,80,78,71,13,10,26,10,1,2,3}};
        yield return new object[]{"image/jpeg","qa.jpg","jpg",new byte[]{255,216,255,224,1,2,3}};
        yield return new object[]{"image/webp","qa.webp","webp","RIFF0000WEBPQA"u8.ToArray()};
    }

    [Theory]
    [MemberData(nameof(Signatures))]
    public async Task Active_R2_adapter_put_read_and_retire_verified_bytes_per_tenant(string mime,string filename,string extension,byte[] bytes)
    {
        var s3 = new Mock<IAmazonS3>(MockBehavior.Strict);
        string? key = null;
        s3.Setup(x=>x.PutObjectAsync(It.IsAny<PutObjectRequest>(),It.IsAny<CancellationToken>()))
            .Callback<PutObjectRequest,CancellationToken>((r,_)=>{
                Assert.Equal(Bucket,r.BucketName); Assert.Equal(mime,r.ContentType);
                Assert.Equal("*",r.IfNoneMatch); Assert.Equal("private, no-store",r.Headers.CacheControl);
                Assert.Equal(Convert.ToHexString(SHA256.HashData(bytes)),r.Metadata["sha256"]);
                Assert.Matches(@"^qa/v1/empresas/7/privado/compras/[a-f0-9]{32}\."+extension+"$",r.Key);
                using var copy = new MemoryStream();r.InputStream.CopyTo(copy);Assert.Equal(bytes,copy.ToArray());
                key=r.Key;
            }).ReturnsAsync(new PutObjectResponse{HttpStatusCode=HttpStatusCode.OK});
        s3.Setup(x=>x.GetObjectAsync(Bucket,It.Is<string>(k=>k==key),It.IsAny<CancellationToken>()))
            .ReturnsAsync(()=>Reply(bytes,mime));
        s3.Setup(x=>x.DeleteObjectAsync(Bucket,It.Is<string>(k=>k==key),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DeleteObjectResponse{HttpStatusCode=HttpStatusCode.NoContent});
        using var storage=new R2PrivateGalleryStorage(s3.Object); var adapter=Adapter(storage);
        var uploaded=await adapter.UploadAsync(Tenant(7),File(bytes,mime,filename));
        Assert.Equal("r2-private",uploaded.ResourceType);Assert.Equal(key,uploaded.PublicId);
        Assert.Equal("r2-private:v1:"+key,uploaded.Url);Assert.Equal(bytes.LongLength,uploaded.SizeBytes);
        Assert.Equal(mime,uploaded.ContentType);
        // The wrong tenant must be rejected before any extra provider call.
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>adapter.DownloadAsync(Tenant(8),uploaded.Url));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>adapter.DeleteAsync(Tenant(8),uploaded.PublicId,uploaded.ResourceType));
        var download=await adapter.DownloadAsync(Tenant(7),uploaded.Url);
        Assert.NotNull(download);using var content=download.Value.Contenido;
        using var mem=new MemoryStream();await content.CopyToAsync(mem);Assert.Equal(bytes,mem.ToArray());
        Assert.Equal(mime,download.Value.ContentType);
        await adapter.DeleteAsync(Tenant(7),uploaded.PublicId,uploaded.ResourceType);
        s3.Verify(x=>x.PutObjectAsync(It.IsAny<PutObjectRequest>(),It.IsAny<CancellationToken>()),Times.Once);
        s3.Verify(x=>x.GetObjectAsync(Bucket,It.IsAny<string>(),It.IsAny<CancellationToken>()),Times.Exactly(2));
        s3.Verify(x=>x.DeleteObjectAsync(Bucket,It.IsAny<string>(),It.IsAny<CancellationToken>()),Times.Once);
        s3.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("application/pdf","qa.pdf")]
    [InlineData("image/png","qa.png")]
    [InlineData("image/jpeg","qa.jpg")]
    [InlineData("image/webp","qa.webp")]
    public async Task Invalid_signature_never_reaches_R2(string mime,string name)
    {
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        using var storage=new R2PrivateGalleryStorage(s3.Object);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>Adapter(storage).UploadAsync(Tenant(7),File([1,2,3,4],mime,name)));
        s3.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("https://example.invalid/private.pdf")]
    [InlineData("r2:v1:qa/v1/empresas/7/privado/compras/8897665544332211aabbccddeeff0000.pdf")]
    [InlineData("r2-private:v1:qa/v1/empresas/7/privado/compras/../otro.pdf")]
    [InlineData("r2-private:v1:qa/v1/empresas/8/privado/compras/8897665544332211aabbccddeeff0000.pdf")]
    public async Task Wrong_reference_is_denied_without_R2_calls(string value)
    {
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        using var storage=new R2PrivateGalleryStorage(s3.Object);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Adapter(storage).DownloadAsync(Tenant(7),value));
        s3.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Corrupt_bytes_and_legacy_type_fail_closed()
    {
        var key=R2TenantMediaKey.Document(Tenant(7),Id,"pdf");
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x=>x.GetObjectAsync(Bucket,key.Value,It.IsAny<CancellationToken>()))
            .ReturnsAsync(()=>Reply("%PDF-1.4 QA"u8.ToArray(),"application/pdf",new string('0',64)));
        using var storage=new R2PrivateGalleryStorage(s3.Object);var adapter=Adapter(storage);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>adapter.DownloadAsync(Tenant(7),"r2-private:v1:"+key.Value));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>adapter.DeleteAsync(Tenant(7),key.Value,"raw-authenticated"));
        s3.VerifyAll();s3.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Logical_retirement_survives_provider_failure_and_recovers_same_exact_object()
    {
        const int purchaseId=9,documentId=17;
        var ctx=new DefaultHttpContext();ctx.Request.Headers[StorageTenantContextResolver.EmpresaHeader]="7";
        var http=new HttpContextAccessor{HttpContext=ctx};
        var scopes=new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x=>x.ObtenerActualAsync(7,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(2,7,1,"QA synthetic",true));
        var purchase=new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x=>x.GetByIdAsync(purchaseId)).ReturnsAsync(new Compra{Id=purchaseId,NumeroCompra="QA-AUD05"});
        var key=R2TenantMediaKey.Document(Tenant(7),Id,"pdf").Value;
        var row=new CompraDocumento{Id=documentId,CompraId=purchaseId,NombreOriginal="qa.pdf",ContentType="application/pdf",SizeBytes=12,
            PublicId=key,ResourceType="r2-private",Url="r2-private:v1:"+key};
        var docs=new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        docs.Setup(x=>x.GetByIdAsync(purchaseId,documentId)).ReturnsAsync(()=>row.Eliminado?null:row);
        docs.Setup(x=>x.GetRetiradoParaLimpiezaAsync(purchaseId,documentId)).ReturnsAsync(()=>row.Eliminado?row:null);
        docs.Setup(x=>x.Update(row));
        docs.Setup(x=>x.SaveChangesAsync()).ReturnsAsync(true);
        docs.Setup(x=>x.GetByCompraIdAsync(purchaseId)).ReturnsAsync(()=>row.Eliminado?new List<CompraDocumento>():new List<CompraDocumento>{row});
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.SetupSequence(x=>x.DeleteObjectAsync(Bucket,key,It.IsAny<CancellationToken>()))
            .ThrowsAsync(new AmazonS3Exception("simulated failure"){StatusCode=HttpStatusCode.ServiceUnavailable})
            .ReturnsAsync(new DeleteObjectResponse{HttpStatusCode=HttpStatusCode.NoContent});
        using var store=new R2PrivateGalleryStorage(s3.Object);
        var user=new Mock<ICurrentUserService>();user.SetupGet(x=>x.UsuarioId).Returns(2);
        var audit=new Mock<IAuditoriaService>();audit.SetReturnsDefault(Task.CompletedTask);
        var service=new CompraDocumentoService(purchase.Object,docs.Object,Adapter(store),user.Object,audit.Object,http,scopes.Object);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>service.DeleteAsync(purchaseId,documentId));
        Assert.True(row.Eliminado);Assert.Equal(2,row.EliminadoPorUsuarioId);Assert.NotNull(row.FechaEliminacion);
        var retiredAt=row.FechaEliminacion;
        Assert.Empty(await service.GetByCompraAsync(purchaseId));Assert.Null(await service.DownloadAsync(purchaseId,documentId));
        Assert.True(await service.DeleteAsync(purchaseId,documentId));
        Assert.Equal(retiredAt,row.FechaEliminacion);Assert.True(row.Eliminado);
        docs.Verify(x=>x.Update(row),Times.Once);docs.Verify(x=>x.SaveChangesAsync(),Times.Once);
        Assert.Single(audit.Invocations.Where(i=>i.Method.Name=="RegistrarAsync"));
        s3.Verify(x=>x.DeleteObjectAsync(Bucket,key,It.IsAny<CancellationToken>()),Times.Exactly(2));
        s3.VerifyNoOtherCalls();
    }
}
