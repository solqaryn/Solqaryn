using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class PoliticaCosteoInventarioRepository : IPoliticaCosteoInventarioRepository
{
    private readonly AppDbContext _context;
    private DbSet<PoliticaCosteoInventario> Politicas => _context.Set<PoliticaCosteoInventario>();

    public PoliticaCosteoInventarioRepository(AppDbContext context)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
    }

    public async Task<PoliticaCosteoInventario?> GetVigenteAsync(int empresaId, bool tracking = false)
    {
        ExigirEmpresa(empresaId);

        if (tracking && _context.Database.IsRelational())
        {
            // Bloquear primero la empresa existente también serializa la primera política.
            if (_context.Database.CurrentTransaction is null)
                throw new InvalidOperationException("La política requiere una transacción activa.");
            var owners = await _context.Set<Empresa>()
                .FromSqlInterpolated($"SELECT * FROM `Empresas` WHERE `Id` = {empresaId} AND `Activa` = 1 FOR UPDATE")
                .IgnoreQueryFilters().AsNoTracking().ToListAsync();
            if (owners.Count != 1) throw new ForbiddenAccessException("Empresa no autorizada o inactiva.");
            var bloqueadas = await Politicas
                .FromSqlInterpolated($"SELECT * FROM `PoliticasCosteoInventario` WHERE `EmpresaVigenteId` = {empresaId} AND `EmpresaId` = {empresaId} FOR UPDATE")
                .IgnoreQueryFilters().AsTracking()
                .ToListAsync();
            return bloqueadas.SingleOrDefault();
        }

        var query = tracking ? Politicas.AsTracking() : Politicas.AsNoTracking();
        return await query.SingleOrDefaultAsync(x =>
            x.EmpresaId == empresaId && x.VigenteHastaUtc == null);
    }

    public async Task<(IReadOnlyList<PoliticaCosteoInventario> Items, int Total)> GetHistorialAsync(
        int empresaId,
        PoliticaCosteoInventarioQueryDto filtro)
    {
        ExigirEmpresa(empresaId);
        ArgumentNullException.ThrowIfNull(filtro);
        var query = Politicas.AsNoTracking().Where(x => x.EmpresaId == empresaId);

        if (filtro.Metodo.HasValue)
            query = query.Where(x => x.Metodo == filtro.Metodo.Value);
        if (filtro.Vigente.HasValue)
            query = filtro.Vigente.Value
                ? query.Where(x => x.VigenteHastaUtc == null)
                : query.Where(x => x.VigenteHastaUtc != null);
        if (filtro.DesdeUtc.HasValue)
            query = query.Where(x => x.VigenteDesdeUtc >= filtro.DesdeUtc.Value);
        if (filtro.HastaUtc.HasValue)
            query = query.Where(x => x.VigenteDesdeUtc <= filtro.HastaUtc.Value);

        var total = await query.CountAsync();
        var page = Math.Max(1, filtro.Page);
        var pageSize = Math.Clamp(filtro.PageSize, 1, 100);
        var items = await query
            .OrderByDescending(x => x.VigenteDesdeUtc)
            .ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();
        return (items, total);
    }

    public Task AddAsync(PoliticaCosteoInventario politica)
    {
        ExigirEmpresa(politica.EmpresaId ?? 0);
        if (politica.EmpresaConfiguracionId is not null)
            throw new ForbiddenAccessException("No se permite crear una política global histórica.");
        return Politicas.AddAsync(politica).AsTask();
    }

    private void ExigirEmpresa(int empresaId)
    {
        if (empresaId <= 0 || (_context.CommercialRequestRequiresTenant && _context.AuthorizedEmpresaId != empresaId))
            throw new ForbiddenAccessException("La política requiere la empresa autorizada.");
    }
    public Task SaveChangesAsync() => _context.SaveChangesAsync();
}
