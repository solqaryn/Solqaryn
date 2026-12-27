using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("sucursales/{sucursalId:int}/galeria/empresas/{empresaId:int}")]
public sealed class SucursalGaleriaController(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Sucursales, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Obtener(int sucursalId, int empresaId, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var galeria = await Galerias.ObtenerAsync(tenant, sucursalId, ct);
        return galeria is null ? NoEncontrada() : Ok(ApiResponse<SucursalGaleriaDto>.Ok(galeria));
    }

    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarSucursalGaleriaDto.MaxRequestBytes)]
    // ASP.NET Core contabiliza cada sección multipart, incluidos los archivos:
    // una versión, hasta cinco referencias de orden y hasta cinco archivos.
    [RequestFormLimits(MultipartBodyLengthLimit = ActualizarSucursalGaleriaDto.MaxRequestBytes,
        ValueCountLimit = 1 + 2 * ActualizarSucursalGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.Sucursales, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Guardar(int sucursalId, int empresaId,
        [FromForm] ActualizarSucursalGaleriaDto dto, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var galeria = await Galerias.GuardarAsync(tenant, sucursalId, dto, ct);
        return galeria is null ? NoEncontrada() :
            Ok(ApiResponse<SucursalGaleriaDto>.Ok(galeria, "Fotografías guardadas."));
    }

    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.Sucursales, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public async Task<IActionResult> Descargar(int sucursalId, int empresaId, string imagenId, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var imagen = await Galerias.ObtenerImagenAsync(tenant, sucursalId, imagenId, ct);
        if (imagen is null) return NoEncontrada();
        if (imagen.ContentType is not ("image/jpeg" or "image/png" or "image/webp"))
        {
            await imagen.Contenido.DisposeAsync();
            throw new BusinessRuleException("No fue posible verificar el formato de la fotografía.");
        }
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(imagen.Contenido, imagen.ContentType, enableRangeProcessing: false);
    }

    // Activación explícita posterior al ensayo y aplicación de V8 y a la
    // comprobación de privacidad real. Ausente o false: ninguna resolución
    // de adaptadores, consulta a la nueva tabla ni contacto con Cloudinary.
    private bool Habilitada => configuration.GetValue<bool>("SucursalGaleria:Enabled") &&
        (configuration["Cloudinary:EnvironmentPrefix"] == "solqaryn_qa" ||
         (configuration["MediaStorage:Provider"]=="r2" && configuration["MediaStorage:Environment"]=="qa" &&
          configuration["TiendaPublicacion:ProveedorHosting"]=="hostinger-vps"));
    private ISucursalGaleriaService Galerias => services.GetRequiredService<ISucursalGaleriaService>();

    private async Task<StorageTenantContext> ResolverTenantAsync(int empresaId, CancellationToken ct)
    {
        Response.Headers["Cache-Control"] = "no-store, no-cache, private";
        Response.Headers["Pragma"] = "no-cache";
        var autorizada = TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext, empresaId);
        var scope = await usuarios.ObtenerActualAsync(autorizada, ct);
        if (scope is null || scope.EmpresaId != autorizada)
            throw new ForbiddenAccessException("La galería requiere una empresa autorizada.");
        return StorageTenantContext.Desde(scope);
    }

    private IActionResult NoDisponible() => StatusCode(StatusCodes.Status503ServiceUnavailable,
        ApiResponse<object>.Fail("La galería de sucursales todavía no está habilitada."));
    private IActionResult NoEncontrada() => NotFound(ApiResponse<object>.Fail("Sucursal o fotografía no encontrada."));
}
