using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Resuelve el contexto de seguridad vigente desde MySQL. El JWT identifica la
/// sesión, pero la autoridad tenant-aware se deriva siempre de UsuarioEmpresa.
/// </summary>
public sealed class UsuarioScopeService : IUsuarioScopeService
{
    private readonly AppDbContext _context;
    private readonly ICurrentUserService _currentUser;

    public UsuarioScopeService(AppDbContext context, ICurrentUserService currentUser)
    {
        _context = context;
        _currentUser = currentUser;
    }

    /// <summary>
    /// Proyección compatible para consumidores históricos. Si el gate ya autorizó
    /// una empresa, utiliza la membresía vigente y nunca el rol base. Sin ese
    /// contexto conserva la lectura legacy, que no concede autoridad empresarial.
    /// </summary>
    public async Task<UsuarioScopeActual?> ObtenerActualAsync()
    {
        if (!_currentUser.EstaAutenticado || !_currentUser.UsuarioId.HasValue || _currentUser.EsSesionPlataforma)
            return null;

        if ((_currentUser.EmpresaEntradaId ?? _context.AuthorizedEmpresaId) is int empresaAutorizada)
        {
            var efectivo = await ObtenerActualAsync(empresaAutorizada);
            return efectivo is not null && efectivo.EmpresaId == empresaAutorizada
                ? new UsuarioScopeActual(efectivo.UsuarioId, efectivo.RolId,
                    efectivo.RolNombre, efectivo.EsAdministrador) { EmpresaId=efectivo.EmpresaId, EsRevisionPlataforma=efectivo.EsRevisionPlataforma }
                : null;
        }

        var usuarioId = _currentUser.UsuarioId.Value;
        return await _context.Usuarios
            .AsNoTracking()
            .Where(u =>
                u.Id == usuarioId &&
                !u.Eliminado &&
                u.Activo &&
                !u.Bloqueado &&
                u.RolId > 0 &&
                u.RolEntidad.Activo &&
                !u.RolEntidad.Eliminado)
            .Select(u => new UsuarioScopeActual(
                u.Id,
                u.RolId,
                u.RolEntidad.Nombre,
                u.RolEntidad.EsAdministrador))
            .SingleOrDefaultAsync();
    }

    public async Task<UsuarioTenantScopeActual?> ObtenerActualAsync(
        int empresaId,
        CancellationToken cancellationToken = default)
    {
        if (_currentUser.EsSesionPlataforma || empresaId <= 0 || (_currentUser.EmpresaEntradaId is int entrada && entrada != empresaId) ||
            !_currentUser.EstaAutenticado ||
            !_currentUser.UsuarioId.HasValue)
        {
            return null;
        }

        if (_currentUser.RevisionPlataformaId is string revision)
            return await ResolverRevisionAsync(empresaId,revision,cancellationToken);

        var usuarioId = _currentUser.UsuarioId.Value;
        return await ContextosTenantValidos(_context, usuarioId, empresaId)
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<UsuarioTenantScopeActual?> ObtenerUnicoActualAsync(
        CancellationToken cancellationToken = default)
    {
        if (!_currentUser.EstaAutenticado || !_currentUser.UsuarioId.HasValue || _currentUser.EsSesionPlataforma)
            return null;

        if (_currentUser.RevisionPlataformaId is not null)
            return _currentUser.EmpresaEntradaId is int empresa ? await ObtenerActualAsync(empresa,cancellationToken) : null;
        var candidatos = await ContextosTenantValidos(_context, _currentUser.UsuarioId.Value, _currentUser.EmpresaEntradaId)
            .Take(2)
            .ToListAsync(cancellationToken);

        return candidatos.Count == 1 ? candidatos[0] : null;
    }

    public async Task<IReadOnlyList<ModuloSistema>> ObtenerModulosHabilitadosEmpresaAsync(int empresaId,
        CancellationToken cancellationToken = default)
    {
        if (await ObtenerActualAsync(empresaId,cancellationToken) is null) return Array.Empty<ModuloSistema>();
        var ahora=DateTime.UtcNow;
        // Dos suscripciones simultáneas son ambiguas: no escoger el plan más permisivo.
        var suscripciones=await _context.Set<Suscripcion>().AsNoTracking()
            .Where(s=>s.EmpresaId==empresaId && s.Estado==EstadoSuscripcion.Activa && s.InicioUtc<=ahora &&
                (!s.FinUtc.HasValue || s.FinUtc.Value>ahora)).Select(s=>s.PlanId).Take(2).ToListAsync(cancellationToken);
        if(suscripciones.Count!=1)return Array.Empty<ModuloSistema>();
        var plan=await _context.Set<Plan>().AsNoTracking()
            .SingleOrDefaultAsync(p=>p.Id==suscripciones[0] && p.Activo,cancellationToken);
        if(plan is null)return Array.Empty<ModuloSistema>();
        var reglas = await _context.Set<PlanModulo>().AsNoTracking()
            .Where(r=>r.PlanId==plan.Id && r.PlanCodigo==plan.Codigo && r.Activo)
            .Select(r=>r.ModuloClave).Distinct().ToListAsync(cancellationToken);
        var claves = reglas.ToHashSet(StringComparer.Ordinal);
        var definiciones=await _context.Permisos.AsNoTracking().Where(p=>p.Ambito==AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado)
            .Select(p=>new{p.Modulo,p.Codigo}).ToListAsync(cancellationToken);
        // La clave canónica proviene del catálogo persistido; una regla desconocida no habilita nada.
        return definiciones.Where(p=>p.Codigo.IndexOf('.')>0 && claves.Contains(p.Codigo.Split('.')[0]))
            .Select(p=>p.Modulo).Distinct().ToArray();
    }

    private async Task<(HashSet<ModuloSistema> modulos,HashSet<string> grants)?> AutoridadEmpresaAsync(int empresaId,CancellationToken ct)
    {
        var actor=await ObtenerActualAsync(empresaId,ct);
        if(actor is null)return null;
        var modulos=(await ObtenerModulosHabilitadosEmpresaAsync(empresaId,ct)).ToHashSet();
        if(modulos.Count==0)return null;
        if(actor.EsRevisionPlataforma)
            return (modulos,(await ObtenerPermisosRevisionAsync(empresaId,ct)).ToHashSet(StringComparer.Ordinal));
        var permisos=await _context.RolPermisos.AsNoTracking().Where(g=>g.RolId==actor.RolId &&
            g.Permiso.Ambito==AmbitoAutorizacion.Empresa && g.Permiso.Activo && !g.Permiso.Eliminado)
            .Select(g=>new{g.Permiso.Modulo,g.Permiso.Accion}).Distinct().ToListAsync(ct);
        return(modulos,permisos.Where(p=>modulos.Contains(p.Modulo)).Select(p=>$"{p.Modulo}:{p.Accion}").ToHashSet(StringComparer.Ordinal));
    }

    public async Task<bool> PuedeAdministrarRolMaestroEmpresaAsync(int empresaId,CancellationToken cancellationToken=default)
    {
        var autoridad=await AutoridadEmpresaAsync(empresaId,cancellationToken);
        if(autoridad is null)return false;
        var catalogo=await _context.Permisos.AsNoTracking().Where(p=>p.Ambito==AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado)
            .Select(p=>new{p.Modulo,p.Accion}).ToListAsync(cancellationToken);
        var exactos=catalogo.Where(p=>autoridad.Value.modulos.Contains(p.Modulo)).Select(p=>$"{p.Modulo}:{p.Accion}").ToList();
        return exactos.Count>0 && exactos.All(autoridad.Value.grants.Contains);
    }

    public async Task<bool> PuedeDelegarRolEmpresaAsync(int empresaId,int rolId,CancellationToken cancellationToken=default)
    {
        var autoridad=await AutoridadEmpresaAsync(empresaId,cancellationToken);
        if(autoridad is null || rolId<=0)return false;
        var rol=await _context.Roles.AsNoTracking().SingleOrDefaultAsync(r=>r.Id==rolId && !r.Eliminado &&
            r.Ambito==AmbitoAutorizacion.Empresa && (r.EmpresaId==empresaId || (r.EmpresaId==null && r.EsSistema)),cancellationToken);
        if(rol is null)return false;
        if(rol.EsAdministrador && !await PuedeAdministrarRolMaestroEmpresaAsync(empresaId,cancellationToken))return false;
        var grants=await _context.RolPermisos.AsNoTracking().Where(g=>g.RolId==rolId && g.Permiso.Activo && !g.Permiso.Eliminado)
            .Select(g=>new{g.Permiso.Ambito,g.Permiso.Modulo,g.Permiso.Accion}).ToListAsync(cancellationToken);
        return !grants.Any(g=>g.Ambito!=AmbitoAutorizacion.Empresa ||
            autoridad.Value.modulos.Contains(g.Modulo) && !autoridad.Value.grants.Contains($"{g.Modulo}:{g.Accion}"));
    }

    public Task<bool> VersionSesionVigenteAsync(int version,CancellationToken cancellationToken=default) =>
        !_currentUser.EstaAutenticado || !_currentUser.UsuarioId.HasValue || version<1 ? Task.FromResult(false) :
            _context.Usuarios.AsNoTracking().AnyAsync(u=>u.Id==_currentUser.UsuarioId!.Value && u.Activo && !u.Bloqueado && !u.Eliminado && u.VersionSesion==version,cancellationToken);

    private bool IdentidadGlobalValida =>
        _currentUser.EstaAutenticado && _currentUser.UsuarioId.HasValue && !_currentUser.EmpresaEntradaId.HasValue && _currentUser.RevisionPlataformaId is null;

    public Task<bool> TieneAccesoPlataformaAsync(CancellationToken cancellationToken = default) =>
        IdentidadGlobalValida
            ? GrantsPlataformaVigentes(_context, _currentUser.UsuarioId!.Value).AnyAsync(cancellationToken)
            : Task.FromResult(false);

    public Task<bool> TienePermisoPlataformaAsync(ModuloSistema modulo, AccionPermiso accion,
        CancellationToken cancellationToken = default) =>
        IdentidadGlobalValida
            ? GrantsPlataformaVigentes(_context, _currentUser.UsuarioId!.Value)
                .AnyAsync(p => p.Modulo == modulo && p.Accion == accion, cancellationToken)
            : Task.FromResult(false);

    public async Task<IReadOnlyList<string>> ObtenerPermisosPlataformaAsync(CancellationToken cancellationToken = default)
    {
        if (!IdentidadGlobalValida || !_currentUser.EsSesionPlataforma) return Array.Empty<string>();
        var permisos = await GrantsPlataformaVigentes(_context, _currentUser.UsuarioId!.Value)
            .Select(p => new {p.Modulo,p.Accion}).Distinct().ToListAsync(cancellationToken);
        return permisos.OrderBy(p=>p.Modulo).ThenBy(p=>p.Accion).Select(p=>$"{p.Modulo}:{p.Accion}").ToArray();
    }

    internal sealed class GrantPlataformaVigente
    {
        public int RolId { get; init; }
        public string RolNombre { get; init; } = string.Empty;
        public ModuloSistema Modulo { get; init; }
        public AccionPermiso Accion { get; init; }
    }

    // Fuente única compartida entre login neutral, revalidación de sesión y gates.
    internal static IQueryable<GrantPlataformaVigente> GrantsPlataformaVigentes(AppDbContext db, int usuarioId) =>
        from asignacion in db.UsuarioRolesPlataforma.AsNoTracking()
        join usuario in db.Usuarios.AsNoTracking() on asignacion.UsuarioId equals usuario.Id
        join rol in db.Roles.AsNoTracking() on asignacion.RolId equals rol.Id
        join grant in db.RolPermisos.AsNoTracking() on rol.Id equals grant.RolId
        join permiso in db.Permisos.AsNoTracking() on grant.PermisoId equals permiso.Id
        where asignacion.UsuarioId == usuarioId && asignacion.Activa
            && usuario.Activo && !usuario.Bloqueado && !usuario.Eliminado
            && rol.Activo && !rol.Eliminado && rol.Ambito == AmbitoAutorizacion.Plataforma && rol.EmpresaId == null
            && permiso.Activo && !permiso.Eliminado && permiso.Ambito == AmbitoAutorizacion.Plataforma
        select new GrantPlataformaVigente { RolId=rol.Id, RolNombre=rol.Nombre, Modulo=permiso.Modulo, Accion=permiso.Accion };

    internal static IQueryable<GrantPlataformaVigente> GrantsRevisionVigentes(AppDbContext db,int usuarioId) =>
        from acceso in GrantsPlataformaVigentes(db,usuarioId)
        join mapping in db.RolPermisosRevisionPlataforma.AsNoTracking() on acceso.RolId equals mapping.RolPlataformaId
        join permiso in db.Permisos.AsNoTracking() on mapping.PermisoEmpresaId equals permiso.Id
        where acceso.Modulo==ModuloSistema.RevisionPlataforma && acceso.Accion==AccionPermiso.Crear &&
            mapping.AmbitoRol==AmbitoAutorizacion.Plataforma && mapping.AmbitoPermiso==AmbitoAutorizacion.Empresa &&
            permiso.Ambito==AmbitoAutorizacion.Empresa && permiso.Activo && !permiso.Eliminado
        select new GrantPlataformaVigente{RolId=acceso.RolId,RolNombre=acceso.RolNombre,Modulo=permiso.Modulo,Accion=permiso.Accion};

    private async Task<UsuarioTenantScopeActual?> ResolverRevisionAsync(int empresaId,string id,CancellationToken ct)
    {
        if (!Guid.TryParseExact(id,"N",out _) || _currentUser.EmpresaEntradaId != empresaId || !_currentUser.UsuarioId.HasValue)
            return null;
        var usuarioId=_currentUser.UsuarioId.Value;
        var ahora=DateTime.UtcNow;
        var vigente=await _context.SesionesRevisionPlataforma.AsNoTracking().AnyAsync(s=>
            s.Id==id && s.UsuarioId==usuarioId && s.EmpresaObjetivoId==empresaId &&
            s.RevocadaUtc==null && s.CreadaUtc<=ahora && s.ExpiraUtc>ahora,ct);
        if (!vigente || !await _context.Set<Empresa>().AsNoTracking().AnyAsync(e=>e.Id==empresaId && e.Activa,ct))
            return null;
        var grant=await GrantsRevisionVigentes(_context,usuarioId).OrderBy(g=>g.RolId).FirstOrDefaultAsync(ct);
        return grant is null ? null : new UsuarioTenantScopeActual(usuarioId,empresaId,grant.RolId,grant.RolNombre,false){EsRevisionPlataforma=true};
    }

    public async Task<IReadOnlyList<string>> ObtenerPermisosRevisionAsync(int empresaId,CancellationToken cancellationToken=default)
    {
        var contexto=await ObtenerActualAsync(empresaId,cancellationToken);
        if(contexto is null || !contexto.EsRevisionPlataforma)return Array.Empty<string>();
        var modulos=(await ObtenerModulosHabilitadosEmpresaAsync(empresaId,cancellationToken)).ToHashSet();
        var grants=await GrantsRevisionVigentes(_context,contexto.UsuarioId)
            .Select(g=>new{g.Modulo,g.Accion}).Distinct().ToListAsync(cancellationToken);
        return grants.Where(g=>modulos.Contains(g.Modulo)).Select(g=>$"{g.Modulo}:{g.Accion}").ToArray();
    }

    internal static IQueryable<UsuarioTenantScopeActual> ContextosTenantValidos(AppDbContext db,
        int usuarioId,
        int? empresaId = null)
    {
        var empresas = db.Set<Empresa>().AsNoTracking();

        return
            from membresia in db.UsuarioEmpresas.AsNoTracking()
            join usuario in db.Usuarios.AsNoTracking()
                on membresia.UsuarioId equals usuario.Id
            join empresa in empresas
                on membresia.EmpresaId equals empresa.Id
            join rol in db.Roles.AsNoTracking()
                on membresia.RolId equals rol.Id
            where membresia.UsuarioId == usuarioId &&
                  membresia.Activa &&
                  usuario.Activo &&
                  !usuario.Bloqueado &&
                  !usuario.Eliminado &&
                  empresa.Activa &&
                  rol.Activo &&
                  !rol.Eliminado &&
                  rol.Ambito == AmbitoAutorizacion.Empresa &&
                  (!rol.EmpresaId.HasValue || rol.EmpresaId.Value == membresia.EmpresaId) &&
                  (!empresaId.HasValue || membresia.EmpresaId == empresaId.Value)
            select new UsuarioTenantScopeActual(
                usuario.Id,
                empresa.Id,
                rol.Id,
                rol.Nombre,
                rol.EsAdministrador);
    }
}
