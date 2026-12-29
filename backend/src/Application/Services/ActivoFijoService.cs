using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class ActivoFijoService(IActivoFijoRepository repo,IUsuarioScopeService scope,IPermisoService permisos,IAuditoriaService auditoria)
{
    private async Task Autorizar(int empresa,AccionPermiso accion,CancellationToken ct)
    {
        if(empresa<=0||(await scope.ObtenerActualAsync(empresa,ct))?.EmpresaId!=empresa)
            throw new ForbiddenAccessException("No hay contexto empresarial autorizado.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.ActivosFijos,accion);
    }
    private static string Busqueda(int pagina,int tamano,string? termino)
    {
        if(pagina<1||pagina>10000||tamano<1||tamano>50||(termino?.Length??0)>80)
            throw new BusinessRuleException("Consulta paginada inválida.");
        return termino?.Trim()??"";
    }
    private static T Normalizar<T>(Func<T> f)
    {
        try{return f();}catch(ArgumentException e){throw new BusinessRuleException(e.Message);}
    }
    private static long Version(long? value,int? id)
    {
        if((id.HasValue&&(id.Value<=0||value is null or <=0))||(!id.HasValue&&value is not (null or 0)))
            throw new ConflictException("Recarga antes de guardar el registro.");
        return value??0;
    }
    public async Task<PagedResult<TipoActivoFijoDto>> TiposAsync(int empresa,int pagina,int tamano,string? termino,CancellationToken ct)
    {await Autorizar(empresa,AccionPermiso.Ver,ct);return await repo.TiposAsync(empresa,pagina,tamano,Busqueda(pagina,tamano,termino),ct);}
    public async Task<PagedResult<ActivoFijoDto>> PaginaAsync(int empresa,int pagina,int tamano,string? termino,CancellationToken ct)
    {await Autorizar(empresa,AccionPermiso.Ver,ct);return await repo.PaginaAsync(empresa,pagina,tamano,Busqueda(pagina,tamano,termino),ct);}
    public async Task<TipoActivoFijoDto?> ObtenerTipoAsync(int empresa,int id,CancellationToken ct){await Autorizar(empresa,AccionPermiso.Ver,ct);return id<=0?null:await repo.ObtenerTipoAsync(empresa,id,ct);}
    public async Task<ActivoFijoDto?> ObtenerAsync(int empresa,int id,CancellationToken ct)
    {await Autorizar(empresa,AccionPermiso.Ver,ct);return id<=0?null:await repo.ObtenerAsync(empresa,id,ct);}
    public async Task<ReferenciasActivoFijoDto> ReferenciasAsync(int empresa,string clase,int? padre,int? seleccionado,int pagina,int tamano,string? termino,CancellationToken ct)
    {await Autorizar(empresa,AccionPermiso.Ver,ct);if(padre is <=0||seleccionado is <=0||clase is not ("sucursales" or "almacenes" or "ubicaciones" or "custodios" or "compras"))throw new BusinessRuleException("Referencia inválida.");return await repo.ReferenciasAsync(empresa,clase,padre,seleccionado,pagina,tamano,Busqueda(pagina,tamano,termino),ct);}
    public async Task<OpcionesActivoFijoDto> OpcionesAsync(int empresa,CancellationToken ct)
    {await Autorizar(empresa,AccionPermiso.Ver,ct);return await repo.OpcionesAsync(empresa,ct);}
    public async Task<TipoActivoFijoDto> GuardarTipoAsync(int empresa,int? id,GuardarTipoActivoFijoDto dto,CancellationToken ct)
    {
        var accion=id.HasValue?AccionPermiso.Editar:AccionPermiso.Crear;
        await Autorizar(empresa,accion,ct);
        var normal=Normalizar(()=>{ActivoFijoPolicy.ValidarCategoria(dto.Clase,dto.ExigeSerie,dto.ExigePlaca);
            return dto with {Codigo=ActivoFijoPolicy.Codigo(dto.Codigo),Nombre=ActivoFijoPolicy.Nombre(dto.Nombre),Version=Version(dto.Version,id)};});
        return await repo.GuardarTipoAsync(empresa,id,normal,c=>Autorizar(empresa,accion,c),(a,b)=>auditoria.RegistrarEstrictoAsync(
            ModuloSistema.ActivosFijos,accion,"Guardar categoría patrimonial",b.Id,"TipoActivoFijo",a,b),ct);
    }
    public async Task<ActivoFijoDto> GuardarAsync(int empresa,int? id,GuardarActivoFijoDto dto,CancellationToken ct)
    {
        var accion=id.HasValue?AccionPermiso.Editar:AccionPermiso.Crear;
        await Autorizar(empresa,accion,ct);
        var normal=Normalizar(()=>dto with {Codigo=ActivoFijoPolicy.Codigo(dto.Codigo),Nombre=ActivoFijoPolicy.Nombre(dto.Nombre),
            Serie=ActivoFijoPolicy.Serie(dto.Serie),Placa=ActivoFijoPolicy.Placa(dto.Placa),Descripcion=ActivoFijoPolicy.Descripcion(dto.Descripcion),
            ReferenciaOrigen=ActivoFijoPolicy.Referencia(dto.ReferenciaOrigen),Version=Version(dto.Version,id)});
        return await repo.GuardarAsync(empresa,id,normal,c=>Autorizar(empresa,accion,c),(a,b)=>auditoria.RegistrarEstrictoAsync(
            ModuloSistema.ActivosFijos,accion,"Guardar ficha patrimonial",b.Id,"ActivoFijo",a,b),ct);
    }
    public async Task<TipoActivoFijoDto> EstadoTipoAsync(int empresa,int id,bool activo,long version,CancellationToken ct)
    {
        var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;
        await Autorizar(empresa,accion,ct);Version(version,id);
        return await repo.EstadoTipoAsync(empresa,id,activo,version,c=>Autorizar(empresa,accion,c),(a,b)=>auditoria.RegistrarEstrictoAsync(
            ModuloSistema.ActivosFijos,accion,"Cambiar estado de categoría patrimonial",b.Id,"TipoActivoFijo",a,b),ct);
    }
    public async Task<ActivoFijoDto> EstadoAsync(int empresa,int id,bool activo,long version,CancellationToken ct)
    {
        var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;
        await Autorizar(empresa,accion,ct);Version(version,id);
        return await repo.EstadoAsync(empresa,id,activo,version,c=>Autorizar(empresa,accion,c),(a,b)=>auditoria.RegistrarEstrictoAsync(
            ModuloSistema.ActivosFijos,accion,"Cambiar disponibilidad administrativa de activo (no baja física)",b.Id,"ActivoFijo",a,b),ct);
    }
}
