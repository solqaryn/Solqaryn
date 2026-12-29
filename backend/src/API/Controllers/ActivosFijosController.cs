using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController,Authorize]
[Route("empresas/{empresaId:int:min(1)}/activos-fijos")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class ActivosFijosController(ActivoFijoService service):ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Pagina(int empresaId,[FromQuery]int pagina=1,[FromQuery]int tamano=20,[FromQuery]string? termino=null,CancellationToken ct=default)=>
        Ok(ApiResponse<PagedResult<ActivoFijoDto>>.Ok(await service.PaginaAsync(empresaId,pagina,tamano,termino,ct)));
    [HttpGet("{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Obtener(int empresaId,int id,CancellationToken ct)
    {var resultado=await service.ObtenerAsync(empresaId,id,ct);return resultado is null?NotFound(ApiResponse<object>.Fail("Activo no disponible.")):Ok(ApiResponse<ActivoFijoDto>.Ok(resultado));}
    [HttpGet("tipos")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Tipos(int empresaId,[FromQuery]int pagina=1,[FromQuery]int tamano=20,[FromQuery]string? termino=null,CancellationToken ct=default)=>
        Ok(ApiResponse<PagedResult<TipoActivoFijoDto>>.Ok(await service.TiposAsync(empresaId,pagina,tamano,termino,ct)));
    [HttpGet("tipos/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> ObtenerTipo(int empresaId,int id,CancellationToken ct){var resultado=await service.ObtenerTipoAsync(empresaId,id,ct);return resultado is null?NotFound(ApiResponse<object>.Fail("Categoría no disponible.")):Ok(ApiResponse<TipoActivoFijoDto>.Ok(resultado));}
    [HttpGet("referencias/{clase}")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Referencias(int empresaId,string clase,[FromQuery]int? padre=null,[FromQuery]int? seleccionado=null,[FromQuery]int pagina=1,[FromQuery]int tamano=20,[FromQuery]string? termino=null,CancellationToken ct=default)=>
        Ok(ApiResponse<ReferenciasActivoFijoDto>.Ok(await service.ReferenciasAsync(empresaId,clase,padre,seleccionado,pagina,tamano,termino,ct)));
    [HttpGet("opciones")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Opciones(int empresaId,CancellationToken ct)=>
        Ok(ApiResponse<OpcionesActivoFijoDto>.Ok(await service.OpcionesAsync(empresaId,ct)));
    [HttpPost("tipos"),RequestSizeLimit(16384)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Crear,VincularEmpresaRuta=true)]
    public async Task<IActionResult> AltaTipo(int empresaId,GuardarTipoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<TipoActivoFijoDto>.Ok(await service.GuardarTipoAsync(empresaId,null,d,ct)));
    [HttpPut("tipos/{id:int:min(1)}"),RequestSizeLimit(16384)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> EditarTipo(int empresaId,int id,GuardarTipoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<TipoActivoFijoDto>.Ok(await service.GuardarTipoAsync(empresaId,id,d,ct)));
    [HttpPost("tipos/{id:int:min(1)}/activar"),RequestSizeLimit(4096)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Activar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> ActivarTipo(int empresaId,int id,EstadoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<TipoActivoFijoDto>.Ok(await service.EstadoTipoAsync(empresaId,id,true,d.Version,ct)));
    [HttpPost("tipos/{id:int:min(1)}/desactivar"),RequestSizeLimit(4096)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Desactivar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> DesactivarTipo(int empresaId,int id,EstadoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<TipoActivoFijoDto>.Ok(await service.EstadoTipoAsync(empresaId,id,false,d.Version,ct)));
    [HttpPost,RequestSizeLimit(32768)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Crear,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Alta(int empresaId,GuardarActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<ActivoFijoDto>.Ok(await service.GuardarAsync(empresaId,null,d,ct)));
    [HttpPut("{id:int:min(1)}"),RequestSizeLimit(32768)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Editar(int empresaId,int id,GuardarActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<ActivoFijoDto>.Ok(await service.GuardarAsync(empresaId,id,d,ct)));
    [HttpPost("{id:int:min(1)}/activar"),RequestSizeLimit(4096)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Activar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Activar(int empresaId,int id,EstadoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<ActivoFijoDto>.Ok(await service.EstadoAsync(empresaId,id,true,d.Version,ct)));
    [HttpPost("{id:int:min(1)}/desactivar"),RequestSizeLimit(4096)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Desactivar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Desactivar(int empresaId,int id,EstadoActivoFijoDto d,CancellationToken ct)=>
        Ok(ApiResponse<ActivoFijoDto>.Ok(await service.EstadoAsync(empresaId,id,false,d.Version,ct)));
}
