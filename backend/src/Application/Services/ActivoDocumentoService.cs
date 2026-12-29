using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class ActivoDocumentoService(IActivoDocumentoRepository repo,IActivoDocumentoStorage storage,IPermisoService permisos)
{
    private Task Autorizar(StorageTenantContext t,AccionPermiso a)=>permisos.VerificarPermisoAsync(t.EmpresaId,ModuloSistema.ActivosFijos,a);
    public async Task<IReadOnlyList<ActivoDocumentoDto>?> ListarAsync(StorageTenantContext t,int activo,CancellationToken ct)
    {
        await Autorizar(t,AccionPermiso.Ver);
        if(!await repo.ExisteActivoAsync(t,activo,false,ct))return null;
        return (await repo.ListarAsync(t,activo,ct)).Where(x=>x.Estado!=0||x.CreadoPorUsuarioId==t.UsuarioId)
            .Select(ActivoDocumentoDto.Desde).ToArray();
    }
    public async Task<ActivoDocumentoDto?> AnexarAsync(StorageTenantContext t,int activo,ActivoDocumentoUpload u,CancellationToken ct)
    {
        await Autorizar(t,AccionPermiso.Ver);await Autorizar(t,AccionPermiso.Editar);
        if(!await repo.ExisteActivoAsync(t,activo,true,ct))return null;
        if(!LoteExpedienteService.EsId(u.Id)||u.Tipo is <1 or >5||u.RetencionDias is <0 or >3650||
            u.Archivo is null||u.Archivo.Length is <=0 or >ActivoDocumentoUpload.MaxBytes)
            throw new BusinessRuleException("Indica un archivo y tipo documental válidos.");
        try{u.Nombre=ActivoFijoPolicy.Nombre(u.Nombre);}catch(ArgumentException e){throw new BusinessRuleException(e.Message);}
        using var preparada=await storage.PrepararAsync(u.Archivo,ct);
        var reservado=await repo.ReservarAsync(t,activo,u,preparada,_=>Autorizar(t,AccionPermiso.Editar),ct);
        return ActivoDocumentoDto.Desde(await repo.ConfirmarAsync(t,reservado,(row,c)=>storage.SubirAsync(t,row,preparada,c),_=>Autorizar(t,AccionPermiso.Editar),ct));
    }
    public async Task<(Stream Contenido,string Mime,string Id)?> DescargarAsync(StorageTenantContext t,int activo,string id,CancellationToken ct)
    {
        await Autorizar(t,AccionPermiso.Ver);
        if(!LoteExpedienteService.EsId(id)||!await repo.ExisteActivoAsync(t,activo,false,ct))return null;
        var row=await repo.ObtenerAsync(t,activo,id,ct);
        if(row is null||row.Estado!=1)return null;
        var stream=await storage.DescargarAsync(t,row,ct);
        if(stream is null)throw new BusinessRuleException("El documento privado no está disponible; requiere revisión de integridad.");
        return(stream,row.Mime,row.Id);
    }
    public async Task<ActivoDocumentoDto?> RetirarAsync(StorageTenantContext t,int activo,string id,CancellationToken ct)
    {
        await Autorizar(t,AccionPermiso.Ver);await Autorizar(t,AccionPermiso.Editar);
        if(!LoteExpedienteService.EsId(id)||!await repo.ExisteActivoAsync(t,activo,false,ct))return null;
        var row=await repo.ObtenerAsync(t,activo,id,ct);
        if(row is null)return null;if(row.Estado==3)return ActivoDocumentoDto.Desde(row);
        var pendiente=await repo.IniciarRetiroAsync(t,row,_=>Autorizar(t,AccionPermiso.Editar),ct);
        if(pendiente.Estado==3)return ActivoDocumentoDto.Desde(pendiente);
        await storage.RetirarAsync(t,pendiente,ct);
        return ActivoDocumentoDto.Desde(await repo.TerminarRetiroAsync(t,pendiente,_=>Autorizar(t,AccionPermiso.Editar),ct));
    }
}
