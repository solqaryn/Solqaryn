using Solqaryn.Application.DTOs;
using Solqaryn.Application.Common;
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
        CampanaVitrinaPolicy.Vigente(c,hora.GetUtcNow().UtcDateTime),c.RankingDias,c.RankingCanal,c.RankingCriterio);
    private static DateTimeOffset? Fecha(DateTime? d) => d.HasValue ?
        new DateTimeOffset(DateTime.SpecifyKind(d.Value,DateTimeKind.Utc)) : null;

    public async Task<IReadOnlyList<CampanaVitrinaDto>> ListarAsync(int empresa,CancellationToken ct=default)
    {
        await Autorizar(empresa,AccionPermiso.Ver,ct);
        return (await repo.ListarAsync(empresa,ct)).Select(Proyectar).ToArray();
    }

    private static string ValidarConsulta(int pagina,int tamano,string? termino)
    {
        if(pagina<1 || pagina>10000 || tamano<1 || tamano>50 || (termino?.Length??0)>80)
            throw new BusinessRuleException("Consulta paginada inválida.");
        return termino?.Trim()??"";
    }

    public async Task<PagedResult<CampanaVitrinaDto>> PaginaAsync(int empresa,int pagina,int tamano,string? termino,CancellationToken ct=default)
    {
        await Autorizar(empresa,AccionPermiso.Ver,ct);
        var buscar=ValidarConsulta(pagina,tamano,termino);
        var filas=(await repo.ListarAsync(empresa,ct)).Where(x=>x.Titulo.Contains(buscar,StringComparison.OrdinalIgnoreCase)).ToArray();
        return new(){Items=filas.Skip((pagina-1)*tamano).Take(tamano).Select(Proyectar).ToList(),Page=pagina,PageSize=tamano,TotalCount=filas.Length};
    }

    public async Task<OpcionesCampanaVitrinaDto> OpcionesAsync(int empresa,string clase,int pagina,int tamano,string? termino,
        IReadOnlyList<int> seleccionados,IInventarioPublicoService inventario,CancellationToken ct=default)
    {
        await Autorizar(empresa,AccionPermiso.Ver,ct);
        var buscar=ValidarConsulta(pagina,tamano,termino);
        if(clase is not ("productos" or "categorias")||seleccionados.Count>CampanaVitrinaPolicy.MaxReferenciasPorClase||
           seleccionados.Any(x=>x<=0)||seleccionados.Distinct().Count()!=seleccionados.Count)
            throw new BusinessRuleException("Selección de catálogo inválida.");
        var productos=clase=="productos";
        var filas=await repo.BuscarReferenciasAsync(empresa,productos,buscar,pagina,tamano,ct);
        var seleccion=await repo.LeerReferenciasAsync(empresa,productos,seleccionados,ct);
        var variantes=filas.Items.Concat(seleccion).SelectMany(x=>x.Variantes).Distinct().ToArray();
        var stock=productos && variantes.Length>0
            ? await inventario.ObtenerPorVariantesAsync(variantes)
            : new Dictionary<int,InventarioPublicoVarianteDto>();
        OpcionCampanaVitrinaDto Proyeccion(ReferenciaCampanaVitrina f)
        {
            int? disponible=null;
            if(productos && f.Variantes.Count>0 && f.Variantes.All(v=>stock.TryGetValue(v,out var e)&&e.TieneFuenteAutoritativa))
                disponible=(int)Math.Min(int.MaxValue,f.Variantes.Sum(v=>(long)Math.Max(0,stock[v].CantidadDisponible)));
            return new(f.Id,f.Nombre,f.Activa,disponible);
        }
        return new(new(){Items=filas.Items.Select(Proyeccion).ToList(),Page=pagina,PageSize=tamano,TotalCount=filas.TotalCount},
            seleccion.Select(Proyeccion).ToArray());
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
            RankingDias=datos.RankingDias,RankingCanal=datos.RankingCanal,RankingCriterio=datos.RankingCriterio,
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
