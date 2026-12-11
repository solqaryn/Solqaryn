using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class PeriodoContableRepository : IPeriodoContableRepository
{
    private readonly AppDbContext _context;

    public PeriodoContableRepository(AppDbContext context)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
    }

    public async Task<PeriodoContable?> GetByIdAsync(int id, bool tracking = false, CancellationToken cancellationToken = default)
    {
        var query = _context.PeriodosContables.AsQueryable();
        if (!tracking) query = query.AsNoTracking();
        return await query.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    public async Task<PeriodoContable?> GetByDateAsync(DateTime date, bool tracking = false, CancellationToken cancellationToken = default)
    {
        var query = _context.PeriodosContables.AsQueryable();
        if (!tracking) query = query.AsNoTracking();
        // An overlapping open period must not override a closed one arbitrarily.
        var matches = await query.Where(p => p.FechaInicio <= date && p.FechaFin >= date)
            .OrderBy(p => p.Id).Take(2).ToListAsync(cancellationToken);
        if (matches.Count > 1)
            throw new ConflictException("La fecha pertenece a períodos contables superpuestos. Revisa sus rangos antes de continuar.");
        return matches.SingleOrDefault();
    }

    public async Task<bool> IsValidDateAsync(DateTime date, CancellationToken cancellationToken = default)
    {
        var period = await GetByDateAsync(date, cancellationToken: cancellationToken);
        if (period is null) return false;
        if (!Enum.IsDefined(period.Estado) ||
            (period.Estado == EstadoPeriodoContable.Cerrado) != period.CerradoEnUtc.HasValue)
            throw new ConflictException("El estado del período contable es inconsistente.");
        return period.Estado == EstadoPeriodoContable.Abierto;
    }

    public Task<bool> HasOverlappingPeriodAsync(DateTime fechaInicio, DateTime fechaFin, int? excludeId = null, CancellationToken cancellationToken = default) =>
        _context.PeriodosContables.AnyAsync(
            p => (excludeId == null || p.Id != excludeId) && p.FechaInicio <= fechaFin && p.FechaFin >= fechaInicio,
            cancellationToken);

    public async Task<PagedResult<PeriodoContable>> GetPagedAsync(PeriodoContableQueryDto filter, CancellationToken cancellationToken = default)
    {
        var query = _context.PeriodosContables.AsNoTracking();
        if (filter.FechaDesde.HasValue) query = query.Where(p => p.FechaInicio >= filter.FechaDesde.Value);
        if (filter.FechaHasta.HasValue) query = query.Where(p => p.FechaFin <= filter.FechaHasta.Value);
        if (filter.Estado.HasValue) query = query.Where(p => p.Estado == filter.Estado.Value);
        query = query.OrderByDescending(p => p.FechaInicio).ThenByDescending(p => p.Id);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query.Skip((filter.Page - 1) * filter.PageSize)
            .Take(filter.PageSize).ToListAsync(cancellationToken);
        return new PagedResult<PeriodoContable>
        {
            Items = items, Page = filter.Page, PageSize = filter.PageSize, TotalCount = totalCount
        };
    }

    public Task AddAsync(PeriodoContable periodo, CancellationToken cancellationToken = default) =>
        _context.PeriodosContables.AddAsync(periodo, cancellationToken).AsTask();

    public void Update(PeriodoContable periodo)
    {
        if (_context.Entry(periodo).State == EntityState.Detached)
            _context.Entry(periodo).State = EntityState.Modified;
    }

    public async Task SaveChangesAsync(CancellationToken cancellationToken = default) =>
        await _context.SaveChangesAsync(cancellationToken);
}
