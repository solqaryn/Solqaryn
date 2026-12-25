using System.Security.Claims;
using Solqaryn.Application.Common;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Solqaryn.API.Controllers;

[ApiController]
[Route("auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly IAuditoriaService _auditoria;

    public AuthController(IAuthService authService, IAuditoriaService auditoria)
    {
        _authService = authService;
        _auditoria = auditoria;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("AuthLogin")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Login([FromBody] LoginRequestDto dto)
    {
        var directo = dto.AccesoDirecto
            ? await HttpContext.RequestServices.GetRequiredService<AccesoAdministrativoDirectoService>().LoginAsync(dto, HttpContext.RequestAborted)
            : (Sesion: await _authService.LoginAsync(dto), CredencialesValidas: false);
        var resultado = directo.Sesion;

        if (resultado is null)
        {
            await _auditoria.RegistrarAsync(
                ModuloSistema.Usuarios,
                AccionPermiso.ConsultarHistorial,
                $"Intento fallido de inicio de sesion para '{dto.NombreUsuario}'.",
                entidad: "Sesion",
                resultado: "Rechazado",
                error: dto.AccesoDirecto && directo.CredencialesValidas ? "Contexto administrativo no resoluble" : "Credenciales invalidas");

            if (dto.AccesoDirecto && directo.CredencialesValidas)
                return StatusCode(403, ApiResponse<object>.Fail("No fue posible resolver un acceso autorizado. Si trabajas en una empresa, ingresa desde su dirección verificada."));
            return Unauthorized(ApiResponse<object>.Fail("Usuario o contraseña incorrectos."));
        }

        await _auditoria.RegistrarAsync(
            ModuloSistema.Usuarios,
            AccionPermiso.ConsultarHistorial,
            $"Inicio de sesion exitoso para '{resultado.NombreUsuario}'.",
            entidad: "Sesion",
            resultado: "Exito");

        return Ok(ApiResponse<LoginResponseDto>.Ok(resultado, "Login exitoso."));
    }

    public sealed record EntradaPrivadaDto(string? Modalidad,string? Direccion,string? Usuario,string? Clave);

    [HttpPost("entrada-privada/iniciar")]
    [AllowAnonymous]
    [EnableRateLimiting("AuthLogin")]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> IniciarPrivada([FromBody] EntradaPrivadaDto dto,[FromServices] AccesoEmpresaPublicaService acceso,CancellationToken ct)
    {
        var modalidad=dto.Modalidad switch {"slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,"dominio"=>ModalidadDireccionTienda.Dominio,_=>(ModalidadDireccionTienda?)null};
        var usuario=dto.Usuario?.Trim().ToLowerInvariant();var clave=dto.Clave;var direccion=dto.Direccion;
        if(!modalidad.HasValue||string.IsNullOrEmpty(usuario)||usuario.Length>150||string.IsNullOrEmpty(clave)||clave.Length>128||string.IsNullOrEmpty(direccion)||direccion.Length>253||
            Request.Headers.ContainsKey("X-Empresa-Id")||Request.Headers.ContainsKey("Authorization"))
            return Unauthorized();
        var codigo=await acceso.IniciarPrivadaAsync(modalidad.Value,direccion,usuario,clave,ct);
        await _auditoria.RegistrarAsync(ModuloSistema.Usuarios,AccionPermiso.ConsultarHistorial,
            codigo is null?"Acceso empresarial privado rechazado.":"Acceso empresarial privado preparado.",
            entidad:"Sesion",resultado:codigo is null?"Rechazado":"Exito");
        return codigo is null?Unauthorized():Ok(ApiResponse<object>.Ok(new {codigo}));
    }

    public sealed record EntradaDto(string? Codigo, string? Origen);

    [AllowAnonymous]
    [HttpPost("entrada-publica/preparar")]
    [EnableRateLimiting("AuthLogin")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public IActionResult Preparar([FromBody] EntradaDto dto, [FromServices] AccesoEmpresaPublicaService acceso) =>
        acceso.Preparar(dto.Codigo, dto.Origen) ? NoContent() : Unauthorized();

    [AllowAnonymous]
    [HttpPost("entrada-publica/canjear")]
    [EnableRateLimiting("AuthLogin")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Canjear([FromBody] EntradaDto dto, [FromServices] AccesoEmpresaPublicaService acceso, CancellationToken ct)
    {
        var resultado = await acceso.CanjearAsync(dto.Codigo, dto.Origen, ct);
        await _auditoria.RegistrarAsync(ModuloSistema.Usuarios, AccionPermiso.ConsultarHistorial,
            resultado is null ? "Canje de entrada empresarial rechazado." : "Entrada empresarial verificada.",
            referenciaId: resultado?.EmpresaEntradaId, entidad: "Sesion",
            resultado: resultado is null ? "Rechazado" : "Exito");
        if (resultado is null) return Unauthorized(ApiResponse<object>.Fail("No fue posible verificar el acceso."));
        return Ok(ApiResponse<LoginResponseDto>.Ok(resultado));
    }

    [Authorize]
    [PermiteSesionPlataforma]
    [HttpGet("plataforma/capacidades")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> CapacidadesPlataforma([FromServices] IUsuarioScopeService scope, CancellationToken ct)
    {
        if (User.FindFirstValue("sesionPlataforma") != "true" || !await scope.TieneAccesoPlataformaAsync(ct))
            return StatusCode(403, ApiResponse<object>.Fail("Se requiere una sesión global vigente."));
        return Ok(ApiResponse<IReadOnlyList<string>>.Ok(await scope.ObtenerPermisosPlataformaAsync(ct)));
    }

    [Authorize]
    [HttpGet("plataforma/revision/catalogo")]
    [Solqaryn.API.Filters.RequierePermiso(ModuloSistema.RevisionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> CatalogoRevision([FromServices] AccesoRevisionPlataformaService revisiones,CancellationToken ct)
        => Ok(ApiResponse<CatalogoRevisionPlataformaDto>.Ok(await revisiones.CatalogoAsync(ct)));

    public sealed record AbrirRevisionDto(int EmpresaId,string Motivo);

    [Authorize]
    [HttpPost("plataforma/revision/abrir")]
    [Solqaryn.API.Filters.RequierePermiso(ModuloSistema.RevisionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> AbrirRevision([FromBody] AbrirRevisionDto dto,[FromServices] AccesoRevisionPlataformaService revisiones,CancellationToken ct)
        => Ok(ApiResponse<LoginResponseDto>.Ok(await revisiones.AbrirAsync(dto.EmpresaId,dto.Motivo,ct)));

    [Authorize]
    [HttpPost("plataforma/revision/cerrar")]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> CerrarRevision([FromServices] AccesoRevisionPlataformaService revisiones,CancellationToken ct)
    {
        var resultado=await revisiones.CerrarAsync(ct);
        return resultado is null?Unauthorized(ApiResponse<object>.Fail("La sesión ya no es válida.")):Ok(ApiResponse<LoginResponseDto>.Ok(resultado));
    }

    [Authorize]
    [HttpPost("renovar")]
    [PermiteSesionPlataforma]
    public async Task<IActionResult> Renovar()
    {
        var idClaim = User.FindFirstValue("id");
        if (!int.TryParse(idClaim, out var usuarioId))
            return Unauthorized(ApiResponse<object>.Fail("No fue posible identificar la sesión."));

        var resultado = User.HasClaim(c=>c.Type=="revisionPlataforma")
            ? await HttpContext.RequestServices.GetRequiredService<AccesoRevisionPlataformaService>().RenovarAsync(HttpContext.RequestAborted)
            : User.FindFirstValue("sesionPlataforma") == "true"
            ? await HttpContext.RequestServices.GetRequiredService<AccesoAdministrativoDirectoService>().RenovarPlataformaAsync(usuarioId, HttpContext.RequestAborted)
            : int.TryParse(User.FindFirstValue("empresaEntrada"), out var empresa) && empresa > 0
            ? await HttpContext.RequestServices.GetRequiredService<AccesoEmpresaPublicaService>().RenovarAsync(usuarioId, empresa, HttpContext.RequestAborted)
            : await _authService.RenovarAsync(usuarioId);
        if (resultado is null)
            return Unauthorized(ApiResponse<object>.Fail("La sesión ya no es válida."));

        return Ok(ApiResponse<LoginResponseDto>.Ok(resultado, "Sesión renovada correctamente."));
    }
}
