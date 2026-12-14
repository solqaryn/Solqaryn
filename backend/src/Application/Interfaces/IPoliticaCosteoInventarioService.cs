using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IPoliticaCosteoInventarioService
{
    Task<PoliticaCosteoInventarioDto?> GetVigenteAsync(int empresaId);
    Task<PagedResult<PoliticaCosteoInventarioDto>> GetHistorialAsync(int empresaId, PoliticaCosteoInventarioQueryDto query);
    Task<IReadOnlyList<MetodoCosteoInventarioDto>> GetMetodosAsync();
    Task<PoliticaCosteoInventarioDto> CambiarAsync(int empresaId, CambiarPoliticaCosteoInventarioDto dto);
}
