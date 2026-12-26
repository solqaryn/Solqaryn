using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Services;

public sealed class PerfilFiscalRegionalService(AppDbContext db,ICurrentUserService current,IUsuarioScopeService scope,
    IPermisoService permisos,IUnitOfWork unidad,IAuditoriaService auditoria,IMonedaBaseService monedas):IPerfilFiscalRegionalService
{
    private async Task Global(AccionPermiso accion,CancellationToken ct)
    {
        if(!current.EstaAutenticado||!current.EsSesionPlataforma||current.EmpresaEntradaId.HasValue||current.RevisionPlataformaId is not null||db.AuthorizedEmpresaId.HasValue||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,accion,ct))
            throw new ForbiddenAccessException("Perfil fiscal de gestión exclusiva de plataforma.");
    }
    private async Task<int> Empresa(AccionPermiso accion,CancellationToken ct,ModuloSistema modulo=ModuloSistema.Configuracion)
    {
        if(db.AuthorizedEmpresaId is not int id||!current.EstaAutenticado||current.RevisionPlataformaId is not null||
            await scope.ObtenerActualAsync(id,ct) is not {EsRevisionPlataforma:false} m||m.UsuarioId!=current.UsuarioId||m.EmpresaId!=id)
            throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        await permisos.VerificarPermisoAsync(id,modulo,accion);return id;
    }
    private static string Texto(string? s,int max,string campo)
    {
        var t=s?.Trim()??"";
        if(t.Length==0||t.Length>max||t.Any(char.IsControl))throw new BusinessRuleException($"Revisa {campo}.");
        return t;
    }
    private static string Codigo(string? s,int max,string campo)
    {
        var c=Texto(s,max,campo).ToUpperInvariant();
        if(c.Any(x=>!(x is >= 'A' and <= 'Z' or >= '0' and <= '9' or '-' or '_')))throw new BusinessRuleException($"Código inválido: {campo}.");
        return c;
    }
    private static DateTime Utc(DateTimeOffset x)=>x.UtcDateTime.AddTicks(-(x.UtcDateTime.Ticks%10));
    private IQueryable<PerfilFiscalRegional> Perfiles()=>db.Set<PerfilFiscalRegional>().Include(x=>x.Impuestos).Include(x=>x.Documentos);
    private static bool Vigente(PerfilFiscalRegional x,DateTime ahora)=>x.Publicado&&!x.Retirado&&x.VigenteDesdeUtc<=ahora&&(!x.VigenteHastaUtc.HasValue||x.VigenteHastaUtc>ahora);
    private async Task<PerfilFiscalRegionalDto> Dto(PerfilFiscalRegional x,CancellationToken ct)
    {
        var f=await db.Set<FuenteNormativaFiscal>().AsNoTracking().SingleAsync(y=>y.Id==x.FuenteId,ct);
        var nombre=await db.Paises.AsNoTracking().Where(y=>y.Id==x.PaisId).Select(y=>y.Nombre).SingleAsync(ct);
        return new(x.Id,x.PaisId,nombre,x.CodigoRegimen,x.Version,x.Nombre,x.VigenteDesdeUtc,x.VigenteHastaUtc,x.Publicado,x.Retirado,x.Revision,
            new(f.Autoridad,f.Documento,f.Version,f.UrlOficial,f.HuellaSha256),
            x.Impuestos.OrderBy(y=>y.Codigo).Select(y=>new ReglaImpuestoFiscalDto(y.Id,new(y.Codigo,y.Nombre,y.Tasa,y.IncluidoEnPrecio,y.PermiteExencion,y.Decimales,y.MetodoRedondeo,y.CategoriaFiscal))).ToArray(),
            x.Documentos.OrderBy(y=>y.TipoDocumento).Select(y=>new ReglaDocumentoFiscalDto(y.Id,new(y.TipoDocumento,y.RequiereIdentificacionFiscal,y.RequiereSucursal,y.RequiereSerie,y.RequiereAutorizacionExterna,y.ModalidadReferenciaExterna,y.DocumentoTipoPaisId,y.PrefijoInterno,y.LongitudCorrelativo))).ToArray());
    }
    public async Task<GeoPaginaDto<PerfilFiscalRegionalDto>> ListarAsync(bool plataforma,int? paisId,int pagina,int tamano,CancellationToken ct=default)
    {
        if(plataforma)await Global(AccionPermiso.Ver,ct);else await Empresa(AccionPermiso.Ver,ct);
        if(pagina<1||pagina>100000||tamano is <1 or >50||paisId is <=0)throw new BusinessRuleException("Paginación inválida.");
        var ahora=DateTime.UtcNow;var q=Perfiles().AsNoTracking();
        if(paisId.HasValue)q=q.Where(x=>x.PaisId==paisId);
        if(!plataforma)q=q.Where(x=>x.Publicado&&!x.Retirado&&x.VigenteDesdeUtc<=ahora&&(!x.VigenteHastaUtc.HasValue||x.VigenteHastaUtc>ahora));
        q=q.Where(x=>db.Paises.Any(p=>p.Id==x.PaisId&&p.Activo));
        var total=await q.CountAsync(ct);var filas=await q.OrderBy(x=>x.PaisId).ThenBy(x=>x.CodigoRegimen).ThenByDescending(x=>x.VigenteDesdeUtc).ThenBy(x=>x.Id).Skip((pagina-1)*tamano).Take(tamano).ToListAsync(ct);
        var docs=new List<PerfilFiscalRegionalDto>();foreach(var f in filas)docs.Add(await Dto(f,ct));return new(docs,total,pagina,tamano);
    }
    public async Task<PerfilFiscalRegionalDto> RegistrarAsync(PerfilFiscalRegistrarDto dto,CancellationToken ct=default)
    {
        await Global(AccionPermiso.Crear,ct);
        if(dto.Fuente is null||dto.Impuestos is null||dto.Documentos is null||dto.Impuestos.Count>50||dto.Documentos.Count is <1 or >30)throw new BusinessRuleException("Revisa el perfil y sus reglas.");
        var fuente=dto.Fuente;var url=Texto(fuente.UrlOficial,500,"URL oficial");
        if(!Uri.TryCreate(url,UriKind.Absolute,out var u)||u.Scheme!="https"||!string.IsNullOrEmpty(u.UserInfo)||!string.IsNullOrEmpty(u.Fragment))throw new BusinessRuleException("Indica la referencia HTTPS de la autoridad.");
        var huella=Texto(fuente.HuellaSha256,64,"huella").ToLowerInvariant();if(huella.Length!=64||huella.Any(c=>!Uri.IsHexDigit(c)))throw new BusinessRuleException("Se requiere SHA-256 de la evidencia revisada.");
        var inicio=Utc(dto.VigenteDesde);DateTime? fin=dto.VigenteHasta is DateTimeOffset h?Utc(h):null;
        if(fin.HasValue&&fin.Value<=inicio)throw new BusinessRuleException("Vigencia inválida.");
        PerfilFiscalRegionalDto? resultado=null;
        await unidad.ExecuteSerializableAsync(async()=>{
            if(!await db.Paises.AnyAsync(p=>p.Id==dto.PaisId&&p.Activo,ct))throw new BusinessRuleException("País no vigente.");
            var codigo=Codigo(dto.CodigoRegimen,40,"régimen");var version=Codigo(dto.Version,40,"versión");
            if(await db.Set<PerfilFiscalRegional>().AnyAsync(x=>x.PaisId==dto.PaisId&&x.CodigoRegimen==codigo&&x.Version==version,ct))throw new ConflictException("La versión ya existe y no se sobrescribe.");
            var f=new FuenteNormativaFiscal{Autoridad=Texto(fuente.Autoridad,120,"autoridad"),Documento=Texto(fuente.Documento,200,"documento"),Version=Texto(fuente.Version,80,"versión de fuente"),UrlOficial=url,HuellaSha256=huella,RevisadoUtc=DateTime.UtcNow};
            db.Add(f);await db.SaveChangesAsync(ct);
            var perfil=new PerfilFiscalRegional{PaisId=dto.PaisId,FuenteId=f.Id,CodigoRegimen=codigo,Version=version,Nombre=Texto(dto.Nombre,150,"nombre"),VigenteDesdeUtc=inicio,VigenteHastaUtc=fin};
            foreach(var i in dto.Impuestos)
            {
                if(i.Tasa<0||i.Tasa>100||decimal.Round(i.Tasa,4)!=i.Tasa||i.Decimales is <0 or >2||i.MetodoRedondeo!="AWAY_FROM_ZERO")throw new BusinessRuleException("El motor vigente no admite esa regla de cálculo o precisión.");
                perfil.Impuestos.Add(new(){Codigo=Codigo(i.Codigo,40,"impuesto"),Nombre=Texto(i.Nombre,120,"nombre impuesto"),Tasa=i.Tasa,IncluidoEnPrecio=i.IncluidoEnPrecio,PermiteExencion=i.PermiteExencion,Decimales=i.Decimales,MetodoRedondeo=i.MetodoRedondeo,CategoriaFiscal=Codigo(i.CategoriaFiscal,40,"categoría fiscal")});
            }
            foreach(var d in dto.Documentos)
            {
                if(d.LongitudCorrelativo is <1 or >18||d.PrefijoInterno?.Length>20)throw new BusinessRuleException("Formato de serie interna inválido.");
                if(d.RequiereIdentificacionFiscal&&d.DocumentoTipoPaisId is null)throw new BusinessRuleException("Identifica el documento fiscal requerido.");
                if(d.DocumentoTipoPaisId.HasValue&&!await db.Set<TipoDocumentoPais>().AnyAsync(t=>t.Id==d.DocumentoTipoPaisId&&t.PaisId==dto.PaisId&&t.Fiscal,ct))throw new BusinessRuleException("Identificador fiscal incompatible con el país.");
                perfil.Documentos.Add(new(){TipoDocumento=Codigo(d.TipoDocumento,40,"tipo documento"),RequiereIdentificacionFiscal=d.RequiereIdentificacionFiscal,RequiereSucursal=d.RequiereSucursal,RequiereSerie=d.RequiereSerie,RequiereAutorizacionExterna=d.RequiereAutorizacionExterna,ModalidadReferenciaExterna=Codigo(d.ModalidadReferenciaExterna,40,"referencia externa"),DocumentoTipoPaisId=d.DocumentoTipoPaisId,PrefijoInterno=string.IsNullOrWhiteSpace(d.PrefijoInterno)?"":Codigo(d.PrefijoInterno,20,"prefijo"),LongitudCorrelativo=d.LongitudCorrelativo});
            }
            if(perfil.Impuestos.Select(i=>i.Codigo).Distinct().Count()!=perfil.Impuestos.Count||perfil.Documentos.Select(d=>d.TipoDocumento).Distinct().Count()!=perfil.Documentos.Count||!perfil.Documentos.Any(d=>d.TipoDocumento=="FACTURA"))throw new BusinessRuleException("Reglas duplicadas o sin tipo FACTURA.");
            db.Add(perfil);await db.SaveChangesAsync(ct);
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,"Versión fiscal registrada para revisión.",perfil.Id,entidad:nameof(PerfilFiscalRegional));resultado=await Dto(perfil,ct);
        });return resultado!;
    }
    public async Task<PerfilFiscalRegionalDto> CambiarEstadoAsync(int id,bool publicar,long revision,CancellationToken ct=default)
    {
        await Global(publicar?AccionPermiso.Activar:AccionPermiso.Desactivar,ct);PerfilFiscalRegionalDto? resultado=null;
        await unidad.ExecuteSerializableAsync(async()=>{
            var p=await Perfiles().SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new ResourceNotFoundException("Perfil no disponible.");
            if(p.Revision!=revision)throw new ConflictException("El perfil cambió; recarga antes de continuar.");
            if(publicar)
            {
                if(p.Retirado||p.Publicado||(p.VigenteHastaUtc.HasValue&&p.VigenteHastaUtc.Value<=DateTime.UtcNow))throw new BusinessRuleException("No se puede publicar esa versión.");
                if(!await db.Paises.AnyAsync(x=>x.Id==p.PaisId&&x.Activo,ct))throw new BusinessRuleException("País no vigente.");
                if(await db.Set<PerfilFiscalRegional>().AnyAsync(x=>x.Id!=id&&x.PaisId==p.PaisId&&x.CodigoRegimen==p.CodigoRegimen&&x.Publicado,ct))throw new ConflictException("Retira primero la versión anterior.");
                p.Publicado=true;p.ClavePublicada=p.PaisId+":"+p.CodigoRegimen;
            }
            else {if(!p.Publicado||p.Retirado)throw new BusinessRuleException("La versión no está publicada.");p.Publicado=false;p.Retirado=true;p.ClavePublicada=null;}
            p.Revision++;await db.SaveChangesAsync(ct);await auditoria.RegistrarEstrictoAsync(ModuloSistema.ConfiguracionPlataforma,publicar?AccionPermiso.Activar:AccionPermiso.Desactivar,"Estado de referencia fiscal actualizado.",p.Id,entidad:nameof(PerfilFiscalRegional));resultado=await Dto(p,ct);
        });return resultado!;
    }
    public async Task<IReadOnlyList<ReglaImpuestoFiscalDto>> ReglasImpuestoAsync(CancellationToken ct=default)
    {
        var id=await Empresa(AccionPermiso.Ver,ct,ModuloSistema.Impuestos);
        var perfilId=await db.Set<ConfigEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==id).Select(x=>x.PerfilFiscalRegionalId).SingleOrDefaultAsync(ct);
        if(!perfilId.HasValue)return [];
        var p=await Perfiles().AsNoTracking().SingleAsync(x=>x.Id==perfilId,ct);
        if(!Vigente(p,DateTime.UtcNow))throw new BusinessRuleException("Perfil fiscal no vigente.");
        return p.Impuestos.OrderBy(x=>x.Codigo).Select(x=>new ReglaImpuestoFiscalDto(x.Id,new(x.Codigo,x.Nombre,x.Tasa,x.IncluidoEnPrecio,x.PermiteExencion,x.Decimales,x.MetodoRedondeo,x.CategoriaFiscal))).ToArray();
    }
    public async Task<PerfilFiscalEmpresaDto> EmpresaAsync(CancellationToken ct=default)
    {
        var id=await Empresa(AccionPermiso.Ver,ct);var cfg=await db.Set<ConfigEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==id,ct)??throw new ResourceNotFoundException("Configuración no disponible.");
        var perfil=cfg.PerfilFiscalRegionalId.HasValue?await Perfiles().AsNoTracking().SingleAsync(x=>x.Id==cfg.PerfilFiscalRegionalId,ct):null;
        var mapeos=await db.Impuestos.AsNoTracking().Where(x=>EF.Property<int?>(x,"EmpresaId")==id&&!x.Eliminado&&x.ReglaImpuestoPerfilFiscalId.HasValue).Select(x=>new MapeoImpuestoFiscalDto(x.Id,x.ReglaImpuestoPerfilFiscalId!.Value)).ToListAsync(ct);
        var impuestos=await db.Impuestos.AsNoTracking().Where(x=>EF.Property<int?>(x,"EmpresaId")==id&&!x.Eliminado).OrderBy(x=>x.Codigo).Select(x=>new ImpuestoFiscalDisponibleDto(x.Id,x.Codigo,x.Nombre,x.Tasa,x.IncluidoEnPrecio,x.Activo,x.ReglaImpuestoPerfilFiscalId)).Take(501).ToListAsync(ct);
        if(impuestos.Count>500)throw new BusinessRuleException("La selección fiscal supera el máximo administrable; revisa el catálogo de impuestos.");
        var sucursales=await db.Set<Sucursal>().AsNoTracking().Where(x=>x.EmpresaId==id&&x.Activa&&!x.Eliminado).OrderBy(x=>x.Codigo).Select(x=>new SucursalFiscalDisponibleDto(x.Id,x.Codigo,x.Nombre)).ToListAsync(ct);
        return new(cfg.PerfilFiscalRegionalId,cfg.Version,perfil is null?null:await Dto(perfil,ct),mapeos,false,impuestos,cfg.SucursalFiscalId,sucursales);
    }
    public async Task<PerfilFiscalEmpresaDto> SeleccionarAsync(PerfilFiscalSeleccionDto dto,CancellationToken ct=default)
    {
        var id=await Empresa(AccionPermiso.Editar,ct);if(dto.Mapeos is null||dto.Mapeos.Count>500||dto.Mapeos.Select(x=>x.ImpuestoId).Distinct().Count()!=dto.Mapeos.Count)throw new BusinessRuleException("Mapeo fiscal inválido.");
        await unidad.ExecuteSerializableAsync(async()=>{
            var cfg=(db.Database.IsRelational()?(await db.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={id} FOR UPDATE").ToListAsync(ct)).SingleOrDefault():await db.Set<ConfigEmpresa>().SingleOrDefaultAsync(x=>x.EmpresaId==id,ct))??throw new ResourceNotFoundException("Configuración no disponible.");
            if(cfg.Version!=dto.VersionConfiguracion)throw new ConflictException("Configuración modificada; recarga.");
            var perfil=await Perfiles().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==dto.PerfilId,ct)??throw new BusinessRuleException("Perfil no disponible.");
            if(!Vigente(perfil,DateTime.UtcNow)||!await db.Paises.AnyAsync(x=>x.Id==perfil.PaisId&&x.Activo,ct))throw new BusinessRuleException("Perfil fiscal no vigente.");
            var moneda=await monedas.ResolverEmpresaAsync(id,ct);
            if(moneda.Legado)throw new BusinessRuleException("Selecciona primero moneda base normalizada.");
            if(perfil.Impuestos.Any(x=>x.Decimales!=moneda.Decimales))throw new BusinessRuleException("La precisión fiscal debe ser compatible con la moneda base.");
            var reglaDoc=perfil.Documentos.Single(x=>x.TipoDocumento=="FACTURA");
            var sucursal=dto.SucursalFiscalId;
            if(reglaDoc.RequiereSucursal&&sucursal is null)throw new BusinessRuleException("Selecciona una sucursal fiscal explícita.");
            if(sucursal.HasValue&&!await db.Set<Sucursal>().AnyAsync(x=>x.Id==sucursal&&x.EmpresaId==id&&x.Activa&&!x.Eliminado,ct))throw new BusinessRuleException("Sucursal fiscal no disponible en tu empresa.");
            var emisor=await db.Set<Empresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==id&&x.Activa&&!x.Eliminado,ct)??throw new ForbiddenAccessException("Empresa no disponible.");
            if(emisor.DocumentoTipoId.HasValue&&!await db.Set<TipoDocumentoPais>().AnyAsync(x=>x.Id==emisor.DocumentoTipoId&&x.PaisId==perfil.PaisId&&x.Fiscal,ct))throw new BusinessRuleException("La identidad fiscal del emisor pertenece a otra jurisdicción.");
            if(reglaDoc.RequiereIdentificacionFiscal&&(emisor.DocumentoTipoId!=reglaDoc.DocumentoTipoPaisId||!emisor.DocumentoReglaId.HasValue||!await db.Set<ReglaDocumentoPais>().AnyAsync(x=>x.Id==emisor.DocumentoReglaId&&x.TipoDocumentoId==emisor.DocumentoTipoId&&x.Activa,ct)))throw new BusinessRuleException("Configura primero la identidad fiscal protegida del emisor.");
            var impuestos=await db.Impuestos.Include(x=>x.ClientesExentos).Include(x=>x.ProveedoresExentos).Where(x=>EF.Property<int?>(x,"EmpresaId")==id&&!x.Eliminado).ToListAsync(ct);
            var seleccion=dto.Mapeos.ToDictionary(x=>x.ImpuestoId,x=>x.ReglaId);
            if(seleccion.Keys.Any(k=>!impuestos.Any(i=>i.Id==k))||impuestos.Any(i=>i.Activo&&!seleccion.ContainsKey(i.Id)))throw new BusinessRuleException("Mapea explícitamente cada impuesto activo de tu empresa.");
            db.AutorizarPerfilFiscal(cfg,perfil.Id,sucursal);cfg.Version++;
            await db.SaveChangesAsync(ct);
            foreach(var i in impuestos)
            {
                if(seleccion.TryGetValue(i.Id,out int regla)){
                    var r=perfil.Impuestos.SingleOrDefault(x=>x.Id==regla)??throw new BusinessRuleException("Regla fiscal no pertenece al perfil.");
                    FiscalInternoService.ExigirCompatible(i,r,moneda.Decimales);i.ReglaImpuestoPerfilFiscalId=regla;
                }else i.ReglaImpuestoPerfilFiscalId=null;
            }
            var sec=await db.SecuenciasDocumento.SingleOrDefaultAsync(x=>x.EmpresaId==id&&x.SucursalId==null&&x.TipoDocumento=="FISCAL_INTERNO_FACTURA",ct);
            if(sec is null)db.Add(new SecuenciaDocumento(id,null,"FISCAL_INTERNO_FACTURA",reglaDoc.PrefijoInterno,reglaDoc.LongitudCorrelativo));
            else if(sec.Prefijo!=reglaDoc.PrefijoInterno||sec.LongitudNumero!=reglaDoc.LongitudCorrelativo)
            { if(sec.UltimoValor!=0)throw new ConflictException("La serie interna ya emitida no puede cambiar de formato.");sec.ActualizarFormato(reglaDoc.PrefijoInterno,reglaDoc.LongitudCorrelativo);}
            await db.SaveChangesAsync(ct);
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.Editar,"Perfil fiscal interno configurado; emisión externa no habilitada.",id,entidad:nameof(ConfigEmpresa));
        });
        return await EmpresaAsync(ct);
    }
}
