using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Borrador GEO-04. Reutiliza la transacción y autoridad de catálogo GEO01/02/03.</summary>
public sealed partial class CatalogoGeograficoService : ICatalogoDocumentoPaisService
{
    private sealed class FilaDocumento
    {
        public ReglaDocumentoPais Regla {get;init;}=null!;
        public TipoDocumentoPais Tipo {get;init;}=null!;
        public string Pais {get;init;}="";
        public string Iso {get;init;}="";
        public bool PaisActivo {get;init;}
    }

    private IQueryable<FilaDocumento> ConsultarDocumentos(bool soloVigentes)
        => from regla in DbTerritorial.Set<ReglaDocumentoPais>().AsNoTracking()
           join tipo in DbTerritorial.Set<TipoDocumentoPais>().AsNoTracking() on regla.TipoDocumentoId equals tipo.Id
           join pais in DbTerritorial.Paises.AsNoTracking() on tipo.PaisId equals pais.Id
           where !soloVigentes || regla.Activa&&pais.Activo
           select new FilaDocumento{Regla=regla,Tipo=tipo,Pais=pais.Nombre,Iso=pais.IsoAlfa2,PaisActivo=pais.Activo};

    private static ReglaDocumentoPlataformaDto ProyectarDocumento(FilaDocumento x)
        => new(new(new(x.Tipo.Id,x.Tipo.PaisId,x.Pais,x.Iso,x.Tipo.Codigo,x.Tipo.Nombre,x.Tipo.Fiscal,x.Tipo.Personal),
            x.Regla.Id,x.Regla.Version,x.Regla.Revision,x.Regla.MascaraCanonica,x.Regla.Separadores,
            x.Regla.LongitudMin,x.Regla.LongitudMax,x.Regla.AlgoritmoChecksum,x.Regla.ObligatorioEnTramiteFiscal),
            x.Regla.FuenteId,x.Regla.FechaRegistroUtc,x.Regla.Activa);

    private static IQueryable<FilaDocumento> FiltrarDocumentos(IQueryable<FilaDocumento> q,int? paisId,int? tipoId,
        bool? fiscal,bool? personal,bool? activa,string? buscar,int pagina,int tamano)
    {
        Pagina(pagina,tamano);
        if(paisId is <=0||tipoId is <=0)throw new BusinessRuleException("Selecciona país y tipo válidos.");
        if(paisId.HasValue)q=q.Where(x=>x.Tipo.PaisId==paisId.Value);
        if(tipoId.HasValue)q=q.Where(x=>x.Tipo.Id==tipoId.Value);
        if(fiscal.HasValue)q=q.Where(x=>x.Tipo.Fiscal==fiscal.Value);
        if(personal.HasValue)q=q.Where(x=>x.Tipo.Personal==personal.Value);
        if(activa.HasValue)q=q.Where(x=>x.Regla.Activa==activa.Value);
        if(!string.IsNullOrWhiteSpace(buscar))
        {
            var term=Texto(buscar,100,"búsqueda");
            q=q.Where(x=>x.Pais.Contains(term)||x.Iso.Contains(term)||x.Tipo.Codigo.Contains(term)||x.Tipo.Nombre.Contains(term));
        }
        return q;
    }
    private static async Task<GeoPaginaDto<ReglaDocumentoPlataformaDto>> PaginarDocumentos(IQueryable<FilaDocumento> q,int pagina,int tamano,CancellationToken ct)
    {
        var total=await q.CountAsync(ct);
        var rows=await q.OrderBy(x=>x.Pais).ThenBy(x=>x.Tipo.Codigo).ThenByDescending(x=>x.Regla.Version).ThenBy(x=>x.Regla.Id)
            .Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(rows.Select(ProyectarDocumento).ToList(),total,pagina,tamano);
    }
    public async Task<GeoPaginaDto<ReglaDocumentoPublicaDto>> ListarVigentesAsync(int? paisId,bool? fiscal,bool? personal,
        string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        var result=await PaginarDocumentos(FiltrarDocumentos(ConsultarDocumentos(true),paisId,null,fiscal,personal,null,buscar,pagina,tamano),pagina,tamano,ct);
        return new(result.Items.Select(x=>x.Regla).ToList(),result.Total,pagina,tamano);
    }
    public async Task<GeoPaginaDto<ReglaDocumentoPlataformaDto>> ListarPlataformaAsync(int? paisId,int? tipoId,bool? activa,
        string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);
        return await PaginarDocumentos(FiltrarDocumentos(ConsultarDocumentos(false),paisId,tipoId,null,null,activa,buscar,pagina,tamano),pagina,tamano,ct);
    }
    public async Task<GeoPaginaDto<TipoDocumentoPublicoDto>> ListarTiposAsync(string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);Pagina(pagina,tamano);
        var q=from tipo in DbTerritorial.TiposDocumentoPais.AsNoTracking()
              join pais in DbTerritorial.Paises.AsNoTracking() on tipo.PaisId equals pais.Id
              select new{tipo,pais};
        if(!string.IsNullOrWhiteSpace(buscar)){var term=Texto(buscar,100,"búsqueda");q=q.Where(x=>x.tipo.Codigo.Contains(term)||x.tipo.Nombre.Contains(term)||x.pais.Nombre.Contains(term));}
        var total=await q.CountAsync(ct);
        var filas=await q.OrderBy(x=>x.pais.Nombre).ThenBy(x=>x.tipo.Codigo).ThenBy(x=>x.tipo.Id).Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(filas.Select(x=>new TipoDocumentoPublicoDto(x.tipo.Id,x.pais.Id,x.pais.Nombre,x.pais.IsoAlfa2,x.tipo.Codigo,x.tipo.Nombre,x.tipo.Fiscal,x.tipo.Personal)).ToList(),total,pagina,tamano);
    }
    public Task<TipoDocumentoPublicoDto> RegistrarTipoAsync(TipoDocumentoGuardarDto dto,CancellationToken ct=default)
      => EscrituraAsync(AccionPermiso.Crear,async()=>{
        var pais=await DbTerritorial.Paises.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==dto.PaisId&&x.Activo,ct)
            ??throw new BusinessRuleException("Selecciona país vigente.");
        await ValidarFuenteAsync(dto.FuenteId,ct);
        if(!dto.Fiscal&&!dto.Personal)throw new BusinessRuleException("Selecciona categoría fiscal o personal.");
        var codigo=Codigo(dto.Codigo,"^[A-Z0-9][A-Z0-9_-]{0,31}$",32,"código",mayuscula:true);
        var nombre=Texto(dto.Nombre,150,"nombre");
        var tipo=new TipoDocumentoPais{PaisId=pais.Id,Codigo=codigo,Nombre=nombre,Fiscal=dto.Fiscal,Personal=dto.Personal,FuenteId=dto.FuenteId};
        DbTerritorial.Add(tipo);await ExigirGlobalAsync(AccionPermiso.Crear,ct);await DbTerritorial.SaveChangesAsync(ct);
        var vista=new TipoDocumentoPublicoDto(tipo.Id,pais.Id,pais.Nombre,pais.IsoAlfa2,tipo.Codigo,tipo.Nombre,tipo.Fiscal,tipo.Personal);
        await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,AccionPermiso.Crear,"Tipo documental registrado.",tipo.Id,nameof(TipoDocumentoPais),null,vista);
        return vista;
      },ct);
    public Task<ReglaDocumentoPlataformaDto> RegistrarReglaAsync(ReglaDocumentoGuardarDto dto,CancellationToken ct=default)
      => EscrituraAsync(AccionPermiso.Crear,async()=>{
        var tipo=await DbTerritorial.Set<TipoDocumentoPais>().SingleOrDefaultAsync(x=>x.Id==dto.TipoDocumentoId,ct)
            ??throw new BusinessRuleException("Selecciona tipo registrado.");
        if(!await DbTerritorial.Paises.AnyAsync(x=>x.Id==tipo.PaisId&&x.Activo,ct))throw new BusinessRuleException("Selecciona país vigente.");
        await ValidarFuenteAsync(dto.FuenteId,ct);
        NormalizacionDocumentoPais.ValidarRegla(dto.LongitudMin,dto.LongitudMax,dto.MascaraCanonica,dto.Separadores,dto.AlgoritmoChecksum);
        if(dto.ObligatorioEnTramiteFiscal&&!tipo.Fiscal)throw new BusinessRuleException("El trámite fiscal requiere tipo fiscal.");
        var max=await DbTerritorial.Set<ReglaDocumentoPais>().Where(x=>x.TipoDocumentoId==tipo.Id).Select(x=>(int?)x.Version).MaxAsync(ct);
        var regla=new ReglaDocumentoPais{TipoDocumentoId=tipo.Id,Version=checked((max??0)+1),FuenteId=dto.FuenteId,
            MascaraCanonica=dto.MascaraCanonica,Separadores=dto.Separadores,LongitudMin=dto.LongitudMin,LongitudMax=dto.LongitudMax,
            AlgoritmoChecksum=dto.AlgoritmoChecksum,ObligatorioEnTramiteFiscal=dto.ObligatorioEnTramiteFiscal,FechaRegistroUtc=DateTime.UtcNow};
        DbTerritorial.Add(regla);await ExigirGlobalAsync(AccionPermiso.Crear,ct);await DbTerritorial.SaveChangesAsync(ct);
        var vista=ProyectarDocumento(await ConsultarDocumentos(false).SingleAsync(x=>x.Regla.Id==regla.Id,ct));
        await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,AccionPermiso.Crear,"Regla documental registrada.",regla.Id,nameof(ReglaDocumentoPais),null,vista);
        return vista;
      },ct);
    public Task<ReglaDocumentoPlataformaDto> CambiarEstadoAsync(int reglaId,bool activa,long revision,CancellationToken ct=default)
      => EscrituraAsync(activa?AccionPermiso.Activar:AccionPermiso.Desactivar,async()=>{
        var regla=await DbTerritorial.Set<ReglaDocumentoPais>().SingleOrDefaultAsync(x=>x.Id==reglaId,ct)
            ??throw new ResourceNotFoundException("Regla documental no encontrada.");
        Revision(regla.Revision,revision);
        var fila=await ConsultarDocumentos(false).SingleAsync(x=>x.Regla.Id==regla.Id,ct);
        var anterior=ProyectarDocumento(fila);
        if(regla.Activa==activa)return anterior;
        if(activa)
        {
            if(!fila.PaisActivo)throw new BusinessRuleException("El país emisor no está vigente.");
            NormalizacionDocumentoPais.ValidarRegla(regla.LongitudMin,regla.LongitudMax,regla.MascaraCanonica,regla.Separadores,regla.AlgoritmoChecksum);
            if(await DbTerritorial.Set<ReglaDocumentoPais>().AnyAsync(x=>x.Id!=regla.Id&&x.TipoDocumentoId==regla.TipoDocumentoId&&x.Activa,ct))
                throw new ConflictException("Desactiva la regla vigente anterior antes de activar otra.");
        }
        var accion=activa?AccionPermiso.Activar:AccionPermiso.Desactivar;
        regla.CambiarEstado(activa);await ExigirGlobalAsync(accion,ct);await DbTerritorial.SaveChangesAsync(ct);
        var vista=ProyectarDocumento(await ConsultarDocumentos(false).SingleAsync(x=>x.Regla.Id==regla.Id,ct));
        await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,accion,"Estado de regla documental actualizado.",regla.Id,nameof(ReglaDocumentoPais),anterior,vista);
        return vista;
      },ct);
}
