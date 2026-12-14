using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface IPoliticaCosteoInventarioRepository
{
    Task<PoliticaCosteoInventario?> GetVigenteAsync(int empresaId, bool tracking = false);
    Task<(IReadOnlyList<PoliticaCosteoInventario> Items, int Total)> GetHistorialAsync(
        int empresaId,
        PoliticaCosteoInventarioQueryDto query);
    Task AddAsync(PoliticaCosteoInventario politica);
    Task SaveChangesAsync();
}
