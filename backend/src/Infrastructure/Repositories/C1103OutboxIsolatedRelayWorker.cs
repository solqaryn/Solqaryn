using System.Text.Json;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>
/// C11-03.M03.05: bounded, opt-in relay primitive. No DI registration, hosted
/// service, HTTP route, real provider, scheduler or cross-tenant enumeration.
/// The caller must authorize the tenant; provider must deduplicate by tenant/key.
/// </summary>
public interface IC1103OutboxIsolatedTransport
{
    Task SendAsync(
        int empresaId, Guid eventoId, string tipoEvento, string payloadJson,
        string claveIdempotencia, CancellationToken cancellationToken);
}

public sealed class C1103OutboxIsolatedRelayWorker(
    IMensajeOutboxRepository repository,
    IC1103OutboxIsolatedTransport transport)
{
    public sealed record BatchResult(
        int Claimed, int Delivered, int RetryScheduled, int DeadLetter, int Stale);

    // EF/materialization may bypass the domain factory. Never dispatch a
    // noncanonical durable key/type, even if the row and tenant are valid.
    private static bool CanonicalIdentifier(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Length <= maxLength &&
        string.Equals(value, value.Trim(), StringComparison.Ordinal) &&
        !value.Any(char.IsControl);

    // Materialization can bypass producer-side validation. Reject malformed JSON
    // before the first external effect; preserve all valid JSON value types.
    private static bool ValidPayload(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > MensajeOutbox.LongitudMaximaPayload)
            return false;
        try
        {
            using var document = JsonDocument.Parse(value, new JsonDocumentOptions
            {
                MaxDepth = MensajeOutbox.LongitudMaximaPayload
            });
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    public async Task<BatchResult> RunTenantAsync(
        int authorizedTenantId, DateTime nowUtc, int maximumBatch,
        int maximumAttempts, TimeSpan retryDelay, CancellationToken cancellationToken = default)
    {
        if (authorizedTenantId <= 0)
            throw new ArgumentOutOfRangeException(nameof(authorizedTenantId));
        if (nowUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("UTC required.", nameof(nowUtc));
        if (maximumBatch is < 1 or > 200)
            throw new ArgumentOutOfRangeException(nameof(maximumBatch));
        if (maximumAttempts is < 1 or > 20)
            throw new ArgumentOutOfRangeException(nameof(maximumAttempts));
        if (retryDelay <= TimeSpan.Zero || retryDelay > TimeSpan.FromDays(1))
            throw new ArgumentOutOfRangeException(nameof(retryDelay));
        if (nowUtc > DateTime.MaxValue - retryDelay)
            throw new ArgumentOutOfRangeException(nameof(nowUtc),
                "UTC retry window exceeds supported timestamp range.");

        cancellationToken.ThrowIfCancellationRequested();
        var claimed = await repository.ClaimDisponiblesAsync(
            authorizedTenantId, nowUtc, maximumBatch, cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();
        // The repository owns durable claims. A broken or compromised adapter
        // could return A followed by B: validating inside the delivery loop
        // would already transmit A before discovering the forbidden B row.
        // Reject the *entire* claimed batch before any external side effect.
        if (claimed is null || claimed.Count > maximumBatch)
            throw new InvalidOperationException("OUTBOX_CLAIM_INVALID_BATCH");
        // A broken repository adapter must not replay an already ACKed row,
        // nor deliver the same tenant/idempotency key twice in one batch.
        // Preflight every row before any external side effect.
        var seenIds = new HashSet<int>();
        var seenEvents = new HashSet<Guid>();
        var seenKeys = new HashSet<string>(StringComparer.Ordinal);
        var snapshots = new List<ClaimSnapshot>(claimed.Count);
        foreach (var candidate in claimed)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (candidate is null || candidate.EmpresaId != authorizedTenantId
                || candidate.Intentos is <= 0 || candidate.Intentos > maximumAttempts
                || candidate.Estado != EstadoMensajeOutbox.Procesando
                || candidate.ProcesandoDesdeUtc is null)
                throw new InvalidOperationException("OUTBOX_CROSS_TENANT_OR_INVALID_CLAIM");
            if (candidate.Id <= 0 || !seenIds.Add(candidate.Id) ||
                candidate.EventoId == Guid.Empty || !seenEvents.Add(candidate.EventoId) ||
                !CanonicalIdentifier(candidate.ClaveIdempotencia, MensajeOutbox.LongitudMaximaClaveIdempotencia) ||
                !CanonicalIdentifier(candidate.TipoEvento, MensajeOutbox.LongitudMaximaTipoEvento) ||
                !ValidPayload(candidate.PayloadJson) ||
                !seenKeys.Add(candidate.ClaveIdempotencia))
                throw new InvalidOperationException("OUTBOX_DUPLICATE_CLAIM");
            snapshots.Add(new ClaimSnapshot(candidate, candidate.Id, candidate.Intentos,
                candidate.ProcesandoDesdeUtc, candidate.EventoId, candidate.TipoEvento,
                candidate.ClaveIdempotencia, candidate.PayloadJson));
        }

        var delivered = 0;
        var retries = 0;
        var deadLetters = 0;
        var stale = 0;

        foreach (var claim in snapshots)
        {
            cancellationToken.ThrowIfCancellationRequested();
            claim.RequireCurrent(authorizedTenantId);

            try
            {
                // The transport can fail after the receiver accepted the event.
                // Only a *transport* failure schedules a retry/dead letter.
                await transport.SendAsync(
                    authorizedTenantId, claim.EventoId, claim.TipoEvento,
                    claim.PayloadJson, claim.ClaveIdempotencia, cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                // Existing stale-claim recovery owns the retry; never false-ACK.
                throw;
            }
            catch (Exception)
            {
                cancellationToken.ThrowIfCancellationRequested();
                claim.RequireCurrent(authorizedTenantId);
                bool terminal = claim.Attempt >= maximumAttempts;
                bool persisted = await repository.RegistrarFalloAsync(
                    authorizedTenantId, claim.Id, claim.Attempt,
                    "OUTBOX_TRANSPORT_FAILURE", nowUtc, nowUtc.Add(retryDelay),
                    terminal, cancellationToken);
                // Settlement may already be durable; cancellation never starts a second write.
                cancellationToken.ThrowIfCancellationRequested();
                if (!persisted)
                    stale++;
                else if (terminal)
                    deadLetters++;
                else
                    retries++;
                continue;
            }

            // ACK is a separate SQL operation after an external side effect.
            // If SQL throws, its outcome is unknown. Never mistake that for a
            // transport failure or schedule an immediate duplicate delivery.
            // Preserve the durable claim for CAS/stale recovery and let the
            // downstream consumer deduplicate by tenant/idempotency key.
            cancellationToken.ThrowIfCancellationRequested();
            claim.RequireCurrent(authorizedTenantId);
            var confirmed = await repository.MarcarEntregadoAsync(
                authorizedTenantId, claim.Id, claim.Attempt, nowUtc, cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (confirmed)
                delivered++;
            else
                stale++;
        }
        cancellationToken.ThrowIfCancellationRequested();
        return new BatchResult(snapshots.Count, delivered, retries, deadLetters, stale);
    }

    // The repository returns mutable entities. Never settle a different row or
    // attempt if an adapter changes the claim while the effect is outstanding.
    private sealed record ClaimSnapshot(MensajeOutbox Message, int Id, int Attempt,
        DateTime? ProcessingSinceUtc, Guid EventoId, string TipoEvento,
        string ClaveIdempotencia, string PayloadJson)
    {
        public void RequireCurrent(int tenantId)
        {
            if (Message.EmpresaId != tenantId || Message.Id != Id ||
                Message.Intentos != Attempt || Message.ProcesandoDesdeUtc != ProcessingSinceUtc ||
                Message.Estado != EstadoMensajeOutbox.Procesando ||
                Message.EventoId != EventoId || Message.TipoEvento != TipoEvento ||
                Message.ClaveIdempotencia != ClaveIdempotencia || Message.PayloadJson != PayloadJson)
                throw new InvalidOperationException("OUTBOX_CLAIM_IDENTITY_CHANGED");
        }
    }
}
