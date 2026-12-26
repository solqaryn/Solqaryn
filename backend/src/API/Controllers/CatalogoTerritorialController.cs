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
public sealed class CatalogoTerritorialController(ICatalogoGeograficoService service) : ControllerBase
{
    [HttpGet("territorial/{tipo}")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver)]
    public async Task<IActionResult> Empresa(GeoTipoTerritorial tipo,[FromQuery] int paisId,[FromQuery] int? nivelId,
        [FromQuery] int? padreId,[FromQuery] int? divisionId,[FromQuery] string? buscar,[FromQuery] int pagina=1,
        [FromQuery] int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<GeoTerritorialLecturaDto>>.Ok(await service.ListarTerritorialEmpresaAsync(
            TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext),tipo,paisId,nivelId,padreId,divisionId,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma/territorial/{tipo}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Ver, Plataforma=true)]
    public async Task<IActionResult> Plataforma(GeoTipoTerritorial tipo,[FromQuery] int paisId,[FromQuery] int? nivelId,
        [FromQuery] int? padreId,[FromQuery] int? divisionId,[FromQuery] string? buscar,[FromQuery] bool? activo,
        [FromQuery] int pagina=1,[FromQuery] int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<GeoTerritorialPlataformaDto>>.Ok(await service.ListarTerritorialPlataformaAsync(
            tipo,paisId,nivelId,padreId,divisionId,buscar,activo,pagina,tamano,ct)));

    [HttpPost("plataforma/territorial/{tipo}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Crear, Plataforma=true)]
    public async Task<IActionResult> Crear(GeoTipoTerritorial tipo,[FromBody] GeoTerritorialGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<GeoTerritorialPlataformaDto>.Ok(await service.GuardarTerritorialAsync(tipo,null,dto,ct)));

    [HttpPut("plataforma/territorial/{tipo}/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar, Plataforma=true)]
    public async Task<IActionResult> Editar(GeoTipoTerritorial tipo,int id,[FromBody] GeoTerritorialGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<GeoTerritorialPlataformaDto>.Ok(await service.GuardarTerritorialAsync(tipo,id,dto,ct)));

    [HttpPatch("plataforma/territorial/{tipo}/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Activar, Plataforma=true)]
    public async Task<IActionResult> Activar(GeoTipoTerritorial tipo,int id,[FromBody] GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<GeoTerritorialPlataformaDto>.Ok(await service.CambiarEstadoTerritorialAsync(tipo,id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/territorial/{tipo}/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Desactivar, Plataforma=true)]
    public async Task<IActionResult> Desactivar(GeoTipoTerritorial tipo,int id,[FromBody] GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<GeoTerritorialPlataformaDto>.Ok(await service.CambiarEstadoTerritorialAsync(tipo,id,false,dto.Revision,ct)));
}
