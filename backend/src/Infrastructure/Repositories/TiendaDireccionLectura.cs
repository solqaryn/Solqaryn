using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Únicamente identidad pública: no expone desafío DNS ni metadatos privados.</summary>
public sealed class TiendaDireccionLectura(AppDbContext db,IConfiguration? cfg=null) : ITiendaDireccionLectura, ITiendaDirectorioLectura
{
    private readonly string proveedor=cfg?["TiendaPublicacion:ProveedorHosting"]??"vercel-qa";
    private sealed class Fila {
        public int EmpresaId { get; init; }
        public string Slug { get; init; }="";
        public string Nombre { get; init; }="";
        public string Principal { get; init; }="slug";
        public bool SlugAutorizado { get; init; }
        public bool SubdominioAutorizado { get; init; }
        public bool DominioPropioAutorizado { get; init; }
        public bool SlugHabilitado { get; init; }
        public bool SubdominioHabilitado { get; init; }
        public bool DominioPropioHabilitado { get; init; }
        public bool Publicada { get; init; }
        public bool SlugPrivadoHabilitado { get; init; }
        public bool SubdominioPrivadoHabilitado { get; init; }
        public bool DominioPropioPrivadoHabilitado { get; init; }
        public string? DominioPropio { get; init; }
        public string? DominioProveedorVerificado { get; init; }
        public DateTime? DominioVerificadoUtc { get; init; }
        public DateTime? DominioValidoHastaUtc { get; init; }
    }
    private IQueryable<Fila> Activas() => from tienda in db.Set<TiendaPublicacion>().AsNoTracking()
        join empresa in db.Set<Empresa>().AsNoTracking() on tienda.EmpresaId equals empresa.Id
        where empresa.Activa && !empresa.Eliminado
        select new Fila { EmpresaId=tienda.EmpresaId, Slug=tienda.Slug, Nombre=empresa.Nombre,
           Publicada=tienda.Publicada, SlugPrivadoHabilitado=tienda.SlugPrivadoHabilitado, SubdominioPrivadoHabilitado=tienda.SubdominioPrivadoHabilitado, DominioPropioPrivadoHabilitado=tienda.DominioPropioPrivadoHabilitado,
           Principal=tienda.Principal, SlugAutorizado=tienda.SlugAutorizado, SubdominioAutorizado=tienda.SubdominioAutorizado, DominioPropioAutorizado=tienda.DominioPropioAutorizado, SlugHabilitado=tienda.SlugHabilitado, SubdominioHabilitado=tienda.SubdominioHabilitado, DominioPropioHabilitado=tienda.DominioPropioHabilitado,
           DominioPropio=tienda.DominioPropio, DominioProveedorVerificado=tienda.DominioProveedorVerificado, DominioVerificadoUtc=tienda.DominioVerificadoUtc,
           DominioValidoHastaUtc=tienda.DominioValidoHastaUtc };

    private IQueryable<Fila> Disponibles(DateTime ahoraUtc) => Activas().Where(t=>t.Publicada).Where(t =>
        (t.SlugAutorizado && t.SlugHabilitado) || (t.SubdominioAutorizado && t.SubdominioHabilitado) ||
        (t.DominioPropioAutorizado && t.DominioPropioHabilitado && t.DominioPropio != null && t.DominioProveedorVerificado==proveedor && t.DominioVerificadoUtc.HasValue &&
         t.DominioVerificadoUtc.Value <= ahoraUtc && t.DominioValidoHastaUtc.HasValue &&
         t.DominioValidoHastaUtc.Value > ahoraUtc));

    private EmpresaDirectorioPublica Proyectar(Fila fila, DateTime ahoraUtc)
    {
        var t=fila;
        var valido=t.DominioPropioAutorizado && t.DominioPropioHabilitado && t.DominioPropio is not null && t.DominioProveedorVerificado==proveedor && t.DominioVerificadoUtc.HasValue && t.DominioVerificadoUtc<=ahoraUtc && t.DominioValidoHastaUtc>ahoraUtc;
        var principal=TiendaPublicacionService.PrincipalDisponible(t.Principal,t.SlugAutorizado && t.SlugHabilitado,t.SubdominioAutorizado && t.SubdominioHabilitado,valido);
        return new(t.Slug,fila.Nombre,principal,principal=="dominio"?t.DominioPropio:null);
    }

    public async Task<DirectorioPublicoPagina> BuscarAsync(string? consulta,int pagina,DateTime ahoraUtc,CancellationToken ct)
    {
        const int tamano=24;
        if(pagina is <1 or >50 || (consulta?.Length??0)>80) return new([],false);
        var q=Disponibles(ahoraUtc);
        var texto=consulta?.Trim();
        if(!string.IsNullOrEmpty(texto)) q=q.Where(t=>t.Nombre.Contains(texto)||t.Slug.Contains(texto));
        var filas=await q.OrderBy(t=>t.Nombre).ThenBy(t=>t.Slug).Skip((pagina-1)*tamano).Take(tamano+1).ToListAsync(ct);
        return new(filas.Take(tamano).Select(t=>Proyectar(t,ahoraUtc)).ToList(),filas.Count>tamano);
    }

    public async Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
        ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct)
    {
        var publicadas = Disponibles(ahoraUtc);
        var coincidencias = modalidad switch
        {
            ModalidadDireccionTienda.Slug => publicadas.Where(t => t.Slug == clave && t.SlugAutorizado && t.SlugHabilitado),
            ModalidadDireccionTienda.Subdominio => publicadas.Where(t => t.Slug == clave && t.SubdominioAutorizado && t.SubdominioHabilitado),
            ModalidadDireccionTienda.Dominio => publicadas.Where(t => t.DominioPropioAutorizado && t.DominioPropioHabilitado && t.DominioPropio == clave && t.DominioProveedorVerificado==proveedor &&
                t.DominioVerificadoUtc.HasValue && t.DominioVerificadoUtc.Value <= ahoraUtc &&
                t.DominioValidoHastaUtc.HasValue && t.DominioValidoHastaUtc.Value > ahoraUtc),
            _ => publicadas.Where(_ => false)
        };
        var fila=await coincidencias.SingleOrDefaultAsync(ct);
        if(fila is null)return null;
        var d=Proyectar(fila,ahoraUtc);
        return new(fila.EmpresaId,d.Slug,modalidad,d.NombreComercial,d.Principal,d.DominioPrincipal);
    }
    // Contrato independiente: sólo acredita el destino de autenticación. No autoriza catálogo ni clientes.
    public async Task<DireccionTiendaResuelta?> BuscarPrivadaAsync(ModalidadDireccionTienda modalidad,string clave,DateTime ahoraUtc,CancellationToken ct)
    {
        var activas=Activas();
        var q=modalidad switch {
            ModalidadDireccionTienda.Slug=>activas.Where(t=>t.Slug==clave&&t.SlugAutorizado&&t.SlugPrivadoHabilitado),
            ModalidadDireccionTienda.Subdominio=>activas.Where(t=>t.Slug==clave&&t.SubdominioAutorizado&&t.SubdominioPrivadoHabilitado),
            ModalidadDireccionTienda.Dominio=>activas.Where(t=>t.DominioPropio==clave&&t.DominioPropioAutorizado&&t.DominioPropioPrivadoHabilitado&&t.DominioProveedorVerificado==proveedor&&t.DominioVerificadoUtc.HasValue&&t.DominioVerificadoUtc.Value<=ahoraUtc&&t.DominioValidoHastaUtc.HasValue&&t.DominioValidoHastaUtc.Value>ahoraUtc),
            _=>activas.Where(_=>false)
        };
        var fila=await q.SingleOrDefaultAsync(ct);
        return fila is null?null:new(fila.EmpresaId,fila.Slug,modalidad);
    }
}
