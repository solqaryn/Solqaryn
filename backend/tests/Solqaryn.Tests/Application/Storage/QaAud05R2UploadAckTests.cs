using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Microsoft.AspNetCore.Authorization;
using System.Reflection;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services.Media;
using System.Net;
using System.Security.Cryptography;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public sealed class QaAud05R2UploadAckTests
{
    // Regression of old a51c684 acknowledgment characterization. The expected
    // invariant is now a durable reservation before any provider write.
    [Theory]
    [InlineData(true,false,false)]
    [InlineData(false,false,false)]
    [InlineData(false,true,false)]
    [InlineData(false,true,true)]
    public async Task LostAck_ResumesExactlySameReservation_WithoutUnownedObject(bool failReservationOnce,bool committedBeforeLostReply,bool missingOnReplay)
    {
        const int tenantId=7,purchaseId=9,documentId=17,actorId=2;
        const string bucket="solqaryn-qa-media",mime="application/pdf",filename="qa-ack.pdf";
        var bytes="%PDF-1.4 QA synthetic ack"u8.ToArray();
        var operation=Guid.NewGuid().ToString("N");
        FormFile File()=>new(new MemoryStream(bytes,false),0,bytes.Length,"archivo",filename)
            {Headers=new HeaderDictionary(),ContentType=mime};
        var ctx=new DefaultHttpContext();ctx.Request.Headers[StorageTenantContextResolver.EmpresaHeader]="7";
        var http=new HttpContextAccessor{HttpContext=ctx};
        var scopes=new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x=>x.ObtenerActualAsync(tenantId,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(actorId,tenantId,1,"QA synthetic",true));
        var purchase=new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x=>x.GetByIdAsync(purchaseId)).ReturnsAsync(new Compra{Id=purchaseId,NumeroCompra="QA-AUD05-ACK"});
        var docs=new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        var durable=docs.As<ICompraDocumentoReservaRepository>();
        var permissions=new Mock<IPermisoService>(MockBehavior.Strict);
        permissions.Setup(x=>x.VerificarPermisoAsync(tenantId,ModuloSistema.Compras,AccionPermiso.Editar)).Returns(Task.CompletedTask);
        permissions.Setup(x=>x.TienePermisoAsync(tenantId,ModuloSistema.Compras,AccionPermiso.Editar)).ReturnsAsync(true);
        CompraDocumento? row=null;
        var reserveFails=failReservationOnce;
        var confirmFails=!failReservationOnce;
        int reservations=0, confirmations=0;
        durable.Setup(x=>x.ReservarAsync(It.IsAny<StorageTenantContext>(),It.IsAny<CompraDocumento>(),
            It.IsAny<Func<CancellationToken,Task>>(),It.IsAny<CancellationToken>()))
            .Returns(async (StorageTenantContext t,CompraDocumento c,Func<CancellationToken,Task> auth,CancellationToken ct)=>{
                await auth(ct);
                if(reserveFails){reserveFails=false;throw new InvalidOperationException("synthetic reserve ack failure");}
                if(row is null){reservations++;row=c;row.Id=documentId;Assert.Equal(0,row.EstadoCarga);}
                else if(row.OperacionCarga!=c.OperacionCarga||row.Sha256!=c.Sha256||row.PublicId!=c.PublicId)
                    throw new ConflictException("synthetic mismatch");
                return row;
            });
        durable.Setup(x=>x.ConfirmarAsync(It.IsAny<StorageTenantContext>(),It.IsAny<CompraDocumento>(),
            It.IsAny<Func<CompraDocumento,CancellationToken,Task>>(),It.IsAny<Func<CancellationToken,Task>>(),It.IsAny<CancellationToken>()))
            .Returns(async (StorageTenantContext t,CompraDocumento c,Func<CompraDocumento,CancellationToken,Task> upload,
                Func<CancellationToken,Task> auth,CancellationToken ct)=>{
                Assert.Same(row,c);await auth(ct);
                if(row!.EstadoCarga==1)return row;
                await upload(row,ct);
                if(confirmFails){confirmFails=false;if(committedBeforeLostReply){row.EstadoCarga=1;confirmations++;}
                    throw new InvalidOperationException("synthetic confirmation ack failure");}
                row.EstadoCarga=1;confirmations++;return row;
            });
        docs.Setup(x=>x.GetByCompraIdAsync(purchaseId)).ReturnsAsync(()=>row is null?new List<CompraDocumento>():new List<CompraDocumento>{row});
        docs.Setup(x=>x.GetByIdAsync(purchaseId,documentId)).ReturnsAsync(()=>row);
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        string? key=null;int puts=0;var missing=false;
        s3.Setup(x=>x.PutObjectAsync(It.IsAny<PutObjectRequest>(),It.IsAny<CancellationToken>()))
            .Returns((PutObjectRequest r,CancellationToken _)=>{
                Assert.NotNull(row);Assert.Equal(0,row!.EstadoCarga);Assert.Equal(row.PublicId,r.Key);
                Assert.Equal(bucket,r.BucketName);Assert.Equal("private, no-store",r.Headers.CacheControl);Assert.Equal("*",r.IfNoneMatch);
                Assert.Equal(Convert.ToHexString(SHA256.HashData(bytes)),row.Sha256);
                puts++;
                if(key is not null){Assert.Equal(key,r.Key);return Task.FromException<PutObjectResponse>(new AmazonS3Exception("same object"){StatusCode=HttpStatusCode.PreconditionFailed});}
                key=r.Key;return Task.FromResult(new PutObjectResponse{HttpStatusCode=HttpStatusCode.OK});
            });
        s3.Setup(x=>x.GetObjectAsync(bucket,It.Is<string>(k=>k==key),It.IsAny<CancellationToken>()))
            .Returns(()=>{
                if(missing)return Task.FromException<GetObjectResponse>(new AmazonS3Exception("synthetic missing")
                    {StatusCode=HttpStatusCode.NotFound,ErrorCode="NoSuchKey"});
                var response=new GetObjectResponse{HttpStatusCode=HttpStatusCode.OK,ContentLength=bytes.Length,
                    ResponseStream=new MemoryStream(bytes,false)};
                response.Headers.ContentType=mime;response.Metadata["sha256"]=Convert.ToHexString(SHA256.HashData(bytes));
                return Task.FromResult(response);
            });
        using var store=new R2PrivateGalleryStorage(s3.Object);
        var storage=new R2PurchaseDocumentStorage(store,http,scopes.Object);
        var user=new Mock<ICurrentUserService>();user.SetupGet(x=>x.UsuarioId).Returns(actorId);
        var audit=new Mock<IAuditoriaService>();audit.SetReturnsDefault(Task.CompletedTask);
        var service=new CompraDocumentoService(purchase.Object,docs.Object,storage,user.Object,audit.Object,http,scopes.Object,permissions.Object);
        await Assert.ThrowsAsync<InvalidOperationException>(()=>service.UploadAsync(purchaseId,File(),operation));
        if(failReservationOnce){Assert.Null(row);Assert.Equal(0,puts);}
        else
        {
            Assert.NotNull(row);Assert.Equal(1,puts);Assert.Equal(committedBeforeLostReply?1:0,row!.EstadoCarga);
            if(!committedBeforeLostReply)
            {
                var list=await service.GetByCompraAsync(purchaseId);Assert.Single(list);Assert.True(list[0].CargaPendiente);Assert.Equal(operation,list[0].OperacionCarga);
                Assert.Null(await service.DownloadAsync(purchaseId,documentId));
            }
        }
        if(missingOnReplay)
        {
            missing=true;
            await Assert.ThrowsAsync<ConflictException>(()=>service.UploadAsync(purchaseId,File(),operation));
            Assert.Equal(1,puts);
            missing=false; // isolated double models later authorized reconciliation
        }
        var dto=await service.UploadAsync(purchaseId,File(),operation);
        Assert.Equal(documentId,dto.Id);Assert.False(dto.CargaPendiente);Assert.Null(dto.OperacionCarga);
        Assert.Equal(1,reservations);Assert.Equal(1,confirmations);
        Assert.Equal(failReservationOnce||committedBeforeLostReply?1:2,puts);
        var download=await service.DownloadAsync(purchaseId,documentId);Assert.NotNull(download);
        using var stream=download.Value.Contenido;using var copy=new MemoryStream();await stream.CopyToAsync(copy);Assert.Equal(bytes,copy.ToArray());
        s3.Verify(x=>x.DeleteObjectAsync(bucket,It.IsAny<string>(),It.IsAny<CancellationToken>()),Times.Never);
    }

    [Fact]
    public async Task ReaderOwnPurchase_OnlyConfirmedMetadata_AndRoutePermissionsRemainExact()
    {
        const int tenant=7,actor=2,compra=9;
        var ctx=new DefaultHttpContext();ctx.Request.Headers[StorageTenantContextResolver.EmpresaHeader]="7";
        var http=new HttpContextAccessor{HttpContext=ctx};
        var scopes=new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x=>x.ObtenerActualAsync(tenant,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(actor,tenant,1,"QA synthetic reader",false));
        var purchase=new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x=>x.GetByIdAsync(compra)).ReturnsAsync(new Compra{Id=compra,NumeroCompra="QA-READ"});
        var docs=new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        CompraDocumento D(int id,int estado,bool eliminado)=>new(){Id=id,CompraId=compra,EstadoCarga=estado,Eliminado=eliminado,
            CreadoPorUsuarioId=actor,NombreOriginal="qa.pdf",ContentType="application/pdf",SizeBytes=12,
            OperacionCarga=Guid.NewGuid().ToString("N"),Url="not-to-be-disclosed",PublicId="not-to-be-disclosed"};
        var confirmed=D(11,1,false);var pending=D(12,0,false);var retiring=D(13,2,true);
        docs.Setup(x=>x.GetByCompraIdAsync(compra)).ReturnsAsync(new List<CompraDocumento>{confirmed,pending,retiring});
        docs.Setup(x=>x.GetByIdAsync(compra,pending.Id)).ReturnsAsync(pending);
        var permissions=new Mock<IPermisoService>(MockBehavior.Strict);
        permissions.Setup(x=>x.TienePermisoAsync(tenant,ModuloSistema.Compras,AccionPermiso.Editar)).ReturnsAsync(false);
        var storage=new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var user=new Mock<ICurrentUserService>();user.SetupGet(x=>x.UsuarioId).Returns(actor);
        var service=new CompraDocumentoService(purchase.Object,docs.Object,storage.Object,user.Object,new Mock<IAuditoriaService>().Object,http,scopes.Object,permissions.Object);
        var only=Assert.Single(await service.GetByCompraAsync(compra));
        Assert.Equal(confirmed.Id,only.Id);Assert.False(only.CargaPendiente);Assert.False(only.RetiroPendiente);Assert.Null(only.OperacionCarga);
        Assert.Null(await service.DownloadAsync(compra,pending.Id));
        storage.VerifyNoOtherCalls();
        var controller=typeof(ComprasController);
        Assert.NotNull(controller.GetCustomAttribute<AuthorizeAttribute>());
        foreach(var (method,action) in new[]{
            (nameof(ComprasController.GetDocumentos),AccionPermiso.Ver),
            (nameof(ComprasController.UploadDocumento),AccionPermiso.Editar),
            (nameof(ComprasController.DownloadDocumento),AccionPermiso.Exportar),
            (nameof(ComprasController.DeleteDocumento),AccionPermiso.Editar)})
        {
            var route=controller.GetMethod(method)!;
            Assert.Null(route.GetCustomAttribute<AllowAnonymousAttribute>());
            var permiso=Assert.Single(route.CustomAttributes.Where(a=>a.AttributeType==typeof(RequierePermisoAttribute)));
            Assert.Equal((int)ModuloSistema.Compras,Convert.ToInt32(permiso.ConstructorArguments[0].Value));
            Assert.Equal((int)action,Convert.ToInt32(permiso.ConstructorArguments[1].Value));
        }
    }

    [Fact]
    public async Task RetirementConfirmedOnlyAfterPhysicalAbsence_SameTombstoneOnProviderFailure()
    {
        const int tenant=7,actor=2,compra=9,docId=17;
        const string bucket="solqaryn-qa-media",mime="application/pdf";
        var data="%PDF-1.4 QA retiro"u8.ToArray();
        var token=Guid.NewGuid().ToString("N");
        var key=$"qa/v1/empresas/{tenant}/privado/compras/{token}.pdf";
        var row=new CompraDocumento{Id=docId,CompraId=compra,NombreOriginal="qa.pdf",ContentType=mime,SizeBytes=data.Length,
            CreadoPorUsuarioId=actor,EstadoCarga=1,OperacionCarga=token,Sha256=Convert.ToHexString(SHA256.HashData(data)),
            ResourceType="r2-private",PublicId=key,Url="r2-private:v1:"+key};
        var ctx=new DefaultHttpContext();ctx.Request.Headers[StorageTenantContextResolver.EmpresaHeader]="7";
        var http=new HttpContextAccessor{HttpContext=ctx};
        var scopes=new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x=>x.ObtenerActualAsync(tenant,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(actor,tenant,1,"QA synthetic",false));
        var purchase=new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x=>x.GetByIdAsync(compra)).ReturnsAsync(new Compra{Id=compra});
        var docs=new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        var durable=docs.As<ICompraDocumentoReservaRepository>();
        var permissions=new Mock<IPermisoService>(MockBehavior.Strict);
        permissions.Setup(x=>x.VerificarPermisoAsync(tenant,ModuloSistema.Compras,AccionPermiso.Editar)).Returns(Task.CompletedTask);
        permissions.Setup(x=>x.TienePermisoAsync(tenant,ModuloSistema.Compras,AccionPermiso.Editar)).ReturnsAsync(true);
        docs.Setup(x=>x.GetByIdAsync(compra,docId)).ReturnsAsync(()=>row.Eliminado?null:row);
        docs.Setup(x=>x.GetRetiradoParaLimpiezaAsync(compra,docId)).ReturnsAsync(()=>row.Eliminado?row:null);
        docs.Setup(x=>x.GetByCompraIdAsync(compra)).ReturnsAsync(()=>row.EstadoCarga==3?new List<CompraDocumento>():new List<CompraDocumento>{row});
        var transitions=0;var finalized=0;var deleteAttempts=0;var exists=true;
        durable.Setup(x=>x.IniciarRetiroAsync(It.IsAny<StorageTenantContext>(),compra,docId,
            It.IsAny<Func<CancellationToken,Task>>(),It.IsAny<CancellationToken>()))
            .Returns(async (StorageTenantContext t,int c,int d,Func<CancellationToken,Task> auth,CancellationToken ct)=>{
                await auth(ct);if(!row.Eliminado){row.Eliminado=true;row.EstadoCarga=2;transitions++;}
                return row;
            });
        durable.Setup(x=>x.TerminarRetiroAsync(It.IsAny<StorageTenantContext>(),row,
            It.IsAny<Func<CancellationToken,Task>>(),It.IsAny<CancellationToken>()))
            .Returns(async (StorageTenantContext t,CompraDocumento r,Func<CancellationToken,Task> auth,CancellationToken ct)=>{
                await auth(ct);Assert.False(exists);
                if(row.EstadoCarga==2){row.EstadoCarga=3;finalized++;}
            });
        var s3=new Mock<IAmazonS3>(MockBehavior.Strict);
        s3.Setup(x=>x.DeleteObjectAsync(bucket,key,It.IsAny<CancellationToken>()))
            .Returns(()=>{
                Assert.True(row.Eliminado);Assert.True(row.EstadoCarga is 2 or 3);deleteAttempts++;
                if(deleteAttempts==1)return Task.FromException<DeleteObjectResponse>(new AmazonS3Exception("simulated 503"){StatusCode=HttpStatusCode.ServiceUnavailable});
                if(deleteAttempts>=3)exists=false;
                return Task.FromResult(new DeleteObjectResponse{HttpStatusCode=HttpStatusCode.NoContent});
            });
        s3.Setup(x=>x.GetObjectAsync(bucket,key,It.IsAny<CancellationToken>()))
            .Returns(()=>{
                if(!exists)return Task.FromException<GetObjectResponse>(new AmazonS3Exception("absent"){StatusCode=HttpStatusCode.NotFound,ErrorCode="NoSuchKey"});
                var value=new GetObjectResponse{HttpStatusCode=HttpStatusCode.OK,ContentLength=data.Length,ResponseStream=new MemoryStream(data,false)};
                value.Headers.ContentType=mime;value.Metadata["sha256"]=Convert.ToHexString(SHA256.HashData(data));return Task.FromResult(value);
            });
        using var store=new R2PrivateGalleryStorage(s3.Object);
        var storage=new R2PurchaseDocumentStorage(store,http,scopes.Object);
        var user=new Mock<ICurrentUserService>();user.SetupGet(x=>x.UsuarioId).Returns(actor);
        var svc=new CompraDocumentoService(purchase.Object,docs.Object,storage,user.Object,new Mock<IAuditoriaService>().Object,http,scopes.Object,permissions.Object);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.DeleteAsync(compra,docId));
        Assert.True(exists);Assert.Equal(2,row.EstadoCarga);
        Assert.True((Assert.Single(await svc.GetByCompraAsync(compra))).RetiroPendiente);
        Assert.Null(await svc.DownloadAsync(compra,docId));
        await Assert.ThrowsAsync<ConflictException>(()=>svc.DeleteAsync(compra,docId));
        Assert.True(exists);Assert.Equal(2,row.EstadoCarga);Assert.Equal(0,finalized);
        Assert.True(await svc.DeleteAsync(compra,docId));Assert.False(exists);Assert.Equal(3,row.EstadoCarga);
        Assert.True(await svc.DeleteAsync(compra,docId));Assert.Empty(await svc.GetByCompraAsync(compra));
        Assert.Equal(4,deleteAttempts);Assert.Equal(1,transitions);Assert.Equal(1,finalized);
    }
}
