using System.IdentityModel.Tokens.Jwt;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;
using Solqaryn.API.Middleware;
using Solqaryn.API.Services;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services.Media;

namespace Solqaryn.API.Filters;

// Sólo el controlador público que ya resolvió el registro puede establecer este marcador.
// No concede contexto EF de escritura ni acepta encabezados de un cliente.
public sealed record R2PublicVisualContext(int EmpresaId, ModalidadDireccionTienda Modalidad, string Direccion)
{
    public static R2PublicVisualContext? Resolve(HttpContext context, int tenant) =>
        HttpMethods.IsGet(context.Request.Method) &&
        context.Request.Path == "/tiendas-publicadas/resolver" &&
        context.User.Identity?.IsAuthenticated != true &&
        context.Items.TryGetValue(typeof(R2PublicVisualContext), out var value) &&
        value is R2PublicVisualContext publication && publication.EmpresaId == tenant
            ? publication : null;
}

// Sólo el controlador de identidad, después de comprobar la membresía y leer
// el logo de esa empresa, habilita la entrega de ese único recurso visual.
public sealed record R2TenantShellVisualContext(int EmpresaId,int UsuarioId,string LogoReferencia)
{
    public static bool Allows(HttpContext context,int tenant,int actor,string reference) =>
        HttpMethods.IsGet(context.Request.Method) &&
        context.Request.Path == $"/tenant-context/{tenant}/identidad" &&
        context.User.Identity?.IsAuthenticated == true &&
        context.Items.TryGetValue(typeof(R2TenantShellVisualContext),out var value) &&
        value is R2TenantShellVisualContext identity &&
        identity.EmpresaId == tenant && identity.UsuarioId == actor &&
        string.Equals(identity.LogoReferencia,reference,StringComparison.Ordinal);
}

public sealed class R2VisualResultFilter(AppDbContext db, IR2VisualDelivery delivery,
    R2VisualAuthority authority,R2VisualCapability capabilities,TimeProvider clock,
    IOptions<JsonOptions> options,IConfiguration configuration):IAsyncResultFilter
{
    private static readonly HashSet<string> VisualFields=new(StringComparer.OrdinalIgnoreCase)
    {"url","logoUrl","fotoPerfilUrl","imagenPrincipalUrl","productoImagenPrincipalUrl","empresaLogoUrl","imagenUrl","urlImagen"};
    public async Task OnResultExecutionAsync(ResultExecutingContext context,ResultExecutionDelegate next)
    {
        if(context.Result is not ObjectResult {Value: not null} result || (result.StatusCode??200) is <200 or >=300)
        {await next();return;}
        // Login claims are read solely from the trusted, typed server-issued result,
        // never from a client-provided bearer or arbitrary JSON.
        var principal=context.HttpContext.User;
        var claims=principal.Identity?.IsAuthenticated==true?principal.Claims:Array.Empty<System.Security.Claims.Claim>();
        if(result.Value is ApiResponse<LoginResponseDto> {Success:true,Data:not null} login)
            claims=new JwtSecurityTokenHandler().ReadJwtToken(login.Data.Token).Claims;
        var claimList=claims.ToArray();
        int? actor=int.TryParse(claimList.SingleOrDefault(c=>c.Type=="id")?.Value,out var id)&&id>0?id:null;
        int? version=int.TryParse(claimList.SingleOrDefault(c=>c.Type=="versionSesion")?.Value,out var v)&&v>0?v:null;
        var revision=claimList.SingleOrDefault(c=>c.Type=="revisionPlataforma")?.Value;
        var platform=claimList.Any(c=>c.Type=="sesionPlataforma"&&c.Value=="true");
        var now=clock.GetUtcNow().ToUnixTimeSeconds();
        var expiry=long.TryParse(claimList.SingleOrDefault(c=>c.Type=="exp")?.Value,out var exp)?Math.Min(exp,now+43200):now+1800;

        var json=JsonSerializer.SerializeToNode(result.Value,result.Value.GetType(),options.Value.JsonSerializerOptions);
        var replacements=new Dictionary<string,string?>(StringComparer.Ordinal);
        var changed=await Rewrite(json);
        if(changed)
        {
            PublicHttpCacheAttribute.SetNoStore(context.HttpContext.Response);
            context.Result=new JsonResult(json){StatusCode=result.StatusCode};
        }
        await next();

        async Task<bool> Rewrite(JsonNode? node)
        {
            var any=false;
            if(node is JsonObject obj)
            {
                foreach(var entry in obj.ToArray())
                {
                    if(entry.Value is JsonValue val && val.TryGetValue<string>(out var reference) &&
                        reference is not null && reference.StartsWith("r2:v1:",StringComparison.Ordinal))
                    {
                        // Never return provider locators in a visual field.
                        if(!VisualFields.Contains(entry.Key)){obj[entry.Key]=null;any=true;continue;}
                        if(!replacements.TryGetValue(reference,out var replacement))
                        {
                            replacement=await Link(reference);
                            replacements[reference]=replacement;
                        }
                        obj[entry.Key]=replacement;any=true;
                    }
                    else if(entry.Value is JsonArray images && entry.Key.Equals("imagenes",StringComparison.OrdinalIgnoreCase))
                    {
                        for(var i=images.Count-1;i>=0;i--)
                        {
                            if(images[i] is JsonValue image && image.TryGetValue<string>(out var imageRef) && imageRef is not null && imageRef.StartsWith("r2:v1:",StringComparison.Ordinal))
                            {
                                var link=await Link(imageRef);
                                if(link is null)images.RemoveAt(i);else images[i]=link;
                                any=true;
                            }
                            else any |= await Rewrite(images[i]);
                        }
                    }
                    else any |= await Rewrite(entry.Value);
                }
            }
            else if(node is JsonArray array)
                foreach(var item in array)any |= await Rewrite(item);
            return any;
        }
        async Task<string?> Link(string reference)
        {
            R2VisualDescriptor resource;
            try{resource=delivery.ParseReference(reference);}catch(ForbiddenAccessException){return null;}
            ModalidadDireccionTienda? mode=null;
            string? address=null;
            int? effectiveActor=actor,effectiveVersion=version;
            if(resource.TenantId is int tenant)
            {
                if(R2PublicVisualContext.Resolve(context.HttpContext,tenant) is { } publication)
                {
                    mode=publication.Modalidad;
                    address=publication.Direccion;
                    effectiveActor=null;effectiveVersion=null;
                }
                else if(db.PublicStoreEmpresaId==tenant)
                {
                    var req=context.HttpContext.Request;
                    mode=req.Headers[PublicStoreAddressBinding.ModeHeader].SingleOrDefault() switch
                    {"slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,
                     "dominio"=>ModalidadDireccionTienda.Dominio,_=>(ModalidadDireccionTienda?)null};
                    address=req.Headers[PublicStoreAddressBinding.AddressHeader].SingleOrDefault();
                    if(mode is null || address is null)return null;
                    effectiveActor=null;effectiveVersion=null;
                }
                else if(!(actor.HasValue && version.HasValue && (db.CommercialReadEmpresaId==tenant || platform ||
                    R2TenantShellVisualContext.Allows(context.HttpContext,tenant,actor.Value,reference))))return null;
            }
            else if(resource.UsuarioId is int owner && (actor!=owner || version is null))return null;
            var grant=new R2VisualGrant(resource,effectiveActor,effectiveVersion,revision,platform,mode,address,
                effectiveActor.HasValue?expiry:now+1800);
            if(grant.Expires<=now || !await authority.AllowsAsync(grant,context.HttpContext.RequestAborted))return null;
            return R2QaRuntimeBinding.VisualOrigin(configuration)+"/api/media-r2/visual/"+capabilities.Seal(grant);
        }
    }
}
