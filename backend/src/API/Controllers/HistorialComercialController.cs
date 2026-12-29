using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("historial-comercial/{tipo}/{registroId:int}/empresas/{empresaId:int}")]
public sealed class HistorialComercialController(HistorialComercialService historial) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Catalogo(string tipo, int registroId, int empresaId, CancellationToken ct)
    {
        await AutorizarAsync(tipo, empresaId, ct);
        if (registroId <= 0) return BadRequest(ApiResponse<object>.Fail("Identificador de registro no válido."));
        var resultado = await historial.CatalogoAsync(empresaId, tipo, registroId, ct);
        return resultado is null ? NotFound(ApiResponse<object>.Fail("Registro no encontrado."))
            : Ok(ApiResponse<HistorialComercialCatalogoDto>.Ok(resultado));
    }

    [HttpGet("{fuente}")]
    public async Task<IActionResult> Consultar(string tipo, int registroId, int empresaId, string fuente,
        [FromQuery] int pagina = 1, [FromQuery] int tamanoPagina = 20,
        [FromQuery] DateOnly? desde = null, [FromQuery] DateOnly? hasta = null, CancellationToken ct = default, [FromQuery] string modoCategoria = "actual", [FromQuery] string alcanceUbicacion = "exacto")
    {
        await AutorizarAsync(tipo, empresaId, ct);
        if (registroId <= 0) return BadRequest(ApiResponse<object>.Fail("Identificador de registro no válido."));
        var resultado = await historial.ConsultarAsync(empresaId, tipo, registroId, fuente, pagina, tamanoPagina, desde, hasta, ct, modoCategoria, alcanceUbicacion);
        return resultado is null ? NotFound(ApiResponse<object>.Fail("Registro no encontrado."))
            : Ok(ApiResponse<HistorialComercialPagina>.Ok(resultado));
    }

    private async Task AutorizarAsync(string tipo, int empresaId, CancellationToken ct)
    {
        Response.Headers["Cache-Control"] = "no-store, no-cache, private";
        Response.Headers["Pragma"] = "no-cache";
        var solicitada = await TenantPermissionContext.RequireEmpresaIdAsync(HttpContext, ct);
        if (solicitada != empresaId || empresaId <= 0)
            throw new ForbiddenAccessException("La empresa de la ruta no coincide con el contexto de autorización.");
        await historial.AutorizarRegistroAsync(empresaId, tipo);
        TenantPermissionContext.MarkAuthorizedEmpresaId(HttpContext, empresaId);
    }
}
