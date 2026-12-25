using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

/// <summary>
/// Contexto de seguridad legacy del usuario autenticado. Se conserva únicamente
/// para consumidores todavía no migrados a un contexto tenant-aware.
/// </summary>
public sealed record UsuarioScopeActual(
    int UsuarioId,
    int RolId,
    string RolNombre,
    bool EsAdministrador)
{
    public int? EmpresaId { get; init; }
    public bool EsRevisionPlataforma { get; init; }
}

/// <summary>
/// Contexto tenant verificado server-side. EmpresaId y RolId proceden de una
/// membresía UsuarioEmpresa activa; nunca de un claim o rol global del usuario.
/// </summary>
public sealed record UsuarioTenantScopeActual(
    int UsuarioId,
    int EmpresaId,
    int RolId,
    string RolNombre,
    bool EsAdministrador)
{
    public bool EsRevisionPlataforma { get; init; }
}

public interface IUsuarioScopeService
{
    /// <summary>
    /// Proyección compatible: con contexto previamente autorizado por el servidor
    /// utiliza la membresía efectiva; sin él conserva la lectura legacy.
    /// No concede autoridad empresarial por sí misma.
    /// Los flujos tenant-owned deben usar la sobrecarga con EmpresaId.
    /// </summary>
    Task<UsuarioScopeActual?> ObtenerActualAsync();

    Task<bool> VersionSesionVigenteAsync(int version,CancellationToken cancellationToken=default)=>Task.FromResult(false);

    /// <summary>Autoridad global exclusivamente por asignación y grant vigentes; falla cerrado.</summary>
    Task<bool> TienePermisoPlataformaAsync(
        ModuloSistema modulo, AccionPermiso accion,
        CancellationToken cancellationToken = default) => Task.FromResult(false);

    /// <summary>Acceso neutral únicamente si existe un grant global activo, sin requerir configuración.</summary>
    Task<bool> TieneAccesoPlataformaAsync(CancellationToken cancellationToken = default) =>
        TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, cancellationToken);

    Task<IReadOnlyList<string>> ObtenerPermisosPlataformaAsync(CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());

    Task<IReadOnlyList<string>> ObtenerPermisosRevisionAsync(int empresaId, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());

    Task<bool> PuedeAdministrarRolMaestroEmpresaAsync(int empresaId,CancellationToken cancellationToken=default)=>Task.FromResult(false);
    Task<bool> PuedeDelegarRolEmpresaAsync(int empresaId,int rolId,CancellationToken cancellationToken=default)=>Task.FromResult(false);

    /// <summary>Únicamente módulos de un plan vigente con regla explícita y catálogo empresarial.</summary>
    Task<IReadOnlyList<ModuloSistema>> ObtenerModulosHabilitadosEmpresaAsync(int empresaId, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<ModuloSistema>>(Array.Empty<ModuloSistema>());

    /// <summary>
    /// Resuelve el contexto efectivo para la empresa solicitada a partir de
    /// UsuarioEmpresa y del estado vigente de Usuario, Empresa y Rol. Cualquier
    /// ausencia, inactividad o mismatch falla cerrado devolviendo null.
    /// Implementaciones legacy que aún no conocen EmpresaId conservan
    /// compatibilidad y fallan cerrado por defecto; los consumidores tenant-owned
    /// nunca obtienen autoridad si el servicio concreto no implementa este contrato.
    /// </summary>
    Task<UsuarioTenantScopeActual?> ObtenerActualAsync(
        int empresaId,
        CancellationToken cancellationToken = default) =>
        Task.FromResult<UsuarioTenantScopeActual?>(null);

    /// <summary>
    /// Resuelve automáticamente el único contexto tenant válido del usuario
    /// autenticado. Devuelve null cuando no existe exactamente una membresía
    /// activa verificable; por tanto 0 o múltiples empresas permanecen
    /// fail-closed y requieren selección explícita.
    /// </summary>
    Task<UsuarioTenantScopeActual?> ObtenerUnicoActualAsync(
        CancellationToken cancellationToken = default) =>
        Task.FromResult<UsuarioTenantScopeActual?>(null);
}
