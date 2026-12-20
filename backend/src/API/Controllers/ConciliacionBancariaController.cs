using System.Security.Claims;
using Solqaryn.API.Filters;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("conciliaciones-bancarias")]
public class ConciliacionBancariaController : ControllerBase
{
    private readonly IConciliacionBancariaService _service;

    public ConciliacionBancariaController(IConciliacionBancariaService service)
    {
        _service = service;
    }

    private bool TryGetUsuarioId(out int usuarioId) =>
        int.TryParse(User.FindFirstValue("id"), out usuarioId) &&
        usuarioId > 0 && User.Identity?.IsAuthenticated == true;

    [HttpGet]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Ver)]
    public async Task<IActionResult> Listar([FromQuery] ConciliacionBancariaFilterDto filtro,CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out _)) return Unauthorized();
        if (filtro.PageNumber<1 || filtro.PageSize is <1 or >50 || filtro.PageNumber>10000)
            return BadRequest();
        return Ok(await _service.GetConciliacionesAsync(filtro,cancellationToken));
    }

    [HttpPost("apertura-periodo")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Crear)]
    public async Task<IActionResult> AbrirPeriodo([FromBody] AbrirPeriodoConciliacionRequestDto dto,CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        return Ok(await _service.AbrirPeriodoAsync(dto,usuarioId,cancellationToken));
    }

    [HttpPost("importaciones-estado-cuenta")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Importar)]
    public async Task<IActionResult> ImportarEstadoCuenta([FromBody] ImportarEstadoCuentaRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        var result = await _service.ImportarEstadoCuentaAsync(dto, usuarioId, cancellationToken);
        return Ok(result);
    }

    [HttpPost("matches")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Crear)]
    public async Task<IActionResult> ConciliarMovimientos([FromBody] ConciliarMovimientosRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        var result = await _service.ConciliarMovimientosAsync(dto, usuarioId, cancellationToken);
        return Ok(result);
    }

    [HttpPost("ajustes")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Crear)]
    public async Task<IActionResult> SolicitarAjuste([FromBody] SolicitarAjusteRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        var result = await _service.SolicitarAjusteAsync(dto, usuarioId, cancellationToken);
        return Ok(result);
    }

    [HttpPost("cierre-periodo")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Cerrar)]
    public async Task<IActionResult> CerrarPeriodo([FromBody] CerrarPeriodoConciliacionRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        var result = await _service.CerrarPeriodoAsync(dto, usuarioId, cancellationToken);
        return Ok(result);
    }

    [HttpPost("reapertura-periodo")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Reabrir)]
    public async Task<IActionResult> ReabrirPeriodo([FromBody] ReabrirPeriodoConciliacionRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        var result = await _service.ReabrirPeriodoAsync(dto, usuarioId, cancellationToken);
        return Ok(result);
    }
}
