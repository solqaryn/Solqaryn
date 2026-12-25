namespace Solqaryn.Application.DTOs;

public sealed class CreateNotaCreditoClienteDto
{
    public int FacturaId { get; set; }
    public decimal MontoCredito { get; set; }
    public string Motivo { get; set; } = string.Empty;
    public string? Observaciones { get; set; }
}

public sealed class NotaCreditoClienteDto
{
    public int Id { get; set; }
    public string Estado { get; set; } = "Borrador";
    public int? DevolucionClienteId { get; set; }
    public decimal? ImporteEmitido { get; set; }
    public decimal ImporteAplicado { get; set; }
    public decimal SaldoAFavor { get; set; }
    public DateTime? EmitidaUtc { get; set; }
    public DateTime? AnuladaUtc { get; set; }
    public IReadOnlyList<AplicacionNotaCreditoClienteDto> Aplicaciones { get; set; } = Array.Empty<AplicacionNotaCreditoClienteDto>();
    public int FacturaId { get; set; }
    public int VentaId { get; set; }
    public string Moneda { get; set; } = string.Empty;
    public decimal MontoCredito { get; set; }
    public string Motivo { get; set; } = string.Empty;
    public string? Observaciones { get; set; }
    public DateTime FechaCreacion { get; set; }
    public DateTime FechaActualizacion { get; set; }
    public int? CreadoPorUsuarioId { get; set; }
    public string? CreadoPorNombreUsuario { get; set; }
}

public sealed record AplicacionNotaCreditoClienteDto(int Id, int FacturaId, decimal Importe,
    DateTime AplicadaUtc, DateTime? RevertidaUtc, string? MotivoReversion, string? ClaveOperacion = null);

public sealed class EmitirNotaCreditoClienteDto
{
    public int? DevolucionClienteId { get; set; }
}

public sealed class AplicarNotaCreditoClienteDto
{
    public int FacturaId { get; set; }
    public decimal Importe { get; set; }
    public string? ClaveOperacion { get; set; }
}

public sealed class MotivoNotaCreditoClienteDto
{
    public string? Motivo { get; set; }
}
