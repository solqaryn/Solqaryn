using Solqaryn.Domain.Enums;

namespace Solqaryn.Domain.Entities;

/// Grant explícito del rol global para revisar una acción existente del ERP.
/// No concede un RolPermiso empresarial ni crea UsuarioEmpresa.
public sealed class RolPermisoRevisionPlataforma
{
    public int RolPlataformaId { get; init; }
    public AmbitoAutorizacion AmbitoRol { get; private set; } = AmbitoAutorizacion.Plataforma;
    public int PermisoEmpresaId { get; init; }
    public AmbitoAutorizacion AmbitoPermiso { get; private set; } = AmbitoAutorizacion.Empresa;
    public Rol RolPlataforma { get; private set; } = null!;
    public Permiso PermisoEmpresa { get; private set; } = null!;
}
