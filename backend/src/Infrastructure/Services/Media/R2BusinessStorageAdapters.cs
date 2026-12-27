using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Services.Media;

internal sealed class R2ImageStorageService(R2PrivateGalleryStorage store, IHttpContextAccessor http,
    IUsuarioScopeService scopes) : IImageStorageService
{
    private CancellationToken RequestAborted => http.HttpContext?.RequestAborted ?? default;
    private Task<StorageTenantContext> Tenant() =>
        StorageTenantContextResolver.ResolverRequeridoAsync(http, scopes, RequestAborted);

    public async Task<(string Url,string PublicId)> UploadAsync(IFormFile file) =>
        await UploadAsync(await Tenant(),file,RequestAborted);

    public Task<(string Url,string PublicId)> UploadAsync(StorageTenantContext tenant,IFormFile file,CancellationToken ct=default)
    {
        tenant.ExigirEscritura();
        return PutImage(R2TenantMediaKey.Visual(tenant,false,Guid.NewGuid().ToString("N")),file,false,ct);
    }

    public Task<(string Url,string PublicId)> UploadCategoriaGaleriaAsync(StorageTenantContext tenant,IFormFile file,CancellationToken ct=default)
    {
        tenant.ExigirEscritura();
        return PutImage(R2TenantMediaKey.Visual(tenant,true,Guid.NewGuid().ToString("N")),file,true,ct);
    }

    public async Task<(string Url,string PublicId)> UploadPlataformaLogoAsync(IFormFile file)
    {
        await RequirePlatform();
        return await PutImage(R2TenantMediaKey.Logo(Guid.NewGuid().ToString("N")),file,false,RequestAborted);
    }

    private async Task<(string,string)> PutImage(R2TenantMediaKey key,IFormFile file,bool category,CancellationToken ct)
    {
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
        // Reuse the existing strict decode, metadata stripping and size validation.
        using var media=category?await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(file,deadline.Token)
            :await ImagenUploadSecurity.ProcesarAsync(file,deadline.Token);
        await store.PutVerifiedAsync(key,media.Contenido,media.ContentType,deadline.Token);
        return (R2TenantMediaKey.VisualReference+key.Value,key.Value);
    }

    public async Task DeleteAsync(string publicId) => await DeleteAsync(await Tenant(),publicId,RequestAborted);
    public Task DeleteAsync(StorageTenantContext tenant,string publicId,CancellationToken ct=default)
    {
        tenant.ExigirEscritura();
        var key=R2TenantMediaKey.Parse(publicId);
        if(key.Kind!=R2TenantMediaKey.MediaKind.ImagenEmpresa)throw Denied();
        key.ExigirEmpresa(tenant);
        return store.DeleteAsync(key,ct);
    }
    public bool EsLogoPlataformaAdministrado(string publicId)
    {
        try { return R2TenantMediaKey.Parse(publicId).Kind==R2TenantMediaKey.MediaKind.LogoPlataforma; }
        catch(ForbiddenAccessException) { return false; }
    }
    public async Task DeletePlataformaLogoAsync(string publicId)
    {
        await RequirePlatform();
        if(!EsLogoPlataformaAdministrado(publicId))throw Denied();
        await store.DeleteAsync(R2TenantMediaKey.Parse(publicId),RequestAborted);
    }

    public async Task<(Stream Contenido,string ContentType)?> DownloadAsync(string url) =>
        await DownloadAsync(await Tenant(),url,RequestAborted);
    public async Task<(Stream Contenido,string ContentType)?> DownloadAsync(StorageTenantContext tenant,string url,CancellationToken ct=default)
    {
        var key=R2TenantMediaKey.FromVisualReference(url);
        if(key.Kind!=R2TenantMediaKey.MediaKind.ImagenEmpresa)throw Denied();
        key.ExigirEmpresa(tenant);
        return await store.GetMediaAsync(key,ct);
    }

    private async Task RequirePlatform()
    {
        var ctx=http.HttpContext;
        if(ctx?.User.Identity?.IsAuthenticated!=true || ctx.User.FindFirst("sesionPlataforma")?.Value!="true" ||
            ctx.User.HasClaim(c=>c.Type is "empresaEntrada" or "revisionPlataforma") ||
            !await scopes.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,RequestAborted))
            throw Denied();
    }
    private static ForbiddenAccessException Denied()=>new("El recurso visual no pertenece al contexto acreditado.");
}

internal sealed class R2ProfileImageStorage(R2PrivateGalleryStorage store,ICurrentUserService current,
    IHttpContextAccessor http) : IPerfilImagenStorageService
{
    private int User() => current.UsuarioId is int id && id>0 && http.HttpContext?.User.Identity?.IsAuthenticated==true
        ?id:throw new ForbiddenAccessException("Identidad de perfil no acreditada.");
    public async Task<(string Url,string PublicId)> UploadAsync(IFormFile foto)
    {
        var key=R2TenantMediaKey.Profile(User(),Guid.NewGuid().ToString("N"));
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(http.HttpContext?.RequestAborted??default);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
        using var media=await ImagenUploadSecurity.ProcesarPerfilAsync(foto,deadline.Token);
        await store.PutVerifiedAsync(key,media.Contenido,media.ContentType,deadline.Token);
        return(R2TenantMediaKey.VisualReference+key.Value,key.Value);
    }
    public Task DeleteAsync(string publicId)
    {
        var key=R2TenantMediaKey.Parse(publicId);
        if(key.Kind!=R2TenantMediaKey.MediaKind.Perfil||key.UserId!=User())
            throw new ForbiddenAccessException("La fotografía no pertenece a la identidad autenticada.");
        return store.DeleteAsync(key,http.HttpContext?.RequestAborted??default);
    }
}

internal sealed class R2PurchaseDocumentStorage(R2PrivateGalleryStorage store,IHttpContextAccessor http,
    IUsuarioScopeService scopes) : ICompraDocumentoStorageService
{
    internal const string ResourceType="r2-private";
    private CancellationToken RequestAborted=>http.HttpContext?.RequestAborted??default;
    private Task<StorageTenantContext> Tenant()=>StorageTenantContextResolver.ResolverRequeridoAsync(http,scopes,RequestAborted);
    public async Task<DocumentoAlmacenado> UploadAsync(IFormFile file)=>await UploadAsync(await Tenant(),file,RequestAborted);
    public async Task<DocumentoAlmacenado> UploadAsync(StorageTenantContext tenant,IFormFile file,CancellationToken ct=default)
    {
        tenant.ExigirEscritura();
        var ext=Extension(file.ContentType);
        var key=R2TenantMediaKey.Document(tenant,Guid.NewGuid().ToString("N"),ext);
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
        if(file.Length is <=0 or >10*1024*1024)throw Error();
        await using var input=file.OpenReadStream();
        using var bytes=new MemoryStream();
        var buffer=new byte[64*1024]; int n;
        while((n=await input.ReadAsync(buffer.AsMemory(),deadline.Token))!=0)
        {
            if(bytes.Length+n>key.MaxBytes)throw Error();
            await bytes.WriteAsync(buffer.AsMemory(0,n),deadline.Token);
        }
        if(bytes.Length!=file.Length || !ValidSignature(bytes,ext))throw Error();
        bytes.Position=0;
        await store.PutVerifiedAsync(key,bytes,file.ContentType,deadline.Token);
        return new(R2TenantMediaKey.DocumentReference+key.Value,key.Value,ResourceType,file.ContentType,bytes.Length);
    }
    public async Task DeleteAsync(string publicId,string resourceType)=>
        await DeleteAsync(await Tenant(),publicId,resourceType,RequestAborted);
    public Task DeleteAsync(StorageTenantContext tenant,string publicId,string resourceType,CancellationToken ct=default)
    {
        tenant.ExigirEscritura();
        if(resourceType!=ResourceType)throw Denied();
        var key=R2TenantMediaKey.Parse(publicId);
        RequireDocument(tenant,key);
        return store.DeleteAsync(key,ct);
    }
    public async Task<(Stream Contenido,string ContentType)?> DownloadAsync(string reference)=>
        await DownloadAsync(await Tenant(),reference,RequestAborted);
    public async Task<(Stream Contenido,string ContentType)?> DownloadAsync(StorageTenantContext tenant,string reference,CancellationToken ct=default)
    {
        if(!reference.StartsWith(R2TenantMediaKey.DocumentReference,StringComparison.Ordinal))throw Denied();
        var key=R2TenantMediaKey.Parse(reference[R2TenantMediaKey.DocumentReference.Length..]);
        RequireDocument(tenant,key);
        var ext=key.Value[(key.Value.LastIndexOf('.')+1)..];
        var mime=Mime(ext);
        var result=await store.GetVerifiedAsync(key,mime,ct);
        if(result is null)return null;
        if(!ValidSignature(result,ext)){result.Dispose();throw Error();}
        return(result,mime);
    }
    private static void RequireDocument(StorageTenantContext tenant,R2TenantMediaKey key)
    {if(key.Kind!=R2TenantMediaKey.MediaKind.DocumentoPrivado)throw Denied();key.ExigirEmpresa(tenant);}
    private static string Extension(string mime)=>mime switch
    {"application/pdf"=>"pdf","image/jpeg"=>"jpg","image/png"=>"png","image/webp"=>"webp",_=>throw Error()};
    private static string Mime(string ext)=>ext switch
    {"pdf"=>"application/pdf","jpg"=>"image/jpeg","png"=>"image/png","webp"=>"image/webp",_=>throw Denied()};
    private static bool ValidSignature(MemoryStream stream,string ext)
    {
        var b=stream.ToArray().AsSpan();
        return ext switch
        {
            "pdf"=>b.StartsWith("%PDF-"u8),
            "jpg"=>b.StartsWith(new byte[]{255,216,255}),
            "png"=>b.StartsWith(new byte[]{137,80,78,71,13,10,26,10}),
            "webp"=>b.Length>=12&&b[..4].SequenceEqual("RIFF"u8)&&b[8..12].SequenceEqual("WEBP"u8),
            _=>false
        };
    }
    private static ForbiddenAccessException Denied()=>new("Comprobante privado no autorizado.");
    private static BusinessRuleException Error()=>new("No se pudo verificar el comprobante privado.");
}
