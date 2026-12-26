using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.DTOs;

public class PerfilDto
{
    public bool DocumentoRegistrado { get; set; }
    public DocumentoIdentidadResumenDto? DocumentoResumen { get; set; }
    public int Id { get; set; }
    public string NombreUsuario { get; set; } = string.Empty;
    public string NombreCompleto { get; set; } = string.Empty;
    public string Rol { get; set; } = string.Empty;
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? FotoPerfilUrl { get; set; }
    public DateTime FechaCreacion { get; set; }
}

public class ActualizarPerfilDto
{
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string NombreUsuario { get; set; } = string.Empty;
    public string NombreCompleto { get; set; } = string.Empty;
}

public class ActualizarFotoPerfilDto
{
    public const int MaxBytes = 5 * 1024 * 1024;
    public IFormFile Foto { get; set; } = default!;
}

public class CambiarPasswordPropiaDto
{
    public string PasswordActual { get; set; } = string.Empty;
    public string PasswordNueva { get; set; } = string.Empty;
}
