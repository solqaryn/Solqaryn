using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;
namespace Solqaryn.API.Controllers;

[ApiController,Authorize,Route("respaldos-empresa")]
public sealed class TenantBackupController(TenantBackupManagementService service):ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.VerRespaldos)]
    public async Task<IActionResult> Consultar(CancellationToken ct)=>Ok(ApiResponse<TenantBackupManagementService.Vista>.Ok(await service.ConsultarAsync(ct)));
    [HttpPut("agenda")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.GestionarRespaldos)]
    public async Task<IActionResult> Agenda(TenantBackupManagementService.Agenda dto,CancellationToken ct)=>Ok(ApiResponse<TenantBackupManagementService.Agenda>.Ok(await service.GuardarAgendaAsync(dto,ct)));
    [HttpPost("solicitar")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.GestionarRespaldos)]
    public async Task<IActionResult> Solicitar(CancellationToken ct)=>Ok(ApiResponse<TenantBackupManagementService.Trabajo>.Ok(await service.SolicitarAsync(ct)));
    [HttpGet("{id}/descarga")]
    [RequierePermiso(ModuloSistema.Configuracion,AccionPermiso.DescargarRespaldo)]
    public async Task<IActionResult> Descargar(string id,CancellationToken ct)
    {
        await using var descarga=await service.PrepararDescargaAsync(id,ct);
        Response.ContentType="application/zip";
        Response.Headers.CacheControl="private, no-store, max-age=0";
        Response.Headers.ContentDisposition="attachment; filename=\""+descarga.Nombre+"\"";
        Response.Headers["X-Content-Type-Options"]="nosniff";
        await descarga.CopiarAsync(Response.Body,ct);
        return new EmptyResult();
    }
}
