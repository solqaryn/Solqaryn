using Moq;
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
        own.MarcarProcesando(now);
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
        first.MarcarProcesando(now);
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
        first.MarcarProcesando(now);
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
        ordinary.MarcarProcesando(now);

        // The run's retry policy was reduced from 3 to 1. A repository
        // claim can still return a previously retried event; it must not
        // trigger another external side effect even if an earlier row is valid.
        var overLimit = MensajeOutbox.Crear(17, "outbox.overlimit", "{}",
            "c1103-retry-limit-exhausted", creadoEnUtc: now.AddMinutes(-5));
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
}
