using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IProductoCatalogoPublicoRepository
{
    Task<(List<ProductoCatalogoResumenReadModel> Items, int TotalCount)> GetPagedSummaryAsync(
        ProductoPagedRequest request,
        CancellationToken cancellationToken = default);

    Task<List<ProductoCatalogoResumenReadModel>> GetSummariesByIdsAsync(
        IEnumerable<int> ids,
        CancellationToken cancellationToken = default);

    Task<(List<ProductoCatalogoReadModel> Items, int TotalCount)> GetPagedAsync(
        ProductoPagedRequest request,
        CancellationToken cancellationToken = default);

    Task<List<int>> GetOrderedIdsAsync(
        ProductoPagedRequest request,
        CancellationToken cancellationToken = default);

    // Alias derived from the source ERP name; no copy or persistent alias table.
    // Return at most two canonical matches to distinguish unique from ambiguous.
    Task<IReadOnlyList<int>> GetPublicNameAliasIdsAsync(string slug, CancellationToken cancellationToken = default);

    Task<ProductoCatalogoReadModel?> GetByIdAsync(
        int id,
        bool includeGalleries,
        CancellationToken cancellationToken = default);

    Task<List<ProductoCatalogoReadModel>> GetByIdsAsync(
        IEnumerable<int> ids,
        bool includeGalleries,
        CancellationToken cancellationToken = default);
}
