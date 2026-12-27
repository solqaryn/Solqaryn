using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;

namespace Solqaryn.API.Controllers;

[ApiController,Authorize,Route("seguridad/desbloqueo")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class DesbloqueoTemporalController(
    IUsuarioAdministracionEmpresaService empresa,AdministracionPlataformaService plataforma):ControllerBase
{
    [HttpPost("empresa/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.Usuarios,AccionPermiso.RestablecerContrasena)]
    public async Task<IActionResult> Empresa(int id,CancellationToken ct)=>
        Ok(ApiResponse<bool>.Ok(await empresa.DesbloquearIntentosAsync(TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext),id,ct)));
    [HttpPost("cliente/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.Clientes,AccionPermiso.Editar)]
    public async Task<IActionResult> Cliente(int id,CancellationToken ct)=>
        Ok(ApiResponse<bool>.Ok(await empresa.DesbloquearIntentosClienteAsync(TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext),id,ct)));
    [HttpPost("plataforma/{id:int:min(1)}")]
    [RequierePermiso(ModuloSistema.UsuariosPlataforma,AccionPermiso.RestablecerContrasena,Plataforma=true)]
    public async Task<IActionResult> Plataforma(int id,CancellationToken ct)=>
        Ok(ApiResponse<bool>.Ok(await plataforma.DesbloquearIntentosAsync(id,ct)));
}
