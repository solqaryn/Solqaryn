using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;
namespace Solqaryn.Application.Services;

public sealed class ActivoCicloService(IActivoCicloRepository repo,IUsuarioScopeService scope,IPermisoService permisos,IAuditoriaService auditoria)
{
    private async Task<int> Autorizar(int empresa,AccionPermiso accion,bool mutacion,CancellationToken ct)
    {
        var actual=empresa>0?await scope.ObtenerActualAsync(empresa,ct):null;
        if(actual is null||actual.EmpresaId!=empresa||actual.UsuarioId<=0||mutacion&&actual.EsRevisionPlataforma)
            throw new ForbiddenAccessException("No hay contexto patrimonial autorizado.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.ActivosFijos,AccionPermiso.Ver);
        if(mutacion)await permisos.VerificarPermisoAsync(empresa,ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial);
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.ActivosFijos,accion);
        return actual.UsuarioId;
    }
    public async Task<ActivoCicloDto?> EstadoAsync(int empresa,int activo,CancellationToken ct)
    {
        await Autorizar(empresa,AccionPermiso.ConsultarHistorial,false,ct);
        return activo<=0?null:await repo.EstadoCicloAsync(empresa,activo,ct);
    }
    public async Task<PagedResult<ActivoEventoDto>> HistorialAsync(int empresa,int activo,int pagina,int tamano,CancellationToken ct)
    {
        await Autorizar(empresa,AccionPermiso.ConsultarHistorial,false,ct);
        if(activo<=0||pagina<1||pagina>10000||tamano<1||tamano>50)throw new BusinessRuleException("Consulta patrimonial inválida.");
        return await repo.HistorialAsync(empresa,activo,pagina,tamano,ct);
    }
    public async Task<ActivoEventoDto> RegistrarAsync(int empresa,int activo,RegistrarActivoEventoDto dto,bool disposicion,CancellationToken ct)
    {
        var accion=disposicion?AccionPermiso.Confirmar:AccionPermiso.CambiarEstado;
        var actor=await Autorizar(empresa,accion,true,ct);
        if(activo<=0||dto.Version<=0||disposicion!=(dto.Tipo==ActivoCicloPolicy.Disponer)||!LoteExpedienteService.EsId(dto.OperacionId)||
            dto.DocumentoId is not null&&!LoteExpedienteService.EsId(dto.DocumentoId))
            throw new BusinessRuleException("Evento patrimonial inválido.");
        string motivo;
        try{motivo=ActivoFijoPolicy.Descripcion(dto.Motivo)??throw new ArgumentException("Motivo obligatorio.");}
        catch(ArgumentException ex){throw new BusinessRuleException(ex.Message);}
        var normal=dto with{Motivo=motivo,OperacionId=dto.OperacionId.ToLowerInvariant(),DocumentoId=dto.DocumentoId?.ToLowerInvariant()};
        return await repo.RegistrarEventoAsync(empresa,activo,actor,normal,async c=>{
            if(await Autorizar(empresa,accion,true,c)!=actor)throw new ForbiddenAccessException("La autoridad patrimonial cambió.");
        },evento=>auditoria.RegistrarEstrictoAsync(ModuloSistema.ActivosFijos,accion,
            "Registrar evento patrimonial",activo,"ActivoFijo",new{evento.VersionOrigen,Estado=evento.ProyeccionAnterior.Estado},new{evento.Id,evento.Tipo,evento.VersionResultado,Estado=evento.ProyeccionNueva.Estado,evento.Costo,evento.Moneda}),ct);
    }
}
