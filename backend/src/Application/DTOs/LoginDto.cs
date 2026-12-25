namespace Solqaryn.Application.DTOs;

public class LoginRequestDto
{
    public string NombreUsuario { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public bool AccesoDirecto { get; set; }
}

public class LoginResponseDto
{
    public string Token { get; set; } = string.Empty;
    public string NombreUsuario { get; set; } = string.Empty;
    public string NombreCompleto { get; set; } = string.Empty;
    public string Rol { get; set; } = string.Empty;
    public string? FotoPerfilUrl { get; set; }
    public DateTime ExpiraEn { get; set; }
    public int? EmpresaEntradaId { get; set; }
    public bool SesionPlataforma { get; set; }
    public string? RevisionPlataformaId { get; set; }
}

public sealed record EmpresaRevisionResumenDto(int Id,string Nombre);
public sealed record CatalogoRevisionPlataformaDto(IReadOnlyList<EmpresaRevisionResumenDto> Empresas,IReadOnlyList<string> Permisos);
