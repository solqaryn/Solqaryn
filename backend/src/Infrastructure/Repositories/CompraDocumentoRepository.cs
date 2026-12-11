using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Enums;
using System.Text.Json;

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

    // Historical, read-only correlation of already committed audit facts.
    // No raw locator, payload, actor or provider decision is returned.
    public async Task<CompraDocumentoEvidenciaSql> LeerEvidenciaOperacionAsync(
        StorageTenantContext tenant, int compraId, string operacionId, CancellationToken cancellationToken = default) =>
        (await LeerEvidenciaInternaAsync(tenant, compraId, operacionId, false, cancellationToken)).Etapa;

    public Task<CompraDocumentoEvidenciaCarga> LeerEvidenciaCargaOperacionAsync(
        StorageTenantContext tenant, int compraId, string operacionId, CancellationToken cancellationToken = default) =>
        LeerEvidenciaInternaAsync(tenant, compraId, operacionId, true, cancellationToken);

    private async Task<CompraDocumentoEvidenciaCarga> LeerEvidenciaInternaAsync(
        StorageTenantContext tenant, int compraId, string operacionId, bool consultarReferencia,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        cancellationToken.ThrowIfCancellationRequested();
        if (_context.AuthorizedCommercialEmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("La evidencia requiere el contexto comercial de la empresa.");
        if (_context.Database.CurrentTransaction is not null || System.Transactions.Transaction.Current is not null)
            throw new InvalidOperationException("La evidencia requiere una lectura fuera de una transacción pendiente.");
        if (compraId <= 0 || !Guid.TryParseExact(operacionId, "N", out var parsed) ||
            parsed == Guid.Empty || parsed.ToString("N") != operacionId)
            return new(CompraDocumentoEvidenciaSql.SinEvidencia, null, null, null);
        if (!await _context.Compras.AsNoTracking().AnyAsync(c =>
            c.Id == compraId && c.EmpresaId == tenant.EmpresaId && !c.Eliminado, cancellationToken))
            return new(CompraDocumentoEvidenciaSql.SinEvidencia, null, null, null);

        // The JSON substring is only a bounded candidate lookup. SQL collation
        // is not identity: the parser below requires exact ordinal values.
        var token = "\"" + operacionId + "\"";
        var facts = await _context.RegistrosAuditoria.AsNoTracking()
            .Where(r => r.EmpresaId == tenant.EmpresaId && r.UsuarioId == tenant.UsuarioId &&
                r.Modulo == ModuloSistema.Compras && r.Accion == AccionPermiso.Editar &&
                (r.Entidad == "CompraDocumento" || r.Entidad == "CompraDocumentoCarga") &&
                r.ValoresNuevos != null && r.ValoresNuevos.Contains(token))
            .OrderBy(r => r.Id).Take(5).ToListAsync(cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        if (_context.AuthorizedCommercialEmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("El contexto comercial cambió durante la lectura.");

        var evidencia = ClasificarEvidencia(facts, compraId, operacionId);
        if (!consultarReferencia || evidencia.Etapa != CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada ||
            evidencia.Reserva is null || evidencia.DocumentoId is not > 0 ||
            !CompraDocumentoReservaCarga.EsHuella(evidencia.HuellaObjeto))
            return evidencia;

        // A committed audit is a historical fact, not proof that a current row
        // still refers to that object. Use existing filters AND exact ownership.
        var referencia = await _context.CompraDocumentos.AsNoTracking()
            .Where(d => d.Id == evidencia.DocumentoId.Value && d.EmpresaId == tenant.EmpresaId &&
                d.CompraId == compraId && d.CreadoPorUsuarioId == tenant.UsuarioId && !d.Eliminado)
            .Select(d => new { d.Url, d.PublicId, d.ResourceType }).SingleOrDefaultAsync(cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        if (_context.AuthorizedCommercialEmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("El contexto comercial cambió durante la lectura.");

        var coincide = referencia is not null &&
            !string.IsNullOrWhiteSpace(referencia.Url) && !string.IsNullOrWhiteSpace(referencia.PublicId) &&
            referencia.ResourceType == evidencia.Reserva.ResourceType &&
            CompraDocumentoReservaCarga.CalcularHuellaObjeto(tenant.EmpresaId, compraId,
                referencia.Url, referencia.PublicId, referencia.ResourceType) == evidencia.HuellaObjeto;
        return evidencia with { Local = coincide
            ? CompraDocumentoObservacionLocal.ReferenciaActivaCoincidente
            : CompraDocumentoObservacionLocal.NoConcluyente };
    }

    private static CompraDocumentoEvidenciaCarga ClasificarEvidencia(
        IReadOnlyList<RegistroAuditoria> facts, int compraId, string operacionId)
    {
        if (facts.Count == 0) return new(CompraDocumentoEvidenciaSql.SinEvidencia, null, null, null);
        if (facts.Count > 4) return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
        bool? carga = null;
        var compensacion = false;
        int? documentoId = null;
        string? huella = null;
        bool? reservaPresente = null;
        string? tipoReserva = null, huellaReserva = null;
        try
        {
            for (var i = 0; i < facts.Count; i++)
            {
                var fact = facts[i];
                using var json = JsonDocument.Parse(fact.ValoresNuevos!);
                var root = json.RootElement;
                if (root.ValueKind != JsonValueKind.Object ||
                    root.EnumerateObject().Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() !=
                        root.EnumerateObject().Count() ||
                    !root.TryGetProperty("operacionId", out var op) ||
                    op.ValueKind != JsonValueKind.String || op.GetString() != operacionId ||
                    !root.TryGetProperty("compraId", out var purchase) ||
                    purchase.ValueKind != JsonValueKind.Number || !purchase.TryGetInt32(out var purchaseId))
                    return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                // Never expose the existence of an operation on another purchase.
                if (purchaseId != compraId) return new(CompraDocumentoEvidenciaSql.SinEvidencia, null, null, null);
                if (fact.Resultado != "Exito" ||
                    !root.TryGetProperty("estado", out var stage) || stage.ValueKind != JsonValueKind.String)
                    return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);

                var estado = stage.GetString();
                carga ??= estado == "INTENCION_CARGA";
                if (carga.Value && i == 2 && estado == "INTENCION_COMPENSACION_CARGA")
                    compensacion = true;
                var expected = carga.Value
                    ? compensacion
                        ? new[] { "INTENCION_CARGA", "ACK_CARGA_PROVEEDOR", "INTENCION_COMPENSACION_CARGA", "ACK_COMPENSACION_CARGA" }
                        : new[] { "INTENCION_CARGA", "ACK_CARGA_PROVEEDOR", "CARGA_LOCAL_CONFIRMADA" }
                    : new[] { "INTENCION", "ACK_PROVEEDOR", "RETIRO_LOCAL_CONFIRMADO" };
                if (i >= expected.Length || estado != expected[i])
                    return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);

                if (carga.Value)
                {
                    // Historical evidence can lack a reservation, but never mix
                    // reserved and historical stages or accept a changed destination.
                    var tieneTipo = root.TryGetProperty("tipoRecurso", out var tipo);
                    var tieneHuella = root.TryGetProperty("huellaDestino", out var destino);
                    if (tieneTipo != tieneHuella)
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    reservaPresente ??= tieneTipo;
                    if (reservaPresente != tieneTipo)
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    if (tieneTipo)
                    {
                        if (tipo.ValueKind != JsonValueKind.String ||
                            tipo.GetString() is not ("raw" or "image") ||
                            destino.ValueKind != JsonValueKind.String ||
                            !CompraDocumentoReservaCarga.EsHuella(destino.GetString()))
                            return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                        tipoReserva ??= tipo.GetString();
                        huellaReserva ??= destino.GetString();
                        if (tipoReserva != tipo.GetString() || huellaReserva != destino.GetString())
                            return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    }
                    if (compensacion && (!tieneTipo || root.TryGetProperty("documentoId", out _)))
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    if (i < 2 || compensacion)
                    {
                        if (fact.Entidad != "CompraDocumentoCarga" || fact.ReferenciaId != compraId)
                            return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    }
                    else
                    {
                        if (i != 2 || fact.Entidad != "CompraDocumento" || fact.ReferenciaId is not > 0)
                            return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                        documentoId = fact.ReferenciaId;
                    }
                }
                else
                {
                    if (fact.Entidad != "CompraDocumento" ||
                        !root.TryGetProperty("documentoId", out var doc) ||
                        doc.ValueKind != JsonValueKind.Number || !doc.TryGetInt32(out var id) ||
                        id <= 0 || fact.ReferenciaId != id)
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    documentoId ??= id;
                    if (documentoId != id) return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    if (i == 2 && (!root.TryGetProperty("Eliminado", out var removed) ||
                        removed.ValueKind != JsonValueKind.True))
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                }

                // Upload intent predates the returned locator; all subsequent
                // facts and every removal fact must bind the exact same digest.
                if (carga.Value && i == 0)
                {
                    if (root.TryGetProperty("huellaObjeto", out _))
                        return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                    continue;
                }
                if (!root.TryGetProperty("huellaObjeto", out var digest) || digest.ValueKind != JsonValueKind.String)
                    return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                var value = digest.GetString();
                if (value is null || value.Length != 64 ||
                    value.Any(c => !(c >= '0' && c <= '9') && !(c >= 'A' && c <= 'F')))
                    return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
                huella ??= value;
                if (huella != value) return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
            }
        }
        catch (JsonException)
        {
            return new(CompraDocumentoEvidenciaSql.Inconsistente, null, null, null);
        }
        var etapa = compensacion
            ? facts.Count == 3 ? CompraDocumentoEvidenciaSql.CompensacionIntencionRegistrada
                : CompraDocumentoEvidenciaSql.CompensacionProveedorConfirmada
            : facts.Count switch
        {
            1 => CompraDocumentoEvidenciaSql.IntencionRegistrada,
            2 => CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
            3 => CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada,
            _ => CompraDocumentoEvidenciaSql.Inconsistente
        };
        // Only a fully validated reserved upload chain can supply a destination.
        // Legacy uploads and removals retain their existing historical stage.
        var reserva = carga == true && reservaPresente == true
            ? new CompraDocumentoReservaCarga(operacionId, tipoReserva!, huellaReserva!)
            : null;
        return new(etapa, reserva, reserva is null ? null : huella,
            reserva is null ? null : documentoId);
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
