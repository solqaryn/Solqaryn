using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IHistorialComercialRepository
{
    Task<bool> ExisteAsync(int empresaId, string tipo, int registroId, CancellationToken ct);
    Task<HistorialComercialPagina> ConsultarAsync(int empresaId, string tipo, int registroId, string fuente,
        int pagina, int tamanoPagina, DateOnly? desde, DateOnly? hasta, CancellationToken ct, string modoCategoria = "actual", string alcanceUbicacion = "exacto");
}
