using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
namespace Solqaryn.API.Controllers;

[ApiController,Authorize]
[Route("empresas/{empresaId:int:min(1)}/activos-fijos/{activoId:int:min(1)}/contabilidad")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class ActivoContableController(IActivoContableService service):ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Obtener(int empresaId,int activoId,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableDto?>.Ok(await service.ObtenerAsync(empresaId,activoId,ct)));

    [HttpGet("opciones")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Opciones(int empresaId,int activoId,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableOpcionesDto>.Ok(await service.OpcionesAsync(empresaId,activoId,ct)));

    [HttpGet("referencias")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Referencias(int empresaId,int activoId,[FromQuery]string clase,[FromQuery]string? q=null,[FromQuery]int pagina=1,[FromQuery]int tamano=30,CancellationToken ct=default)=>
        Ok(ApiResponse<PagedResult<ReferenciaActivoContableDto>>.Ok(await service.ReferenciasAsync(empresaId,activoId,clase,q,pagina,tamano,ct)));

    [HttpGet("historial")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Historial(int empresaId,int activoId,[FromQuery]int pagina=1,[FromQuery]int tamano=20,CancellationToken ct=default)=>
        Ok(ApiResponse<PagedResult<ActivoContableEventoDto>>.Ok(await service.HistorialAsync(empresaId,activoId,pagina,tamano,ct)));

    [HttpPost("contrato"),RequestSizeLimit(8192)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Contrato(int empresaId,int activoId,ConfigurarActivoContableDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableDto>.Ok(await service.ConfigurarAsync(empresaId,activoId,dto,ct)));

    [HttpPost("depreciacion"),RequestSizeLimit(8192)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.CambiarEstado,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Depreciar(int empresaId,int activoId,RegistrarDepreciacionActivoDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableEventoDto>.Ok(await service.DepreciarAsync(empresaId,activoId,dto,ct)));

    [HttpPost("baja"),RequestSizeLimit(8192)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Confirmar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Baja(int empresaId,int activoId,RegistrarBajaContableActivoDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableEventoDto>.Ok(await service.DisponerAsync(empresaId,activoId,dto,ct)));

    [HttpPost("reversion"),RequestSizeLimit(8192)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Confirmar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Reversion(int empresaId,int activoId,RevertirActivoContableDto dto,CancellationToken ct)=>
        Ok(ApiResponse<ActivoContableEventoDto>.Ok(await service.RevertirAsync(empresaId,activoId,dto,ct)));
}
