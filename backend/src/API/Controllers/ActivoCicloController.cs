using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
namespace Solqaryn.API.Controllers;

[ApiController,Authorize]
[Route("empresas/{empresaId:int:min(1)}/activos-fijos/{activoId:int:min(1)}/ciclo")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class ActivoCicloController(ActivoCicloService service):ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Estado(int empresaId,int activoId,CancellationToken ct)
    {
        var resultado=await service.EstadoAsync(empresaId,activoId,ct);
        return resultado is null?NotFound(ApiResponse<object>.Fail("Activo no disponible.")):Ok(ApiResponse<ActivoCicloDto>.Ok(resultado));
    }
    [HttpGet("historial")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Historial(int empresaId,int activoId,[FromQuery]int pagina=1,[FromQuery]int tamano=20,CancellationToken ct=default)=>
        Ok(ApiResponse<PagedResult<ActivoEventoDto>>.Ok(await service.HistorialAsync(empresaId,activoId,pagina,tamano,ct)));
    [HttpPost("eventos"),RequestSizeLimit(16384)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.CambiarEstado,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Evento(int empresaId,int activoId,RegistrarActivoEventoDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoEventoDto>.Ok(await service.RegistrarAsync(empresaId,activoId,dto,false,ct)));
    [HttpPost("disposicion"),RequestSizeLimit(16384)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Confirmar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Disponer(int empresaId,int activoId,RegistrarActivoEventoDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoEventoDto>.Ok(await service.RegistrarAsync(empresaId,activoId,dto,true,ct)));
}
