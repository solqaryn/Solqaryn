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
[Route("geografia/telefonia")]
public sealed class CatalogoTelefoniaController(ICatalogoGeograficoService global,IContactoTelefonicoService telefonia) : ControllerBase
{
    // Catálogo de referencia público mínimo: no acepta tenant ni consulta identidad, contactos o fuentes internas.
    [AllowAnonymous]
    [HttpGet("vigentes")]
    [HttpGet("/tienda/telefonia")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("AuthLogin")]
    public async Task<IActionResult> Vigentes([FromQuery]int? paisId,[FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<ReglaTelefonicaPublicaDto>>.Ok(await telefonia.ListarVigentesAsync(paisId,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Plataforma([FromQuery]int? paisId,[FromQuery]bool? activa,[FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<ReglaTelefonicaPlataformaDto>>.Ok(await global.ListarTelefoniaPlataformaAsync(paisId,activa,buscar,pagina,tamano,ct)));

    [HttpPost("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> Crear([FromBody]ReglaTelefonicaGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaTelefonicaPlataformaDto>.Ok(await global.RegistrarReglaTelefonicaAsync(dto,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> Activar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaTelefonicaPlataformaDto>.Ok(await global.CambiarEstadoReglaTelefonicaAsync(id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> Desactivar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaTelefonicaPlataformaDto>.Ok(await global.CambiarEstadoReglaTelefonicaAsync(id,false,dto.Revision,ct)));
}
