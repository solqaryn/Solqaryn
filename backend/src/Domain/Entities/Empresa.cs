using Solqaryn.Domain.Common;

namespace Solqaryn.Domain.Entities;

/// <summary>
/// Raiz de dominio canónica para una empresa/tenant.
///
/// N6.1 introduce solamente la identidad empresarial y sus invariantes mínimas.
/// El aislamiento tenant-aware, la relación física con sucursales, membresías,
/// configuración independiente y storage aislado pertenecen a parents posteriores.
/// </summary>
public sealed class Empresa : AuditableEntity, IDireccionGeograficaPropietario
{
    public int? PaisDireccionId {get;set;}
    public int? DivisionDireccionId {get;set;}
    public int? LocalidadDireccionId {get;set;}
    public string? ZonaDireccion {get;set;}
    public string? CodigoPostalDireccion {get;set;}

    // Metadatos de documento protegido; no serializar la entidad como contrato de documento.
    public int? DocumentoTipoId { get; private set; }
    public int? DocumentoReglaId { get; private set; }

    private Empresa()
    {
    }

    public Empresa(string nombre)
    {
        CambiarNombre(nombre);
    }

    /// <summary>
    /// Nombre identificable de la empresa y fuente autoritativa de identidad comercial.
    /// </summary>
    public string Nombre { get; private set; } = string.Empty;

    /// <summary>
    /// Identidad legal/comercial persistida en la raíz tenant. N6.7 evita duplicar
    /// estos datos en ConfigEmpresa.
    /// </summary>
    public string? Rtn { get; private set; }
    public string? RazonSocial { get; private set; }
    public string? CorreoContacto { get; private set; }
    public string? TelefonoE164 { get; private set; }
    public int? TelefonoReglaId { get; private set; }
    public bool TelefonoPublico { get; private set; }
    public string? Direccion { get; private set; }
    public string? LogoUrl { get; private set; }
    public string? LogoPublicId { get; private set; }

    public bool Activa { get; private set; } = true;

    /// <summary>Archivado lógico irreversible desde la interfaz. Conserva relaciones e historial.</summary>
    public bool Eliminado { get; private set; }

    public void CambiarNombre(string nombre)
    {
        if (string.IsNullOrWhiteSpace(nombre))
        {
            throw new ArgumentException("El nombre de la empresa es obligatorio.", nameof(nombre));
        }

        Nombre = nombre.Trim();
    }

    public void ActualizarIdentidadLegal(string? rtn, string? direccion, string? logoUrl, string? logoPublicId)
    {
        Rtn = NormalizarRtn(rtn);
        Direccion = NormalizarOpcional(direccion);
        LogoUrl = NormalizarOpcional(logoUrl);
        LogoPublicId = NormalizarOpcional(logoPublicId);
    }

    public void ActualizarDatosAlta(string? razonSocial, string? correoContacto)
    {
        if(razonSocial is not null) RazonSocial=NormalizarOpcional(razonSocial);
        if(correoContacto is not null) CorreoContacto=NormalizarOpcional(correoContacto);
    }

    public void ActualizarTelefono(string? e164,int? reglaId,bool publico)
    {
        if ((e164 is null)!=(reglaId is null))throw new ArgumentException("Teléfono y regla deben corresponder.");
        TelefonoE164=e164;TelefonoReglaId=reglaId;TelefonoPublico=publico&&e164 is not null;
    }

    public void Activar()
    {
        if (Eliminado) throw new InvalidOperationException("Una empresa eliminada no puede reactivarse.");
        Activa = true;
    }

    public void Desactivar() => Activa = false;

    public void EliminarLogicamente()
    {
        if (Activa) throw new InvalidOperationException("Desactive la empresa antes de archivarla.");
        Eliminado = true;
    }

    private static string? NormalizarRtn(string? rtn)
    {
        if (string.IsNullOrWhiteSpace(rtn))
        {
            return null;
        }

        return new string(rtn.Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
    }

    private static string? NormalizarOpcional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
