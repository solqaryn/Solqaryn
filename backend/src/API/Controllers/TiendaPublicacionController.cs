using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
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
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.LeerTenantAsync(empresaId, ct)));

    // La empresa no puede autorizarse modalidades ni modificar el registro.
    [HttpPut]
    [HttpPost("verificar")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public IActionResult MutacionEmpresarialNoPermitida(int empresaId) =>
        Forbid();

    [HttpGet("~/saas/plataforma/empresas/{empresaId:int}/publicacion")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, Plataforma = true)]
    public async Task<IActionResult> LeerPlataforma(int empresaId, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.LeerAsync(empresaId, ct)));

    [HttpPut("~/saas/plataforma/empresas/{empresaId:int}/publicacion")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> GuardarPlataforma(int empresaId, [FromBody] EditarPublicacionTienda edit, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.GuardarAsync(empresaId, edit, ct)));

    public sealed record SolicitudVerificacion(string? Version);

    [HttpPost("~/saas/plataforma/empresas/{empresaId:int}/publicacion/vincular")]
    [EnableRateLimiting("AuthLogin")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> VincularPlataforma(int empresaId,[FromBody] SolicitudVerificacion edit,CancellationToken ct) =>
        Ok(ApiResponse<EstadoVinculacionDominio>.Ok(await service.VincularDominioAsync(empresaId,edit.Version,ct)));

    [HttpPost("~/saas/plataforma/empresas/{empresaId:int}/publicacion/verificar")]
    [EnableRateLimiting("AuthLogin")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> VerificarPlataforma(int empresaId, [FromBody] SolicitudVerificacion edit, CancellationToken ct) =>
        Ok(ApiResponse<TiendaPublicacionVista>.Ok(await service.VerificarDominioAsync(empresaId, edit.Version, ct)));
}
