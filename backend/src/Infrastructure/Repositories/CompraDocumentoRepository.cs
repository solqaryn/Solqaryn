using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public class CompraDocumentoRepository : ICompraDocumentoRepository
{
    private readonly AppDbContext _context;

    public CompraDocumentoRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<List<CompraDocumento>> GetByCompraIdAsync(int compraId) =>
        await _context.CompraDocumentos.AsNoTracking()
            .Where(d => d.CompraId == compraId)
            .OrderByDescending(d => d.FechaCreacion)
            .ToListAsync();

    public async Task<CompraDocumento?> GetByIdAsync(int compraId, int documentoId) =>
        await _context.CompraDocumentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId && d.CompraId == compraId);

    public async Task<int> CountByCompraIdAsync(int compraId) =>
        await _context.CompraDocumentos.CountAsync(d => d.CompraId == compraId);

    public async Task AddAsync(CompraDocumento documento) =>
        await _context.CompraDocumentos.AddAsync(documento);

    public void DescartarCargaPendiente(CompraDocumento documento)
    {
        ArgumentNullException.ThrowIfNull(documento);
        var entry = _context.ChangeTracker.Entries<CompraDocumento>()
            .SingleOrDefault(e => ReferenceEquals(e.Entity, documento));
        if (entry is null)
            return;
        if (entry.State != EntityState.Added)
            throw new InvalidOperationException("No se puede descartar un comprobante cuya persistencia no es inequívoca.");
        entry.State = EntityState.Detached;
    }

    public async Task<bool> ConfirmarRetiroAsync(
        StorageTenantContext tenant, CompraDocumento snapshot, DateTime fechaUtc,
        Func<Task> registrarResultadoSql)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ArgumentNullException.ThrowIfNull(snapshot);
        ArgumentNullException.ThrowIfNull(registrarResultadoSql);
        if (snapshot.Id <= 0 || snapshot.CompraId <= 0 || snapshot.Eliminado ||
            snapshot.EmpresaId != tenant.EmpresaId ||
            _context.AuthorizedCommercialEmpresaId != tenant.EmpresaId)
            return false;

        // Never merge unrelated or stale tracked changes into this confirmation.
        if (_context.Database.CurrentTransaction is not null ||
            _context.ChangeTracker.HasChanges() ||
            _context.ChangeTracker.Entries<CompraDocumento>().Any(e => e.Entity.Id == snapshot.Id))
            throw new InvalidOperationException("La confirmacion de retiro requiere una unidad de escritura limpia.");

        // No lock is held during external I/O. Compare the current persisted identity
        // under a short row lock, then update only the tombstone fields through
        // SaveChangesAsync so all existing commercial ownership guards still run.
        await using var transaction = await _context.Database.BeginTransactionAsync(
            System.Data.IsolationLevel.ReadCommitted);
        var vigente = await _context.CompraDocumentos
            .FromSqlInterpolated($"SELECT d.* FROM CompraDocumentos d WHERE d.Id = {snapshot.Id} AND d.CompraId = {snapshot.CompraId} AND d.EmpresaId = {tenant.EmpresaId} AND d.Eliminado = 0 FOR UPDATE")
            .AsTracking().FirstOrDefaultAsync();

        if (vigente is null || vigente.Eliminado ||
            vigente.EmpresaId != tenant.EmpresaId || vigente.CompraId != snapshot.CompraId ||
            vigente.PublicId != snapshot.PublicId || vigente.Url != snapshot.Url ||
            vigente.ResourceType != snapshot.ResourceType || vigente.ContentType != snapshot.ContentType ||
            vigente.SizeBytes != snapshot.SizeBytes || vigente.NombreOriginal != snapshot.NombreOriginal ||
            vigente.FechaCreacion != snapshot.FechaCreacion ||
            vigente.CreadoPorUsuarioId != snapshot.CreadoPorUsuarioId ||
            vigente.CreadoPorNombreUsuario != snapshot.CreadoPorNombreUsuario ||
            vigente.FechaEliminacion != snapshot.FechaEliminacion ||
            vigente.EliminadoPorUsuarioId != snapshot.EliminadoPorUsuarioId)
            return false;

        vigente.Eliminado = true;
        vigente.FechaEliminacion = fechaUtc;
        vigente.EliminadoPorUsuarioId = tenant.UsuarioId;
        if (await _context.SaveChangesAsync() <= 0)
            throw new InvalidOperationException("La confirmacion de retiro no se persistio.");
        // Application's strict audit uses the same scoped AppDbContext.
        // An exception here disposes the transaction without committing either fact.
        await registrarResultadoSql();
        await transaction.CommitAsync();
        return true;
    }

    public void Update(CompraDocumento documento) =>
        _context.CompraDocumentos.Update(documento);

    public Task<bool> SaveChangesAsync() => GuardarAsync(null);

    public Task<bool> ConfirmarCargaAsync(Func<Task> registrarResultadoSql)
    {
        ArgumentNullException.ThrowIfNull(registrarResultadoSql);
        return GuardarAsync(registrarResultadoSql);
    }

    private async Task<bool> GuardarAsync(Func<Task>? registrarResultadoSql)
    {
        var added = _context.ChangeTracker.Entries<CompraDocumento>()
            .Where(e => e.State == EntityState.Added).ToList();
        if (added.Count == 0)
        {
            if (registrarResultadoSql is not null)
                throw new InvalidOperationException("La confirmacion de carga requiere un comprobante nuevo.");
            return await _context.SaveChangesAsync() > 0;
        }

        // An upload is a single document write; do not commit another pending
        // change or admit a batch that could cross the per-purchase capacity.
        if (added.Count != 1 || _context.Database.CurrentTransaction is not null ||
            _context.ChangeTracker.Entries().Any(e =>
                (e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted) &&
                !ReferenceEquals(e.Entity, added[0].Entity)))
            throw new InvalidOperationException("La carga requiere una unidad de escritura exclusiva.");

        var document = added[0].Entity;
        var tenant = _context.AuthorizedCommercialEmpresaId;
        if (tenant is not > 0 || document.EmpresaId != tenant ||
            document.CompraId <= 0 || document.Eliminado)
        {
            // Rechazo inequívoco previo a INSERT: no conservar cambios staged.
            added[0].State = EntityState.Detached;
            throw new CompraDocumentoAdmisionException();
        }

        // Serialize admission on the existing tenant-owned purchase, not a
        // process-local lock. Provider I/O has already finished outside this
        // transaction. Recheck capacity against committed rows under the lock.
        await using var tx = await _context.Database.BeginTransactionAsync(
            System.Data.IsolationLevel.ReadCommitted);
        var purchase = await _context.Compras
            .FromSqlInterpolated($"SELECT c.* FROM Compras c WHERE c.Id = {document.CompraId} AND c.EmpresaId = {tenant.Value} AND c.Eliminado = 0 FOR UPDATE")
            .AsNoTracking().FirstOrDefaultAsync();
        if (purchase is null)
        {
            // The locked parent was removed or is no longer in scope. No INSERT
            // was attempted: detach the staged row and signal safe compensation.
            added[0].State = EntityState.Detached;
            throw new CompraDocumentoAdmisionException();
        }

        var count = await _context.CompraDocumentos.CountAsync(d =>
            d.EmpresaId == tenant.Value && d.CompraId == document.CompraId && !d.Eliminado);
        if (count >= CompraDocumento.MaxActivosPorCompra)
        {
            // No INSERT was attempted; detach the staged document so a later
            // SaveChanges cannot accidentally persist the rejected metadata.
            added[0].State = EntityState.Detached;
            throw new CompraDocumentoCapacidadException();
        }

        if (await _context.SaveChangesAsync() <= 0)
            return false; // Transaction disposal rolls back; callers still treat false as uncertain.
        // The generated document ID is now available, but neither metadata
        // nor the strict audit is durable until the same scoped transaction commits.
        // A typed capacity rejection is valid ONLY before the INSERT.
        if (registrarResultadoSql is not null)
        {
            try { await registrarResultadoSql(); }
            catch (Exception ex) when (ex is CompraDocumentoCapacidadException or CompraDocumentoAdmisionException)
            {
                // These signals are reserved for pre-INSERT rejection. A callback
                // after SaveChanges may never authorize provider compensation.
                throw new InvalidOperationException("Fallo de auditoria posterior al INSERT.", ex);
            }
        }
        await tx.CommitAsync();
        return true;
    }
}
