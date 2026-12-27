using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;

public interface IMotorRecuperacion
{
    Task<SolicitudRecuperacionRespuesta> SolicitarPlataformaAsync(SolicitarRecuperacionDto dto,CancellationToken ct);
    Task<SolicitudRecuperacionRespuesta> SolicitarPublicaAsync(ModalidadDireccionTienda modalidad,string direccion,SolicitarRecuperacionDto dto,CancellationToken ct);
    Task<SolicitudRecuperacionRespuesta> SolicitarPrivadaAsync(ModalidadDireccionTienda modalidad,string direccion,SolicitarRecuperacionDto dto,CancellationToken ct);
    Task<ComprobanteRecuperacionRespuesta?> ConfirmarPlataformaAsync(ConfirmarRecuperacionDto dto,CancellationToken ct);
    Task<ComprobanteRecuperacionRespuesta?> ConfirmarPublicaAsync(ModalidadDireccionTienda modalidad,string direccion,ConfirmarRecuperacionDto dto,CancellationToken ct);
    Task<ComprobanteRecuperacionRespuesta?> ConfirmarPrivadaAsync(ModalidadDireccionTienda modalidad,string direccion,ConfirmarRecuperacionDto dto,CancellationToken ct);
    int[] CanalesPlataforma();
    Task<int[]> CanalesPublicaAsync(ModalidadDireccionTienda modalidad,string direccion,CancellationToken ct);
    Task<int[]> CanalesPrivadaAsync(ModalidadDireccionTienda modalidad,string direccion,CancellationToken ct);
    Task<bool> RestablecerPlataformaAsync(RestablecerRecuperacionDto dto,CancellationToken ct);
    Task<bool> RestablecerPublicaAsync(ModalidadDireccionTienda modalidad,string direccion,RestablecerRecuperacionDto dto,CancellationToken ct);
    Task<bool> RestablecerPrivadaAsync(ModalidadDireccionTienda modalidad,string direccion,RestablecerRecuperacionDto dto,CancellationToken ct);
}
// No implementa envío. Los canales reales se autorizarán en AUTH04–06.
public interface ICanalMotorRecuperacion
{
    bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool personal);
}

