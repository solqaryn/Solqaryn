using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;

namespace Solqaryn.API.Controllers;
public sealed partial class TiendaCuentaController
{
    private (ModalidadDireccionTienda? Modo,string? Direccion) RutaMotorRecuperacion()
    {
        if(User.Identity?.IsAuthenticated==true||Request.Headers.ContainsKey("Authorization")||
            Request.Headers.ContainsKey("X-Empresa-Id")||Request.Headers.ContainsKey(SessionHeader)||
            _db.PublicStoreEmpresaId is not int empresa||
            !HttpContext.Items.TryGetValue(Solqaryn.Infrastructure.Persistence.AppDbContext.PublicStoreRegistryTenantItemKey,out var registro)||!Equals(registro,empresa)||
            Request.Headers[PublicStoreAddressBinding.ScopeHeader].Count!=1||Request.Headers[PublicStoreAddressBinding.ModeHeader].Count!=1||
            Request.Headers[PublicStoreAddressBinding.AddressHeader].Count!=1)return(null,null);
        var m=Request.Headers[PublicStoreAddressBinding.ModeHeader][0] switch
        {
            "slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,"dominio"=>ModalidadDireccionTienda.Dominio,_=>(ModalidadDireccionTienda?)null
        };
        return(m,Request.Headers[PublicStoreAddressBinding.AddressHeader][0]);
    }
    [HttpPost("recuperacion/canales"),EnableRateLimiting("AuthRecuperacion"),RequestSizeLimit(1024)]
    public async Task<IActionResult> CanalesRecuperacion([FromServices]IMotorRecuperacion motor,CancellationToken ct)
    {
        var r=RutaMotorRecuperacion();
        return Ok(ApiResponse<object>.Ok(new{canales=r.Modo.HasValue&&r.Direccion is {Length:>0 and <=253}?await motor.CanalesPublicaAsync(r.Modo.Value,r.Direccion,ct):Array.Empty<int>()}));
    }
    [HttpPost("recuperacion/restablecer"),EnableRateLimiting("AuthRecuperacion"),RequestSizeLimit(4096)]
    public async Task<IActionResult> RestablecerRecuperacion([FromServices]IMotorRecuperacion motor,[FromBody]RestablecerRecuperacionDto dto,CancellationToken ct)
    {
        var r=RutaMotorRecuperacion();
        bool ok=r.Modo.HasValue&&r.Direccion is {Length:>0 and <=253}&&await motor.RestablecerPublicaAsync(r.Modo.Value,r.Direccion,dto,ct);
        return ok?Ok(ApiResponse<object>.Ok(new{restablecida=true})):Unauthorized(ApiResponse<object>.Fail("No fue posible completar la recuperación."));
    }
    [HttpPost("recuperacion/solicitar"),EnableRateLimiting("AuthRecuperacion"),RequestSizeLimit(4096)]
    public async Task<IActionResult> SolicitarRecuperacion([FromServices]IMotorRecuperacion motor,[FromBody]SolicitarRecuperacionDto dto,CancellationToken ct)
    {
        var r=RutaMotorRecuperacion();
        var resultado=r.Modo.HasValue&&r.Direccion is {Length:>0 and <=253}?
            await motor.SolicitarPublicaAsync(r.Modo.Value,r.Direccion,dto,ct):
            new SolicitudRecuperacionRespuesta(Guid.NewGuid(),"Si el acceso y el canal son válidos, recibirás instrucciones.");
        return Accepted(ApiResponse<SolicitudRecuperacionRespuesta>.Ok(resultado));
    }
    [HttpPost("recuperacion/confirmar"),EnableRateLimiting("AuthRecuperacion"),RequestSizeLimit(4096)]
    public async Task<IActionResult> ConfirmarRecuperacion([FromServices]IMotorRecuperacion motor,[FromBody]ConfirmarRecuperacionDto dto,CancellationToken ct)
    {
        var r=RutaMotorRecuperacion();
        var resultado=r.Modo.HasValue&&r.Direccion is {Length:>0 and <=253}?
            await motor.ConfirmarPublicaAsync(r.Modo.Value,r.Direccion,dto,ct):null;
        return resultado is null?Unauthorized(ApiResponse<object>.Fail("No fue posible comprobar la recuperación.")):
            Ok(ApiResponse<ComprobanteRecuperacionRespuesta>.Ok(resultado));
    }
}
