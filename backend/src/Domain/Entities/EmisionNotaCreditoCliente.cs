using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Services;

namespace Solqaryn.Domain.Entities;

/// <summary>Emisión interna, independiente del borrador histórico y de cualquier movimiento de dinero.</summary>
public sealed class EmisionNotaCreditoCliente
{
    private EmisionNotaCreditoCliente() { }

    public int Id { get; private set; }
    public int EmpresaId { get; private set; }
    public int NotaCreditoClienteId { get; private set; }
    public int FacturaOrigenId { get; private set; }
    public int VentaOrigenId { get; private set; }
    public int? DevolucionClienteId { get; private set; }
    public string Moneda { get; private set; } = string.Empty;
    public decimal Importe { get; private set; }
    public int EmitidaPorUsuarioId { get; private set; }
    public DateTime EmitidaUtc { get; private set; }
    public int? AnuladaPorUsuarioId { get; private set; }
    public DateTime? AnuladaUtc { get; private set; }
    public string? MotivoAnulacion { get; private set; }

    public static EmisionNotaCreditoCliente Crear(
        int empresaId, NotaCreditoCliente nota, Factura factura, decimal otrasVigentes,
        DevolucionCliente? devolucion, decimal? disponibleDevolucion, int usuarioId, DateTime utc)
    {
        ArgumentNullException.ThrowIfNull(nota);
        ArgumentNullException.ThrowIfNull(factura);
        if (empresaId <= 0 || usuarioId <= 0 || utc.Kind != DateTimeKind.Utc || nota.Id <= 0 ||
            factura.Id != nota.FacturaId || factura.VentaId != nota.VentaId ||
            factura.Estado is EstadoFactura.Borrador or EstadoFactura.Cancelada or EstadoFactura.Anulada ||
            nota.Moneda.Length != 3 || !string.Equals(nota.Moneda, factura.Moneda, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("La nota no tiene un origen válido para emisión.");
        var importe = LiquidacionNotaCreditoCliente.NormalizarEmision(nota.MontoCredito);
        LiquidacionNotaCreditoCliente.ValidarEmision(factura.Total, otrasVigentes, importe);
        if (devolucion is not null && (devolucion.Id <= 0 || !devolucion.EstaConfirmada ||
            devolucion.FacturaId != factura.Id || devolucion.VentaId != factura.VentaId ||
            disponibleDevolucion is null || importe > disponibleDevolucion.Value))
            throw new InvalidOperationException("La devolución confirmada no respalda el importe de la nota.");
        return new()
        {
            EmpresaId = empresaId, NotaCreditoClienteId = nota.Id, FacturaOrigenId = factura.Id,
            VentaOrigenId = factura.VentaId, DevolucionClienteId = devolucion?.Id, Moneda = nota.Moneda,
            Importe = importe, EmitidaPorUsuarioId = usuarioId, EmitidaUtc = utc
        };
    }

    public void Anular(decimal aplicacionesVigentes, int usuarioId, string motivo, DateTime utc)
    {
        var normalizado = motivo?.Trim();
        if (AnuladaUtc is not null || aplicacionesVigentes != 0m)
            throw new InvalidOperationException("La nota ya está anulada o aún tiene aplicaciones vigentes.");
        if (usuarioId <= 0 || utc.Kind != DateTimeKind.Utc || utc < EmitidaUtc ||
            string.IsNullOrEmpty(normalizado) || normalizado.Length > 500)
            throw new InvalidOperationException("La anulación necesita un motivo válido, usuario y fecha UTC.");
        AnuladaPorUsuarioId = usuarioId;
        AnuladaUtc = utc;
        MotivoAnulacion = normalizado;
    }
}
