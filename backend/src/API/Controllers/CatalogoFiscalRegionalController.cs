using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
namespace Solqaryn.API.Controllers;

[ApiController,Authorize,Route("geografia/perfiles-fiscales")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class CatalogoFiscalRegionalController(IPerfilFiscalRegionalService service):ControllerBase
{
    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> ListarGlobal(int? paisId,int pagina=1,int tamano=25,CancellationToken ct=default)
        =>Ok(ApiResponse<GeoPaginaDto<PerfilFiscalRegionalDto>>.Ok(await service.ListarAsync(true,paisId,pagina,tamano,ct)));
    [HttpPost("plataforma")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> Registrar(PerfilFiscalRegistrarDto dto,CancellationToken ct)
        =>Ok(ApiResponse<PerfilFiscalRegionalDto>.Ok(await service.RegistrarAsync(dto,ct)));
    [HttpPatch("plataforma/{id:int:min(1)}/publicar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> Publicar(int id,GeoEstadoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<PerfilFiscalRegionalDto>.Ok(await service.CambiarEstadoAsync(id,true,dto.Revision,ct)));
    [HttpPatch("plataforma/{id:int:min(1)}/retirar")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> Retirar(int id,GeoEstadoDto dto,CancellationToken ct)
        =>Ok(ApiResponse<PerfilFiscalRegionalDto>.Ok(await service.CambiarEstadoAsync(id,false,dto.Revision,ct)));
    [HttpGet("empresa/catalogo")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver)]
    public async Task<IActionResult> CatalogoEmpresa(int? paisId,int pagina=1,int tamano=25,CancellationToken ct=default)
        =>Ok(ApiResponse<GeoPaginaDto<PerfilFiscalRegionalDto>>.Ok(await service.ListarAsync(false,paisId,pagina,tamano,ct)));
    [HttpGet("empresa/impuestos")]
    [RequierePermiso(ModuloSistema.Impuestos,AccionPermiso.Ver)]
    public async Task<IActionResult> ReglasImpuesto(CancellationToken ct)
        =>Ok(ApiResponse<IReadOnlyList<ReglaImpuestoFiscalDto>>.Ok(await service.ReglasImpuestoAsync(ct)));
    [HttpGet("empresa")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Ver)]
    public async Task<IActionResult> Empresa(CancellationToken ct)
        =>Ok(ApiResponse<PerfilFiscalEmpresaDto>.Ok(await service.EmpresaAsync(ct)));
    [HttpPut("empresa")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.Editar)]
    public async Task<IActionResult> Seleccionar(PerfilFiscalSeleccionDto dto,CancellationToken ct)
        =>Ok(ApiResponse<PerfilFiscalEmpresaDto>.Ok(await service.SeleccionarAsync(dto,ct)));
}
