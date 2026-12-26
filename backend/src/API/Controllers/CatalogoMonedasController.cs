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
[Route("geografia/monedas")]
public sealed class CatalogoMonedasController(ICatalogoMonedaService catalogo):ControllerBase
{
    [HttpGet("vigentes")]
    [RequierePermiso(ModuloSistema.Configuracion, AccionPermiso.Ver)]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> Vigentes([FromQuery]int paisId,[FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<MonedaEspecificacionDto>>.Ok(await catalogo.ListarMonedasVigentesAsync(paisId,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma/vigentes")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> VigentesPlataforma([FromQuery]int paisId,[FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<MonedaEspecificacionDto>>.Ok(await catalogo.ListarMonedasVigentesAsync(paisId,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Plataforma([FromQuery]int? monedaId,[FromQuery]bool? activa,[FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<MonedaEspecificacionPlataformaDto>>.Ok(await catalogo.ListarEspecificacionesAsync(monedaId,activa,buscar,pagina,tamano,ct)));

    [HttpPost("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> Registrar([FromBody]MonedaEspecificacionGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<MonedaEspecificacionPlataformaDto>.Ok(await catalogo.RegistrarEspecificacionAsync(dto,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> Activar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<MonedaEspecificacionPlataformaDto>.Ok(await catalogo.CambiarEstadoEspecificacionAsync(id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> Desactivar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<MonedaEspecificacionPlataformaDto>.Ok(await catalogo.CambiarEstadoEspecificacionAsync(id,false,dto.Revision,ct)));
}
