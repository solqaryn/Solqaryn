using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class CampanaVitrinaService(ICampanaVitrinaRepository repo, IUsuarioScopeService scope,
    IPermisoService permisos, IAuditoriaService auditoria, TimeProvider hora)
{
    private async Task Autorizar(int empresa, AccionPermiso accion, CancellationToken ct)
    {
        if (empresa<=0 || (await scope.ObtenerActualAsync(empresa,ct))?.EmpresaId!=empresa)
            throw new ForbiddenAccessException("No hay contexto empresarial autorizado.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.VitrinaComercial,accion);
    }

    private CampanaVitrinaDto Proyectar(CampanaVitrina c) => new(c.Id,c.Version,c.Tipo,c.Estado,c.Modo,c.Titulo,
        c.Prioridad,c.Limite,Fecha(c.InicioUtc),Fecha(c.FinUtc),
        c.Productos.Select(x=>x.ProductoId).OrderBy(x=>x).ToArray(),
        c.Categorias.Select(x=>x.CategoriaId).OrderBy(x=>x).ToArray(),
        CampanaVitrinaPolicy.Vigente(c,hora.GetUtcNow().UtcDateTime));
    private static DateTimeOffset? Fecha(DateTime? d) => d.HasValue ?
        new DateTimeOffset(DateTime.SpecifyKind(d.Value,DateTimeKind.Utc)) : null;

    public async Task<IReadOnlyList<CampanaVitrinaDto>> ListarAsync(int empresa,CancellationToken ct=default)
    {
        await Autorizar(empresa,AccionPermiso.Ver,ct);
        return (await repo.ListarAsync(empresa,ct)).Select(Proyectar).ToArray();
    }

    public async Task<CampanaVitrinaDto> GuardarAsync(int empresa,int? id,GuardarCampanaVitrinaDto dto,CancellationToken ct=default)
    {
        var accion=id.HasValue?AccionPermiso.Editar:AccionPermiso.Crear;
        await Autorizar(empresa,accion,ct);
        var datos=CampanaVitrinaPolicy.Normalizar(dto);
        var anterior=id.HasValue ? await repo.ObtenerAsync(empresa,id.Value,ct) : null;
        if (id.HasValue && anterior is null)
            throw new BusinessRuleException("No existe una campaña disponible en esta empresa.");
        if ((anterior?.Version??0)!=datos.Version)
            throw new ConflictException("La campaña cambió; recarga antes de guardar.");
        if (datos.Estado==EstadoCampanaVitrina.Publicada)
            await Autorizar(empresa,AccionPermiso.Activar,ct);
        if (anterior?.Estado==EstadoCampanaVitrina.Publicada && datos.Estado!=EstadoCampanaVitrina.Publicada)
            await Autorizar(empresa,AccionPermiso.Desactivar,ct);
        var nueva=new CampanaVitrina {
            Id=id??0, EmpresaId=empresa, Version=datos.Version+1,
            Tipo=datos.Tipo, Estado=datos.Estado, Modo=datos.Modo, Titulo=datos.Titulo,
            Prioridad=datos.Prioridad, Limite=datos.Limite, InicioUtc=datos.Inicio?.UtcDateTime,
            FinUtc=datos.Fin?.UtcDateTime, ActualizadaUtc=hora.GetUtcNow().UtcDateTime,
            Productos=datos.Productos.Select(p=>new CampanaVitrinaProducto{EmpresaId=empresa,ProductoId=p}).ToArray(),
            Categorias=datos.Categorias.Select(c=>new CampanaVitrinaCategoria{EmpresaId=empresa,CategoriaId=c}).ToArray()
        };
        await repo.GuardarAsync(nueva,datos.Version,()=>auditoria.RegistrarEstrictoAsync(
            ModuloSistema.VitrinaComercial,accion,"Guardar campaña de vitrina",
            nueva.Id,"CampanaVitrina",
            anterior is null?null:Proyectar(anterior),Proyectar(nueva)),ct);
        return Proyectar(nueva);
    }
}
