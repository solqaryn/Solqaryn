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
[Route("empresas/{empresaId:int}/vitrina/campanas")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class CampanasVitrinaController(CampanaVitrinaService service) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.VitrinaComercial,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Listar(int empresaId,CancellationToken ct) =>
        Ok(ApiResponse<IReadOnlyList<CampanaVitrinaDto>>.Ok(await service.ListarAsync(empresaId,ct)));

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
