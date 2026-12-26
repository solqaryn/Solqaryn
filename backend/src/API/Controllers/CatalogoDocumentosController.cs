using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

/// <summary>Catálogo de reglas; jamás consulta identidades privadas ni registros de contactos.</summary>
[ApiController]
[Authorize]
[Route("geografia/documentos")]
public sealed class CatalogoDocumentosController(ICatalogoDocumentoPaisService catalogo) : ControllerBase
{
    // Sólo reglas de referencia global vigentes; no recibe empresa, documento ni propietario.
    [HttpGet("vigentes")]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> Vigentes([FromQuery]int? paisId,[FromQuery]bool? fiscal,[FromQuery]bool? personal,
        [FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<ReglaDocumentoPublicaDto>>.Ok(
            await catalogo.ListarVigentesAsync(paisId,fiscal,personal,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Plataforma([FromQuery]int? paisId,[FromQuery]int? tipoId,[FromQuery]bool? activa,
        [FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<ReglaDocumentoPlataformaDto>>.Ok(
            await catalogo.ListarPlataformaAsync(paisId,tipoId,activa,buscar,pagina,tamano,ct)));

    [HttpGet("plataforma/tipos")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Tipos([FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        => Ok(ApiResponse<GeoPaginaDto<TipoDocumentoPublicoDto>>.Ok(await catalogo.ListarTiposAsync(buscar,pagina,tamano,ct)));

    [HttpPost("plataforma/tipos")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> NuevoTipo([FromBody]TipoDocumentoGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<TipoDocumentoPublicoDto>.Ok(await catalogo.RegistrarTipoAsync(dto,ct)));

    [HttpPost("plataforma/reglas")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> NuevaRegla([FromBody]ReglaDocumentoGuardarDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaDocumentoPlataformaDto>.Ok(await catalogo.RegistrarReglaAsync(dto,ct)));

    [HttpPatch("plataforma/reglas/{id:int:min(1)}/activar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> Activar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaDocumentoPlataformaDto>.Ok(await catalogo.CambiarEstadoAsync(id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/reglas/{id:int:min(1)}/desactivar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> Desactivar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        => Ok(ApiResponse<ReglaDocumentoPlataformaDto>.Ok(await catalogo.CambiarEstadoAsync(id,false,dto.Revision,ct)));
}
