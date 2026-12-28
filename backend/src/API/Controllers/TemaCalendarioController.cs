using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("tema-calendario")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class TemaCalendarioController : ControllerBase
{
    private readonly TemaCalendarioService _service;
    public TemaCalendarioController(TemaCalendarioService service)=>_service=service;

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> Plataforma(CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.ObtenerAsync(null,ct)));

    [HttpPut("plataforma")]
    [RequestSizeLimit(128*1024)]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> GuardarPlataforma(ActualizarTemaCalendarioDto dto,CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.GuardarAsync(null,dto,ct)));

    [HttpPost("plataforma/restaurar")]
    [RequestSizeLimit(2048)]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> RestaurarPlataforma(RestaurarTemaCalendarioDto dto,CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.RestaurarAsync(null,dto,ct)));

    [HttpGet("empresa/{empresaId:int}")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Empresa(int empresaId,CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.ObtenerAsync(empresaId,ct)));

    [HttpPut("empresa/{empresaId:int}")]
    [RequestSizeLimit(128*1024)]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> GuardarEmpresa(int empresaId,ActualizarTemaCalendarioDto dto,CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.GuardarAsync(empresaId,dto,ct)));

    [HttpPost("empresa/{empresaId:int}/restaurar")]
    [RequestSizeLimit(2048)]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> RestaurarEmpresa(int empresaId,RestaurarTemaCalendarioDto dto,CancellationToken ct)=>
        Ok(ApiResponse<TemaCalendarioDto>.Ok(await _service.RestaurarAsync(empresaId,dto,ct)));
}
