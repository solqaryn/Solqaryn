using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Services;

/// <summary>Referencias globales mínimas de geografía; sin acceso a domicilios o identidad empresarial.</summary>
public sealed class DireccionCatalogoLectura(AppDbContext db):IDireccionCatalogoLectura
{
    private static string? Buscar(string? buscar,int pagina,int tamano)
    {
        if(pagina<1||pagina>10000||tamano<1||tamano>50||buscar?.Length>100)
            throw new BusinessRuleException("Paginación o búsqueda inválida.");
        return string.IsNullOrWhiteSpace(buscar)?null:buscar.Trim();
    }
    private Task<bool> PaisVigente(int id,CancellationToken ct)=>db.Paises.AsNoTracking().AnyAsync(x=>x.Id==id&&x.Activo,ct);
    private Task<bool> DivisionVigente(int pais,int id,CancellationToken ct)=>
        (from d in db.DivisionesAdministrativas.AsNoTracking()
         join n in db.NivelesDivisionAdministrativa.AsNoTracking() on d.NivelId equals n.Id
         where d.Id==id&&d.PaisId==pais&&n.PaisId==pais&&d.Activa&&n.Activo
         select d.Id).AnyAsync(ct);
    public async Task<GeoPaginaDto<PaisDireccionDto>> PaisesAsync(string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        var b=Buscar(buscar,pagina,tamano);
        var q=db.Paises.AsNoTracking().Where(x=>x.Activo);
        if(b is not null)q=q.Where(x=>x.Nombre.Contains(b)||x.IsoAlfa2.Contains(b));
        var total=await q.CountAsync(ct);
        var items=await q.OrderBy(x=>x.Nombre).ThenBy(x=>x.Id).Skip(checked((pagina-1)*tamano)).Take(tamano)
            .Select(x=>new PaisDireccionDto(x.Id,x.IsoAlfa2,x.Nombre)).ToListAsync(ct);
        return new(items,total,pagina,tamano);
    }
    public async Task<GeoPaginaDto<DivisionDireccionDto>> DivisionesAsync(int paisId,int? padreId,string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        var b=Buscar(buscar,pagina,tamano);
        if(paisId<=0||padreId is <=0||!await PaisVigente(paisId,ct)||
           (padreId is int p&&!await DivisionVigente(paisId,p,ct)))throw new BusinessRuleException("País o división superior inválidos.");
        var q=from d in db.DivisionesAdministrativas.AsNoTracking()
              join n in db.NivelesDivisionAdministrativa.AsNoTracking() on d.NivelId equals n.Id
              where d.PaisId==paisId&&n.PaisId==paisId&&d.Activa&&n.Activo&&d.PadreId==padreId
              select new {d.Id,d.PaisId,d.PadreId,d.NivelId,n.Orden,n.NombreSingular,d.Nombre};
        if(b is not null)q=q.Where(x=>x.Nombre.Contains(b));
        var total=await q.CountAsync(ct);
        var items=await q.OrderBy(x=>x.Orden).ThenBy(x=>x.Nombre).ThenBy(x=>x.Id).Skip(checked((pagina-1)*tamano)).Take(tamano)
            .Select(x=>new DivisionDireccionDto(x.Id,x.PaisId,x.PadreId,x.NivelId,x.Orden,x.NombreSingular,x.Nombre)).ToListAsync(ct);
        return new(items,total,pagina,tamano);
    }
    public async Task<GeoPaginaDto<LocalidadDireccionDto>> LocalidadesAsync(int paisId,int divisionId,string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        var b=Buscar(buscar,pagina,tamano);
        if(paisId<=0||divisionId<=0||!await PaisVigente(paisId,ct)||!await DivisionVigente(paisId,divisionId,ct))
            throw new BusinessRuleException("País o división inválidos.");
        var q=db.LocalidadesGeograficas.AsNoTracking().Where(x=>x.PaisId==paisId&&x.DivisionId==divisionId&&x.Activa);
        if(b is not null)q=q.Where(x=>x.Nombre.Contains(b));
        var total=await q.CountAsync(ct);
        var items=await q.OrderBy(x=>x.Nombre).ThenBy(x=>x.Id).Skip(checked((pagina-1)*tamano)).Take(tamano)
            .Select(x=>new LocalidadDireccionDto(x.Id,x.PaisId,x.DivisionId,x.Nombre)).ToListAsync(ct);
        return new(items,total,pagina,tamano);
    }
}
