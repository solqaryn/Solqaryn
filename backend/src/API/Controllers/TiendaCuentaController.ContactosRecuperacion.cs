using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Controllers;

public sealed partial class TiendaCuentaController
{
    private async Task<AutoridadContactoCliente?> ObtenerAutoridadContactoAsync()
    {
        if(_db.PublicStoreEmpresaId is not int empresa)return null;
        var sesion=await ObtenerSesionActualAsync(false);
        return sesion is null?null:new(empresa,sesion.CuentaClienteId,sesion.Id);
    }
    [HttpGet("contactos-recuperacion")]
    public async Task<IActionResult> ListarContactos([FromServices] IContactoRecuperacionClienteService service,CancellationToken ct)
    {
        var a=await ObtenerAutoridadContactoAsync();
        if(a is null)return NoAutorizado();
        return Ok(ApiResponse<IReadOnlyList<ContactoRecuperacionDto>>.Ok(await service.ListarPropiosAsync(a,ct)));
    }
    [HttpPost("contactos-recuperacion/solicitar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(8192)]
    public async Task<IActionResult> SolicitarContacto([FromServices] IContactoRecuperacionClienteService service,[FromBody] SolicitarVerificacionContactoDto dto,CancellationToken ct)
    {
        var a=await ObtenerAutoridadContactoAsync();
        if(a is null)return NoAutorizado();
        return Ok(ApiResponse<DesafioContactoDto>.Ok(await service.SolicitarVerificacionPropiaAsync(a,dto,ct)));
    }
    [HttpPost("contactos-recuperacion/confirmar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(4096)]
    public async Task<IActionResult> ConfirmarContacto([FromServices] IContactoRecuperacionClienteService service,[FromBody] ConfirmarContactoDto dto,CancellationToken ct)
    {
        var a=await ObtenerAutoridadContactoAsync();
        if(a is null)return NoAutorizado();
        return Ok(ApiResponse<ContactoRecuperacionDto>.Ok(await service.ConfirmarPropioAsync(a,dto,ct)));
    }
    [HttpPost("contactos-recuperacion/revocar"), EnableRateLimiting("AuthLogin"), RequestSizeLimit(4096)]
    public async Task<IActionResult> RevocarContacto([FromServices] IContactoRecuperacionClienteService service,[FromBody] RevocarContactoDto dto,CancellationToken ct)
    {
        var a=await ObtenerAutoridadContactoAsync();
        if(a is null)return NoAutorizado();
        await service.RevocarPropioAsync(a,dto,ct);
        return Ok(ApiResponse<object>.Ok(new{},"Contacto revocado."));
    }
}
