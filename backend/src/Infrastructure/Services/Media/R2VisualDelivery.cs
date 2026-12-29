using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SkiaSharp;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services.Media;

public sealed record R2VisualDescriptor(string Key, int? TenantId, int? UsuarioId, bool PlatformLogo);

public interface IR2VisualDelivery
{
    R2VisualDescriptor ParseReference(string reference);
    Task<Stream?> ReadWebpAsync(R2VisualDescriptor descriptor, int width, CancellationToken ct);
}

internal sealed class R2VisualDelivery(R2PrivateGalleryStorage storage) : IR2VisualDelivery
{
    public R2VisualDescriptor ParseReference(string reference)
    {
        var key=R2TenantMediaKey.FromVisualReference(reference);
        return new(key.Value,key.TenantId,key.UserId,key.Kind==R2TenantMediaKey.MediaKind.LogoPlataforma);
    }

    public async Task<Stream?> ReadWebpAsync(R2VisualDescriptor descriptor,int width,CancellationToken ct)
    {
        if(width is not (320 or 480 or 512 or 640 or 800))throw new BusinessRuleException("Tamaño de imagen no permitido.");
        var key=R2TenantMediaKey.FromVisualReference(R2TenantMediaKey.VisualReference+descriptor.Key);
        if(ParseReference(R2TenantMediaKey.VisualReference+key.Value)!=descriptor)
            throw new ForbiddenAccessException("Descriptor de imagen inválido.");
        var media=await storage.GetMediaAsync(key,ct);
        if(media is null)return null;
        using var original=media.Value.Contenido;
        using var codec=SKCodec.Create(original);
        if(codec is null)throw new BusinessRuleException("Imagen no reconocida.");
        ImagenUploadSecurity.ValidarDimensiones(codec.Info.Width,codec.Info.Height);
        original.Position=0;
        using var bitmap=SKBitmap.Decode(original);
        if(bitmap is null)throw new BusinessRuleException("Imagen no reconocida.");
        ImagenUploadSecurity.ValidarDimensiones(bitmap.Width,bitmap.Height);
        ct.ThrowIfCancellationRequested();
        var factor=Math.Min(1d,(double)width/Math.Max(bitmap.Width,bitmap.Height));
        var w=Math.Max(1,(int)Math.Round(bitmap.Width*factor));
        var h=Math.Max(1,(int)Math.Round(bitmap.Height*factor));
        using var resized=new SKBitmap(w,h,SKColorType.Rgba8888,SKAlphaType.Premul);
        using(var canvas=new SKCanvas(resized))
        {
            canvas.Clear(SKColors.Transparent);
            canvas.DrawBitmap(bitmap,new SKRect(0,0,w,h),new SKSamplingOptions(SKFilterMode.Linear,SKMipmapMode.None));
            canvas.Flush();
        }
        using var image=SKImage.FromBitmap(resized);
        using var data=image.Encode(SKEncodedImageFormat.Webp,82);
        if(data is null||data.Size<=0||data.Size>4*1024*1024)throw new BusinessRuleException("No se pudo optimizar la imagen.");
        var result=new MemoryStream((int)data.Size);
        data.SaveTo(result);result.Position=0;return result;
    }
}

public static class R2QaRuntimeBinding
{
    public static bool IsSharedRenderQa(IConfiguration c) =>
        c["RENDER"]=="true" && c["ASPNETCORE_ENVIRONMENT"]=="Staging" &&
        c["SOLQARYN_ENV"]=="QA" && c["SOLQARYN_QA_SHARED_DB_ACTIVE"]=="true" &&
        c["Database:ApplyMigrationsOnStartup"]=="false" &&
        c["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps" &&
        c["MediaStorage:Provider"]=="r2" && c["MediaStorage:Environment"]=="qa";

    public static bool IsAuthorized(IConfiguration c) =>
        c["MediaStorage:Environment"]=="qa" &&
        (c["TiendaPublicacion:ProveedorHosting"]=="hostinger-vps" || IsSharedRenderQa(c));

    public static string VisualOrigin(IConfiguration c) =>
        IsSharedRenderQa(c) ? "https://solqarynqa-nu.vercel.app" : "https://admin.solqarynqa.cloud";
}

public static class R2QaMediaRegistration
{
    public static IServiceCollection AddR2QaMedia(this IServiceCollection services,IConfiguration configuration)
    {
        if(!R2QaRuntimeBinding.IsAuthorized(configuration))
            throw new InvalidOperationException("R2 media sólo está autorizado en QA de Hostinger.");
        services.AddSingleton(_=>new R2PrivateGalleryStorage(configuration));
        services.AddScoped<IImageStorageService,R2ImageStorageService>();
        services.AddScoped<ICompraDocumentoStorageService,R2PurchaseDocumentStorage>();
        services.AddScoped<IPerfilImagenStorageService,R2ProfileImageStorage>();
        services.AddScoped<ISucursalGaleriaStorage,R2SucursalGaleriaStorage>();
        services.AddScoped<IRegistroGaleriaStorage,R2RegistroGaleriaStorage>();
        services.AddScoped<ILoteExpedienteStorage,R2LoteExpedienteStorage>();
        services.AddScoped<ISerieExpedienteStorage,R2SerieExpedienteStorage>();
        services.AddScoped<IActivoDocumentoStorage,R2ActivoDocumentoStorage>();
        services.AddScoped<IR2VisualDelivery,R2VisualDelivery>();
        return services;
    }
}
