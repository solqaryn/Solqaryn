using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Services;

public sealed class LocalizacionRegionalService(AppDbContext db,ICurrentUserService usuario,IUsuarioScopeService scope,
    IUnitOfWork unidad,IAuditoriaService auditoria):ILocalizacionRegionalService
{
    private static readonly HashSet<string> Culturas=CultureInfo.GetCultures(CultureTypes.SpecificCultures)
        .Select(c=>c.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
    private static string? ConstruirLocale(string codigo,string iso)
    {
        try
        {
            var cultura=CultureInfo.GetCultureInfo(codigo);
            var nombre=cultura.IsNeutralCulture?cultura.Name+"-"+iso:cultura.Name;
            if(!Culturas.Contains(nombre))return null;
            var especifica=CultureInfo.GetCultureInfo(nombre);
            return string.Equals(new RegionInfo(especifica.Name).TwoLetterISORegionName,iso,StringComparison.OrdinalIgnoreCase)?especifica.Name:null;
        }
        catch(ArgumentException){return null;}
    }
    private static bool ZonaValida(string? zona)
    {
        if(string.IsNullOrWhiteSpace(zona)||zona.Length>100)return false;
        try
        {
            if(zona!="UTC"&&(!zona.Contains('/')||!TimeZoneInfo.TryConvertIanaIdToWindowsId(zona,out _)))return false;
            return TimeZoneInfo.TryFindSystemTimeZoneById(zona,out _);
        }
        catch(ArgumentException){return false;}
    }
    public async Task<LocalizacionOpcionesDto> OpcionesAsync(int paisId,CancellationToken ct=default)
    {
        var pais=await db.Paises.AsNoTracking().SingleOrDefaultAsync(p=>p.Id==paisId&&p.Activo,ct)
            ??throw new BusinessRuleException("Selecciona un país vigente.");
        var i=await (from v in db.PaisIdiomas.AsNoTracking() join x in db.Idiomas.AsNoTracking() on v.IdiomaId equals x.Id
            where v.PaisId==paisId&&x.Activo orderby x.Nombre select new{x.Id,x.Nombre,x.Codigo}).ToListAsync(ct);
        var idiomas=i.Select(x=>(x,locale:ConstruirLocale(x.Codigo,pais.IsoAlfa2))).Where(x=>x.locale is not null)
            .Select(x=>new LocalizacionIdiomaDto(x.x.Id,x.x.Nombre,x.locale!)).ToArray();
        var z=await (from v in db.PaisZonasHorarias.AsNoTracking() join x in db.ZonasHorarias.AsNoTracking() on v.ZonaHorariaId equals x.Id
            where v.PaisId==paisId&&x.Activa orderby x.Codigo select new LocalizacionZonaDto(x.Id,x.Codigo)).ToListAsync(ct);
        return new(idiomas,z.Where(x=>ZonaValida(x.Codigo)).ToArray());
    }
    public async Task<LocalizacionRegionalResumen> ResolverAsync(LocalizacionRegionalEntrada entrada,CancellationToken ct=default)
    {
        if(entrada.PaisId<=0||entrada.IdiomaId<=0||entrada.ZonaHorariaId<=0)throw new BusinessRuleException("Completa país, idioma y zona horaria.");
        var pais=await db.Paises.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==entrada.PaisId&&x.Activo,ct)
            ??throw new BusinessRuleException("País no vigente.");
        var o=await OpcionesAsync(entrada.PaisId,ct);
        var i=o.Idiomas.SingleOrDefault(x=>x.Id==entrada.IdiomaId)??throw new BusinessRuleException("El idioma regional no está disponible en ese país.");
        var z=o.Zonas.SingleOrDefault(x=>x.Id==entrada.ZonaHorariaId)??throw new BusinessRuleException("La zona IANA no está disponible en ese país.");
        _=new PresentacionRegional(i.Locale,z.Codigo);
        return new(pais.Id,i.Id,z.Id,i.Locale,z.Codigo,pais.Nombre,i.Nombre,false);
    }
    public async Task<LocalizacionRegionalResumen> ResumenAsync(ILocalizacionRegionalPropietario? p,string? zonaLegada=null,CancellationToken ct=default)
    {
        if(p?.PaisLocalizacionId is int pais&&p.IdiomaLocalizacionId is int idioma&&p.ZonaHorariaLocalizacionId is int zona)
        {
            // Existing reference may have been retired; never silently substitute another.
            try{return await ResolverAsync(new(pais,idioma,zona),ct);}
            catch(BusinessRuleException){return new(pais,idioma,zona,null,null,null,null,true);}
        }
        return new(null,null,null,null,ZonaValida(zonaLegada)?zonaLegada:null,null,null,true);
    }
    public async Task<LocalizacionRegionalResumen> AplicarAsync(ILocalizacionRegionalPropietario propietario,LocalizacionRegionalEntrada entrada,CancellationToken ct=default)
    {
        var r=await ResolverAsync(entrada,ct);db.AutorizarLocalizacion(propietario,entrada);return r;
    }
    private async Task<(ILocalizacionRegionalPropietario Propietario,string? ZonaLegada,int? Empresa)> PropioAsync(CancellationToken ct)
    {
        if(!usuario.EstaAutenticado||usuario.UsuarioId is not int id||id<=0)throw new ForbiddenAccessException("Se requiere sesión propia.");
        if(usuario.EsSesionPlataforma&&usuario.EmpresaEntradaId is null&&usuario.RevisionPlataformaId is null
            &&await scope.TieneAccesoPlataformaAsync(ct))
        {
            var u=await db.Usuarios.SingleOrDefaultAsync(x=>x.Id==id&&x.Activo&&!x.Bloqueado&&!x.Eliminado,ct)
                ??throw new ForbiddenAccessException("Perfil no disponible.");
            return(u,null,null);
        }
        if(usuario.EmpresaEntradaId is not int empresa||usuario.RevisionPlataformaId is not null)
            throw new ForbiddenAccessException("Elige una sesión empresarial propia, no una revisión.");
        var acceso=await scope.ObtenerActualAsync(empresa,ct);
        if(acceso is null||acceso.UsuarioId!=id||acceso.EmpresaId!=empresa||acceso.EsRevisionPlataforma)
            throw new ForbiddenAccessException("Membresía no disponible.");
        var m=await db.UsuarioEmpresas.SingleOrDefaultAsync(x=>x.UsuarioId==id&&x.EmpresaId==empresa&&x.Activa,ct)
            ??throw new ForbiddenAccessException("Membresía no disponible.");
        return(m,null,empresa);
    }
    public async Task<LocalizacionRegionalResumen> LeerPreferenciaPropiaAsync(CancellationToken ct=default)
    {
        var p=await PropioAsync(ct);
        return await ResumenAsync(p.Propietario,p.ZonaLegada,ct);
    }
    public async Task<LocalizacionRegionalResumen> GuardarPreferenciaPropiaAsync(LocalizacionRegionalEntrada entrada,CancellationToken ct=default)
    {
        LocalizacionRegionalResumen? resultado=null;
        await unidad.ExecuteSerializableAsync(async()=>{
            var p=await PropioAsync(ct);
            resultado=await AplicarAsync(p.Propietario,entrada,ct);
            await db.SaveChangesAsync(ct);
            await auditoria.RegistrarAsync(ModuloSistema.Usuarios,AccionPermiso.Editar,"Preferencia regional personal actualizada.",usuario.UsuarioId,
                entidad:p.Empresa.HasValue?"UsuarioEmpresa":"Usuario");
        });
        return resultado!;
    }
}
