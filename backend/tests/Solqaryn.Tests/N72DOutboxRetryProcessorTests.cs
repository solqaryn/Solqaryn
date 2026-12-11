using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class N72DOutboxRetryProcessorTests
{
    private static readonly DateTime AhoraUtc = new(2026, 9, 13, 10, 45, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Procesa_Stale_Antes_De_Claim_Y_Confirma_Entrega()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje) { StaleResult = 1 };
        var processor = new OutboxRetryProcessor(
            repo,
            new OutboxRetryProcessorOptions(StaleClaimAfter: TimeSpan.FromMinutes(7)),
            () => 0.5);

        var result = await processor.ProcesarLoteAsync(7, AhoraUtc, new SuccessDispatcher());

        Assert.Equal(new[] { "recover", "claim", "delivered" }, repo.Calls);
        Assert.Equal(1, result.StaleRecuperados);
        Assert.Equal(1, result.Reclamados);
        Assert.Equal(1, result.Entregados);
        Assert.Equal(AhoraUtc.AddMinutes(-7), repo.StaleBefore);
    }

    [Fact]
    public async Task Fallo_No_Persiste_Mensaje_De_Excepcion_Y_Reprograma_Con_Backoff()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje);
        var processor = new OutboxRetryProcessor(
            repo,
            new OutboxRetryProcessorOptions(JitterRatio: 0),
            () => 0.5);

        var result = await processor.ProcesarLoteAsync(
            7,
            AhoraUtc,
            new ThrowingDispatcher("provider-secret-payload"));

        Assert.Equal("DELIVERY_FAILED", repo.LastSafeError);
        Assert.DoesNotContain("provider-secret", repo.LastSafeError, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(AhoraUtc.AddSeconds(5), repo.LastAvailableAt);
        Assert.False(repo.LastDeadLetter);
        Assert.Equal(1, result.Reprogramados);
    }

    [Fact]
    public async Task MaximoIntentos_Confirma_DeadLetter()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje);
        var processor = new OutboxRetryProcessor(
            repo,
            new OutboxRetryProcessorOptions(MaxAttempts: 1),
            () => 0.5);

        var result = await processor.ProcesarLoteAsync(7, AhoraUtc, new ThrowingDispatcher("boom"));

        Assert.True(repo.LastDeadLetter);
        Assert.Equal(AhoraUtc, repo.LastAvailableAt);
        Assert.Equal(1, result.DeadLetter);
        Assert.Equal(0, result.Reprogramados);
    }

    [Fact]
    public async Task Ack_Incierto_No_Registra_Fallo_Ni_Continua_Despachando()
    {
        var primero = CrearClaimed();
        var segundo = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-2",
            creadoEnUtc: AhoraUtc.AddMinutes(-2));
        segundo.Id = 102;
        segundo.MarcarProcesando(AhoraUtc);
        var repo = new FakeRepository(primero, segundo) { AckError = true };
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Equal(1, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim", "delivered" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    [Fact]
    public async Task Claim_Supersedido_No_Se_Contabiliza_Como_Entrega()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje) { ConfirmOutcome = false };
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);

        var result = await processor.ProcesarLoteAsync(7, AhoraUtc, new SuccessDispatcher());

        Assert.Equal(0, result.Entregados);
        Assert.Equal(1, result.Supersedidos);
    }

    [Fact]
    public async Task Lote_Con_Mensaje_De_Otra_Empresa_No_Despacha_Ni_Confirma_Nada()
    {
        var mensajeA = CrearClaimed();
        var mensajeB = MensajeOutbox.Crear(
            8,
            "inventario.no-debe-despacharse",
            "{\"empresa\":\"B\"}",
            "idem-tenant-b",
            creadoEnUtc: AhoraUtc.AddMinutes(-1));
        mensajeB.Id = 102;
        mensajeB.MarcarProcesando(AhoraUtc);

        // A primero y B después: validar el lote completo evita incluso
        // el efecto externo de A cuando se detecta un claim contaminado.
        var mensajeC = MensajeOutbox.Crear(
            9,
            "inventario.no-debe-despacharse",
            "{\"empresa\":\"C\"}",
            "idem-tenant-c",
            creadoEnUtc: AhoraUtc.AddMinutes(-1));
        mensajeC.Id = 103;
        mensajeC.MarcarProcesando(AhoraUtc);

        // Con tres tenants, ninguno del lote contaminado puede despacharse.
        var repo = new FakeRepository(mensajeA, mensajeB, mensajeC);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(
            repo, new OutboxRetryProcessorOptions(), () => 0.5);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Contains("fuera de la empresa", error.Message, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(0, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    [Fact]
    public async Task Claim_Duplicado_No_Despacha_Ningun_Efecto()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje, mensaje);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));
        Assert.Equal(0, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
    }

    [Fact]
    public async Task Clave_Compartida_En_Eventos_Distintos_No_Despacha_Nada()
    {
        var primero = CrearClaimed();
        var segundo = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-1",
            creadoEnUtc: AhoraUtc.AddMinutes(-2));
        segundo.Id = 102;
        segundo.MarcarProcesando(AhoraUtc);
        Assert.NotEqual(primero.EventoId, segundo.EventoId);

        var repo = new FakeRepository(primero, segundo);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));
        Assert.Equal(0, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
    }

    [Fact]
    public async Task Eventos_Y_Claves_Unicos_Se_Despachan_Exactamente_Una_Vez()
    {
        var primero = CrearClaimed();
        var segundo = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-2",
            creadoEnUtc: AhoraUtc.AddMinutes(-2));
        segundo.Id = 102;
        segundo.MarcarProcesando(AhoraUtc);

        var repo = new FakeRepository(primero, segundo);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);
        var resultado = await processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher);
        Assert.Equal(2, resultado.Entregados);
        Assert.Equal(2, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim", "delivered", "delivered" }, repo.Calls);
    }

    [Fact]
    public async Task Lote_Superior_Al_Limite_No_Despacha_Ningun_Efecto()
    {
        var primero = CrearClaimed();
        var segundo = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-2",
            creadoEnUtc: AhoraUtc.AddMinutes(-2));
        segundo.Id = 102;
        segundo.MarcarProcesando(AhoraUtc);
        var repo = new FakeRepository(primero, segundo);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(BatchSize: 1));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Equal(0, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    [Fact]
    public async Task Lote_Con_Fila_Sin_Reclamacion_No_Despacha_Ningun_Efecto()
    {
        var primero = CrearClaimed();
        var pendiente = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-2",
            creadoEnUtc: AhoraUtc.AddMinutes(-2));
        pendiente.Id = 102;
        var repo = new FakeRepository(primero, pendiente);
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Equal(0, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    [Fact]
    public void Configuracion_Invalida_Falla_Cerrado()
    {
        var repo = new FakeRepository();

        Assert.Throws<InvalidOperationException>(() =>
            new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(BatchSize: 0)));
        Assert.Throws<InvalidOperationException>(() =>
            new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(MaxAttempts: 0)));
        Assert.Throws<InvalidOperationException>(() =>
            new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(StaleClaimAfter: TimeSpan.Zero)));
        Assert.Throws<InvalidOperationException>(() =>
            new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(JitterRatio: 1.1)));

        foreach (var invalido in new[] { double.NaN, double.PositiveInfinity, double.NegativeInfinity })
        {
            Assert.Throws<InvalidOperationException>(() =>
                new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(JitterRatio: invalido)));
            Assert.Throws<ArgumentOutOfRangeException>(() => new OutboxRetryPolicy(jitterRatio: invalido));
            Assert.Throws<ArgumentOutOfRangeException>(() =>
                new OutboxRetryPolicy().EvaluarDespuesDeFallo(1, AhoraUtc, invalido));
        }
        Assert.Empty(repo.Calls);
        Assert.True(new OutboxRetryPolicy().EvaluarDespuesDeFallo(1, AhoraUtc, 0.5).DebeReintentar);
    }

    [Fact]
    public async Task Cancelacion_No_Se_Convierte_En_Fallo()
    {
        var mensaje = CrearClaimed();
        var repo = new FakeRepository(mensaje);
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);
        using var cts = new CancellationTokenSource();
        cts.Cancel();

        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, new SuccessDispatcher(), cts.Token));

        Assert.Null(repo.LastSafeError);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Cancelacion_Durante_Envio_No_Escribe_Ack_Ni_Nack(bool throwAfterCancel)
    {
        var repo = new FakeRepository(CrearClaimed());
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(), () => 0.5);
        using var cts = new CancellationTokenSource();
        var dispatcher = new CancellingDispatcher(cts, throwAfterCancel);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher, cts.Token));

        Assert.Equal(1, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    [Fact]
    public async Task Ventanas_Utc_Inrepresentables_No_Tocan_Repositorio_Ni_Proveedor()
    {
        var repo = new FakeRepository(CrearClaimed());
        var dispatcher = new CountingDispatcher();
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions());

        foreach (var instant in new[] {
            DateTime.SpecifyKind(DateTime.MinValue.AddTicks(1), DateTimeKind.Utc),
            DateTime.SpecifyKind(DateTime.MaxValue.AddTicks(-1), DateTimeKind.Utc) })
        {
            await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
                processor.ProcesarLoteAsync(7, instant, dispatcher));
        }

        var oversizedStale = new OutboxRetryProcessor(repo,
            new OutboxRetryProcessorOptions(StaleClaimAfter: TimeSpan.MaxValue));
        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
            oversizedStale.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Empty(repo.Calls);
        Assert.Equal(0, dispatcher.Calls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Despachador_Que_Cambia_Id_No_Confirma_Ni_Reprograma(bool falla)
    {
        var own = CrearClaimed();
        own.Id = 17;
        var other = MensajeOutbox.Crear(7, "inventario.cambiado", "{}", "idem-other",
            creadoEnUtc: AhoraUtc.AddMinutes(-1));
        other.Id = 18;
        other.MarcarProcesando(AhoraUtc);
        var repo = new FakeRepository(own, other);
        var dispatcher = new MutatingDispatcher(other.Id, falla);
        var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            processor.ProcesarLoteAsync(7, AhoraUtc, dispatcher));

        Assert.Equal(1, dispatcher.Calls);
        Assert.Equal(new[] { "recover", "claim" }, repo.Calls);
        Assert.Null(repo.LastSafeError);
    }

    private sealed class MutatingDispatcher(int targetId, bool fail) : IOutboxEffectDispatcher
    {
        public int Calls { get; private set; }
        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default)
        {
            Calls++;
            mensaje.Id = targetId;
            return fail ? Task.FromException(new TimeoutException("UNCERTAIN_ACCEPTANCE")) : Task.CompletedTask;
        }
    }

    private sealed class CancellingDispatcher(CancellationTokenSource cancellation, bool throwAfterCancel)
        : IOutboxEffectDispatcher
    {
        public int Calls { get; private set; }

        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default)
        {
            Calls++;
            cancellation.Cancel();
            return throwAfterCancel
                ? Task.FromException(new TimeoutException("UNCERTAIN_ACCEPTANCE"))
                : Task.CompletedTask;
        }
    }

    private static MensajeOutbox CrearClaimed()
    {
        var mensaje = MensajeOutbox.Crear(
            7,
            "inventario.cambiado",
            "{\"safe\":true}",
            "idem-1",
            creadoEnUtc: AhoraUtc.AddMinutes(-1));
        mensaje.Id = 101;
        mensaje.MarcarProcesando(AhoraUtc);
        return mensaje;
    }

    private sealed class SuccessDispatcher : IOutboxEffectDispatcher
    {
        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;
    }

    private sealed class CountingDispatcher : IOutboxEffectDispatcher
    {
        public int Calls { get; private set; }

        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default)
        {
            Calls++;
            return Task.CompletedTask;
        }
    }

    private sealed class ThrowingDispatcher : IOutboxEffectDispatcher
    {
        private readonly string _message;
        public ThrowingDispatcher(string message) => _message = message;
        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default) =>
            Task.FromException(new InvalidOperationException(_message));
    }

    private sealed class FakeRepository : IMensajeOutboxRepository
    {
        private readonly IReadOnlyList<MensajeOutbox> _claimed;

        public FakeRepository(params MensajeOutbox[] claimed) => _claimed = claimed;

        public List<string> Calls { get; } = new();
        public int StaleResult { get; init; }
        public DateTime? StaleBefore { get; private set; }
        public bool ConfirmOutcome { get; init; } = true;
        public bool AckError { get; init; }
        public string? LastSafeError { get; private set; }
        public DateTime? LastAvailableAt { get; private set; }
        public bool LastDeadLetter { get; private set; }

        public Task AddAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<MensajeOutbox?> GetByEventoIdAsync(int empresaId, Guid eventoId, CancellationToken cancellationToken = default) => Task.FromResult<MensajeOutbox?>(null);
        public Task<bool> ExisteClaveIdempotenciaAsync(int empresaId, string claveIdempotencia, CancellationToken cancellationToken = default) => Task.FromResult(false);

        public Task<IReadOnlyList<MensajeOutbox>> ClaimDisponiblesAsync(int empresaId, DateTime ahoraUtc, int maximoMensajes, CancellationToken cancellationToken = default)
        {
            Calls.Add("claim");
            return Task.FromResult(_claimed);
        }

        public Task<int> RecuperarProcesandoStaleAsync(int empresaId, DateTime staleAntesUtc, DateTime ahoraUtc, int maximoMensajes, CancellationToken cancellationToken = default)
        {
            Calls.Add("recover");
            StaleBefore = staleAntesUtc;
            return Task.FromResult(StaleResult);
        }

        public Task<bool> MarcarEntregadoAsync(int empresaId, int mensajeId, int intentoEsperado, DateTime ahoraUtc, CancellationToken cancellationToken = default)
        {
            Calls.Add("delivered");
            if (AckError) return Task.FromException<bool>(new InvalidOperationException("ACK incierto"));
            return Task.FromResult(ConfirmOutcome);
        }

        public Task<bool> RegistrarFalloAsync(int empresaId, int mensajeId, int intentoEsperado, string errorSeguro, DateTime ahoraUtc, DateTime disponibleDesdeUtc, bool deadLetter, CancellationToken cancellationToken = default)
        {
            Calls.Add("failed");
            LastSafeError = errorSeguro;
            LastAvailableAt = disponibleDesdeUtc;
            LastDeadLetter = deadLetter;
            return Task.FromResult(ConfirmOutcome);
        }
    }
}
