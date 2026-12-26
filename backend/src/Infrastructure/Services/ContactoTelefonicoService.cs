using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Consulta sólo referencias globales; la autoridad del contacto se verifica en cada consumidor.</summary>
public sealed class ContactoTelefonicoService(AppDbContext db) : IContactoTelefonicoService
{
    internal sealed class Fila
    {
        public ReglaTelefonicaPais Regla { get; init; } = null!;
        public string Pais { get; init; } = "";
        public string IsoAlfa2 { get; init; } = "";
        public string Prefijo { get; init; } = "";
    }
    internal static IQueryable<Fila> Consultar(AppDbContext db,bool soloActivas)
    {
        var q=from r in db.ReglasTelefonicasPais.AsNoTracking()
              join p in db.Paises.AsNoTracking() on r.PaisId equals p.Id
              join pref in db.PrefijosInternacionales.AsNoTracking() on r.PrefijoId equals pref.Id
              join v in db.PaisPrefijos.AsNoTracking() on new{r.PaisId,r.PrefijoId} equals new{v.PaisId,v.PrefijoId}
              where !soloActivas || r.Sellada&&r.Activa&&p.Activo&&pref.Activo
              select new Fila { Regla=r,Pais=p.Nombre,IsoAlfa2=p.IsoAlfa2,Prefijo=pref.Codigo };
        return q;
    }

    internal static async Task<IReadOnlyList<ReglaTelefonicaPlataformaDto>> Proyectar(AppDbContext db,List<Fila> filas,CancellationToken ct)
    {
        var ids=filas.Select(x=>x.Regla.Id).ToArray();
        var rangos=await db.RangosTelefonicosNacionales.AsNoTracking().Where(x=>ids.Contains(x.ReglaId))
            .OrderBy(x=>x.Id).ToListAsync(ct);
        var lookup=rangos.ToLookup(x=>x.ReglaId);
        return filas.Select(x=>new ReglaTelefonicaPlataformaDto(
            new(x.Regla.Id,x.Regla.PaisId,x.Pais,x.IsoAlfa2,x.Regla.PrefijoId,x.Prefijo,x.Regla.Version,x.Regla.Revision,
                lookup[x.Regla.Id].Select(y=>new RangoTelefonicoDto(y.PrefijoNacional,y.LongitudMin,y.LongitudMax,y.Troncal.Length==0?null:y.Troncal)).ToList()),
            x.Regla.FuenteId,x.Regla.FechaRegistroUtc,x.Regla.Activa)).ToList();
    }

    internal static IQueryable<Fila> Filtrar(IQueryable<Fila> q,int? paisId,string? buscar,int pagina,int tamano)
    {
        if(paisId is <=0 || pagina is <1 or >1_000_000 || tamano is <1 or >100)
            throw new BusinessRuleException("Paginación o país fuera de rango.");
        if(paisId.HasValue)q=q.Where(x=>x.Regla.PaisId==paisId.Value);
        if(!string.IsNullOrWhiteSpace(buscar))
        {
            var s=buscar.Trim();
            if(s.Length>100||s.Any(char.IsControl))throw new BusinessRuleException("Búsqueda no válida.");
            q=q.Where(x=>x.Pais.Contains(s)||x.IsoAlfa2.Contains(s)||x.Prefijo.Contains(s));
        }
        return q;
    }

    internal static async Task<GeoPaginaDto<ReglaTelefonicaPlataformaDto>> Paginar(AppDbContext db,IQueryable<Fila> q,int pagina,int tamano,CancellationToken ct)
    {
        var total=await q.CountAsync(ct);
        var filas=await q.OrderBy(x=>x.Pais).ThenBy(x=>x.Prefijo).ThenByDescending(x=>x.Regla.Version)
            .Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(await Proyectar(db,filas,ct),total,pagina,tamano);
    }

    public async Task<GeoPaginaDto<ReglaTelefonicaPublicaDto>> ListarVigentesAsync(int? paisId,string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        var r=await Paginar(db,Filtrar(Consultar(db,true),paisId,buscar,pagina,tamano),pagina,tamano,ct);
        return new(r.Items.Select(x=>x.Regla).ToList(),r.Total,r.Pagina,r.Tamano);
    }

    public async Task<TelefonoNormalizadoDto?> NormalizarAsync(TelefonoEntradaDto? entrada,bool requerido,CancellationToken ct=default)
    {
        if(entrada is null||string.IsNullOrEmpty(entrada.Valor)||entrada.Valor.All(c=>c==' '))
        {
            if(requerido)throw new BusinessRuleException("El teléfono es obligatorio.");
            return null;
        }
        if(entrada.ReglaId<=0||entrada.Revision<=0)throw new BusinessRuleException("Selecciona país y prefijo vigentes.");
        var fila=await Consultar(db,true).SingleOrDefaultAsync(x=>x.Regla.Id==entrada.ReglaId,ct)
            ??throw new BusinessRuleException("La regla telefónica no está vigente. Selecciona país y prefijo nuevamente.");
        if(fila.Regla.Revision!=entrada.Revision)throw new ConflictException("La regla telefónica cambió. Recarga antes de guardar.");
        var regla=(await Proyectar(db,[fila],ct)).Single().Regla;
        var e164=NormalizacionTelefonica.Normalizar(entrada.Valor,regla.Prefijo,regla.Rangos,true)!;
        return new(regla.Id,e164);
    }
}
