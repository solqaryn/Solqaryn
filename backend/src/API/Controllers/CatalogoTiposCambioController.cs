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
[Route("geografia/tipos-cambio")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class CatalogoTiposCambioController(ICatalogoTipoCambioService catalogo,
    ICotizadorTipoCambioService cotizador):ControllerBase
{
    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Listar([FromQuery]int? origen,[FromQuery]int? destino,
        [FromQuery]bool? publicada,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        =>Ok(ApiResponse<GeoPaginaDto<TipoCambioReferenciaDto>>.Ok(
            await catalogo.ListarTiposCambioAsync(origen,destino,publicada,pagina,tamano,ct)));

    [HttpPost("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> Registrar([FromBody]TipoCambioRegistrarDto dto,CancellationToken ct)
        =>Ok(ApiResponse<TipoCambioReferenciaDto>.Ok(await catalogo.RegistrarTipoCambioAsync(dto,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/publicar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> Publicar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<TipoCambioReferenciaDto>.Ok(await catalogo.CambiarEstadoTipoCambioAsync(id,true,dto.Revision,ct)));

    [HttpPatch("plataforma/{id:int:min(1)}/retirar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> Retirar(int id,[FromBody]GeoEstadoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<TipoCambioReferenciaDto>.Ok(await catalogo.CambiarEstadoTipoCambioAsync(id,false,dto.Revision,ct)));

    [HttpGet("destinos")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver)]
    public async Task<IActionResult> Destinos([FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        =>Ok(ApiResponse<GeoPaginaDto<TipoCambioDestinoDto>>.Ok(await cotizador.ListarDestinosAsync(buscar,pagina,tamano,ct)));

    // Vista previa de unidad base, destino y monto. No es asiento ni pago.
    [HttpPost("cotizacion")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver)]
    public async Task<IActionResult> Cotizar([FromBody]TipoCambioCotizarDto dto,CancellationToken ct)
        =>Ok(ApiResponse<TipoCambioCotizacionDto>.Ok(
            await cotizador.CotizarAsync(dto,ct)));
}
