using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.DTOs;

// Nunca exponer destinatario, propietario, estado de contador ni artefactos privados.
public sealed record SolicitarRecuperacionDto(string? Identificador,CanalContactoRecuperacion Canal,Guid Nonce);
public sealed record ConfirmarRecuperacionDto(Guid Referencia,string? Comprobante);
public sealed record SolicitudRecuperacionRespuesta(Guid Referencia,string Mensaje);
public sealed record ComprobanteRecuperacionRespuesta(string TokenRecuperacion,DateTime ExpiraUtc);

public sealed record RestablecerRecuperacionDto(string? TokenRecuperacion,string? NuevaPassword);
