using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;

namespace Solqaryn.API.Controllers;

[ApiController,Authorize,Route("seguridad/politicas-intentos")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class PoliticaIntentosController(IPoliticaIntentosService servicio):ControllerBase
{
    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Global(CancellationToken ct)=>Ok(ApiResponse<IReadOnlyList<PoliticaIntentosVistaDto>>.Ok(await servicio.ConsultarGlobalAsync(ct)));
    [HttpPut("plataforma/{proposito}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> CambiarGlobal(PropositoIntento proposito,[FromBody]GuardarPoliticaIntentosDto dto,CancellationToken ct)=>Ok(ApiResponse<PoliticaIntentosVistaDto>.Ok(await servicio.GuardarGlobalAsync(proposito,dto,ct)));
    [HttpGet("empresa/{empresaId:int:min(1)}")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Empresa(int empresaId,CancellationToken ct)=>Ok(ApiResponse<IReadOnlyList<PoliticaIntentosVistaDto>>.Ok(await servicio.ConsultarEmpresaAsync(ct)));
    [HttpPut("empresa/{empresaId:int:min(1)}/{proposito}")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> CambiarEmpresa(int empresaId,PropositoIntento proposito,[FromBody]GuardarPoliticaIntentosDto dto,CancellationToken ct)=>Ok(ApiResponse<PoliticaIntentosVistaDto>.Ok(await servicio.GuardarEmpresaAsync(proposito,dto,ct)));
    [HttpPost("empresa/{empresaId:int:min(1)}/{proposito}/restaurar")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> RestaurarEmpresa(int empresaId,PropositoIntento proposito,[FromBody]RestaurarPoliticaIntentosDto dto,CancellationToken ct)=>Ok(ApiResponse<PoliticaIntentosVistaDto>.Ok(await servicio.RestaurarEmpresaAsync(proposito,dto,ct)));
}
