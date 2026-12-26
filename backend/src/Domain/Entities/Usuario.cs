using System.ComponentModel.DataAnnotations.Schema;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Domain.Entities;

public class Usuario : ILocalizacionRegionalPropietario
{
    public int? PaisLocalizacionId {get;set;}
    public int? IdiomaLocalizacionId {get;set;}
    public int? ZonaHorariaLocalizacionId {get;set;}
    // Metadatos de documento protegido; no serializar la entidad como contrato de documento.
    public int? DocumentoTipoId { get; private set; }
    public int? DocumentoReglaId { get; private set; }

    public int Id { get; set; }
    public string NombreUsuario { get; set; } = string.Empty;
    public string NombreCompleto { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    // Versiona la identidad autenticada para revocar tokens emitidos antes de un cambio sensible.
    public int VersionSesion { get; private set; } = 1;
    public void RevocarSesiones() => VersionSesion=checked(VersionSesion+1);

    /// <summary>Fuente de verdad del rol del usuario desde ERP-N0.4.</summary>
    public int RolId { get; set; }
    public Rol RolEntidad { get; set; } = null!;

    /// <summary>
    /// Compatibilidad exclusiva de contratos/fixtures antiguos. No se persiste y
    /// ningún componente de autorización de ERP-N0.4 consulta este valor.
    /// </summary>
    [NotMapped]
    public RolUsuario Rol { get; set; } = RolUsuario.Vendedor;

    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? FotoPerfilUrl { get; set; }
    public string? FotoPerfilPublicId { get; set; }
    public bool Activo { get; set; } = true;
    public bool Bloqueado { get; set; }
    public string? MotivoBloqueo { get; set; }
    public DateTime? FechaBloqueo { get; set; }
    public int? BloqueadoPorUsuarioId { get; set; }
    public bool Eliminado { get; set; }
    public DateTime? FechaEliminacion { get; set; }
    public int? EliminadoPorUsuarioId { get; set; }
    public int? CreadoPorUsuarioId { get; set; }
    public int? ActualizadoPorUsuarioId { get; set; }
    public DateTime? FechaActualizacion { get; set; }
    public DateTime FechaCreacion { get; set; } = DateTime.UtcNow;
}
