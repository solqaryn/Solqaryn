using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace Solqaryn.Infrastructure.Services;

public class JwtService : IJwtService
{
    private readonly IConfiguration _configuration;

    public JwtService(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public (string Token, DateTime ExpiraEn) GenerarToken(Usuario usuario)
    {
        if (usuario.RolId <= 0 || usuario.RolEntidad is null || usuario.RolEntidad.Eliminado || !usuario.RolEntidad.Activo)
            throw new InvalidOperationException("El usuario no tiene un rol relacional activo válido.");
        return Generar(usuario, usuario.RolId, usuario.RolEntidad.Nombre, usuario.RolEntidad.EsAdministrador, null);
    }

    public (string Token, DateTime ExpiraEn) GenerarTokenEmpresa(Usuario usuario, UsuarioTenantScopeActual contexto)
    {
        if (contexto.EsRevisionPlataforma || contexto.UsuarioId != usuario.Id || contexto.EmpresaId <= 0 || contexto.RolId <= 0 || string.IsNullOrWhiteSpace(contexto.RolNombre))
            throw new InvalidOperationException("Contexto de empresa inválido.");
        return Generar(usuario, contexto.RolId, contexto.RolNombre, contexto.EsAdministrador, contexto.EmpresaId);
    }

    public (string Token, DateTime ExpiraEn) GenerarTokenPlataforma(Usuario usuario, UsuarioScopeActual contexto)
    {
        if (contexto.UsuarioId != usuario.Id || contexto.RolId <= 0 || string.IsNullOrWhiteSpace(contexto.RolNombre))
            throw new InvalidOperationException("Contexto de plataforma inválido.");
        // El administrador de plataforma no se convierte en administrador empresarial.
        return Generar(usuario, contexto.RolId, contexto.RolNombre, false, null, true);
    }

    public (string Token, DateTime ExpiraEn) GenerarTokenRevision(Usuario usuario, UsuarioTenantScopeActual contexto, SesionRevisionPlataforma sesion)
    {
        if(!contexto.EsRevisionPlataforma || contexto.UsuarioId!=usuario.Id || sesion.UsuarioId!=usuario.Id ||
            sesion.EmpresaObjetivoId!=contexto.EmpresaId || !sesion.Vigente(DateTime.UtcNow))
            throw new InvalidOperationException("Sesión de revisión inválida.");
        return Generar(usuario,contexto.RolId,contexto.RolNombre,false,contexto.EmpresaId,false,sesion.Id,sesion.ExpiraUtc);
    }

    private (string Token, DateTime ExpiraEn) Generar(Usuario usuario, int rolId, string nombreRol, bool esAdministrador, int? empresaEntradaId, bool sesionPlataforma = false, string? revisionPlataformaId=null, DateTime? limiteExpiracion=null)
    {
        var jwtSettings = _configuration.GetSection("Jwt");
        var secret = jwtSettings["Secret"]
            ?? throw new InvalidOperationException("Jwt:Secret no está configurado.");
        var issuer = jwtSettings["Issuer"];
        var audience = jwtSettings["Audience"];

        var expiraMinutos = int.TryParse(jwtSettings["ExpiraMinutos"], out var m) ? m : 35;
        expiraMinutos = Math.Clamp(expiraMinutos, 35, 720);
        var expiraEn = DateTime.UtcNow.AddMinutes(expiraMinutos);
        if(limiteExpiracion is DateTime limite && limite<expiraEn) expiraEn=limite;

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, usuario.NombreUsuario),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new("id", usuario.Id.ToString()),
            new("versionSesion", usuario.VersionSesion.ToString(System.Globalization.CultureInfo.InvariantCulture)),
            new("nombreUsuario", usuario.NombreUsuario),
            new("nombreCompleto", usuario.NombreCompleto),
            new("rolId", rolId.ToString()),
            new("rol", nombreRol),
            new("esAdministrador", esAdministrador.ToString()),
            new(ClaimTypes.Role, nombreRol)
        };

        if (empresaEntradaId.HasValue) claims.Add(new("empresaEntrada", empresaEntradaId.Value.ToString()));
        if (sesionPlataforma) claims.Add(new("sesionPlataforma", "true"));
        if(revisionPlataformaId is not null)claims.Add(new("revisionPlataforma",revisionPlataformaId));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: expiraEn,
            signingCredentials: creds);

        return (new JwtSecurityTokenHandler().WriteToken(token), expiraEn);
    }
}
