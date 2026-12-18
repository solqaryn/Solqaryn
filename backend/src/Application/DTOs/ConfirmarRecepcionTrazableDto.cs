using System.ComponentModel.DataAnnotations;

namespace Solqaryn.Application.DTOs;

public sealed class ConfirmarRecepcionTrazableDto
{
    [Required, MaxLength(500)]
    public List<DetalleRecepcionTrazableInputDto> Detalles { get; init; } = [];
}

public sealed class DetalleRecepcionTrazableInputDto
{
    [Range(1, int.MaxValue)]
    public int RecepcionCompraDetalleId { get; init; }

    [Required, MinLength(1), MaxLength(5000)]
    public List<PartidaTrazableInputDto> Partidas { get; init; } = [];
}

public sealed class PartidaTrazableInputDto
{
    [Range(1, int.MaxValue)]
    public int? LoteId { get; init; }

    [Range(1, int.MaxValue)]
    public int? SerieId { get; init; }

    [Range(1, int.MaxValue)]
    public int Cantidad { get; init; }
}
