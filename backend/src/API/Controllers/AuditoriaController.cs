using Solqaryn.Infrastructure.Services;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("auditoria")]
public class AuditoriaController : ControllerBase
{
    private readonly IAuditoriaService _service;
    private readonly IUsuarioScopeService _scopeService;

    public AuditoriaController(IAuditoriaService service, IUsuarioScopeService scopeService)
    {
        _service = service;
        _scopeService = scopeService;
    }

    [HttpGet]
    [RequierePermiso(ModuloSistema.Auditoria,AccionPermiso.Ver)]
    public async Task<IActionResult> GetFiltered([FromQuery] AuditoriaFiltroDto filtro)
    {
        // La auditoría contiene información transversal y sensible de toda la empresa.
        // Aun cuando una matriz de permisos se configure incorrectamente, nunca se
        // entrega a un rol no administrativo.
        var empresaId = TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext);
        var scope = await _scopeService.ObtenerActualAsync(empresaId, HttpContext.RequestAborted);
        if (scope is null || scope.EmpresaId != empresaId || (!scope.EsAdministrador && !scope.EsRevisionPlataforma))
            return Forbid();

        var resultado = await _service.GetFilteredAsync(filtro);
        return Ok(ApiResponse<PagedResult<RegistroAuditoriaDto>>.Ok(resultado));
    }

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.AuditoriaPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> ListarPlataforma([FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<List<AuditoriaPlataformaResumenDto>>.Ok(await servicio.AuditoriaPlataformaAsync(ct)));

    [HttpGet("plataforma/exportar")]
    [RequierePermiso(ModuloSistema.AuditoriaPlataforma,AccionPermiso.Exportar,Plataforma=true)]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> ExportarPlataforma([FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
    {
        var csv=await servicio.ExportarAuditoriaPlataformaAsync(ct);
        return File(System.Text.Encoding.UTF8.GetBytes(csv),"text/csv; charset=utf-8","auditoria-plataforma-resumen.csv");
    }
}
