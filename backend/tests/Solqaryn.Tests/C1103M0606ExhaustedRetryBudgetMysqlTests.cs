using Microsoft.EntityFrameworkCore;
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
/// C11-03.M06.06 F06/B12/ID14: MySQL efímero real; un claim stale
/// del último intento no autoriza un nuevo efecto. No usa proveedores reales.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C1103M0606ExhaustedRetryBudgetMysqlTests
{
    [Fact]
    public async Task StaleUltimoIntento_NoReenvia_ConservaDeadLetterYSeparaTenant()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("MySQL efímero 8.4 requerido.");
        var builder = new MySqlConnectionStringBuilder(raw);
        if (builder.Server is not ("127.0.0.1" or "localhost") || builder.Port != 3306)
            throw new InvalidOperationException("MySQL local efímero: host y puerto obligatorios.");
        builder.Database = "c1103_budget_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(builder.ConnectionString, o => o.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        var now = DateTime.UtcNow;
        int a, b;
        try
        {
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var empresaA = new Empresa("C1103 presupuesto A");
                var empresaB = new Empresa("C1103 presupuesto B");
                db.Set<Empresa>().AddRange(empresaA, empresaB);
                await db.SaveChangesAsync();
                (a, b) = (empresaA.Id, empresaB.Id);
                var repo = new MensajeOutboxRepository(db);
                await repo.AddAsync(MensajeOutbox.Crear(a, "ventas.factura.emitida", "{}", "budget-same-key", creadoEnUtc: now.AddMinutes(-1)));
                await repo.AddAsync(MensajeOutbox.Crear(b, "ventas.factura.emitida", "{}", "budget-same-key", creadoEnUtc: now.AddMinutes(-1)));
                await db.SaveChangesAsync();
                var first = Assert.Single(await repo.ClaimDisponiblesAsync(a, now, 10));
                Assert.Equal(1, first.Intentos);
                Assert.Equal(EstadoMensajeOutbox.Procesando, first.Estado);
            }

            // Simular proceso perdido tras el último intento: no hay ACK ni
            // prueba de fallo del destinatario; el segundo claim no debe enviar.
            var dispatcher = new CountingDispatcher();
            var later = now.AddMinutes(11);
            await using (var db = new AppDbContext(options))
            {
                var repo = new MensajeOutboxRepository(db);
                var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(MaxAttempts: 1));
                var result = await processor.ProcesarLoteAsync(a, later, dispatcher);
                Assert.Equal(1, result.StaleRecuperados);
                Assert.Equal(1, result.Reclamados);
                Assert.Equal(0, result.Entregados);
                Assert.Equal(0, result.Reprogramados);
                Assert.Equal(1, result.DeadLetter);
                Assert.Equal(0, dispatcher.Calls);
            }
            await using (var db = new AppDbContext(options))
            {
                var repo = new MensajeOutboxRepository(db);
                var exhausted = await repo.GetByClaveIdempotenciaAsync(a, "budget-same-key");
                Assert.NotNull(exhausted);
                Assert.Equal(EstadoMensajeOutbox.DeadLetter, exhausted!.Estado);
                Assert.Equal(2, exhausted.Intentos);
                Assert.Equal("RETRY_BUDGET_EXHAUSTED_RECONCILIATION_REQUIRED", exhausted.UltimoError);
                Assert.Null(exhausted.EntregadoEnUtc);
                Assert.Null(exhausted.ProcesandoDesdeUtc);
                Assert.False(await repo.MarcarEntregadoAsync(a, exhausted.Id, 1, later));
                var other = await repo.GetByClaveIdempotenciaAsync(b, "budget-same-key");
                Assert.NotNull(other);
                Assert.Equal(EstadoMensajeOutbox.Pendiente, other!.Estado);
                Assert.Equal(0, other.Intentos);
                var processor = new OutboxRetryProcessor(repo, new OutboxRetryProcessorOptions(MaxAttempts: 1));
                var retry = await processor.ProcesarLoteAsync(a, later.AddMinutes(11), dispatcher);
                Assert.Equal(0, retry.Reclamados);
                Assert.Equal(0, dispatcher.Calls);
                // El presupuesto de un mensaje válido sí permite su último intento.
                await repo.AddAsync(MensajeOutbox.Crear(a, "ventas.factura.emitida", "{}", "budget-valid-key", creadoEnUtc: later));
                await db.SaveChangesAsync();
                var valid = await processor.ProcesarLoteAsync(a, later.AddMinutes(12), dispatcher);
                Assert.Equal(1, valid.Entregados);
                Assert.Equal(1, dispatcher.Calls);
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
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
}
