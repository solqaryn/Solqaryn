using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>
/// C11-03.M06.06: real Oracle EF/MySQL 8.4 evidence for ambiguous transport
/// outcome, ordered retry and tenant isolation. The transport is deliberately
/// scripted: this is NOT a live provider or a global phase/release certificate.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C1103M0606ReplayOrderMysql84Tests
{
    private sealed class Recipient(
        Func<int, Guid, string, string, string, CancellationToken, Task> deliver)
        : IC1103OutboxIsolatedTransport
    {
        public Task SendAsync(int tenantId, Guid eventId, string kind,
            string payload, string key, CancellationToken cancellationToken)
            => deliver(tenantId, eventId, kind, payload, key, cancellationToken);
    }

    private sealed class EffectDispatcher(Func<MensajeOutbox, CancellationToken, Task> deliver)
        : IOutboxEffectDispatcher
    {
        public Task DispatchAsync(MensajeOutbox mensaje, CancellationToken cancellationToken = default)
            => deliver(mensaje, cancellationToken);
    }

    // Test-only durable receiver. It deliberately has no DI registration, live
    // destination, business handler or grant. Every call uses a new physical
    // MySQL connection in the disposable schema; the acceptance row is the
    // fixture's only effect. A duplicate must match the entire original intent.
    private static async Task<MySqlConnection> OpenReceiverFixtureAsync(
        string connectionString, CancellationToken ct)
    {
        var builder = new MySqlConnectionStringBuilder(connectionString) { Pooling = false };
        const string prefix = "c1103_m0606_";
        if (builder.Server is not ("127.0.0.1" or "localhost") || builder.Port != 3306 ||
            builder.UserID != "root" || !builder.Database.StartsWith(prefix, StringComparison.Ordinal) ||
            !Guid.TryParseExact(builder.Database[prefix.Length..], "N", out _))
            throw new InvalidOperationException("EPHEMERAL_RECEIVER_REQUIRED");
        var connection = new MySqlConnection(builder.ConnectionString);
        try
        {
            await connection.OpenAsync(ct);
            await using var verify = connection.CreateCommand();
            verify.CommandText = "SELECT DATABASE()";
            if (!string.Equals(Convert.ToString(await verify.ExecuteScalarAsync(ct)),
                    builder.Database, StringComparison.Ordinal))
                throw new InvalidOperationException("RECEIVER_SCHEMA_MISMATCH");
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private static async Task<bool> AcceptFixtureAsync(string connectionString, int tenant,
        Guid eventId, string kind, string payload, string key, CancellationToken ct = default)
    {
        var keyBytes = Encoding.UTF8.GetBytes(key);
        var eventBytes = Encoding.ASCII.GetBytes(eventId.ToString("D"));
        var digest = SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new[] { kind, payload }));
        if (tenant <= 0 || eventId == Guid.Empty || keyBytes.Length is < 1 or > 800)
            throw new InvalidOperationException("RECEIVER_INVALID_INTENT");
        await using var connection = await OpenReceiverFixtureAsync(connectionString, ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        await using var command = connection.CreateCommand();
        command.Transaction = (MySqlTransaction)tx;
        command.CommandText = "INSERT INTO c1103_test_inbox (tenant_id, idem_key, event_id, intent_hash) VALUES (@tenant,@key,@event,@digest)";
        command.Parameters.AddWithValue("@tenant", tenant);
        command.Parameters.AddWithValue("@key", keyBytes);
        command.Parameters.AddWithValue("@event", eventBytes);
        command.Parameters.AddWithValue("@digest", digest);
        bool inserted;
        try
        {
            inserted = await command.ExecuteNonQueryAsync(ct) == 1;
            if (!inserted) throw new InvalidOperationException("RECEIVER_INSERT_NOT_CONFIRMED");
        }
        catch (MySqlException error) when (error.Number == 1062)
        {
            // The PK prevents double acceptance; the alternate event key also
            // rejects the same event with a different idempotency key. A current
            // locking read disambiguates exact replay from conflicting intent.
            command.CommandText = "SELECT 1 FROM c1103_test_inbox WHERE tenant_id=@tenant AND idem_key=@key AND event_id=@event AND intent_hash=@digest FOR UPDATE";
            if (await command.ExecuteScalarAsync(ct) is null)
                throw new InvalidOperationException("RECEIVER_INTENT_CONFLICT");
            inserted = false;
        }
        await tx.CommitAsync(ct);
        return inserted;
    }

    private static async Task<int> CountFixtureAcceptancesAsync(string connectionString, int tenant)
    {
        await using var connection = await OpenReceiverFixtureAsync(connectionString, CancellationToken.None);
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT COUNT(*) FROM c1103_test_inbox WHERE tenant_id=@tenant";
        command.Parameters.AddWithValue("@tenant", tenant);
        return Convert.ToInt32(await command.ExecuteScalarAsync());
    }

    [Fact]
    public async Task RegistrationRejectsInvalidJsonBeforeStagingAndPreservesTenantReplay()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost")
            || bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenantA = new Empresa("C11 admission A");
            var tenantB = new Empresa("C11 admission B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();

            // Test-only server scope adapter; persistence uses the actual Oracle EF repository.
            var scope = new Mock<IUsuarioScopeService>(MockBehavior.Strict);
            scope.Setup(x => x.ObtenerActualAsync(tenantA.Id, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new UsuarioTenantScopeActual(101, tenantA.Id, 1, "Admin", true));
            scope.Setup(x => x.ObtenerActualAsync(tenantB.Id, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new UsuarioTenantScopeActual(102, tenantB.Id, 2, "Admin", true));
            var service = new MensajeOutboxService(new MensajeOutboxRepository(db), scope.Object);

            foreach (int tenant in new[] { tenantA.Id, tenantB.Id })
            {
                foreach (string malformed in new[] { "{]", "{} {}", "[1,", "not-json" })
                {
                    var error = await Assert.ThrowsAsync<ArgumentException>(() =>
                        service.RegistrarAsync(tenant,
                            new RegistrarMensajeOutboxRequest("outbox.event", malformed),
                            "c1103-invalid-json"));
                    Assert.Equal("PayloadJson", error.ParamName);
                    Assert.DoesNotContain(malformed, error.Message);
                    Assert.Empty(db.ChangeTracker.Entries<MensajeOutbox>());
                }
            }
            Assert.Equal(0, await db.MensajesOutbox.CountAsync());

            const string key = "c1103-admission-key";
            var inputA = new RegistrarMensajeOutboxRequest("outbox.event", "  {\"tenant\":\"A\"}  ");
            var inputB = new RegistrarMensajeOutboxRequest("outbox.event", "true");
            var a = await service.RegistrarAsync(tenantA.Id, inputA, key);
            var b = await service.RegistrarAsync(tenantB.Id, inputB, key);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            var replayA = await service.RegistrarAsync(tenantA.Id, inputA, key);
            var replayB = await service.RegistrarAsync(tenantB.Id, inputB, key);
            Assert.Equal(a.EventoId, replayA.EventoId);
            Assert.Equal(b.EventoId, replayB.EventoId);
            Assert.NotEqual(replayA.EventoId, replayB.EventoId);
            Assert.Equal("{\"tenant\":\"A\"}", replayA.PayloadJson);
            Assert.Equal("true", replayB.PayloadJson);

            // A valid JSON document never substitutes for a current tenant scope.
            scope.Setup(x => x.ObtenerActualAsync(tenantB.Id, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new UsuarioTenantScopeActual(101, tenantA.Id, 1, "Admin", true));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                service.RegistrarAsync(tenantB.Id, inputB, "c1103-denied-scope"));
            Assert.Empty(db.ChangeTracker.Entries<MensajeOutbox>());
            Assert.Equal(2, await db.MensajesOutbox.CountAsync());
            Assert.Equal(1, await db.MensajesOutbox.CountAsync(x => x.EmpresaId == tenantA.Id));
            Assert.Equal(1, await db.MensajesOutbox.CountAsync(x => x.EmpresaId == tenantB.Id));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task AmbiguousAcceptanceReplaysSameKeyInOrderWithoutCrossTenantAck()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost")
            || bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);

            // Disposable test schema only: no production model or migration.
            await db.Database.ExecuteSqlRawAsync("CREATE TABLE c1103_test_inbox (tenant_id INT NOT NULL, idem_key VARBINARY(800) NOT NULL, event_id VARBINARY(36) NOT NULL, intent_hash BINARY(32) NOT NULL, PRIMARY KEY(tenant_id, idem_key), UNIQUE KEY uq_fixture_event(tenant_id, event_id)) ENGINE=InnoDB");
            var tenantA = new Empresa("C11 M0606 A");
            var tenantB = new Empresa("C11 M0606 B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();

            var now = DateTime.UtcNow;
            var uncertain = MensajeOutbox.Crear(tenantA.Id, "outbox.event",
                "{\"tenant\":\"A\"}", "c11-m0606-uncertain",
                creadoEnUtc: now.AddMinutes(-4));
            var ordinary = MensajeOutbox.Crear(tenantA.Id, "outbox.event",
                "{\"tenant\":\"A\"}", "c11-m0606-ordinary",
                creadoEnUtc: now.AddMinutes(-3));
            var foreign = MensajeOutbox.Crear(tenantB.Id, "outbox.event",
                "{\"tenant\":\"B\"}", "c11-m0606-uncertain",
                creadoEnUtc: now.AddMinutes(-2));
            db.MensajesOutbox.AddRange(uncertain, ordinary, foreign);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            // A receiving service may accept a message and then time out.
            // At-least-once delivery is unavoidable: only a real consumer's
            // tenant/key deduplication can prevent duplicate external effects.
            var attempts = new List<string>();
            var newAcceptances = new List<bool>();
            async Task ReceiveA(int tenant, Guid eventId, string kind, string payload,
                string key, CancellationToken ct)
            {
                    ct.ThrowIfCancellationRequested();
                    Assert.Equal(tenantA.Id, tenant);
                    Assert.NotEqual(foreign.EventoId, eventId);
                    Assert.Equal("outbox.event", kind);
                    Assert.Contains("\"A\"", payload);
                    attempts.Add(key);
                    newAcceptances.Add(await AcceptFixtureAsync(bootstrap.ConnectionString,
                        tenant, eventId, kind, payload, key, ct));
                    if (key == "c11-m0606-uncertain" &&
                        attempts.Count(x => x == key) == 1)
                        throw new TimeoutException("REMOTE_RESULT_UNKNOWN_SECRET");
            }
            var relay = new C1103OutboxIsolatedRelayWorker(
                new MensajeOutboxRepository(db), new Recipient(ReceiveA));

            var first = await relay.RunTenantAsync(
                tenantA.Id, now, 1, 2, TimeSpan.FromMinutes(1));
            Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(
                1, 0, 1, 0, 0), first);
            db.ChangeTracker.Clear();
            var failed = await db.MensajesOutbox.AsNoTracking()
                .SingleAsync(x => x.Id == uncertain.Id);
            Assert.Equal(EstadoMensajeOutbox.Fallido, failed.Estado);
            Assert.Equal("OUTBOX_TRANSPORT_FAILURE", failed.UltimoError);
            Assert.DoesNotContain("SECRET", failed.UltimoError);

            // The scheduled retry has not matured. The other A message must
            // be processed in original order; B is never enumerated.
            var second = await relay.RunTenantAsync(
                tenantA.Id, now, 1, 2, TimeSpan.FromMinutes(1));
            Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(
                1, 1, 0, 0, 0), second);
            // A fresh relay/repository and physical receiver connection must
            // recover the durable acceptance, not an in-memory HashSet.
            await using var restartDb = new AppDbContext(options);
            var restarted = new C1103OutboxIsolatedRelayWorker(
                new MensajeOutboxRepository(restartDb), new Recipient(ReceiveA));
            var third = await restarted.RunTenantAsync(
                tenantA.Id, now.AddSeconds(61), 1, 2, TimeSpan.FromMinutes(1));
            Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(
                1, 1, 0, 0, 0), third);

            Assert.Equal(new[] { "c11-m0606-uncertain",
                "c11-m0606-ordinary", "c11-m0606-uncertain" }, attempts);
            Assert.Equal(new[] { true, true, false }, newAcceptances);
            Assert.Equal(2, await CountFixtureAcceptancesAsync(bootstrap.ConnectionString, tenantA.Id));
            Assert.Equal(0, await CountFixtureAcceptancesAsync(bootstrap.ConnectionString, tenantB.Id));
            db.ChangeTracker.Clear();
            Assert.Equal(EstadoMensajeOutbox.Entregado,
                (await db.MensajesOutbox.AsNoTracking()
                    .SingleAsync(x => x.Id == uncertain.Id)).Estado);
            Assert.Equal(EstadoMensajeOutbox.Entregado,
                (await db.MensajesOutbox.AsNoTracking()
                    .SingleAsync(x => x.Id == ordinary.Id)).Estado);
            Assert.Equal(EstadoMensajeOutbox.Pendiente,
                (await db.MensajesOutbox.AsNoTracking()
                    .SingleAsync(x => x.Id == foreign.Id)).Estado);

            var repository = new MensajeOutboxRepository(db);
            Assert.False(await repository.MarcarEntregadoAsync(
                tenantA.Id, uncertain.Id, 1, now.AddSeconds(62)));
            Assert.False(await repository.MarcarEntregadoAsync(
                tenantB.Id, uncertain.Id, 2, now.AddSeconds(62)));

            // Two independent receivers racing the same new event must have
            // one durable winner; exact replay is safe, conflicting replay is not.
            var concurrentEvent = Guid.NewGuid();
            const string concurrentKey = "c11-m0606-concurrent";
            var race = await Task.WhenAll(
                AcceptFixtureAsync(bootstrap.ConnectionString, tenantA.Id, concurrentEvent,
                    "outbox.event", "{}", concurrentKey),
                AcceptFixtureAsync(bootstrap.ConnectionString, tenantA.Id, concurrentEvent,
                    "outbox.event", "{}", concurrentKey));
            Assert.Single(race.Where(x => x));
            Assert.Single(race.Where(x => !x));
            await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptFixtureAsync(
                bootstrap.ConnectionString, tenantA.Id, concurrentEvent,
                "outbox.event", "{\"conflict\":true}", concurrentKey));
            await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptFixtureAsync(
                bootstrap.ConnectionString, tenantA.Id, Guid.NewGuid(),
                "outbox.event", "{}", concurrentKey));
            await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptFixtureAsync(
                bootstrap.ConnectionString, tenantA.Id, concurrentEvent,
                "outbox.event", "{}", concurrentKey + "-other"));
            Assert.Equal(3, await CountFixtureAcceptancesAsync(bootstrap.ConnectionString, tenantA.Id));

            // B can use the same key independently only via its own scoped run.
            var relayB = new C1103OutboxIsolatedRelayWorker(new MensajeOutboxRepository(db),
                new Recipient(async (tenant, eventId, kind, payload, key, ct) =>
                {
                    Assert.Equal(tenantB.Id, tenant);
                    Assert.Equal(foreign.EventoId, eventId);
                    Assert.True(await AcceptFixtureAsync(bootstrap.ConnectionString,
                        tenant, eventId, kind, payload, key, ct));
                }));
            Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(1, 1, 0, 0, 0),
                await relayB.RunTenantAsync(tenantB.Id, now.AddSeconds(63), 1, 2, TimeSpan.FromMinutes(1)));
            Assert.Equal(3, await CountFixtureAcceptancesAsync(bootstrap.ConnectionString, tenantA.Id));
            Assert.Equal(1, await CountFixtureAcceptancesAsync(bootstrap.ConnectionString, tenantB.Id));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
    [Fact]
    public async Task RetryDateOverflowIsRejectedBeforeClaimAndLeavesRealMysqlRowUnchanged()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost") ||
            bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenant = new Empresa("C11 M0606 UTC overflow");
            db.Set<Empresa>().Add(tenant);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            var message = MensajeOutbox.Crear(tenant.Id, "outbox.event",
                "{\"tenant\":\"overflow\"}", "c11-m0606-overflow",
                creadoEnUtc: now.AddMinutes(-2));
            db.MensajesOutbox.Add(message);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            var sent = 0;
            var worker = new C1103OutboxIsolatedRelayWorker(
                new MensajeOutboxRepository(db),
                new Recipient((_, _, _, _, _, ct) =>
                {
                    ct.ThrowIfCancellationRequested();
                    sent++;
                    return Task.CompletedTask;
                }));
            var audited = new C1103OutboxAuditedRelay(
                worker, Microsoft.Extensions.Logging.Abstractions
                    .NullLogger<C1103OutboxAuditedRelay>.Instance);
            var overflow = DateTime.SpecifyKind(DateTime.MaxValue.AddTicks(-1),
                DateTimeKind.Utc);
            await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
                worker.RunTenantAsync(tenant.Id, overflow, 1, 2,
                    TimeSpan.FromSeconds(1)));
            await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
                audited.RunTenantAsync(tenant.Id, overflow, 1, 2,
                    TimeSpan.FromSeconds(1)));

            var processor = new OutboxRetryProcessor(new MensajeOutboxRepository(db),
                new OutboxRetryProcessorOptions());
            var effect = new EffectDispatcher((_, _) =>
            {
                sent++;
                return Task.CompletedTask;
            });
            await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
                processor.ProcesarLoteAsync(tenant.Id, overflow, effect));
            var underflow = DateTime.SpecifyKind(DateTime.MinValue.AddTicks(1), DateTimeKind.Utc);
            await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() =>
                processor.ProcesarLoteAsync(tenant.Id, underflow, effect));

            db.ChangeTracker.Clear();
            var persisted = await db.MensajesOutbox.AsNoTracking()
                .SingleAsync(x => x.Id == message.Id);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, persisted.Estado);
            Assert.Equal(0, persisted.Intentos);
            Assert.Null(persisted.ProcesandoDesdeUtc);
            Assert.Equal(0, sent);

            var healthy = await worker.RunTenantAsync(tenant.Id, now, 1, 2,
                TimeSpan.FromSeconds(1));
            Assert.Equal(new C1103OutboxIsolatedRelayWorker.BatchResult(
                1, 1, 0, 0, 0), healthy);
            Assert.Equal(1, sent);
            db.ChangeTracker.Clear();
            Assert.Equal(EstadoMensajeOutbox.Entregado,
                (await db.MensajesOutbox.AsNoTracking()
                    .SingleAsync(x => x.Id == message.Id)).Estado);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }


    [Fact]
    public async Task CancelledAmbiguousAcceptanceKeepsClaimForTenantScopedStaleRecovery()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost")
            || bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenantA = new Empresa("C11 cancelled A");
            var tenantB = new Empresa("C11 cancelled B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            const string key = "c11-cancelled-accepted";
            var own = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", key,
                creadoEnUtc: now.AddMinutes(-1));
            var foreign = MensajeOutbox.Crear(tenantB.Id, "outbox.event", "{}", key,
                creadoEnUtc: now.AddMinutes(-1));
            db.MensajesOutbox.AddRange(own, foreign);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            var repository = new MensajeOutboxRepository(db);
            var processor = new OutboxRetryProcessor(repository,
                new OutboxRetryProcessorOptions(MaxAttempts: 2, StaleClaimAfter: TimeSpan.FromMinutes(1)),
                () => 0.5);
            var accepted = new HashSet<(int Tenant, string Key)>();
            int dispatches = 0;
            using var cts = new CancellationTokenSource();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                processor.ProcesarLoteAsync(tenantA.Id, now, new EffectDispatcher((message, _) =>
                {
                    Assert.Equal(tenantA.Id, message.EmpresaId);
                    Assert.Equal(own.EventoId, message.EventoId);
                    dispatches++;
                    accepted.Add((message.EmpresaId, message.ClaveIdempotencia));
                    cts.Cancel();
                    return Task.FromException(new TimeoutException("AMBIGUOUS_ACCEPTANCE"));
                }), cts.Token));

            db.ChangeTracker.Clear();
            var cancelled = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == own.Id);
            Assert.Equal(EstadoMensajeOutbox.Procesando, cancelled.Estado);
            Assert.Equal(1, cancelled.Intentos);
            Assert.NotNull(cancelled.ProcesandoDesdeUtc);
            Assert.Null(cancelled.EntregadoEnUtc);
            Assert.Null(cancelled.UltimoError);
            Assert.Equal(1, dispatches);
            Assert.Single(accepted);

            var replay = await processor.ProcesarLoteAsync(tenantA.Id, now.AddMinutes(2),
                new EffectDispatcher((message, _) =>
                {
                    Assert.Equal(tenantA.Id, message.EmpresaId);
                    Assert.Equal(own.EventoId, message.EventoId);
                    Assert.Equal(key, message.ClaveIdempotencia);
                    dispatches++;
                    Assert.False(accepted.Add((message.EmpresaId, message.ClaveIdempotencia)));
                    return Task.CompletedTask;
                }));
            Assert.Equal(new OutboxRetryBatchResult(1, 1, 1, 0, 0, 0), replay);
            Assert.Equal(2, dispatches);
            Assert.Single(accepted);
            Assert.False(await repository.MarcarEntregadoAsync(tenantA.Id, own.Id, 1, now.AddMinutes(3)));
            Assert.False(await repository.MarcarEntregadoAsync(tenantB.Id, own.Id, 2, now.AddMinutes(3)));
            db.ChangeTracker.Clear();
            var delivered = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == own.Id);
            var untouched = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == foreign.Id);
            Assert.Equal(EstadoMensajeOutbox.Entregado, delivered.Estado);
            Assert.Equal(2, delivered.Intentos);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, untouched.Estado);
            Assert.Equal(0, untouched.Intentos);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task MutatedClaimIdentityCannotSettleAnotherTenantScopedRow()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost") ||
            bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenantA = new Empresa("C11 mutable A");
            var tenantB = new Empresa("C11 mutable B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            var own = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", "mutable-own",
                creadoEnUtc: now.AddMinutes(-3));
            var other = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", "mutable-other",
                creadoEnUtc: now.AddMinutes(-2));
            var foreign = MensajeOutbox.Crear(tenantB.Id, "outbox.event", "{}", "mutable-own",
                creadoEnUtc: now.AddMinutes(-1));
            db.MensajesOutbox.AddRange(own, other, foreign);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var repository = new MensajeOutboxRepository(db);
            var processor = new OutboxRetryProcessor(repository,
                new OutboxRetryProcessorOptions(BatchSize: 2, MaxAttempts: 4,
                    StaleClaimAfter: TimeSpan.FromMinutes(1)), () => 0.5);
            var calls = 0;
            for (var round = 0; round < 2; round++)
            {
                var fail = round == 1;
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    processor.ProcesarLoteAsync(tenantA.Id, now.AddMinutes(round * 2),
                        new EffectDispatcher((message, _) =>
                        {
                            Assert.Equal(own.EventoId, message.EventoId);
                            calls++;
                            message.Id = other.Id;
                            return fail ? Task.FromException(new TimeoutException("UNCERTAIN_ACCEPTANCE")) : Task.CompletedTask;
                        })));
                db.ChangeTracker.Clear();
                var rows = await db.MensajesOutbox.AsNoTracking()
                    .Where(x => x.EmpresaId == tenantA.Id).ToListAsync();
                Assert.Equal(2, rows.Count);
                Assert.All(rows, row =>
                {
                    Assert.Equal(EstadoMensajeOutbox.Procesando, row.Estado);
                    Assert.Equal(round + 1, row.Intentos);
                    Assert.Null(row.EntregadoEnUtc);
                    Assert.Null(row.UltimoError);
                });
            }
            Assert.Equal(2, calls);
            var replayKeys = new List<string>();
            var replay = await processor.ProcesarLoteAsync(tenantA.Id, now.AddMinutes(4),
                new EffectDispatcher((message, _) =>
                {
                    replayKeys.Add(message.ClaveIdempotencia);
                    return Task.CompletedTask;
                }));
            Assert.Equal(new OutboxRetryBatchResult(2, 2, 2, 0, 0, 0), replay);
            Assert.Equal(new[] { "mutable-own", "mutable-other" }, replayKeys);
            Assert.False(await repository.MarcarEntregadoAsync(tenantA.Id, own.Id, 2, now.AddMinutes(5)));
            Assert.False(await repository.MarcarEntregadoAsync(tenantB.Id, own.Id, 3, now.AddMinutes(5)));
            db.ChangeTracker.Clear();
            var untouched = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == foreign.Id);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, untouched.Estado);
            Assert.Equal(0, untouched.Intentos);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private sealed class CallbackGate(Func<Task<bool>> tenant, Func<Task<bool>> message)
        : IOutboxTenantDeliveryGate
    {
        public Task<bool> AutorizarTenantAsync(int empresaId, CancellationToken cancellationToken = default)
            => tenant();
        public Task<bool> AutorizarMensajeAsync(int empresaId, Guid eventoId, string tipoEvento,
            CancellationToken cancellationToken = default) => message();
    }

    [Fact]
    public async Task CancelledAuthorizationGateNeverStartsProviderAndPreservesDurableReplay()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost") ||
            bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenantA = new Empresa("C11 gate A");
            var tenantB = new Empresa("C11 gate B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            var own = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", "gate-replay",
                creadoEnUtc: now.AddMinutes(-2));
            var foreign = MensajeOutbox.Crear(tenantB.Id, "outbox.event", "{}", "gate-replay",
                creadoEnUtc: now.AddMinutes(-1));
            db.MensajesOutbox.AddRange(own, foreign);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var processor = new OutboxRetryProcessor(new MensajeOutboxRepository(db),
                new OutboxRetryProcessorOptions(StaleClaimAfter: TimeSpan.FromMinutes(1)), () => 0.5);
            var dispatched = new List<Guid>();
            var dispatcher = new EffectDispatcher((message, _) =>
            {
                dispatched.Add(message.EventoId);
                return Task.CompletedTask;
            });
            using var tenantCts = new CancellationTokenSource();
            var worker = new OutboxTenantDeliveryWorker(processor,
                new CallbackGate(() => { tenantCts.Cancel(); return Task.FromResult(true); },
                    () => Task.FromResult(true)), dispatcher);
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                worker.ProcesarAsync(tenantA.Id, now, tenantCts.Token));
            var initial = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == own.Id);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, initial.Estado);
            Assert.Equal(0, initial.Intentos);

            using var messageCts = new CancellationTokenSource();
            worker = new OutboxTenantDeliveryWorker(processor,
                new CallbackGate(() => Task.FromResult(true),
                    () => { messageCts.Cancel(); return Task.FromResult(true); }), dispatcher);
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                worker.ProcesarAsync(tenantA.Id, now, messageCts.Token));
            var claimed = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == own.Id);
            Assert.Equal(EstadoMensajeOutbox.Procesando, claimed.Estado);
            Assert.Equal(1, claimed.Intentos);
            Assert.Null(claimed.EntregadoEnUtc);
            Assert.Null(claimed.UltimoError);
            Assert.Empty(dispatched);

            worker = new OutboxTenantDeliveryWorker(processor,
                new CallbackGate(() => Task.FromResult(true), () => Task.FromResult(true)), dispatcher);
            var result = await worker.ProcesarAsync(tenantA.Id, now.AddMinutes(2));
            Assert.Equal(new OutboxRetryBatchResult(1, 1, 1, 0, 0, 0), result);
            Assert.Equal(new[] { own.EventoId }, dispatched);
            var delivered = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == own.Id);
            Assert.Equal(EstadoMensajeOutbox.Entregado, delivered.Estado);
            Assert.Equal(2, delivered.Intentos);
            var untouched = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == foreign.Id);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, untouched.Estado);
            Assert.Equal(0, untouched.Intentos);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task RevokedTenantBetweenEffectsReplaysOnlyUndeliveredMessageAfterReauthorization()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var bootstrap = new MySqlConnectionStringBuilder(raw);
        if (bootstrap.Server is not ("127.0.0.1" or "localhost") ||
            bootstrap.Port != 3306 || bootstrap.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        bootstrap.Database = "c1103_m0606_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(bootstrap.ConnectionString,
                opt => opt.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var tenantA = new Empresa("C11 revoke A");
            var tenantB = new Empresa("C11 revoke B");
            db.Set<Empresa>().AddRange(tenantA, tenantB);
            await db.SaveChangesAsync();
            var now = DateTime.UtcNow;
            var first = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", "revoke-first",
                creadoEnUtc: now.AddMinutes(-3));
            var second = MensajeOutbox.Crear(tenantA.Id, "outbox.event", "{}", "revoke-second",
                creadoEnUtc: now.AddMinutes(-2));
            var foreign = MensajeOutbox.Crear(tenantB.Id, "outbox.event", "{}", "revoke-second",
                creadoEnUtc: now.AddMinutes(-1));
            db.MensajesOutbox.AddRange(first, second, foreign);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var processor = new OutboxRetryProcessor(new MensajeOutboxRepository(db),
                new OutboxRetryProcessorOptions(BaseDelay: TimeSpan.FromSeconds(1),
                    MaxDelay: TimeSpan.FromMinutes(1), JitterRatio: 0), () => 0.5);
            var allowed = true;
            var delivered = new List<Guid>();
            var worker = new OutboxTenantDeliveryWorker(processor,
                new CallbackGate(() => Task.FromResult(allowed), () => Task.FromResult(true)),
                new EffectDispatcher((message, _) =>
                {
                    Assert.Equal(tenantA.Id, message.EmpresaId);
                    delivered.Add(message.EventoId);
                    allowed = false;
                    return Task.CompletedTask;
                }));
            var revoked = await worker.ProcesarAsync(tenantA.Id, now);
            Assert.Equal(new OutboxRetryBatchResult(0, 2, 1, 1, 0, 0), revoked);
            Assert.Equal(new[] { first.EventoId }, delivered);
            var firstRow = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == first.Id);
            Assert.Equal(EstadoMensajeOutbox.Entregado, firstRow.Estado);
            var secondRow = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == second.Id);
            Assert.Equal(EstadoMensajeOutbox.Fallido, secondRow.Estado);
            Assert.Equal("DELIVERY_FAILED", secondRow.UltimoError);
            Assert.Null(secondRow.EntregadoEnUtc);
            await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
                worker.ProcesarAsync(tenantA.Id, now.AddMinutes(1)));
            Assert.Equal(new[] { first.EventoId }, delivered);

            allowed = true;
            var replay = await worker.ProcesarAsync(tenantA.Id, now.AddMinutes(2));
            Assert.Equal(new OutboxRetryBatchResult(0, 1, 1, 0, 0, 0), replay);
            Assert.Equal(new[] { first.EventoId, second.EventoId }, delivered);
            var replayed = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == second.Id);
            Assert.Equal(EstadoMensajeOutbox.Entregado, replayed.Estado);
            Assert.Equal(2, replayed.Intentos);
            var untouched = await db.MensajesOutbox.AsNoTracking().SingleAsync(x => x.Id == foreign.Id);
            Assert.Equal(EstadoMensajeOutbox.Pendiente, untouched.Estado);
            Assert.Equal(0, untouched.Intentos);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
