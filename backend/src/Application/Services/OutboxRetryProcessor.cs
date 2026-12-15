using System.Text.Json;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public interface IOutboxEffectDispatcher
{
    /// <summary>
    /// Ejecuta el efecto externo usando la identidad durable del mensaje. La
    /// implementación concreta debe propagar ClaveIdempotencia al proveedor.
    /// </summary>
    Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default);
}

public sealed record OutboxRetryProcessorOptions(
    int BatchSize = 50,
    int MaxAttempts = OutboxRetryPolicy.MaximoIntentosPredeterminado,
    TimeSpan? BaseDelay = null,
    TimeSpan? MaxDelay = null,
    TimeSpan? StaleClaimAfter = null,
    double JitterRatio = 0.20)
{
    public OutboxRetryProcessorOptions Validar()
    {
        var demoraBase = BaseDelay ?? OutboxRetryPolicy.DemoraBasePredeterminada;
        var demoraMaxima = MaxDelay ?? OutboxRetryPolicy.DemoraMaximaPredeterminada;
        var stale = StaleClaimAfter ?? TimeSpan.FromMinutes(10);

        if (BatchSize is <= 0 or > 200)
            throw new InvalidOperationException("Outbox:BatchSize debe estar entre 1 y 200.");
        if (MaxAttempts is <= 0 or > OutboxRetryPolicy.MaximoIntentosPermitido)
            throw new InvalidOperationException($"Outbox:MaxAttempts debe estar entre 1 y {OutboxRetryPolicy.MaximoIntentosPermitido}.");
        if (demoraBase <= TimeSpan.Zero)
            throw new InvalidOperationException("Outbox:BaseDelay debe ser mayor que cero.");
        if (demoraMaxima < demoraBase || demoraMaxima > OutboxRetryPolicy.DemoraMaximaPermitida)
            throw new InvalidOperationException("Outbox:MaxDelay debe ser mayor o igual que BaseDelay y no exceder siete días.");
        if (stale <= TimeSpan.Zero)
            throw new InvalidOperationException("Outbox:StaleClaimAfter debe ser mayor que cero.");
        if (!double.IsFinite(JitterRatio) || JitterRatio is < 0 or > 1)
            throw new InvalidOperationException("Outbox:JitterRatio debe estar entre 0 y 1.");

        return this with
        {
            BaseDelay = demoraBase,
            MaxDelay = demoraMaxima,
            StaleClaimAfter = stale
        };
    }
}

public sealed record OutboxRetryBatchResult(
    int StaleRecuperados,
    int Reclamados,
    int Entregados,
    int Reprogramados,
    int DeadLetter,
    int Supersedidos);

/// <summary>
/// Procesa un lote tenant-bound. No contiene scheduler/HostedService: la etapa
/// de ejecución programada puede invocarlo sin acoplar Application a un proveedor
/// externo. Cada transición queda protegida por empresa + id + intento esperado.
/// </summary>
public sealed class OutboxRetryProcessor
{
    private const string AuditEntidad = "MensajeOutbox";
    private const string PresupuestoAgotado = "RETRY_BUDGET_EXHAUSTED_RECONCILIATION_REQUIRED";

    private readonly IMensajeOutboxRepository _repository;
    private readonly OutboxRetryProcessorOptions _options;
    private readonly OutboxRetryPolicy _policy;
    private readonly Func<double> _jitterSample;
    private readonly IAuditoriaService? _auditoria;

    public OutboxRetryProcessor(
        IMensajeOutboxRepository repository,
        OutboxRetryProcessorOptions options,
        Func<double>? jitterSample = null,
        IAuditoriaService? auditoria = null)
    {
        _repository = repository ?? throw new ArgumentNullException(nameof(repository));
        _options = (options ?? throw new ArgumentNullException(nameof(options))).Validar();
        _policy = new OutboxRetryPolicy(
            _options.MaxAttempts,
            _options.BaseDelay,
            _options.MaxDelay,
            _options.JitterRatio);
        _jitterSample = jitterSample ?? Random.Shared.NextDouble;
        _auditoria = auditoria;
    }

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

    public async Task<OutboxRetryBatchResult> ProcesarLoteAsync(
        int empresaId,
        DateTime ahoraUtc,
        IOutboxEffectDispatcher dispatcher,
        CancellationToken cancellationToken = default)
    {
        if (empresaId <= 0)
            throw new ArgumentOutOfRangeException(nameof(empresaId));
        if (ahoraUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("La fecha debe expresarse en UTC.", nameof(ahoraUtc));
        ArgumentNullException.ThrowIfNull(dispatcher);
        cancellationToken.ThrowIfCancellationRequested();

        // Validate both windows before any durable recovery/claim or external
        // effect. An overflow discovered after dispatch would strand the claim.
        if (ahoraUtc.Ticks < _options.StaleClaimAfter!.Value.Ticks ||
            DateTime.MaxValue.Ticks - ahoraUtc.Ticks < _options.MaxDelay!.Value.Ticks)
            throw new ArgumentOutOfRangeException(nameof(ahoraUtc),
                "La ventana de recuperacion o reintento excede el rango de DateTime.");

        var staleAntes = ahoraUtc - _options.StaleClaimAfter!.Value;
        var staleRecuperados = await _repository.RecuperarProcesandoStaleAsync(
            empresaId,
            staleAntes,
            ahoraUtc,
            _options.BatchSize,
            cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();

        var mensajes = await _repository.ClaimDisponiblesAsync(
            empresaId,
            ahoraUtc,
            _options.BatchSize,
            cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();

        // No confiar en el tamaño devuelto por el adaptador: la cuota del lote
        // debe aplicarse antes de cualquier efecto externo.
        if (mensajes is null || mensajes.Count > _options.BatchSize)
            throw new InvalidOperationException("El lote outbox es inválido o supera el límite autorizado.");

        // Defensa de salida: incluso si un repositorio/worker devuelve por
        // error un claim de B al procesar A, nunca enviar efectos externos ni
        // confirmar/reprogramar filas con una autoridad tenant distinta.
        // Se verifica TODO el lote antes del primer dispatch para evitar
        // entregas parciales cuando el último elemento pertenece a B.
        if (mensajes.Any(mensaje => mensaje is null || mensaje.EmpresaId != empresaId))
            throw new InvalidOperationException(
                "El lote outbox contiene mensajes fuera de la empresa autorizada.");

        // Fail closed antes del primer efecto si un adaptador retorna claims repetidos.
        var filasReclamadas = new HashSet<int>();
        var eventosReclamados = new HashSet<Guid>();
        var clavesReclamadas = new HashSet<string>(StringComparer.Ordinal);
        var claims = new List<ClaimIdentity>(mensajes.Count);
        foreach (var mensaje in mensajes)
        {
            if (mensaje.Estado != EstadoMensajeOutbox.Procesando ||
                mensaje.Intentos <= 0 || mensaje.ProcesandoDesdeUtc is null)
                throw new InvalidOperationException("El lote outbox contiene una reclamación inválida.");

            if (mensaje.Id <= 0 || !filasReclamadas.Add(mensaje.Id) ||
                mensaje.EventoId == Guid.Empty ||
                !CanonicalIdentifier(mensaje.ClaveIdempotencia, MensajeOutbox.LongitudMaximaClaveIdempotencia) ||
                !CanonicalIdentifier(mensaje.TipoEvento, MensajeOutbox.LongitudMaximaTipoEvento) ||
                !ValidPayload(mensaje.PayloadJson) ||
                !eventosReclamados.Add(mensaje.EventoId) ||
                !clavesReclamadas.Add(mensaje.ClaveIdempotencia))
            {
                throw new InvalidOperationException(
                    "El lote outbox contiene identidades duplicadas o invalidas.");
            }
            claims.Add(new ClaimIdentity(mensaje, mensaje.Id, mensaje.Intentos,
                mensaje.ProcesandoDesdeUtc, mensaje.CorrelationId, mensaje.EventoId,
                mensaje.TipoEvento, mensaje.ClaveIdempotencia, mensaje.PayloadJson));
        }

        var entregados = 0;
        var reprogramados = 0;
        var deadLetter = 0;
        var supersedidos = 0;

        foreach (var claim in claims)
        {
            cancellationToken.ThrowIfCancellationRequested();
            claim.RequireCurrent(empresaId);

            // La recuperación stale conserva los intentos y el claim siguiente
            // incrementa el contador. Si el presupuesto ya se agotó (p.ej. ACK
            // incierto del último intento), no ejecutar un efecto adicional.
            // DeadLetter conserva la intención para reconciliación: no es ACK
            // ni prueba de fallo del proveedor. Solo el intento vigente cambia.
            if (claim.Intentos > _options.MaxAttempts)
            {
                var agotadoConfirmado = await _repository.RegistrarFalloAsync(
                    empresaId,
                    claim.Id,
                    claim.Intentos,
                    PresupuestoAgotado,
                    ahoraUtc,
                    ahoraUtc,
                    true,
                    cancellationToken);
                cancellationToken.ThrowIfCancellationRequested();
                if (agotadoConfirmado)
                {
                    deadLetter++;
                    await AuditarSeguroAsync(
                        "OUTBOX_RETRY_DEAD_LETTER",
                        empresaId,
                        claim,
                        PresupuestoAgotado,
                        cancellationToken);
                }
                else
                {
                    supersedidos++;
                    await AuditarSeguroAsync(
                        "OUTBOX_RETRY_SUPERSEDED",
                        empresaId,
                        claim,
                        "CLAIM_SUPERSEDED",
                        cancellationToken);
                }
                continue;
            }

            try
            {
                await dispatcher.DispatchAsync(claim.Message, cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch
            {
                // A transport may observe cancellation but return an ordinary
                // failure. Leave the durable claim for stale recovery, not NACK.
                cancellationToken.ThrowIfCancellationRequested();
                claim.RequireCurrent(empresaId);
                // No persistimos Exception.Message, payload ni datos del proveedor.
                // La auditoria SEC_AUDIT usa exclusivamente campos allow-listed.
                var decision = _policy.EvaluarDespuesDeFallo(
                    claim.Intentos,
                    ahoraUtc,
                    _jitterSample());
                cancellationToken.ThrowIfCancellationRequested();
                claim.RequireCurrent(empresaId);
                var falloConfirmado = await _repository.RegistrarFalloAsync(
                    empresaId,
                    claim.Id,
                    claim.Intentos,
                    "DELIVERY_FAILED",
                    ahoraUtc,
                    decision.DisponibleDesdeUtc ?? ahoraUtc,
                    decision.DeadLetter,
                    cancellationToken);
                cancellationToken.ThrowIfCancellationRequested();

                if (!falloConfirmado)
                {
                    supersedidos++;
                    await AuditarSeguroAsync(
                        "OUTBOX_RETRY_SUPERSEDED",
                        empresaId,
                        claim,
                        "CLAIM_SUPERSEDED",
                        cancellationToken);
                    continue;
                }

                if (decision.DeadLetter)
                {
                    deadLetter++;
                    await AuditarSeguroAsync(
                        "OUTBOX_RETRY_DEAD_LETTER",
                        empresaId,
                        claim,
                        "DEAD_LETTER",
                        cancellationToken);
                }
                else
                {
                    reprogramados++;
                    await AuditarSeguroAsync(
                        "OUTBOX_RETRY_RESCHEDULED",
                        empresaId,
                        claim,
                        "DELIVERY_FAILED",
                        cancellationToken);
                }
                continue;
            }

            // El efecto externo ya pudo ocurrir. Un error de ACK no es un fallo
            // de entrega: conservar el claim durable y propagar el resultado incierto.
            // If a provider completed after cancellation, its result may be
            // ambiguous. Do not initiate a new ACK with a cancelled caller.
            cancellationToken.ThrowIfCancellationRequested();
            claim.RequireCurrent(empresaId);
            var confirmado = await _repository.MarcarEntregadoAsync(
                empresaId,
                claim.Id,
                claim.Intentos,
                ahoraUtc,
                cancellationToken);
            // An ACK may have committed even when the caller stops waiting.
            // Do not turn that cancellation into an extra delivery or NACK.
            cancellationToken.ThrowIfCancellationRequested();
            if (confirmado)
            {
                entregados++;
                await AuditarSeguroAsync(
                    "OUTBOX_RETRY_DELIVERED",
                    empresaId,
                    claim,
                    "DELIVERED",
                    cancellationToken);
            }
            else
            {
                supersedidos++;
                await AuditarSeguroAsync(
                    "OUTBOX_RETRY_SUPERSEDED",
                    empresaId,
                    claim,
                    "CLAIM_SUPERSEDED",
                    cancellationToken);
            }
        }

        cancellationToken.ThrowIfCancellationRequested();
        return new OutboxRetryBatchResult(
            staleRecuperados,
            claims.Count,
            entregados,
            reprogramados,
            deadLetter,
            supersedidos);
    }

    // The dispatcher receives a mutable entity. Never settle a different row or
    // attempt if the adapter changes it, even within the authorized tenant.
    private sealed record ClaimIdentity(MensajeOutbox Message, int Id, int Intentos,
        DateTime? ProcesandoDesdeUtc, string? CorrelationId, Guid EventoId,
        string TipoEvento, string ClaveIdempotencia, string PayloadJson)
    {
        public void RequireCurrent(int empresaId)
        {
            if (Message.EmpresaId != empresaId || Message.Id != Id ||
                Message.Intentos != Intentos || Message.ProcesandoDesdeUtc != ProcesandoDesdeUtc ||
                Message.Estado != EstadoMensajeOutbox.Procesando ||
                Message.EventoId != EventoId || Message.TipoEvento != TipoEvento ||
                Message.ClaveIdempotencia != ClaveIdempotencia || Message.PayloadJson != PayloadJson ||
                Message.CorrelationId != CorrelationId)
                throw new InvalidOperationException("La identidad de la reclamación outbox cambió durante el despacho.");
        }
    }

    private async Task AuditarSeguroAsync(
        string accion,
        int empresaId,
        ClaimIdentity claim,
        string resultado,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (_auditoria is null)
            return;

        // SEC_AUDIT: allow-list estricta. Nunca payload, ClaveIdempotencia,
        // Exception.Message ni datos del proveedor en la evidencia de auditoria.
        var detalle = new
        {
            // Se conservan los aliases historicos y se agregan los nombres
            // canonicos exigidos por la evidencia N7.3 para reconstruccion.
            EmpresaId = empresaId,
            MensajeId = claim.Id,
            TenantId = empresaId,
            OutboxId = claim.Id,
            CorrelationId = claim.CorrelationId,
            Intento = claim.Intentos,
            Resultado = resultado,
            Error = resultado == PresupuestoAgotado
                ? PresupuestoAgotado
                : resultado is "DEAD_LETTER" or "DELIVERY_FAILED"
                    ? "DELIVERY_FAILED"
                    : null
        };

        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            await _auditoria.RegistrarAsync(
                ModuloSistema.Auditoria,
                AccionPermiso.Actualizar,
                accion,
                claim.Id,
                AuditEntidad,
                valoresNuevos: detalle,
                resultado: resultado);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch
        {
            // La observabilidad no puede reabrir una entrega ya confirmada ni
            // convertir un audit outage en un reenvio duplicado.
        }
        cancellationToken.ThrowIfCancellationRequested();
    }
}
