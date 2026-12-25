using Solqaryn.Infrastructure.Services;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("roles")]
public class RolesController : ControllerBase
{
    private readonly IRolService _rolService;

    public RolesController(IRolService rolService)
    {
        _rolService = rolService;
    }

    [HttpGet]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Ver)]
    public async Task<IActionResult> GetAll([FromQuery] bool incluirEliminados = false)
    {
        var roles = await _rolService.GetAllEmpresaAsync(TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext), incluirEliminados);
        return Ok(ApiResponse<List<RolDto>>.Ok(roles));
    }

    [HttpGet("{id:int}")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Ver)]
    public async Task<IActionResult> GetById(int id)
    {
        var rol = await _rolService.GetByIdEmpresaAsync(id, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        if (rol is null)
            return NotFound(ApiResponse<object>.Fail("Rol no encontrado."));

        return Ok(ApiResponse<RolDto>.Ok(rol));
    }

    [HttpPost]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Crear)]
    public async Task<IActionResult> Create([FromBody] CrearRolDto dto)
    {
        var creado = await _rolService.CreateEmpresaAsync(dto, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return CreatedAtAction(nameof(GetById), new { id = creado.Id },
            ApiResponse<RolDto>.Ok(creado, "Rol creado correctamente."));
    }

    [HttpPut("{id:int}")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Editar)]
    public async Task<IActionResult> Update(int id, [FromBody] ActualizarRolDto dto)
    {
        var actualizado = await _rolService.UpdateEmpresaAsync(id, dto, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return Ok(ApiResponse<RolDto>.Ok(actualizado, "Rol actualizado correctamente."));
    }

    [HttpPatch("{id:int}/activar")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Activar)]
    public async Task<IActionResult> Activar(int id)
    {
        var rol = await _rolService.ActivarEmpresaAsync(id, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return Ok(ApiResponse<RolDto>.Ok(rol, "Rol activado correctamente."));
    }

    [HttpPatch("{id:int}/desactivar")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Desactivar)]
    public async Task<IActionResult> Desactivar(int id)
    {
        var rol = await _rolService.DesactivarEmpresaAsync(id, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return Ok(ApiResponse<RolDto>.Ok(rol, "Rol desactivado correctamente."));
    }

    [HttpDelete("{id:int}")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.EliminarLogico)]
    public async Task<IActionResult> EliminarLogico(int id)
    {
        await _rolService.EliminarLogicoEmpresaAsync(id, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return Ok(ApiResponse<object>.Ok(new { }, "Rol eliminado correctamente."));
    }

    [HttpDelete("{id:int}/permanente")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.EliminarPermanente)]
    public async Task<IActionResult> EliminarPermanente(int id)
    {
        await _rolService.EliminarPermanenteEmpresaAsync(id, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return Ok(ApiResponse<object>.Ok(new { }, "Rol eliminado permanentemente."));
    }

    [HttpPost("{id:int}/duplicar")]
    [RequierePermiso(ModuloSistema.Roles, AccionPermiso.Duplicar)]
    public async Task<IActionResult> Duplicar(int id, [FromBody] DuplicarRolRequest request)
    {
        var copia = await _rolService.DuplicarEmpresaAsync(id, request.NuevoNombre, TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext));
        return CreatedAtAction(nameof(GetById), new { id = copia.Id },
            ApiResponse<RolDto>.Ok(copia, "Rol duplicado correctamente."));
    }
}

public class DuplicarRolRequest
{
    public string NuevoNombre { get; set; } = string.Empty;

    [HttpGet("plataforma")]
    [RequierePermiso(ModuloSistema.RolesPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public async Task<IActionResult> ListarPlataforma([FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<List<RolDto>>.Ok(await servicio.ListarRolesAsync(ct)));
    [HttpPost("plataforma")]
    [RequierePermiso(ModuloSistema.RolesPlataforma,AccionPermiso.Crear,Plataforma=true)]
    public async Task<IActionResult> CrearPlataforma([FromBody] CrearRolDto dto,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<RolDto>.Ok(await servicio.CrearRolAsync(dto,ct)));
    [HttpPut("plataforma/{id:int}")]
    [RequierePermiso(ModuloSistema.RolesPlataforma,AccionPermiso.Editar,Plataforma=true)]
    public async Task<IActionResult> EditarPlataforma(int id,[FromBody] ActualizarRolDto dto,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<RolDto>.Ok(await servicio.EditarRolAsync(id,dto,ct)));
    [HttpPatch("plataforma/{id:int}/activar")]
    [RequierePermiso(ModuloSistema.RolesPlataforma,AccionPermiso.Activar,Plataforma=true)]
    public async Task<IActionResult> ActivarPlataforma(int id,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<RolDto>.Ok(await servicio.EstadoRolAsync(id,true,ct)));
    [HttpPatch("plataforma/{id:int}/desactivar")]
    [RequierePermiso(ModuloSistema.RolesPlataforma,AccionPermiso.Desactivar,Plataforma=true)]
    public async Task<IActionResult> DesactivarPlataforma(int id,[FromServices] AdministracionPlataformaService servicio,CancellationToken ct)
        => Ok(ApiResponse<RolDto>.Ok(await servicio.EstadoRolAsync(id,false,ct)));

}
