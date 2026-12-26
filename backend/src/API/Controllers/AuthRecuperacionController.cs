using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;

namespace Solqaryn.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("auth")]
[EnableRateLimiting("AuthRecuperacion")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class AuthRecuperacionController(IMotorRecuperacion motor):ControllerBase
{
    public sealed record SolicitudPrivadaDto(string? Modalidad,string? Direccion,SolicitarRecuperacionDto Solicitud);
    public sealed record ConfirmacionPrivadaDto(string? Modalidad,string? Direccion,ConfirmarRecuperacionDto Confirmacion);
    private bool Anonimo()=>User.Identity?.IsAuthenticated!=true&&!Request.Headers.ContainsKey("Authorization")&&
        !Request.Headers.ContainsKey("X-Empresa-Id")&&!Request.Headers.ContainsKey("X-Storefront-Session");
    private static ModalidadDireccionTienda? Modo(string? valor)=>valor switch
    {
        "slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,"dominio"=>ModalidadDireccionTienda.Dominio,_=>null
    };
    private IActionResult Neutral()=>Accepted(ApiResponse<SolicitudRecuperacionRespuesta>.Ok(new(Guid.NewGuid(),"Si el acceso y el canal son válidos, recibirás instrucciones.")));
    private IActionResult Resultado(ComprobanteRecuperacionRespuesta? r)=>r is null?Unauthorized(ApiResponse<object>.Fail("No fue posible comprobar la recuperación.")):Ok(ApiResponse<ComprobanteRecuperacionRespuesta>.Ok(r));

    [HttpPost("recuperacion/solicitar"),RequestSizeLimit(4096)]
    public async Task<IActionResult> Solicitar([FromBody] SolicitarRecuperacionDto dto,CancellationToken ct)
        =>Anonimo()?Accepted(ApiResponse<SolicitudRecuperacionRespuesta>.Ok(await motor.SolicitarPlataformaAsync(dto,ct))):Neutral();
    [HttpPost("recuperacion/confirmar"),RequestSizeLimit(4096)]
    public async Task<IActionResult> Confirmar([FromBody] ConfirmarRecuperacionDto dto,CancellationToken ct)
        =>Resultado(Anonimo()?await motor.ConfirmarPlataformaAsync(dto,ct):null);
    [HttpPost("entrada-privada/recuperacion/solicitar"),RequestSizeLimit(8192)]
    public async Task<IActionResult> SolicitarPrivada([FromBody] SolicitudPrivadaDto dto,CancellationToken ct)
        =>Anonimo()&&Modo(dto.Modalidad) is { } modo&&dto.Direccion is {Length:>0 and <=253}&&dto.Solicitud is not null
            ?Accepted(ApiResponse<SolicitudRecuperacionRespuesta>.Ok(await motor.SolicitarPrivadaAsync(modo,dto.Direccion,dto.Solicitud,ct))):Neutral();
    [HttpPost("entrada-privada/recuperacion/confirmar"),RequestSizeLimit(8192)]
    public async Task<IActionResult> ConfirmarPrivada([FromBody] ConfirmacionPrivadaDto dto,CancellationToken ct)
        =>Resultado(Anonimo()&&Modo(dto.Modalidad) is { } modo&&dto.Direccion is {Length:>0 and <=253}&&dto.Confirmacion is not null
            ?await motor.ConfirmarPrivadaAsync(modo,dto.Direccion,dto.Confirmacion,ct):null);
}
