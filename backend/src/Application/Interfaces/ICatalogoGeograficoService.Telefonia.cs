using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public partial interface ICatalogoGeograficoService
{
    Task<GeoPaginaDto<ReglaTelefonicaPlataformaDto>> ListarTelefoniaPlataformaAsync(int? paisId, bool? activa, string? buscar, int pagina, int tamano, CancellationToken ct);
    Task<ReglaTelefonicaPlataformaDto> RegistrarReglaTelefonicaAsync(ReglaTelefonicaGuardarDto dto, CancellationToken ct);
    Task<ReglaTelefonicaPlataformaDto> CambiarEstadoReglaTelefonicaAsync(int id, bool activa, long revision, CancellationToken ct);
}
