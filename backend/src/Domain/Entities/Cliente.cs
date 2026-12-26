using Solqaryn.Domain.Common;

namespace Solqaryn.Domain.Entities;

public class Cliente : AuditableEntity, IDireccionGeograficaPropietario
{
    public int? PaisDireccionId {get;set;}
    public int? DivisionDireccionId {get;set;}
    public int? LocalidadDireccionId {get;set;}
    public string? ZonaDireccion {get;set;}
    public string? CodigoPostalDireccion {get;set;}

    // Metadatos de documento protegido; no serializar la entidad como contrato de documento.
    public int? DocumentoTipoId { get; private set; }
    public int? DocumentoReglaId { get; private set; }

    public string Nombre { get; set; } = string.Empty;
    public string? Telefono { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? IdentidadORTN { get; set; }
    public string? IdentidadORTNNormalizada { get; private set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    public bool Activo { get; set; } = true;
    public int TipoClienteId { get; set; }
    public TipoCliente TipoCliente { get; set; } = null!;
    public ICollection<Venta> Ventas { get; set; } = new List<Venta>();
}
