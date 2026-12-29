using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services.Media;

namespace Solqaryn.API.Controllers;

public abstract class RegistroGaleriaControllerBase(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services,
    TipoRegistroGaleria tipo) : ControllerBase
{
    protected async Task<IActionResult> ObtenerRegistro(int registroId, int empresaId, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var galeria = await Galerias.ObtenerAsync(tenant, new RegistroGaleriaClave(tipo, registroId), ct);
        return galeria is null ? NoEncontrada() : Ok(ApiResponse<RegistroGaleriaDto>.Ok(galeria));
    }

    protected async Task<IActionResult> GuardarRegistro(int registroId, int empresaId,
        ActualizarRegistroGaleriaDto dto, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var galeria = await Galerias.GuardarAsync(tenant, new RegistroGaleriaClave(tipo, registroId), dto, ct);
        return galeria is null ? NoEncontrada() :
            Ok(ApiResponse<RegistroGaleriaDto>.Ok(galeria, "Fotografías guardadas."));
    }

    protected async Task<IActionResult> DescargarRegistro(int registroId, int empresaId, string imagenId, CancellationToken ct)
    {
        var tenant = await ResolverTenantAsync(empresaId, ct);
        if (!Habilitada) return NoDisponible();
        var imagen = await Galerias.ObtenerImagenAsync(tenant, new RegistroGaleriaClave(tipo, registroId), imagenId, ct);
        if (imagen is null) return NoEncontrada();
        if (imagen.ContentType is not ("image/jpeg" or "image/png" or "image/webp"))
        {
            await imagen.Contenido.DisposeAsync();
            throw new BusinessRuleException("No fue posible verificar el formato de la fotografía.");
        }
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(imagen.Contenido, imagen.ContentType, enableRangeProcessing: false);
    }

    // Activación explícita posterior a la aplicación certificada de V9 y a la
    // comprobación de privacidad real. Ausente o false: ninguna resolución
    // de adaptadores, consulta a la nueva tabla ni contacto con Cloudinary.
    // La misma autoridad que exige el adaptador privado y el arranque de API:
    // Hostinger QA o Render QA compartido explícitamente homologado.
    private bool R2Qa => configuration["MediaStorage:Provider"]=="r2" && R2QaRuntimeBinding.IsAuthorized(configuration) &&
        (configuration["RENDER"]=="true" ? R2QaRuntimeBinding.IsSharedRenderQa(configuration) :
         configuration["ASPNETCORE_ENVIRONMENT"]=="Staging" && configuration["SOLQARYN_ENV"]=="QA");
    private bool Habilitada => configuration.GetValue<bool>("RegistroGaleria:Enabled") &&
        (tipo is TipoRegistroGaleria.Caja or TipoRegistroGaleria.ActivoFijo ? R2Qa : configuration["Cloudinary:EnvironmentPrefix"]=="solqaryn_qa" || R2Qa);
    private IRegistroGaleriaService Galerias => services.GetRequiredService<IRegistroGaleriaService>();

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
        ApiResponse<object>.Fail("La galería de este registro todavía no está habilitada."));
    private IActionResult NoEncontrada() => NotFound(ApiResponse<object>.Fail("Registro o fotografía no encontrado."));
}


[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("almacenes/{registroId:int}/galeria/empresas/{empresaId:int}")]
public sealed class AlmacenRegistroGaleriaController(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services)
    : RegistroGaleriaControllerBase(configuration, usuarios, services, TipoRegistroGaleria.Almacen)
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Almacenes, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Obtener(int registroId, int empresaId, CancellationToken ct) =>
        ObtenerRegistro(registroId, empresaId, ct);

    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarRegistroGaleriaDto.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ActualizarRegistroGaleriaDto.MaxRequestBytes,
        ValueCountLimit = 1 + 2 * ActualizarRegistroGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.Almacenes, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public Task<IActionResult> Guardar(int registroId, int empresaId,
        [FromForm] ActualizarRegistroGaleriaDto dto, CancellationToken ct) =>
        GuardarRegistro(registroId, empresaId, dto, ct);

    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.Almacenes, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Descargar(int registroId, int empresaId, string imagenId, CancellationToken ct) =>
        DescargarRegistro(registroId, empresaId, imagenId, ct);
}

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("ubicaciones-almacen/{registroId:int}/galeria/empresas/{empresaId:int}")]
public sealed class UbicacionAlmacenRegistroGaleriaController(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services)
    : RegistroGaleriaControllerBase(configuration, usuarios, services, TipoRegistroGaleria.UbicacionAlmacen)
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.UbicacionesAlmacen, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Obtener(int registroId, int empresaId, CancellationToken ct) =>
        ObtenerRegistro(registroId, empresaId, ct);

    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarRegistroGaleriaDto.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ActualizarRegistroGaleriaDto.MaxRequestBytes,
        ValueCountLimit = 1 + 2 * ActualizarRegistroGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.UbicacionesAlmacen, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public Task<IActionResult> Guardar(int registroId, int empresaId,
        [FromForm] ActualizarRegistroGaleriaDto dto, CancellationToken ct) =>
        GuardarRegistro(registroId, empresaId, dto, ct);

    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.UbicacionesAlmacen, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Descargar(int registroId, int empresaId, string imagenId, CancellationToken ct) =>
        DescargarRegistro(registroId, empresaId, imagenId, ct);
}

[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("proveedores/{registroId:int}/galeria/empresas/{empresaId:int}")]
public sealed class ProveedorRegistroGaleriaController(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services)
    : RegistroGaleriaControllerBase(configuration, usuarios, services, TipoRegistroGaleria.Proveedor)
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Proveedores, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Obtener(int registroId, int empresaId, CancellationToken ct) =>
        ObtenerRegistro(registroId, empresaId, ct);

    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarRegistroGaleriaDto.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ActualizarRegistroGaleriaDto.MaxRequestBytes,
        ValueCountLimit = 1 + 2 * ActualizarRegistroGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.Proveedores, AccionPermiso.Editar, VincularEmpresaRuta = true)]
    public Task<IActionResult> Guardar(int registroId, int empresaId,
        [FromForm] ActualizarRegistroGaleriaDto dto, CancellationToken ct) =>
        GuardarRegistro(registroId, empresaId, dto, ct);

    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.Proveedores, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Descargar(int registroId, int empresaId, string imagenId, CancellationToken ct) =>
        DescargarRegistro(registroId, empresaId, imagenId, ct);
}

// PHY02: Caja mantiene la autoridad y el vocabulario RBAC existentes. No hay URL pública.
[ApiController]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("cajas/{registroId:int}/galeria/empresas/{empresaId:int}")]
public sealed class CajaRegistroGaleriaController(
    IConfiguration configuration, IUsuarioScopeService usuarios, IServiceProvider services)
    : RegistroGaleriaControllerBase(configuration, usuarios, services, TipoRegistroGaleria.Caja)
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver, VincularEmpresaRuta = true)]
    public Task<IActionResult> Obtener(int registroId,int empresaId,CancellationToken ct) =>
        ObtenerRegistro(registroId,empresaId,ct);
    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarRegistroGaleriaDto.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit=ActualizarRegistroGaleriaDto.MaxRequestBytes,
        ValueCountLimit=1+2*ActualizarRegistroGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.Caja,AccionPermiso.Actualizar,VincularEmpresaRuta=true)]
    public Task<IActionResult> Guardar(int registroId,int empresaId,[FromForm] ActualizarRegistroGaleriaDto dto,CancellationToken ct) =>
        GuardarRegistro(registroId,empresaId,dto,ct);
    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.Caja,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public Task<IActionResult> Descargar(int registroId,int empresaId,string imagenId,CancellationToken ct) =>
        DescargarRegistro(registroId,empresaId,imagenId,ct);
}

[ApiController]
[Authorize]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
[Route("activos-fijos/{registroId:int}/galeria/empresas/{empresaId:int}")]
public sealed class ActivoFijoRegistroGaleriaController(
    IConfiguration configuration,IUsuarioScopeService usuarios,IServiceProvider services)
    :RegistroGaleriaControllerBase(configuration,usuarios,services,TipoRegistroGaleria.ActivoFijo)
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public Task<IActionResult> Obtener(int registroId,int empresaId,CancellationToken ct)=>ObtenerRegistro(registroId,empresaId,ct);
    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ActualizarRegistroGaleriaDto.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit=ActualizarRegistroGaleriaDto.MaxRequestBytes,
        ValueCountLimit=1+2*ActualizarRegistroGaleriaDto.MaxImagenes)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public Task<IActionResult> Guardar(int registroId,int empresaId,[FromForm] ActualizarRegistroGaleriaDto dto,CancellationToken ct)=>
        GuardarRegistro(registroId,empresaId,dto,ct);
    [HttpGet("imagenes/{imagenId}")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public Task<IActionResult> Descargar(int registroId,int empresaId,string imagenId,CancellationToken ct)=>
        DescargarRegistro(registroId,empresaId,imagenId,ct);
}
