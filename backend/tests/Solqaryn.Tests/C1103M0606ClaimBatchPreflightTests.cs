using Moq;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>
/// Adversarial repository-contract tests for C11-03.M06.06.
/// The existing MySQL 8.4 tests cover genuine persistence; these tests inject
/// a defective claim adapter to verify pre-delivery fail-closed behavior.
/// </summary>
public sealed class C1103M0606ClaimBatchPreflightTests
{
    [Fact]
    public async Task ForeignTenantInSecondClaimNeverDeliversFirstTenant()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var own = MensajeOutbox.Crear(17, "outbox.event", "{\"tenant\":\"A\"}",
            "c1103-preflight-A", creadoEnUtc: now.AddMinutes(-2));
        var foreign = MensajeOutbox.Crear(18, "outbox.event", "{\"tenant\":\"B\"}",
            "c1103-preflight-B", creadoEnUtc: now.AddMinutes(-2));
        own.Id = 101;
        own.MarcarProcesando(now);
        foreign.Id = 102;
        foreign.MarcarProcesando(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { own, foreign });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        var worker = new C1103OutboxIsolatedRelayWorker(
            repository.Object, transport.Object);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 2, 3, TimeSpan.FromMinutes(1)));
        Assert.Equal("OUTBOX_CROSS_TENANT_OR_INVALID_CLAIM", error.Message);
        transport.VerifyNoOtherCalls();
        repository.Verify(x => x.MarcarEntregadoAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
        repository.Verify(x => x.RegistrarFalloAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<string>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(),
            It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task OversizedRepositoryClaimFailsBeforeAnyDelivery()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var first = MensajeOutbox.Crear(17, "outbox.event", "{}",
            "c1103-batch-1", creadoEnUtc: now.AddMinutes(-2));
        var second = MensajeOutbox.Crear(17, "outbox.event", "{}",
            "c1103-batch-2", creadoEnUtc: now.AddMinutes(-2));
        first.Id = 101;
        first.MarcarProcesando(now);
        second.Id = 102;
        second.MarcarProcesando(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { first, second });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        var worker = new C1103OutboxIsolatedRelayWorker(
            repository.Object, transport.Object);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1)));
        Assert.Equal("OUTBOX_CLAIM_INVALID_BATCH", error.Message);
        transport.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task SqlAckExceptionAfterExternalAcceptanceNeverSchedulesTransportRetry()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}",
            "c1103-ack-unknown", creadoEnUtc: now.AddMinutes(-2));
        own.Id = 101;
        own.MarcarProcesando(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { own });
        repository.Setup(x => x.MarcarEntregadoAsync(
                17, own.Id, own.Intentos, now, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("SQL_ACK_RESULT_UNKNOWN"));
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        transport.Setup(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
                own.PayloadJson, own.ClaveIdempotencia, It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1)));
        Assert.Equal("SQL_ACK_RESULT_UNKNOWN", error.Message);
        transport.Verify(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
            own.PayloadJson, own.ClaveIdempotencia, It.IsAny<CancellationToken>()), Times.Once);
        repository.Verify(x => x.RegistrarFalloAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<string>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(),
            It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task TrueTransportTimeoutStillSchedulesSanitizedRetryOnce()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}",
            "c1103-transport-timeout", creadoEnUtc: now.AddMinutes(-2));
        own.Id = 101;
        own.MarcarProcesando(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { own });
        repository.Setup(x => x.RegistrarFalloAsync(
                17, own.Id, own.Intentos, "OUTBOX_TRANSPORT_FAILURE",
                now, now.AddMinutes(1), false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        transport.Setup(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
                own.PayloadJson, own.ClaveIdempotencia, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("SECRET_NEVER_PERSIST"));

        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var result = await worker.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1));
        Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(1, 0, 1, 0, 0), result);
        repository.Verify(x => x.RegistrarFalloAsync(
            17, own.Id, own.Intentos, "OUTBOX_TRANSPORT_FAILURE",
            now, now.AddMinutes(1), false, It.IsAny<CancellationToken>()), Times.Once);
        repository.Verify(x => x.MarcarEntregadoAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task AlreadyDeliveredRepositoryClaimFailsClosedBeforeTransport()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var delivered = MensajeOutbox.Crear(17, "outbox.event", "{}",
            "c1103-preflight-delivered", creadoEnUtc: now.AddMinutes(-2));
        delivered.Id = 101;
        delivered.MarcarProcesando(now);
        delivered.MarcarEntregado(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { delivered });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);

        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1)));

        Assert.Equal("OUTBOX_CROSS_TENANT_OR_INVALID_CLAIM", error.Message);
        transport.VerifyNoOtherCalls();
        repository.Verify(x => x.MarcarEntregadoAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task DuplicateTenantIdempotencyInClaimBatchNeverSendsFirstMessage()
    {
        var now = new DateTime(2026, 11, 22, 0, 0, 0, DateTimeKind.Utc);
        var first = MensajeOutbox.Crear(17, "outbox.first", "{}",
            "c1103-repeated-key", creadoEnUtc: now.AddMinutes(-2));
        var second = MensajeOutbox.Crear(17, "outbox.second", "{}",
            "c1103-repeated-key", creadoEnUtc: now.AddMinutes(-2));
        first.Id = 101;
        first.MarcarProcesando(now);
        second.Id = 102;
        second.MarcarProcesando(now);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { first, second });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);

        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 2, 3, TimeSpan.FromMinutes(1)));

        Assert.Equal("OUTBOX_DUPLICATE_CLAIM", error.Message);
        transport.VerifyNoOtherCalls();
        repository.Verify(x => x.RegistrarFalloAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<string>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(),
            It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ClaimedEventAboveConfiguredRetryLimitCannotSendAnyEventInBatch()
    {
        var now = new DateTime(2026, 11, 23, 0, 0, 0, DateTimeKind.Utc);
        var ordinary = MensajeOutbox.Crear(17, "outbox.allowed", "{}",
            "c1103-retry-limit-valid", creadoEnUtc: now.AddMinutes(-5));
        ordinary.Id = 101;
        ordinary.MarcarProcesando(now);

        // The run's retry policy was reduced from 3 to 1. A repository
        // claim can still return a previously retried event; it must not
        // trigger another external side effect even if an earlier row is valid.
        var overLimit = MensajeOutbox.Crear(17, "outbox.overlimit", "{}",
            "c1103-retry-limit-exhausted", creadoEnUtc: now.AddMinutes(-5));
        overLimit.Id = 102;
        overLimit.MarcarProcesando(now.AddMinutes(-4));
        overLimit.RegistrarFallo("TRANSIENT", now.AddMinutes(-4),
            now.AddMinutes(-3), 3);
        overLimit.MarcarProcesando(now.AddMinutes(-2));
        Assert.Equal(2, overLimit.Intentos);

        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { ordinary, overLimit });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 2, 1, TimeSpan.FromMinutes(1)));
        Assert.Equal("OUTBOX_CROSS_TENANT_OR_INVALID_CLAIM", error.Message);
        transport.VerifyNoOtherCalls();
        repository.Verify(x => x.MarcarEntregadoAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
        repository.Verify(x => x.RegistrarFalloAsync(
            It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<string>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(),
            It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }


    // The repository contract returns durable rows, not transient entities.
    // Two different events/keys cannot settle the same physical row.
    [Theory]
    [InlineData(true, 0)]
    [InlineData(true, 1)]
    [InlineData(true, 2)]
    [InlineData(true, 3)]
    [InlineData(true, 4)]
    [InlineData(true, 5)]
    [InlineData(true, 6)]
    [InlineData(false, 0)]
    [InlineData(false, 1)]
    [InlineData(false, 2)]
    [InlineData(false, 3)]
    [InlineData(false, 4)]
    [InlineData(false, 5)]
    [InlineData(false, 6)]
    [InlineData(true, 7)]
    [InlineData(true, 8)]
    [InlineData(true, 9)]
    [InlineData(true, 10)]
    [InlineData(true, 11)]
    [InlineData(true, 12)]
    [InlineData(false, 7)]
    [InlineData(false, 8)]
    [InlineData(false, 9)]
    [InlineData(false, 10)]
    [InlineData(false, 11)]
    [InlineData(false, 12)]
    [InlineData(true, 13)]
    [InlineData(true, 14)]
    [InlineData(false, 13)]
    [InlineData(false, 14)]
    public async Task InvalidDurableIdentityRejectsEntireBatchBeforeAnyEffect(
        bool applicationProcessor, int scenario)
    {
        var now = new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc);
        var first = MensajeOutbox.Crear(17, "outbox.first", "{}", "identity-first",
            creadoEnUtc: now.AddMinutes(-2));
        var second = MensajeOutbox.Crear(17, "outbox.second", "{}", "identity-second",
            creadoEnUtc: now.AddMinutes(-1));
        first.Id = 101;
        second.Id = scenario switch { 0 => 0, 1 => -1, 2 => 101, _ => 102 };
        first.MarcarProcesando(now);
        second.MarcarProcesando(now);
        // Model malformed repository materialization without weakening the domain factory.
        if (scenario is 4 or 5)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.EventoId))!
                .SetValue(second, scenario == 4 ? Guid.Empty : first.EventoId);
        if (scenario == 6)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.ClaveIdempotencia))!
                .SetValue(second, " ");
        if (scenario is 7 or 8)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.TipoEvento))!
                .SetValue(second, scenario == 7 ? " " : "outbox.\nsecond");
        if (scenario is 9 or 10)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.PayloadJson))!
                .SetValue(second, scenario == 9 ? " " : new string('x', MensajeOutbox.LongitudMaximaPayload + 1));
        if (scenario is 11 or 12)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.ClaveIdempotencia))!
                .SetValue(second, scenario == 11 ? "identity-second " : "identity-\nsecond");

        if (scenario is 13 or 14)
            typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.PayloadJson))!
                .SetValue(second, scenario == 13 ? "{]" : "{} {}");

        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        var effect = new Mock<IOutboxEffectDispatcher>(MockBehavior.Strict);
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        if (applicationProcessor)
            repo.Setup(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 2, It.IsAny<CancellationToken>())).ReturnsAsync(0);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { first, second });

        async Task Run()
        {
            if (applicationProcessor)
            {
                var result = await new OutboxRetryProcessor(repo.Object,
                    new OutboxRetryProcessorOptions(BatchSize: 2))
                    .ProcesarLoteAsync(17, now, effect.Object);
                Assert.Equal(2, result.Entregados);
            }
            else
            {
                var result = await new C1103OutboxIsolatedRelayWorker(repo.Object, transport.Object)
                    .RunTenantAsync(17, now, 2, 3, TimeSpan.FromMinutes(1));
                Assert.Equal(2, result.Delivered);
            }
        }

        if (scenario == 3)
        {
            foreach (var m in new[] { first, second })
            {
                if (applicationProcessor)
                    effect.Setup(x => x.DispatchAsync(m, It.IsAny<CancellationToken>()))
                        .Returns(Task.CompletedTask);
                else
                    transport.Setup(x => x.SendAsync(17, m.EventoId, m.TipoEvento,
                        m.PayloadJson, m.ClaveIdempotencia, It.IsAny<CancellationToken>()))
                        .Returns(Task.CompletedTask);
                repo.Setup(x => x.MarcarEntregadoAsync(17, m.Id, 1, now,
                    It.IsAny<CancellationToken>())).ReturnsAsync(true);
            }
            await Run();
            foreach (var m in new[] { first, second })
            {
                if (applicationProcessor)
                    effect.Verify(x => x.DispatchAsync(m, It.IsAny<CancellationToken>()), Times.Once);
                else
                    transport.Verify(x => x.SendAsync(17, m.EventoId, m.TipoEvento,
                        m.PayloadJson, m.ClaveIdempotencia, It.IsAny<CancellationToken>()), Times.Once);
                repo.Verify(x => x.MarcarEntregadoAsync(17, m.Id, 1, now,
                    It.IsAny<CancellationToken>()), Times.Once);
            }
        }
        else
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(Run);
            Assert.Equal(applicationProcessor
                ? "El lote outbox contiene identidades duplicadas o invalidas."
                : "OUTBOX_DUPLICATE_CLAIM", error.Message);
        }
        if (applicationProcessor)
            repo.Verify(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 2, It.IsAny<CancellationToken>()), Times.Once);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 2,
            It.IsAny<CancellationToken>()), Times.Once);
        repo.VerifyNoOtherCalls();
        effect.VerifyNoOtherCalls();
        transport.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task MutatedClaimDuringTransportNeverSettlesAnotherRow(bool transportFails)
    {
        var now = new DateTime(2026, 11, 23, 0, 0, 0, DateTimeKind.Utc);
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}", "mutable-claim",
            creadoEnUtc: now.AddMinutes(-2));
        own.Id = 101;
        own.MarcarProcesando(now);
        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(
                17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { own });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        transport.Setup(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
                own.PayloadJson, own.ClaveIdempotencia, It.IsAny<CancellationToken>()))
            .Returns(() =>
            {
                own.Id = 102;
                return transportFails ? Task.FromException(new TimeoutException("UNCERTAIN"))
                    : Task.CompletedTask;
            });
        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1)));
        Assert.Equal("OUTBOX_CLAIM_IDENTITY_CHANGED", error.Message);
        repository.Verify(x => x.MarcarEntregadoAsync(It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<int>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
        repository.Verify(x => x.RegistrarFalloAsync(It.IsAny<int>(), It.IsAny<int>(),
            It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(),
            It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task LaterClaimMutatedDuringFirstEffectCannotDispatchOrSettle()
    {
        var now = new DateTime(2026, 11, 23, 0, 0, 0, DateTimeKind.Utc);
        var first = MensajeOutbox.Crear(17, "outbox.event", "{}", "first-claim",
            creadoEnUtc: now.AddMinutes(-2));
        var second = MensajeOutbox.Crear(17, "outbox.event", "{}", "second-claim",
            creadoEnUtc: now.AddMinutes(-1));
        first.Id = 101;
        second.Id = 102;
        first.MarcarProcesando(now);
        second.MarcarProcesando(now);
        var repository = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repository.Setup(x => x.ClaimDisponiblesAsync(17, now, 2,
                It.IsAny<CancellationToken>())).ReturnsAsync(new[] { first, second });
        repository.Setup(x => x.MarcarEntregadoAsync(17, 101, 1, now,
                It.IsAny<CancellationToken>())).ReturnsAsync(true);
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        transport.Setup(x => x.SendAsync(17, first.EventoId, first.TipoEvento,
                first.PayloadJson, first.ClaveIdempotencia, It.IsAny<CancellationToken>()))
            .Returns(() => { second.Id = 103; return Task.CompletedTask; });
        var worker = new C1103OutboxIsolatedRelayWorker(repository.Object, transport.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.RunTenantAsync(17, now, 2, 3, TimeSpan.FromMinutes(1)));
        Assert.Equal("OUTBOX_CLAIM_IDENTITY_CHANGED", error.Message);
        transport.Verify(x => x.SendAsync(17, first.EventoId, first.TipoEvento,
            first.PayloadJson, first.ClaveIdempotencia, It.IsAny<CancellationToken>()), Times.Once);
        transport.VerifyNoOtherCalls();
        repository.Verify(x => x.MarcarEntregadoAsync(17, 101, 1, now,
            It.IsAny<CancellationToken>()), Times.Once);
        repository.Verify(x => x.MarcarEntregadoAsync(17, 103, It.IsAny<int>(), now,
            It.IsAny<CancellationToken>()), Times.Never);
    }

    // Both processors must observe a cancelled caller even when an adapter
    // completes the last await normally. A durable settlement is not undone.
    [Theory]
    [InlineData(false, 0, true)]
    [InlineData(true, 0, true)]
    [InlineData(false, 1, true)]
    [InlineData(false, 1, false)]
    [InlineData(true, 1, true)]
    [InlineData(true, 1, false)]
    [InlineData(false, 2, true)]
    [InlineData(false, 2, false)]
    [InlineData(true, 2, true)]
    [InlineData(true, 2, false)]
    public async Task CancelledFinalRepositoryResultNeverReturnsBatchSuccess(
        bool applicationProcessor, int stage, bool persisted)
    {
        var now = new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc);
        using var cts = new CancellationTokenSource();
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}", "final-cancel",
            creadoEnUtc: now.AddMinutes(-1));
        own.Id = 101;
        own.MarcarProcesando(now);
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        if (applicationProcessor)
            repo.Setup(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 1, cts.Token)).ReturnsAsync(0);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token))
            .Returns(() =>
            {
                if (stage == 0) cts.Cancel();
                return Task.FromResult<IReadOnlyList<MensajeOutbox>>(
                    stage == 0 ? Array.Empty<MensajeOutbox>() : new[] { own });
            });

        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        var effect = new Mock<IOutboxEffectDispatcher>(MockBehavior.Strict);
        Task Dispatch() => stage == 2
            ? Task.FromException(new TimeoutException("UNCERTAIN"))
            : Task.CompletedTask;
        Task<bool> Settle()
        {
            cts.Cancel();
            return Task.FromResult(persisted);
        }
        if (stage != 0)
        {
            if (applicationProcessor)
                effect.Setup(x => x.DispatchAsync(own, cts.Token)).Returns(Dispatch);
            else
                transport.Setup(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
                    own.PayloadJson, own.ClaveIdempotencia, cts.Token)).Returns(Dispatch);
        }
        if (stage == 1)
            repo.Setup(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token)).Returns(Settle);
        if (stage == 2)
            repo.Setup(x => x.RegistrarFalloAsync(17, 101, 1,
                applicationProcessor ? "DELIVERY_FAILED" : "OUTBOX_TRANSPORT_FAILURE",
                now, It.IsAny<DateTime>(), false, cts.Token)).Returns(Settle);

        var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
        {
            if (applicationProcessor)
                await new OutboxRetryProcessor(repo.Object,
                    new OutboxRetryProcessorOptions(BatchSize: 1, MaxAttempts: 3, JitterRatio: 0),
                    () => 0.5).ProcesarLoteAsync(17, now, effect.Object, cts.Token);
            else
                await new C1103OutboxIsolatedRelayWorker(repo.Object, transport.Object)
                    .RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1), cts.Token);
        });
        Assert.Equal(cts.Token, error.CancellationToken);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token), Times.Once);
        if (applicationProcessor)
            repo.Verify(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 1, cts.Token), Times.Once);
        if (stage == 1)
            repo.Verify(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token), Times.Once);
        if (stage == 2)
            repo.Verify(x => x.RegistrarFalloAsync(17, 101, 1,
                applicationProcessor ? "DELIVERY_FAILED" : "OUTBOX_TRANSPORT_FAILURE",
                now, It.IsAny<DateTime>(), false, cts.Token), Times.Once);
        repo.VerifyNoOtherCalls();
        if (stage != 0 && applicationProcessor)
            effect.Verify(x => x.DispatchAsync(own, cts.Token), Times.Once);
        if (stage != 0 && !applicationProcessor)
            transport.Verify(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
                own.PayloadJson, own.ClaveIdempotencia, cts.Token), Times.Once);
        effect.VerifyNoOtherCalls();
        transport.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task AuditedRelayPreservesCancellationWhenClaimAdapterThrowsOrdinaryError()
    {
        var now = new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc);
        using var cts = new CancellationTokenSource();
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token)).Returns(() =>
        {
            cts.Cancel();
            return Task.FromException<IReadOnlyList<MensajeOutbox>>(
                new InvalidOperationException("PRIVATE_SQL_DETAIL"));
        });
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        var audited = new C1103OutboxAuditedRelay(
            new C1103OutboxIsolatedRelayWorker(repo.Object, transport.Object),
            NullLogger<C1103OutboxAuditedRelay>.Instance);
        var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            audited.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1), cts.Token));
        Assert.Equal(cts.Token, error.CancellationToken);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token), Times.Once);
        repo.VerifyNoOtherCalls();
        transport.VerifyNoOtherCalls();
    }

    // The logger is an actual ILogger adapter that throws at the boundary,
    // not a substitute for either the repository or the delivery decision.
    private sealed class ThrowingLogger<T>(Action? beforeThrow = null) : ILogger<T>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter)
        {
            beforeThrow?.Invoke();
            throw new InvalidOperationException("PRIVATE_LOG_SINK_FAILURE");
        }
    }

    [Theory]
    [InlineData(0)] // Denied tenant: no claim or delivery.
    [InlineData(1)] // Denied message: one opaque NACK, never delivery.
    [InlineData(2)] // Successful delivery: one durable ACK despite failed telemetry.
    [InlineData(3)] // Caller cancels during summary: ACK remains, no second write.
    public async Task ThrowingTenantWorkerLoggerNeverChangesDeliveryDecision(int scenario)
    {
        var now = new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc);
        using var cts = new CancellationTokenSource();
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}", "logger-fence",
            creadoEnUtc: now.AddMinutes(-1));
        own.Id = 101;
        own.MarcarProcesando(now);
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        var gate = new Mock<IOutboxTenantDeliveryGate>(MockBehavior.Strict);
        var effect = new Mock<IOutboxEffectDispatcher>(MockBehavior.Strict);
        gate.Setup(x => x.AutorizarTenantAsync(17, cts.Token)).ReturnsAsync(scenario != 0);
        if (scenario != 0)
        {
            repo.Setup(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 1, cts.Token)).ReturnsAsync(0);
            repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token))
                .ReturnsAsync(new[] { own });
            gate.Setup(x => x.AutorizarMensajeAsync(17, own.EventoId,
                own.TipoEvento, cts.Token)).ReturnsAsync(scenario != 1);
            if (scenario == 1)
                repo.Setup(x => x.RegistrarFalloAsync(17, 101, 1, "DELIVERY_FAILED",
                    now, It.IsAny<DateTime>(), false, cts.Token)).ReturnsAsync(true);
            else
            {
                effect.Setup(x => x.DispatchAsync(own, cts.Token)).Returns(Task.CompletedTask);
                repo.Setup(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token))
                    .ReturnsAsync(true);
            }
        }
        var worker = new OutboxTenantDeliveryWorker(
            new OutboxRetryProcessor(repo.Object,
                new OutboxRetryProcessorOptions(BatchSize: 1, MaxAttempts: 3, JitterRatio: 0),
                () => 0.5), gate.Object, effect.Object,
            new ThrowingLogger<OutboxTenantDeliveryWorker>(
                scenario == 3 ? () => cts.Cancel() : null));
        if (scenario == 0)
            await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
                worker.ProcesarAsync(17, now, cts.Token));
        else if (scenario == 3)
        {
            var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                worker.ProcesarAsync(17, now, cts.Token));
            Assert.Equal(cts.Token, error.CancellationToken);
        }
        else
        {
            var result = await worker.ProcesarAsync(17, now, cts.Token);
            Assert.Equal(new OutboxRetryBatchResult(0, 1, scenario == 2 ? 1 : 0,
                scenario == 1 ? 1 : 0, 0, 0), result);
        }
        gate.Verify(x => x.AutorizarTenantAsync(17, cts.Token),
            Times.Exactly(scenario >= 2 ? 2 : 1));
        if (scenario != 0)
        {
            gate.Verify(x => x.AutorizarMensajeAsync(17, own.EventoId, own.TipoEvento,
                cts.Token), Times.Once);
            repo.Verify(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 1, cts.Token), Times.Once);
            repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token), Times.Once);
            if (scenario == 1)
                repo.Verify(x => x.RegistrarFalloAsync(17, 101, 1, "DELIVERY_FAILED",
                    now, It.IsAny<DateTime>(), false, cts.Token), Times.Once);
            else
            {
                effect.Verify(x => x.DispatchAsync(own, cts.Token), Times.Once);
                repo.Verify(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token), Times.Once);
            }
        }
        gate.VerifyNoOtherCalls();
        effect.VerifyNoOtherCalls();
        repo.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task AuditedRelayCancellationDuringSummaryDoesNotReturnSuccessOrRepeatAck()
    {
        var now = new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc);
        using var cts = new CancellationTokenSource();
        var own = MensajeOutbox.Crear(17, "outbox.event", "{}", "relay-log-cancel",
            creadoEnUtc: now.AddMinutes(-1));
        own.Id = 101;
        own.MarcarProcesando(now);
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token))
            .ReturnsAsync(new[] { own });
        repo.Setup(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token)).ReturnsAsync(true);
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        transport.Setup(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
            own.PayloadJson, own.ClaveIdempotencia, cts.Token)).Returns(Task.CompletedTask);
        var audited = new C1103OutboxAuditedRelay(
            new C1103OutboxIsolatedRelayWorker(repo.Object, transport.Object),
            new ThrowingLogger<C1103OutboxAuditedRelay>(() => cts.Cancel()));
        var error = await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            audited.RunTenantAsync(17, now, 1, 3, TimeSpan.FromMinutes(1), cts.Token));
        Assert.Equal(cts.Token, error.CancellationToken);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 1, cts.Token), Times.Once);
        repo.Verify(x => x.MarcarEntregadoAsync(17, 101, 1, now, cts.Token), Times.Once);
        transport.Verify(x => x.SendAsync(17, own.EventoId, own.TipoEvento,
            own.PayloadJson, own.ClaveIdempotencia, cts.Token), Times.Once);
        repo.VerifyNoOtherCalls();
        transport.VerifyNoOtherCalls();
    }

    // Simulate an adapter hydrating a different event/key on a previously
    // returned mutable entity. The second effect must never use the new identity.
    [Theory]
    [InlineData(true, true)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(false, false)]
    public async Task ChangedLaterEnvelopeNeverDispatchesOrSettles(bool application, bool changeEvent)
    {
        var now = new DateTime(2026, 12, 14, 0, 0, 0, DateTimeKind.Utc);
        var first = MensajeOutbox.Crear(17, "outbox.event", "{}", "envelope-first",
            creadoEnUtc: now.AddMinutes(-2));
        var second = MensajeOutbox.Crear(17, "outbox.event", "{}", "envelope-second",
            creadoEnUtc: now.AddMinutes(-1));
        first.Id = 101; second.Id = 102;
        first.MarcarProcesando(now); second.MarcarProcesando(now);
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        if (application)
            repo.Setup(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 2, It.IsAny<CancellationToken>())).ReturnsAsync(0);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { first, second });
        repo.Setup(x => x.MarcarEntregadoAsync(17, 101, 1, now, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        Task Change()
        {
            if (changeEvent)
                typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.EventoId))!
                    .SetValue(second, first.EventoId);
            else
                typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.ClaveIdempotencia))!
                    .SetValue(second, first.ClaveIdempotencia);
            return Task.CompletedTask;
        }
        var effect = new Mock<IOutboxEffectDispatcher>(MockBehavior.Strict);
        var transport = new Mock<IC1103OutboxIsolatedTransport>(MockBehavior.Strict);
        if (application)
            effect.Setup(x => x.DispatchAsync(first, It.IsAny<CancellationToken>())).Returns(Change);
        else
            transport.Setup(x => x.SendAsync(17, first.EventoId, first.TipoEvento,
                first.PayloadJson, first.ClaveIdempotencia, It.IsAny<CancellationToken>())).Returns(Change);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(async () =>
        {
            if (application)
                await new OutboxRetryProcessor(repo.Object, new OutboxRetryProcessorOptions(BatchSize: 2))
                    .ProcesarLoteAsync(17, now, effect.Object);
            else
                await new C1103OutboxIsolatedRelayWorker(repo.Object, transport.Object)
                    .RunTenantAsync(17, now, 2, 3, TimeSpan.FromMinutes(1));
        });
        Assert.Equal(application ? "La identidad de la reclamación outbox cambió durante el despacho."
            : "OUTBOX_CLAIM_IDENTITY_CHANGED", error.Message);
        if (application)
        {
            effect.Verify(x => x.DispatchAsync(first, It.IsAny<CancellationToken>()), Times.Once);
            repo.Verify(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
                now, 2, It.IsAny<CancellationToken>()), Times.Once);
        }
        else
            transport.Verify(x => x.SendAsync(17, first.EventoId, first.TipoEvento,
                first.PayloadJson, first.ClaveIdempotencia, It.IsAny<CancellationToken>()), Times.Once);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 2, It.IsAny<CancellationToken>()), Times.Once);
        repo.Verify(x => x.MarcarEntregadoAsync(17, 101, 1, now, It.IsAny<CancellationToken>()), Times.Once);
        repo.VerifyNoOtherCalls(); effect.VerifyNoOtherCalls(); transport.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task EnvelopeChangedDuringAuthorizationNeverInvokesProvider(bool changeType)
    {
        var now = new DateTime(2026, 12, 14, 0, 0, 0, DateTimeKind.Utc);
        var message = MensajeOutbox.Crear(17, "outbox.event", "{}", "gate-envelope",
            creadoEnUtc: now.AddMinutes(-1));
        message.Id = 101; message.MarcarProcesando(now);
        var originalEvent = message.EventoId;
        var repo = new Mock<IMensajeOutboxRepository>(MockBehavior.Strict);
        repo.Setup(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
            now, 1, It.IsAny<CancellationToken>())).ReturnsAsync(0);
        repo.Setup(x => x.ClaimDisponiblesAsync(17, now, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { message });
        var gate = new Mock<IOutboxTenantDeliveryGate>(MockBehavior.Strict);
        gate.Setup(x => x.AutorizarTenantAsync(17, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        gate.Setup(x => x.AutorizarMensajeAsync(17, originalEvent, "outbox.event",
            It.IsAny<CancellationToken>())).Returns(() =>
        {
            if (changeType)
                typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.TipoEvento))!
                    .SetValue(message, "different.event");
            else
                typeof(MensajeOutbox).GetProperty(nameof(MensajeOutbox.PayloadJson))!
                    .SetValue(message, "{\"changed\":true}");
            return Task.FromResult(true);
        });
        var effect = new Mock<IOutboxEffectDispatcher>(MockBehavior.Strict);
        var worker = new OutboxTenantDeliveryWorker(new OutboxRetryProcessor(repo.Object,
            new OutboxRetryProcessorOptions(BatchSize: 1)), gate.Object, effect.Object);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            worker.ProcesarAsync(17, now));
        Assert.Equal("La identidad de la reclamación outbox cambió durante el despacho.", error.Message);
        repo.Verify(x => x.RecuperarProcesandoStaleAsync(17, It.IsAny<DateTime>(),
            now, 1, It.IsAny<CancellationToken>()), Times.Once);
        repo.Verify(x => x.ClaimDisponiblesAsync(17, now, 1, It.IsAny<CancellationToken>()), Times.Once);
        gate.Verify(x => x.AutorizarTenantAsync(17, It.IsAny<CancellationToken>()), Times.Exactly(2));
        gate.Verify(x => x.AutorizarMensajeAsync(17, originalEvent, "outbox.event",
            It.IsAny<CancellationToken>()), Times.Once);
        repo.VerifyNoOtherCalls(); gate.VerifyNoOtherCalls(); effect.VerifyNoOtherCalls();
    }
}
