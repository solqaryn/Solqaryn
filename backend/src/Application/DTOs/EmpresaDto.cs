using Solqaryn.Domain.ValueObjects;
using System.Text.Json.Serialization;
namespace Solqaryn.Application.DTOs;

public sealed class EmpresaDto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string? CorreoContacto { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? Rtn { get; set; }
    public bool DocumentoRegistrado { get; set; }
    public DocumentoIdentidadResumenDto? DocumentoResumen { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionGeografica { get; set; }
    public bool Activa { get; set; }
    public DateTime FechaCreacion { get; set; }
    public DateTime FechaActualizacion { get; set; }
}

public sealed class CreateEmpresaDto
{
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string? CorreoContacto { get; set; }
    public string? Rtn { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionEntrada { get; set; }
}

public sealed class UpdateEmpresaDto
{
    public string Nombre { get; set; } = string.Empty;
}
