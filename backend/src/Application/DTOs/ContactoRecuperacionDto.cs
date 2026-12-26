using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.DTOs;

public sealed record ContactoRecuperacionDto(
    CanalContactoRecuperacion Canal,
    PropositoContactoRecuperacion Proposito,
    bool Verificado,
    bool Disponible,
    bool EntregaHabilitada,
    string? DestinoEnmascarado,
    DateTime? VerificadoUtc,
    DateTime? ConsentimientoUtc);

public sealed record SolicitarVerificacionContactoDto(
    CanalContactoRecuperacion Canal,
    string? Correo,
    TelefonoEntradaDto? Telefono,
    bool Consentimiento,
    string ConsentimientoVersion,
    string PasswordActual);

public sealed record DesafioContactoDto(
    Guid Referencia,
    CanalContactoRecuperacion Canal,
    string DestinoEnmascarado,
    DateTime ExpiraUtc);

public sealed record ConfirmarContactoDto(Guid Referencia, string Comprobante);
public sealed record RevocarContactoDto(CanalContactoRecuperacion Canal, string PasswordActual);
