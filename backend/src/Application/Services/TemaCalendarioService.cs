using System.Text.Json;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class TemaCalendarioService
{
    private readonly ITemaCalendarioRepository _repo;
    private readonly ITemaVisualService _base;
    private readonly IEmpresaConfiguracionRepository _config;
    private readonly IUsuarioScopeService _scope;
    private readonly IPermisoService _permisos;
    private readonly IAuditoriaService _auditoria;
    private readonly TimeProvider _hora;

    public TemaCalendarioService(ITemaCalendarioRepository repo, ITemaVisualService temaBase,
        IEmpresaConfiguracionRepository config, IUsuarioScopeService scope, IPermisoService permisos,
        IAuditoriaService auditoria, TimeProvider hora)
    { _repo=repo;_base=temaBase;_config=config;_scope=scope;_permisos=permisos;_auditoria=auditoria;_hora=hora; }

    private static List<T> Leer<T>(string? json) => json is null?[]:
        JsonSerializer.Deserialize<List<T>>(json)??throw new InvalidOperationException("Calendario de tema inválido.");
    private static string Escribir<T>(List<T> valor) => JsonSerializer.Serialize(valor);

    private async Task Autorizar(int? empresaId,AccionPermiso accion,CancellationToken ct)
    {
        if(empresaId is null)
        {
            if(!await _scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,accion,ct))
                throw new ForbiddenAccessException("No hay permiso de calendario de plataforma.");
            return;
        }
        if(empresaId<=0||(await _scope.ObtenerActualAsync(empresaId.Value,ct))?.EmpresaId!=empresaId)
            throw new ForbiddenAccessException("No hay contexto empresarial autorizado.");
        await _permisos.VerificarPermisoAsync(empresaId.Value,ModuloSistema.Configuracion,accion);
    }

    private async Task<string> ZonaAsync(int? empresaId,CancellationToken ct)
    {
        if(empresaId is null)return (await _config.GetActivaAsync())?.ZonaHoraria??"";
        var c=await _config.GetTenantAsync(empresaId.Value,ct);
        return c?.EmpresaId==empresaId?c.ZonaHoraria??"":"";
    }

    private TemaCalendarioDto Proyectar(TemaCalendario? fila,string zona)
    {
        var ahora=_hora.GetUtcNow();
        var actuales=Leer<TemaProgramacionDto>(fila?.ProgramacionesJson);
        return new(fila?.Version??0,zona,ahora,actuales,
            Leer<TemaCalendarioRevisionDto>(fila?.HistorialJson).Select(x=>x.Version).ToList(),
            TemaCalendarioPolicy.Vigente(actuales,ahora)?.Id);
    }

    public async Task<TemaCalendarioDto> ObtenerAsync(int? empresaId,CancellationToken ct=default)
    {
        await Autorizar(empresaId,AccionPermiso.Ver,ct);
        return Proyectar(await _repo.ObtenerAsync(empresaId,ct),await ZonaAsync(empresaId,ct));
    }

    public async Task<TemaCalendarioDto> GuardarAsync(int? empresaId,ActualizarTemaCalendarioDto dto,CancellationToken ct=default)
    {
        await Autorizar(empresaId,AccionPermiso.Editar,ct);
        var actual=await _repo.ObtenerAsync(empresaId,ct);
        ConfirmarVersion(actual,dto.Version);
        var zona=await ZonaAsync(empresaId,ct);
        var programaciones=TemaCalendarioPolicy.Normalizar(dto.Programaciones,zona,Leer<TemaProgramacionDto>(actual?.ProgramacionesJson));
        return await EscribirAsync(empresaId,actual,dto.Version,zona,programaciones,"Guardó el calendario visual.",ct);
    }

    public async Task<TemaCalendarioDto> RestaurarAsync(int? empresaId,RestaurarTemaCalendarioDto dto,CancellationToken ct=default)
    {
        await Autorizar(empresaId,AccionPermiso.Editar,ct);
        var actual=await _repo.ObtenerAsync(empresaId,ct);
        ConfirmarVersion(actual,dto.Version);
        var revision=Leer<TemaCalendarioRevisionDto>(actual?.HistorialJson).SingleOrDefault(x=>x.Version==dto.VersionAnterior)
            ??throw new BusinessRuleException("La versión solicitada no está disponible.");
        TemaCalendarioPolicy.ValidarSolapamientos(revision.Programaciones);
        // Restaurar conserva instantes UTC acreditados (no los reinterpreta por cambio de zona).
        return await EscribirAsync(empresaId,actual,dto.Version,await ZonaAsync(empresaId,ct),
            revision.Programaciones,"Restauró una revisión previa del calendario visual.",ct);
    }

    private static void ConfirmarVersion(TemaCalendario? actual,long version)
    {
        if(version<0||(actual?.Version??0)!=version||version==long.MaxValue)
            throw new ConflictException("El calendario cambió. Recarga la versión vigente antes de continuar.");
    }

    private async Task<TemaCalendarioDto> EscribirAsync(int? empresaId,TemaCalendario? actual,long version,string zona,
        List<TemaProgramacionDto> programaciones,string accion,CancellationToken ct)
    {
        var ahora=_hora.GetUtcNow().UtcDateTime;
        var historial=Leer<TemaCalendarioRevisionDto>(actual?.HistorialJson);
        historial.Insert(0,new(version,actual?.ActualizadaUtc??ahora,Leer<TemaProgramacionDto>(actual?.ProgramacionesJson)));
        if(historial.Count>TemaCalendarioPolicy.MaximoHistorial)historial.RemoveRange(TemaCalendarioPolicy.MaximoHistorial,historial.Count-TemaCalendarioPolicy.MaximoHistorial);
        var fila=new TemaCalendario{Id=empresaId??0,EmpresaId=empresaId,Version=version+1,
            ProgramacionesJson=Escribir(programaciones),HistorialJson=Escribir(historial),ActualizadaUtc=ahora};
        await _repo.GuardarAsync(fila,version,()=>_auditoria.RegistrarEstrictoAsync(
            empresaId is null?ModuloSistema.ConfiguracionPlataforma:ModuloSistema.Configuracion,AccionPermiso.Editar,
            accion,empresaId,entidad:"TemaCalendario",valoresAnteriores:new{version},
            valoresNuevos:new{fila.Version,Cantidad=programaciones.Count}),ct);
        return Proyectar(fila,zona);
    }

    /// <summary>Uso interno en rutas de tema público o contexto ya verificado. No proyecta temporadas futuras ni nombres.</summary>
    public async Task<TemaVisualDto> ResolverAsync(int? empresaId,TemaVisualDto? tenantBase,CancellationToken ct=default)
    {
        var basePlataforma=await _base.GetAsync();
        var globales=Leer<TemaProgramacionDto>((await _repo.ObtenerAsync(null,ct))?.ProgramacionesJson);
        var propias=empresaId is >0?Leer<TemaProgramacionDto>((await _repo.ObtenerAsync(empresaId,ct))?.ProgramacionesJson):[];
        var ahora=_hora.GetUtcNow();
        var resultado=TemaCalendarioPolicy.Combinar(tenantBase,basePlataforma,
            TemaCalendarioPolicy.Vigente(globales,ahora),TemaCalendarioPolicy.Vigente(propias,ahora));
        resultado.ProximoCambioUtc=TemaCalendarioPolicy.ProximoCambio(globales.Concat(propias),ahora);
        return resultado;
    }
}
