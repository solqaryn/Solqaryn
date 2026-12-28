using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("empresas/{empresaId:int}/vitrina/campanas")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class CampanasVitrinaController(CampanaVitrinaService service) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Listar(int empresaId,CancellationToken ct) =>
        Ok(ApiResponse<IReadOnlyList<CampanaVitrinaDto>>.Ok(await service.ListarAsync(empresaId,ct)));

    [HttpGet("pagina")]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Pagina(int empresaId,[FromQuery]int pagina=1,[FromQuery]int tamano=10,[FromQuery]string? termino=null,CancellationToken ct=default) =>
        Ok(ApiResponse<PagedResult<CampanaVitrinaDto>>.Ok(await service.PaginaAsync(empresaId,pagina,tamano,termino,ct)));

    [HttpGet("opciones")]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Opciones(int empresaId,[FromServices]IInventarioPublicoService inventario,
        [FromQuery]string clase,[FromQuery]int[]? seleccionados=null,[FromQuery]int pagina=1,[FromQuery]int tamano=12,
        [FromQuery]string? termino=null,CancellationToken ct=default) =>
        Ok(ApiResponse<OpcionesCampanaVitrinaDto>.Ok(await service.OpcionesAsync(empresaId,clase,pagina,tamano,termino,seleccionados??Array.Empty<int>(),inventario,ct)));

    [HttpPost]
    [RequestSizeLimit(32768)]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Crear,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Crear(int empresaId,GuardarCampanaVitrinaDto dto,CancellationToken ct) =>
        Ok(ApiResponse<CampanaVitrinaDto>.Ok(await service.GuardarAsync(empresaId,null,dto,ct)));

    [HttpPut("{id:int:min(1)}")]
    [RequestSizeLimit(32768)]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Editar(int empresaId,int id,GuardarCampanaVitrinaDto dto,CancellationToken ct) =>
        Ok(ApiResponse<CampanaVitrinaDto>.Ok(await service.GuardarAsync(empresaId,id,dto,ct)));
}
