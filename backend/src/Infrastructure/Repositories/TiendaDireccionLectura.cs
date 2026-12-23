using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Únicamente identidad pública: no expone desafío DNS ni metadatos privados.</summary>
public sealed class TiendaDireccionLectura(AppDbContext db) : ITiendaDireccionLectura, ITiendaDirectorioLectura
{
    private sealed class Fila {
        public int EmpresaId { get; init; }
        public string Slug { get; init; }="";
        public string Nombre { get; init; }="";
        public string Principal { get; init; }="slug";
        public bool SubdominioHabilitado { get; init; }
        public string? DominioPropio { get; init; }
        public DateTime? DominioVerificadoUtc { get; init; }
        public DateTime? DominioValidoHastaUtc { get; init; }
    }
    private IQueryable<Fila> Publicadas() => from tienda in db.Set<TiendaPublicacion>().AsNoTracking()
        join empresa in db.Set<Empresa>().AsNoTracking() on tienda.EmpresaId equals empresa.Id
        where tienda.Publicada && empresa.Activa
        select new Fila { EmpresaId=tienda.EmpresaId, Slug=tienda.Slug, Nombre=empresa.Nombre,
           Principal=tienda.Principal, SubdominioHabilitado=tienda.SubdominioHabilitado,
           DominioPropio=tienda.DominioPropio, DominioVerificadoUtc=tienda.DominioVerificadoUtc,
           DominioValidoHastaUtc=tienda.DominioValidoHastaUtc };

    private static EmpresaDirectorioPublica Proyectar(Fila fila, DateTime ahoraUtc)
    {
        var t=fila;
        var valido=t.DominioPropio is not null && t.DominioVerificadoUtc.HasValue && t.DominioVerificadoUtc<=ahoraUtc && t.DominioValidoHastaUtc>ahoraUtc;
        var principal=t.Principal=="dominio" && valido ? "dominio" : t.Principal=="subdominio" && t.SubdominioHabilitado ? "subdominio" : "slug";
        return new(t.Slug,fila.Nombre,principal,principal=="dominio"?t.DominioPropio:null);
    }

    public async Task<DirectorioPublicoPagina> BuscarAsync(string? consulta,int pagina,DateTime ahoraUtc,CancellationToken ct)
    {
        const int tamano=24;
        if(pagina is <1 or >50 || (consulta?.Length??0)>80) return new([],false);
        var q=Publicadas();
        var texto=consulta?.Trim();
        if(!string.IsNullOrEmpty(texto)) q=q.Where(t=>t.Nombre.Contains(texto)||t.Slug.Contains(texto));
        var filas=await q.OrderBy(t=>t.Nombre).ThenBy(t=>t.Slug).Skip((pagina-1)*tamano).Take(tamano+1).ToListAsync(ct);
        return new(filas.Take(tamano).Select(t=>Proyectar(t,ahoraUtc)).ToList(),filas.Count>tamano);
    }

    public async Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
        ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct)
    {
        var publicadas = Publicadas();
        var coincidencias = modalidad switch
        {
            ModalidadDireccionTienda.Slug => publicadas.Where(t => t.Slug == clave),
            ModalidadDireccionTienda.Subdominio => publicadas.Where(t => t.Slug == clave && t.SubdominioHabilitado),
            ModalidadDireccionTienda.Dominio => publicadas.Where(t => t.DominioPropio == clave &&
                t.DominioVerificadoUtc.HasValue && t.DominioVerificadoUtc.Value <= ahoraUtc &&
                t.DominioValidoHastaUtc.HasValue && t.DominioValidoHastaUtc.Value > ahoraUtc),
            _ => publicadas.Where(_ => false)
        };
        var fila=await coincidencias.SingleOrDefaultAsync(ct);
        if(fila is null)return null;
        var d=Proyectar(fila,ahoraUtc);
        return new(fila.EmpresaId,d.Slug,modalidad,d.NombreComercial,d.Principal,d.DominioPrincipal);
    }
}
