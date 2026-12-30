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

public sealed class QaAud05R2UploadAckTests
{
    // Transport and repository doubles only: no shared QA database, R2, secret or fault injection.
    [Theory]
    [InlineData(true, false)]
    [InlineData(false, false)]
    [InlineData(false, true)]
    public async Task Uncertain_upload_ack_never_blindly_deletes_and_unowned_candidate_remains_explicit(
        bool committedBeforeLostReply, bool returnedFalse)
    {
        const int tenantId=7, purchaseId=9, documentId=17, actorId=2;
        const string bucket="solqaryn-qa-media", mime="application/pdf", filename="qa-ack.pdf";
        var bytes="%PDF-1.4 QA synthetic ack"u8.ToArray();
        var ctx=new DefaultHttpContext();
        ctx.Request.Headers[StorageTenantContextResolver.EmpresaHeader]="7";
        var http=new HttpContextAccessor{HttpContext=ctx};
        var scopes=new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x=>x.ObtenerActualAsync(tenantId,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(actorId,tenantId,1,"QA synthetic",true));
        var purchase=new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x=>x.GetByIdAsync(purchaseId))
            .ReturnsAsync(new Compra{Id=purchaseId,NumeroCompra="QA-AUD05-ACK"});
        var docs=new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        CompraDocumento? submitted=null, persisted=null;
        docs.Setup(x=>x.CountByCompraIdAsync(purchaseId)).ReturnsAsync(0);
        docs.Setup(x=>x.AddAsync(It.IsAny<CompraDocumento>()))
            .Callback<CompraDocumento>(d=>submitted=d).Returns(Task.CompletedTask);
        docs.Setup(x=>x.SaveChangesAsync()).Returns(()=>{
            Assert.NotNull(submitted);
            if(committedBeforeLostReply){submitted!.Id=documentId;persisted=submitted;}
            return returnedFalse?Task.FromResult(false):
                Task.FromException<bool>(new InvalidOperationException("synthetic lost database acknowledgment"));
        });
        docs.Setup(x=>x.GetByCompraIdAsync(purchaseId))
            .ReturnsAsync(()=>persisted is null?new List<CompraDocumento>():new List<CompraDocumento>{persisted});
        docs.Setup(x=>x.GetByIdAsync(purchaseId,documentId)).ReturnsAsync(()=>persisted);

        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        string? objectKey=null;
        s3.Setup(x=>x.PutObjectAsync(It.IsAny<PutObjectRequest>(),It.IsAny<CancellationToken>()))
            .Callback<PutObjectRequest,CancellationToken>((r,_)=>{
                Assert.Equal(bucket,r.BucketName);
                Assert.Equal("private, no-store",r.Headers.CacheControl);
                Assert.Equal("*",r.IfNoneMatch);
                Assert.Matches(@"^qa/v1/empresas/7/privado/compras/[a-f0-9]{32}\.pdf$",r.Key);
                objectKey=r.Key;
            }).ReturnsAsync(new PutObjectResponse{HttpStatusCode=HttpStatusCode.OK});
        s3.Setup(x=>x.GetObjectAsync(bucket,It.Is<string>(k=>k==objectKey),It.IsAny<CancellationToken>()))
            .ReturnsAsync(()=>{
                var response=new GetObjectResponse{HttpStatusCode=HttpStatusCode.OK,ContentLength=bytes.Length,
                    ResponseStream=new MemoryStream(bytes,false)};
                response.Headers.ContentType=mime; response.Metadata["sha256"]=Convert.ToHexString(SHA256.HashData(bytes));
                return response;
            });
        using var store=new R2PrivateGalleryStorage(s3.Object);
        var storage=new R2PurchaseDocumentStorage(store,http,scopes.Object);
        var user=new Mock<ICurrentUserService>();user.SetupGet(x=>x.UsuarioId).Returns(actorId);
        var audit=new Mock<IAuditoriaService>();audit.SetReturnsDefault(Task.CompletedTask);
        var service=new CompraDocumentoService(purchase.Object,docs.Object,storage,user.Object,audit.Object,http,scopes.Object);
        var file=new FormFile(new MemoryStream(bytes,false),0,bytes.Length,"archivo",filename)
            { Headers=new HeaderDictionary(),ContentType=mime };

        if(returnedFalse)
            await Assert.ThrowsAsync<ConflictException>(()=>service.UploadAsync(purchaseId,file));
        else
            await Assert.ThrowsAsync<InvalidOperationException>(()=>service.UploadAsync(purchaseId,file));
        Assert.NotNull(objectKey);Assert.NotNull(submitted);
        Assert.Equal(objectKey,submitted!.PublicId);Assert.Equal("r2-private:v1:"+objectKey,submitted.Url);
        Assert.Empty(audit.Invocations.Where(i=>i.Method.Name=="RegistrarAsync"));
        docs.Verify(x=>x.AddAsync(It.IsAny<CompraDocumento>()),Times.Once);
        docs.Verify(x=>x.SaveChangesAsync(),Times.Once);

        var listed=await service.GetByCompraAsync(purchaseId);
        var downloaded=await service.DownloadAsync(purchaseId,documentId);
        if(committedBeforeLostReply)
        {
            Assert.Single(listed);Assert.Equal(documentId,listed[0].Id);
            Assert.NotNull(downloaded);
            using var stream=downloaded.Value.Contenido;
            using var copy=new MemoryStream();await stream.CopyToAsync(copy);Assert.Equal(bytes,copy.ToArray());
        }
        else
        {
            // An unreferenced object is only a reconciliation candidate. This test does not claim
            // a production reconciler exists or that it may be removed on an ambiguous acknowledgment.
            Assert.Empty(listed);Assert.Null(downloaded);Assert.Null(persisted);
        }
        s3.Verify(x=>x.PutObjectAsync(It.IsAny<PutObjectRequest>(),It.IsAny<CancellationToken>()),Times.Once);
        s3.Verify(x=>x.GetObjectAsync(bucket,It.IsAny<string>(),It.IsAny<CancellationToken>()),
            Times.Exactly(committedBeforeLostReply?2:1));
        s3.Verify(x=>x.DeleteObjectAsync(bucket,It.IsAny<string>(),It.IsAny<CancellationToken>()),Times.Never);
        s3.VerifyNoOtherCalls();
    }
}
