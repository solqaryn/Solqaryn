using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Controllers;

[ApiController, Authorize, PermiteSesionPlataforma]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
[Route("perfil/contactos-recuperacion")]
public sealed class PerfilContactosRecuperacionController(IContactoRecuperacionPersonalService contactos):ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Listar(CancellationToken ct)
        =>Ok(ApiResponse<IReadOnlyList<ContactoRecuperacionDto>>.Ok(await contactos.ListarPropiosAsync(ct)));

    [HttpPost("solicitar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(8192)]
    public async Task<IActionResult> Solicitar([FromBody] SolicitarVerificacionContactoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<DesafioContactoDto>.Ok(await contactos.SolicitarVerificacionPropiaAsync(dto,ct)));

    [HttpPost("confirmar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(4096)]
    public async Task<IActionResult> Confirmar([FromBody] ConfirmarContactoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<ContactoRecuperacionDto>.Ok(await contactos.ConfirmarPropioAsync(dto,ct)));

    [HttpPost("revocar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(4096)]
    public async Task<IActionResult> Revocar([FromBody] RevocarContactoDto dto,CancellationToken ct)
    {
        await contactos.RevocarPropioAsync(dto,ct);
        return Ok(ApiResponse<object>.Ok(new{}, "Contacto revocado."));
    }
}
