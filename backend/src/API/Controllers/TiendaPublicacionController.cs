using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("empresa-configuracion/tenant/{empresaId:int}/tienda-publicada")]
public sealed class TiendaPublicacionController(TiendaPublicacionService service) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Leer(int empresaId, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.LeerAsync(empresaId, ct)));

    [HttpPut]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Guardar(int empresaId, [FromBody] EditarPublicacionTienda edit, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.GuardarAsync(empresaId, edit, ct)));

    public sealed record SolicitudVerificacion(string? Version);

    [HttpPost("verificar")]
    [EnableRateLimiting("AuthLogin")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Verificar(int empresaId, [FromBody] SolicitudVerificacion edit, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.VerificarDominioAsync(empresaId, edit.Version, ct)));
}
