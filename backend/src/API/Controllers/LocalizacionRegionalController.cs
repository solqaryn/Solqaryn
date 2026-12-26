using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
namespace Solqaryn.API.Controllers;

[ApiController,Authorize]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
[Route("geografia/localizacion")]
public sealed class LocalizacionRegionalController(ILocalizacionRegionalService servicio,IDireccionCatalogoLectura catalogo):ControllerBase
{
    [HttpGet("plataforma/{paisId:int}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Plataforma(int paisId,CancellationToken ct)=>Ok(ApiResponse<LocalizacionOpcionesDto>.Ok(await servicio.OpcionesAsync(paisId,ct)));
    [HttpGet("empresa/{paisId:int}")]
    [RequiereMembresiaEmpresaLectura(ModuloSistema.Configuracion)]
    public async Task<IActionResult> Empresa(int paisId,CancellationToken ct)=>Ok(ApiResponse<LocalizacionOpcionesDto>.Ok(await servicio.OpcionesAsync(paisId,ct)));
    [HttpGet("/perfil/localizacion")]
    [PermiteSesionPlataforma]
    public async Task<IActionResult> Propia(CancellationToken ct)=>Ok(ApiResponse<LocalizacionRegionalResumen>.Ok(await servicio.LeerPreferenciaPropiaAsync(ct)));
    [HttpPut("/perfil/localizacion")]
    [PermiteSesionPlataforma]
    public async Task<IActionResult> GuardarPropia(LocalizacionRegionalEntrada dto,CancellationToken ct)=>Ok(ApiResponse<LocalizacionRegionalResumen>.Ok(await servicio.GuardarPreferenciaPropiaAsync(dto,ct)));
    [HttpGet("/perfil/localizacion/paises")]
    [PermiteSesionPlataforma]
    public async Task<IActionResult> PaisesPropia(string? buscar,int pagina=1,int tamano=25,CancellationToken ct=default)
    {
        await servicio.LeerPreferenciaPropiaAsync(ct);
        return Ok(ApiResponse<GeoPaginaDto<PaisDireccionDto>>.Ok(await catalogo.PaisesAsync(buscar,pagina,tamano,ct)));
    }
    [HttpGet("/perfil/localizacion/opciones/{paisId:int}")]
    [PermiteSesionPlataforma]
    public async Task<IActionResult> OpcionesPropia(int paisId,CancellationToken ct)
    {
        await servicio.LeerPreferenciaPropiaAsync(ct);
        return Ok(ApiResponse<LocalizacionOpcionesDto>.Ok(await servicio.OpcionesAsync(paisId,ct)));
    }
}
