namespace Solqaryn.Application.DTOs;

public sealed class ConfirmarDevolucionProveedorTrazableDto
{
    public IReadOnlyList<DetalleDevolucionProveedorTrazableDto> Detalles { get; init; } = [];
}

public sealed record DetalleDevolucionProveedorTrazableDto(
    int DetalleDevolucionProveedorId,
    IReadOnlyList<PartidaDevolucionProveedorTrazableDto> Partidas);

public sealed record PartidaDevolucionProveedorTrazableDto(int PartidaId, int Cantidad);
