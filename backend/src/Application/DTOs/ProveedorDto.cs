using Solqaryn.Domain.ValueObjects;
using System.Text.Json.Serialization;
namespace Solqaryn.Application.DTOs;

public class ProveedorDto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? Telefono { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? Documento { get; set; }
    public bool DocumentoRegistrado { get; set; }
    public DocumentoIdentidadResumenDto? DocumentoResumen { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionGeografica { get; set; }
    public bool Activo { get; set; }
    public int TotalCompras { get; set; }
    public decimal TotalComprado { get; set; }
    public string? CreadoPorNombreUsuario { get; set; }
    public DateTime FechaCreacion { get; set; }
}

public class CreateProveedorDto
{
    public string Nombre { get; set; } = string.Empty;
    public string? Telefono { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string? Documento { get; set; }
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionEntrada { get; set; }
}

public class UpdateProveedorDto
{
    public string Nombre { get; set; } = string.Empty;
    public string? Telefono { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string? Documento { get; set; }
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionEntrada { get; set; }
    public bool Activo { get; set; } = true;
}
