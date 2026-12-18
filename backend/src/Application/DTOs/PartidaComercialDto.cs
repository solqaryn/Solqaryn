namespace Solqaryn.Application.DTOs;

public sealed record PartidaComercialDto(int Id, int RecepcionCompraDetalleId, int? LoteId,
    int? SerieId, int Fisico, int Reservado, int Disponible);
