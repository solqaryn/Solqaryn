using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Services;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Solqaryn.API.Controllers;

/// <summary>
/// Superficie API mínima N6.9.D. empresaId expresa selección de tenant, no
/// autoridad; ISuscripcionesSaaSService verifica membresía server-side antes de
/// consultar o mutar persistencia.
/// </summary>
[ApiController]
[Authorize]
[Route("saas/tenants/{empresaId:int}")]
public sealed class SuscripcionesSaaSController : ControllerBase
{
    private readonly ISuscripcionesSaaSService _service;

    /// <summary>
    /// Composition root explícito N6.9.D usando dependencias ya registradas en el
    /// host. Se marca para que ActivatorUtilities no elija el constructor de tests.
    /// </summary>
    [ActivatorUtilitiesConstructor]
    public SuscripcionesSaaSController(
        AppDbContext db,
        IUsuarioScopeService usuarioScopeService,
        IAuditoriaService auditoriaService)
        : this(new SuscripcionesSaaSService(
            new SuscripcionesSaaSRepository(db),
            usuarioScopeService,
            auditoriaService))
    {
    }

    /// <summary>
    /// Constructor inyectable para pruebas dirigidas del contrato HTTP.
    /// </summary>
    public SuscripcionesSaaSController(ISuscripcionesSaaSService service)
    {
        _service = service;
    }

    [HttpPost("onboarding")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> Onboarding(
        int empresaId,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        [FromBody] OnboardingSuscripcionSaaSRequest request,
        CancellationToken cancellationToken)
    {
        // La empresa no contrata ni cambia sus propios módulos. La asignación
        // autorizada usa una sola operación de plataforma y conserva historial.
        return await Task.FromResult<IActionResult>(StatusCode(StatusCodes.Status410Gone,
            ApiResponse<object>.Fail("La suscripción se asigna desde la administración de plataforma.")));
    }

    [HttpGet("suscripcion")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> ObtenerActual(
        int empresaId,
        [FromQuery] DateTime? instanteUtc,
        CancellationToken cancellationToken)
    {
        var suscripcion = await _service.ObtenerActualAsync(
            empresaId,
            instanteUtc,
            cancellationToken);

        return Ok(ApiResponse<SuscripcionSaaSDto>.Ok(suscripcion));
    }

    [HttpGet("limites")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> ObtenerLimites(
        int empresaId,
        [FromQuery] int pagina = 1,
        [FromQuery] int tamanoPagina = 50,
        [FromQuery] string? clave = null,
        CancellationToken cancellationToken = default)
    {
        var query = new LimitesSuscripcionSaaSQuery(pagina, tamanoPagina, clave).Normalizada();
        var limites = await _service.ObtenerLimitesAsync(empresaId, query, cancellationToken);
        return Ok(ApiResponse<PaginaSuscripcionSaaSDto<LimiteSuscripcionSaaSDto>>.Ok(limites));
    }

    [HttpGet("modulos/{moduloClave}/entitlement")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> EvaluarModulo(
        int empresaId,
        string moduloClave,
        [FromQuery] DateTime? instanteUtc,
        CancellationToken cancellationToken)
    {
        var entitlement = await _service.EvaluarModuloAsync(
            empresaId,
            moduloClave,
            instanteUtc,
            cancellationToken);

        return Ok(ApiResponse<EntitlementModuloSaaSDto>.Ok(entitlement));
    }

    [HttpGet("~/saas/plataforma/catalogo-modulos")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> CatalogoModulosPlataforma([FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<IReadOnlyList<string>>.Ok(await servicio.CatalogoModulosPlataformaAsync(ct)));
    [HttpGet("~/saas/plataforma/planes")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> ListarPlanesPlataforma([FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<List<PlanModulosPlataformaDto>>.Ok(await servicio.ListarPlanesAsync(ct)));
    [HttpPost("~/saas/plataforma/planes")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> CrearPlanPlataforma([FromBody] PlanModulosPlataformaDto dto,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<PlanModulosPlataformaDto>.Ok(await servicio.CrearPlanAsync(dto,ct)));
    [HttpPut("~/saas/plataforma/planes/{id:int}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> EditarPlanPlataforma(int id,[FromBody] PlanModulosPlataformaDto dto,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<PlanModulosPlataformaDto>.Ok(await servicio.EditarPlanAsync(id,dto,ct)));
    [HttpDelete("~/saas/plataforma/planes/{id:int}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,Plataforma=true)]
    public async Task<IActionResult> EliminarPlanPlataforma(int id,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
    {
        await servicio.EliminarPlanAsync(id,ct);
        return Ok(ApiResponse<bool>.Ok(true,"Plan eliminado lógicamente."));
    }

    [HttpGet("~/saas/plataforma/empresas/{empresaId:int}/plan")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> ObtenerPlanActualEmpresaPlataforma(int empresaId,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<PlanActualEmpresaPlataformaDto>.Ok(await servicio.ObtenerPlanActualEmpresaAsync(empresaId,ct)));
    [HttpPut("~/saas/plataforma/empresas/{empresaId:int}/plan")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> AsignarPlanPlataforma(int empresaId,[FromBody] AsignarPlanPlataformaDto dto,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<SuscripcionSaaSDto>.Ok(await servicio.AsignarPlanAsync(empresaId,dto.PlanId,ct,dto.SuscripcionEsperadaId,dto.VerificarAsignacion)));

    public sealed record ModuloEmpresaDto(string Clave,string Nombre,bool Habilitado);
    [HttpGet("modulos")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> ObtenerModulos(int empresaId,[FromServices] AppDbContext db,[FromServices] IUsuarioScopeService scope,CancellationToken ct)
    {
        if(TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext)!=empresaId ||
            await scope.ObtenerActualAsync(empresaId,ct) is null)return Forbid();
        var habilitados=(await scope.ObtenerModulosHabilitadosEmpresaAsync(empresaId,ct)).ToHashSet();
        var permisos=await db.Permisos.AsNoTracking().Where(p=>p.Ambito==AmbitoAutorizacion.Empresa&&p.Activo&&!p.Eliminado)
            .Select(p=>new{p.Modulo,p.Codigo}).ToListAsync(ct);
        var modulos=permisos.GroupBy(p=>p.Modulo).OrderBy(g=>g.Key).Select(g=>new ModuloEmpresaDto(g.First().Codigo.Split('.')[0],g.Key.ToString(),habilitados.Contains(g.Key))).ToList();
        return Ok(ApiResponse<List<ModuloEmpresaDto>>.Ok(modulos));
    }
}
