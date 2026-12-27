using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services.Media;

// A delivered capability may never bypass current ownership or publication.
public sealed record R2VisualGrant(R2VisualDescriptor Resource, int? Actor, int? SessionVersion,
    string? Revision, bool Platform, ModalidadDireccionTienda? PublicMode, string? PublicAddress, long Expires);

public sealed class R2VisualAuthority(AppDbContext db, TiendaDireccionResolver resolver)
{
    public async Task<bool> AllowsAsync(R2VisualGrant grant, CancellationToken ct)
    {
        var resource=grant.Resource;
        var url=R2TenantMediaKey.VisualReference+resource.Key;
        if(grant.Actor is int actor)
        {
            if(!await db.Usuarios.AsNoTracking().AnyAsync(u=>u.Id==actor && u.Activo && !u.Bloqueado &&
                !u.Eliminado && u.VersionSesion==grant.SessionVersion,ct))return false;
        }
        if(resource.PlatformLogo)
            return await db.EmpresaConfiguraciones.AsNoTracking().AnyAsync(x=>x.LogoPublicId==resource.Key && x.LogoUrl==url,ct);
        if(resource.UsuarioId is int owner)
            return grant.Actor==owner && await db.Usuarios.AsNoTracking().AnyAsync(x=>x.Id==owner && x.FotoPerfilPublicId==resource.Key && x.FotoPerfilUrl==url,ct);
        if(resource.TenantId is not int tenant)return false;
        if(!await db.Set<Empresa>().AsNoTracking().AnyAsync(e=>e.Id==tenant && e.Activa && !e.Eliminado,ct))return false;

        var publicAccess=grant.PublicMode.HasValue;
        if(publicAccess)
        {
            if(grant.Actor.HasValue || grant.PublicMode is not { } mode ||
                (await resolver.ResolverAsync(mode,grant.PublicAddress,ct))?.EmpresaId!=tenant)return false;
        }
        else if(grant.Actor is int user)
        {
            if(grant.Platform)
            {
                if(!await UsuarioScopeService.GrantsPlataformaVigentes(db,user).AnyAsync(g=>g.Modulo==ModuloSistema.ConfiguracionPlataforma && g.Accion==AccionPermiso.Ver,ct))return false;
                return await db.Set<Empresa>().AsNoTracking().AnyAsync(e=>e.Id==tenant && e.LogoPublicId==resource.Key && e.LogoUrl==url,ct);
            }
            if(grant.Revision is string revision)
            {
                var now=DateTime.UtcNow;
                if(!await db.SesionesRevisionPlataforma.AsNoTracking().AnyAsync(s=>s.Id==revision && s.UsuarioId==user && s.EmpresaObjetivoId==tenant && s.RevocadaUtc==null && s.CreadaUtc<=now && s.ExpiraUtc>now,ct) ||
                    !await UsuarioScopeService.GrantsRevisionVigentes(db,user).AnyAsync(ct))return false;
            }
            else if(!await UsuarioScopeService.ContextosTenantValidos(db,user,tenant).AnyAsync(ct))return false;
        }
        else return false;

        if(await db.Set<Empresa>().AsNoTracking().AnyAsync(e=>e.Id==tenant && e.LogoPublicId==resource.Key && e.LogoUrl==url,ct))return true;
        if(resource.Key.Contains("/publicable/categorias/",StringComparison.Ordinal))
        {
            var galleries=await CategoriasAcreditadas(db,tenant,publicAccess).ToListAsync(ct);
            foreach(var gallery in galleries)
            {
                using var json=JsonDocument.Parse(gallery);
                if(json.RootElement.ValueKind!=JsonValueKind.Array)continue;
                foreach(var item in json.RootElement.EnumerateArray())
                    if(item.TryGetProperty("PublicId",out var pid) && item.TryGetProperty("Url",out var refUrl) &&
                        pid.GetString()==resource.Key && refUrl.GetString()==url)return true;
            }
            return false;
        }
        return await db.ProductoImagenes.IgnoreQueryFilters().AsNoTracking()
            .AnyAsync(i=>EF.Property<int?>(i,"EmpresaId")==tenant && i.PublicId==resource.Key && i.Url==url &&
                i.Producto!=null && EF.Property<int?>(i.Producto,"EmpresaId")==tenant && !i.Producto.Eliminado &&
                (!publicAccess || i.Producto.Activo) &&
                (i.ProductoVarianteId==null || (i.ProductoVariante!=null && i.ProductoVariante.ProductoId==i.ProductoId &&
                 EF.Property<int?>(i.ProductoVariante,"EmpresaId")==tenant && !i.ProductoVariante.Eliminado &&
                 (!publicAccess || i.ProductoVariante.Activo))),ct);
    }
    // The media route lacks the normal commercial request marker; preserve
    // every ownership component of the original query filter explicitly.
    internal static IQueryable<string> CategoriasAcreditadas(AppDbContext db,int tenant,bool publicAccess) =>
        from g in db.CategoriasGalerias.IgnoreQueryFilters().AsNoTracking()
        join c in db.Set<Categoria>().IgnoreQueryFilters().AsNoTracking() on g.CategoriaId equals c.Id
        where g.EmpresaId==tenant && EF.Property<int?>(g,QaCommercialOwnershipV3.GalleryColumn)==g.CategoriaId &&
            EF.Property<int?>(c,"EmpresaId")==tenant && !c.Eliminada && (!publicAccess || c.Activa)
        select g.ImagenesJson;
}
