using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class PermisoService : IPermisoService
{
    private readonly IRolPermisoRepository _repository;
    private readonly IRolRepository _rolRepository;
    private readonly IPermisoRepository _permisoRepository;
    private readonly IAuditoriaService _auditoria;
    private readonly IUsuarioScopeService _usuarioScope;

    public PermisoService(
        IRolPermisoRepository repository,
        IRolRepository rolRepository,
        IPermisoRepository permisoRepository,
        IAuditoriaService auditoria,
        ICurrentUserService currentUser,
        IUsuarioScopeService usuarioScope)
    {
        _repository = repository;
        _rolRepository = rolRepository;
        _permisoRepository = permisoRepository;
        _auditoria = auditoria;
        _usuarioScope = usuarioScope;
        _ = currentUser;
    }

    private async Task<Rol> ExigirRolMatrizAsync(int rolId, int? empresaId, bool modificar)
    {
        if (empresaId.HasValue && empresaId.Value <= 0)
            throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        var rol = empresaId.HasValue
            ? await _rolRepository.GetByIdEmpresaAsync(rolId, empresaId.Value)
            : await _rolRepository.GetByIdAsync(rolId);
        if (rol is null) throw new BusinessRuleException("El rol seleccionado no existe.");
        if (empresaId.HasValue && (rol.Ambito != AmbitoAutorizacion.Empresa ||
            (rol.EmpresaId != empresaId && !(rol.EsSistema && rol.EmpresaId == null)) ||
            (modificar && (rol.EsSistema || rol.EmpresaId != empresaId))))
            throw new ForbiddenAccessException("El rol no pertenece a la administración de la empresa autorizada.");
        return rol;
    }

    public Task<List<PermisoMatrizItemDto>> GetMatrizAsync(int rolId) => GetMatrizCoreAsync(rolId, null);

    public Task<List<PermisoMatrizItemDto>> GetMatrizEmpresaAsync(int rolId, int empresaId) =>
        GetMatrizCoreAsync(rolId, empresaId);

    private async Task<List<PermisoMatrizItemDto>> GetMatrizCoreAsync(int rolId, int? empresaId)
    {
        var rol = await ExigirRolMatrizAsync(rolId, empresaId, modificar: false);

        var existentes = await _repository.GetByRolIdAsync(rolId);
        var habilitados = empresaId.HasValue
            ? (await _usuarioScope.ObtenerModulosHabilitadosEmpresaAsync(empresaId.Value) ?? Array.Empty<ModuloSistema>()).ToHashSet()
            : null;
        var autoridad = empresaId.HasValue
            ? (await GetMisPermisosAsync(empresaId.Value)).Permisos.ToHashSet(StringComparer.Ordinal)
            : null;
        var catalogo = (await _permisoRepository.GetAllAsync())
            .Where(p => p.Activo && !p.Eliminado && (!empresaId.HasValue || p.Ambito == AmbitoAutorizacion.Empresa && habilitados!.Contains(p.Modulo) && autoridad!.Contains($"{p.Modulo}:{p.Accion}")))
            .OrderBy(p => p.Modulo)
            .ThenBy(p => p.Accion)
            .ToList();

        return catalogo.Select(permiso => new PermisoMatrizItemDto
        {
            Rol = rol.Nombre,
            Modulo = permiso.Modulo.ToString(),
            Accion = permiso.Accion.ToString(),
            Permitido = existentes.Any(p => p.PermisoId == permiso.Id)
        }).ToList();
    }

    public Task<List<PermisoMatrizItemDto>> UpdateMatrizAsync(int rolId, UpdatePermisoMatrizDto dto) =>
        UpdateMatrizCoreAsync(rolId, dto, null);

    public Task<List<PermisoMatrizItemDto>> UpdateMatrizEmpresaAsync(int rolId, UpdatePermisoMatrizDto dto, int empresaId) =>
        UpdateMatrizCoreAsync(rolId, dto, empresaId);

    private async Task<List<PermisoMatrizItemDto>> UpdateMatrizCoreAsync(int rolId, UpdatePermisoMatrizDto dto, int? empresaId)
    {
        var rol = await ExigirRolMatrizAsync(rolId, empresaId, modificar: true);
        if (!rol.Activo)
            throw new BusinessRuleException("No se pueden asignar permisos a un rol inactivo.");

        var habilitados = empresaId.HasValue
            ? (await _usuarioScope.ObtenerModulosHabilitadosEmpresaAsync(empresaId.Value) ?? Array.Empty<ModuloSistema>()).ToHashSet()
            : null;
        var autoridad = empresaId.HasValue
            ? (await GetMisPermisosAsync(empresaId.Value)).Permisos.ToHashSet(StringComparer.Ordinal)
            : null;
        var catalogoActivo = (await _permisoRepository.GetAllAsync())
            .Where(p => p.Activo && !p.Eliminado && (!empresaId.HasValue || p.Ambito == AmbitoAutorizacion.Empresa && habilitados!.Contains(p.Modulo)))
            .ToList();
        var nuevaMatriz = new List<RolPermiso>();
        var permisoIds = new HashSet<int>();

        foreach (var item in dto.Permisos.Where(p => p.Permitido))
        {
            if (!Enum.TryParse<ModuloSistema>(item.Modulo, true, out var modulo) ||
                !Enum.TryParse<AccionPermiso>(item.Accion, true, out var accion))
                throw new BusinessRuleException($"Combinación inválida '{item.Modulo}.{item.Accion}'.");

            var permiso = await _permisoRepository.GetByModuloAccionAsync(modulo, accion)
                ?? throw new BusinessRuleException($"El permiso '{modulo}:{accion}' no existe, está inactivo o fue eliminado.");

            if (empresaId.HasValue && permiso.Ambito != AmbitoAutorizacion.Empresa)
                throw new ForbiddenAccessException("No se puede asignar un permiso de plataforma a un rol empresarial.");

            if (empresaId.HasValue &&
                (!habilitados!.Contains(permiso.Modulo) || !autoridad!.Contains($"{permiso.Modulo}:{permiso.Accion}")))
                throw new ForbiddenAccessException("No se puede delegar un permiso fuera del plan o de la autoridad efectiva del actor.");

            if (!permisoIds.Add(permiso.Id))
                throw new BusinessRuleException($"El permiso '{permiso.Codigo}' viene duplicado en la solicitud.");

            nuevaMatriz.Add(new RolPermiso
            {
                RolId = rolId,
                PermisoId = permiso.Id
            });
        }

        if (rol.EsAdministrador)
        {
            var permisosActivos = catalogoActivo.Select(p => p.Id).ToHashSet();
            if (!permisoIds.SetEquals(permisosActivos))
            {
                throw new BusinessRuleException(
                    "Los roles administradores deben conservar grants explícitos para todo el catálogo activo.");
            }
        }

        if (empresaId.HasValue)
        {
            // Un actor limitado tampoco puede modificar un rol más potente, ni
            // siquiera para quitarle grants visibles; los módulos suspendidos no confieren autoridad.
            var anteriores = await _repository.GetByRolIdAsync(rolId);
            foreach (var anterior in anteriores.Where(x=>x.Permiso is {Activo:true,Eliminado:false} && habilitados!.Contains(x.Permiso.Modulo)))
                if (!autoridad!.Contains($"{anterior.Permiso.Modulo}:{anterior.Permiso.Accion}"))
                    throw new ForbiddenAccessException("No se puede modificar un rol con autoridad superior a la propia.");
        }
        var matrizAnterior = await GetMatrizCoreAsync(rolId, empresaId);
        await _repository.ReemplazarMatrizPorRolIdAsync(rolId, nuevaMatriz);
        var matrizNueva = await GetMatrizCoreAsync(rolId, empresaId);

        await _auditoria.RegistrarAsync(
            ModuloSistema.Permisos,
            AccionPermiso.Administrar,
            $"Matriz relacional de permisos actualizada para el rol '{rol.Nombre}'.",
            rolId,
            entidad: "RolPermiso",
            valoresAnteriores: matrizAnterior.Where(x => x.Permitido).ToList(),
            valoresNuevos: matrizNueva.Where(x => x.Permitido).ToList());

        return matrizNueva;
    }

    public async Task PrecargarMatrizPorDefectoAsync(int rolId, bool esAdministrador)
    {
        if (await _repository.TieneMatrizDefinidaAsync(rolId)) return;

        var filas = new List<RolPermiso>();
        if (esAdministrador)
        {
            foreach (var permiso in (await _permisoRepository.GetAllAsync()).Where(p => p.Activo && !p.Eliminado))
            {
                filas.Add(new RolPermiso { RolId = rolId, PermisoId = permiso.Id });
            }
        }
        else
        {
            foreach (var d in CatalogoPermisosBase.DefaultVendedor)
            {
                var permiso = await _permisoRepository.GetByModuloAccionAsync(d.Modulo, d.Accion);
                if (permiso is not null)
                    filas.Add(new RolPermiso { RolId = rolId, PermisoId = permiso.Id });
            }
        }

        await _repository.AgregarSiFaltaAsync(filas);
    }

    public async Task<MisPermisosDto> GetMisPermisosAsync()
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        var empresaId = alcance?.EmpresaId ?? (await _usuarioScope.ObtenerUnicoActualAsync())?.EmpresaId;
        return empresaId.HasValue ? await GetMisPermisosAsync(empresaId.Value) : PermisosVacios();
    }

    public async Task<MisPermisosDto> GetMisPermisosAsync(int empresaId)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync(empresaId);
        if(alcance is null)return PermisosVacios();
        if(alcance.EsRevisionPlataforma)
            return new MisPermisosDto{Rol=alcance.RolNombre,EsAdministrador=false,Permisos=(await _usuarioScope.ObtenerPermisosRevisionAsync(empresaId)).ToList()};
        return await ConstruirMisPermisosAsync(alcance.RolId, alcance.RolNombre, alcance.EsAdministrador, empresaId);
    }

    public async Task<bool> TienePermisoAsync(ModuloSistema modulo, AccionPermiso accion)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        var empresaId = alcance?.EmpresaId ?? (await _usuarioScope.ObtenerUnicoActualAsync())?.EmpresaId;
        return empresaId.HasValue && await TienePermisoAsync(empresaId.Value,modulo,accion);
    }

    public async Task<bool> TienePermisoAsync(int empresaId, ModuloSistema modulo, AccionPermiso accion)
    {
        if (empresaId <= 0) return false;

        var alcance = await _usuarioScope.ObtenerActualAsync(empresaId);
        if (alcance is null || !(await _usuarioScope.ObtenerModulosHabilitadosEmpresaAsync(empresaId) ?? Array.Empty<ModuloSistema>()).Contains(modulo)) return false;
        if(alcance.EsRevisionPlataforma)
            return (await _usuarioScope.ObtenerPermisosRevisionAsync(empresaId)).Contains($"{modulo}:{accion}");
        return await _repository.TienePermisoPorRolIdAsync(alcance.RolId, modulo, accion);
    }

    public async Task VerificarPermisoAsync(ModuloSistema modulo, AccionPermiso accion)
    {
        if (!await TienePermisoAsync(modulo, accion))
            throw new ForbiddenAccessException($"No tienes permiso para '{accion}' en el módulo '{modulo}'.");
    }

    public async Task VerificarPermisoAsync(int empresaId, ModuloSistema modulo, AccionPermiso accion)
    {
        if (!await TienePermisoAsync(empresaId, modulo, accion))
            throw new ForbiddenAccessException(
                $"No tienes permiso para '{accion}' en el módulo '{modulo}' dentro de la empresa solicitada.");
    }

    private async Task<MisPermisosDto> ConstruirMisPermisosAsync(
        int rolId,
        string rolNombre,
        bool esAdministrador,
        int empresaId)
    {
        var habilitados=(await _usuarioScope.ObtenerModulosHabilitadosEmpresaAsync(empresaId) ?? Array.Empty<ModuloSistema>()).ToHashSet();
        var filas = await _repository.GetByRolIdAsync(rolId);
        var permisos = filas
            .Where(p => p.Permiso is { Activo: true, Eliminado: false } &&
                p.Permiso.Ambito == AmbitoAutorizacion.Empresa && habilitados.Contains(p.Permiso.Modulo))
            .Select(p => $"{p.Permiso.Modulo}:{p.Permiso.Accion}")
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return new MisPermisosDto
        {
            Rol = rolNombre,
            EsAdministrador = esAdministrador,
            Permisos = permisos
        };
    }

    private static MisPermisosDto PermisosVacios() => new()
    {
        Rol = string.Empty,
        EsAdministrador = false,
        Permisos = new List<string>()
    };
}
