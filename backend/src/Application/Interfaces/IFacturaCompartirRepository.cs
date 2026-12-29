using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>Resultado de la reserva durable previa al transporte; no acredita recepción final.</summary>
public sealed record ReservaCorreoFactura(int Id, int Intento, bool Adquirida, string Codigo, string? MensajeId = null)
{
    public const string TipoEvento = "FacturaCorreoIntentoV1";
}

public interface IFacturaCompartirRepository
{
    Task<EnlacePublicoFactura?> GetPorTokenHashAsync(string tokenHash);
    Task<int> ExpirarVigentesAsync(int facturaId, DateTime fechaExpiracion);
    Task AddEnlaceAsync(EnlacePublicoFactura enlace);
    void UpdateEnlace(EnlacePublicoFactura enlace);
    Task AddHistorialAsync(HistorialEnvioFactura historial);
    Task<List<HistorialEnvioFactura>> GetHistorialAsync(int facturaId);
    Task SaveChangesAsync();

    Task<ReservaCorreoFactura> ReservarCorreoAsync(int facturaId, string clave, string huellaSolicitud,
        CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("El repositorio no admite reservas durables de correo.");

    Task<bool> FinalizarCorreoAsync(int facturaId, int reservaId, int intento, string codigo,
        bool aceptado, bool reintentar, string? mensajeId, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("El repositorio no admite finalización durable de correo.");
}