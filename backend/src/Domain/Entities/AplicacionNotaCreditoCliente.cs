using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Services;

namespace Solqaryn.Domain.Entities;

/// <summary>Asiento comercial no monetario. La reversión conserva el registro original.</summary>
public sealed class AplicacionNotaCreditoCliente
{
    private AplicacionNotaCreditoCliente() { }

    public int Id { get; private set; }
    public int EmpresaId { get; private set; }
    public int EmisionId { get; private set; }
    public int FacturaId { get; private set; }
    public decimal Importe { get; private set; }
    public int AplicadaPorUsuarioId { get; private set; }
    public DateTime AplicadaUtc { get; private set; }
    public int? RevertidaPorUsuarioId { get; private set; }
    public DateTime? RevertidaUtc { get; private set; }
    public string? MotivoReversion { get; private set; }
    public string ClaveOperacion { get; private set; } = string.Empty;

    public static AplicacionNotaCreditoCliente Crear(EmisionNotaCreditoCliente emision, Factura origen, Factura destino,
        decimal aplicadoNota, decimal totalCobradoDestino, decimal aplicadoDestino, decimal importe,
        string claveOperacion, int usuarioId, DateTime utc)
    {
        ArgumentNullException.ThrowIfNull(emision);
        ArgumentNullException.ThrowIfNull(origen);
        ArgumentNullException.ThrowIfNull(destino);
        if (emision.EmpresaId <= 0 || emision.Id <= 0 || emision.AnuladaUtc is not null ||
            emision.FacturaOrigenId != origen.Id || destino.Id <= 0 ||
            usuarioId <= 0 || utc.Kind != DateTimeKind.Utc || utc < emision.EmitidaUtc ||
            destino.Estado is EstadoFactura.Borrador or EstadoFactura.Anulada or EstadoFactura.Cancelada)
            throw new InvalidOperationException("La nota y la factura deben estar vigentes.");
        if (destino.Id != origen.Id &&
            (origen.Venta?.ClienteId is not int clienteId || clienteId <= 0 || destino.Venta?.ClienteId != clienteId))
            throw new InvalidOperationException("La nota solo se aplica a facturas del mismo cliente.");
        if (string.IsNullOrWhiteSpace(claveOperacion) || claveOperacion.Length > 120)
            throw new ArgumentException("Indique una clave de operación válida.", nameof(claveOperacion));

        LiquidacionNotaCreditoCliente.ValidarAplicacion(
            LiquidacionNotaCreditoCliente.ConciliarNota(emision.Importe, aplicadoNota),
            LiquidacionNotaCreditoCliente.ConciliarFactura(destino.Total, totalCobradoDestino, aplicadoDestino),
            importe, emision.Moneda, destino.Moneda);
        return new()
        {
            EmpresaId = emision.EmpresaId, EmisionId = emision.Id, FacturaId = destino.Id,
            Importe = importe, AplicadaPorUsuarioId = usuarioId, AplicadaUtc = utc, ClaveOperacion = claveOperacion
        };
    }

    public void Revertir(int usuarioId, string motivo, DateTime utc)
    {
        var normalizado = motivo?.Trim();
        if (usuarioId <= 0 || utc.Kind != DateTimeKind.Utc || utc < AplicadaUtc ||
            string.IsNullOrWhiteSpace(normalizado) || normalizado.Length > 500 || RevertidaUtc is not null)
            throw new InvalidOperationException("La aplicación ya fue revertida o la reversión no es válida.");
        RevertidaPorUsuarioId = usuarioId;
        RevertidaUtc = utc;
        MotivoReversion = normalizado;
    }
}
