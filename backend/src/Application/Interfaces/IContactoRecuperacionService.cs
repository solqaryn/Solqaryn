using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

// los IDs internos sólo pueden llegar de autoridad resuelta en server, no desde body.
public interface IContactoRecuperacionPersonalService
{
    Task<IReadOnlyList<ContactoRecuperacionDto>> ListarPropiosAsync(CancellationToken ct);
    Task<DesafioContactoDto> SolicitarVerificacionPropiaAsync(SolicitarVerificacionContactoDto dto,CancellationToken ct);
    Task<ContactoRecuperacionDto> ConfirmarPropioAsync(ConfirmarContactoDto dto,CancellationToken ct);
    Task RevocarPropioAsync(RevocarContactoDto dto,CancellationToken ct);
}

// Los endpoints storefront existentes resuelven sesión + empresa canónica.
// Este contexto interno no se debe usar como modelo de entrada HTTP.
public sealed record AutoridadContactoCliente(int EmpresaId,int CuentaClienteId,int SesionClienteId);
public interface IContactoRecuperacionClienteService
{
    Task<IReadOnlyList<ContactoRecuperacionDto>> ListarPropiosAsync(AutoridadContactoCliente autoridad,CancellationToken ct);
    Task<DesafioContactoDto> SolicitarVerificacionPropiaAsync(AutoridadContactoCliente autoridad,SolicitarVerificacionContactoDto dto,CancellationToken ct);
    Task<ContactoRecuperacionDto> ConfirmarPropioAsync(AutoridadContactoCliente autoridad,ConfirmarContactoDto dto,CancellationToken ct);
    Task RevocarPropioAsync(AutoridadContactoCliente autoridad,RevocarContactoDto dto,CancellationToken ct);
}

// Entrega de VERIFICACIÓN de contacto, no de reset. Por defecto no está
// disponible en QA/producción sin adaptación explícita; test usa capturador en memoria.
public interface IEntregaVerificacionContacto
{
    bool Habilitada(CanalContactoRecuperacion canal,int? empresaId);
    Task EntregarAsync(CanalContactoRecuperacion canal,int? empresaId,string destinoCanonico,Guid desafioId,string comprobante,CancellationToken ct);
}
