using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("geografia")]
public sealed class CatalogoGeograficoController(ICatalogoGeograficoService service) : ControllerBase
{
    [HttpGet("paises")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver)]
    public async Task<IActionResult> PaisesEmpresa([FromQuery] string? buscar, [FromQuery] int pagina = 1,
        [FromQuery] int tamano = 25, CancellationToken ct = default)
        => Ok(ApiResponse<GeoPaginaDto<GeoPaisLecturaDto>>.Ok(await service.ListarEmpresaAsync(
            TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext), buscar, pagina, tamano, ct)));

    [HttpGet("plataforma/paises")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, Plataforma = true)]
    public async Task<IActionResult> PaisesPlataforma([FromQuery] string? buscar, [FromQuery] bool? activo,
        [FromQuery] int pagina = 1, [FromQuery] int tamano = 25, CancellationToken ct = default)
        => Ok(ApiResponse<GeoPaginaDto<GeoPaisPlataformaDto>>.Ok(await service.ListarPlataformaAsync(buscar, activo, pagina, tamano, ct)));

    [HttpPost("plataforma/paises")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Crear, Plataforma = true)]
    public async Task<IActionResult> CrearPais([FromBody] GeoPaisGuardarDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoPaisPlataformaDto>.Ok(await service.GuardarPaisAsync(null, dto, ct)));

    [HttpPut("plataforma/paises/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> EditarPais(int id, [FromBody] GeoPaisGuardarDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoPaisPlataformaDto>.Ok(await service.GuardarPaisAsync(id, dto, ct)));

    [HttpPatch("plataforma/paises/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Activar, Plataforma = true)]
    public async Task<IActionResult> ActivarPais(int id, [FromBody] GeoEstadoDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoPaisPlataformaDto>.Ok(await service.CambiarEstadoPaisAsync(id, true, dto.Revision, ct)));

    [HttpPatch("plataforma/paises/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Desactivar, Plataforma = true)]
    public async Task<IActionResult> DesactivarPais(int id, [FromBody] GeoEstadoDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoPaisPlataformaDto>.Ok(await service.CambiarEstadoPaisAsync(id, false, dto.Revision, ct)));

    [HttpGet("plataforma/fuentes")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, Plataforma = true)]
    public async Task<IActionResult> Fuentes([FromQuery] string? buscar, [FromQuery] int pagina = 1,
        [FromQuery] int tamano = 25, CancellationToken ct = default)
        => Ok(ApiResponse<GeoPaginaDto<GeoFuenteDto>>.Ok(await service.ListarFuentesAsync(buscar, pagina, tamano, ct)));

    [HttpPost("plataforma/fuentes")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Crear, Plataforma = true)]
    public async Task<IActionResult> RegistrarFuente([FromBody] GeoFuenteRegistroDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoFuenteDto>.Ok(await service.RegistrarFuenteAsync(dto, ct)));

    [HttpGet("plataforma/referencias/{tipo}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, Plataforma = true)]
    public async Task<IActionResult> Referencias(GeoTipoReferencia tipo, [FromQuery] string? buscar,
        [FromQuery] bool? activo, [FromQuery] int pagina = 1, [FromQuery] int tamano = 25, CancellationToken ct = default)
        => Ok(ApiResponse<GeoPaginaDto<GeoReferenciaPlataformaDto>>.Ok(await service.ListarReferenciasAsync(tipo, buscar, activo, pagina, tamano, ct)));

    [HttpPost("plataforma/referencias/{tipo}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Crear, Plataforma = true)]
    public async Task<IActionResult> CrearReferencia(GeoTipoReferencia tipo, [FromBody] GeoReferenciaGuardarDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoReferenciaPlataformaDto>.Ok(await service.GuardarReferenciaAsync(tipo, null, dto, ct)));

    [HttpPut("plataforma/referencias/{tipo}/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma = true)]
    public async Task<IActionResult> EditarReferencia(GeoTipoReferencia tipo,int id,[FromBody] GeoReferenciaGuardarDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoReferenciaPlataformaDto>.Ok(await service.GuardarReferenciaAsync(tipo, id, dto, ct)));

    [HttpPatch("plataforma/referencias/{tipo}/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Activar, Plataforma = true)]
    public async Task<IActionResult> ActivarReferencia(GeoTipoReferencia tipo,int id,[FromBody] GeoEstadoDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoReferenciaPlataformaDto>.Ok(await service.CambiarEstadoReferenciaAsync(tipo,id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/referencias/{tipo}/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Desactivar, Plataforma = true)]
    public async Task<IActionResult> DesactivarReferencia(GeoTipoReferencia tipo,int id,[FromBody] GeoEstadoDto dto, CancellationToken ct)
        => Ok(ApiResponse<GeoReferenciaPlataformaDto>.Ok(await service.CambiarEstadoReferenciaAsync(tipo,id,false,dto.Revision,ct)));
}
