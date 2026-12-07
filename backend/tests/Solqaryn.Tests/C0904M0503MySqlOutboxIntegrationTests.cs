using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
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
/// C09-04.M05.03: integracion REAL Oracle EF Core/MySQL 8.4 efimero.
/// Prueba CAS durable de claims/reintentos entre DbContexts y frontera A/B.
/// No conecta SMTP/WhatsApp, no invoca webhooks, no usa Aiven/produccion.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C0904M0503MySqlOutboxIntegrationTests
{
    private static MySqlConnectionStringBuilder ExigirServidorEfimero(string raw)
    {
        var parsed = new MySqlConnectionStringBuilder(raw);
        if (parsed.Server is not ("127.0.0.1" or "localhost") || parsed.Port != 3306)
            throw new InvalidOperationException("MySQL local efimero: host y puerto obligatorios.");
        return parsed;
    }

    [Theory]
    [InlineData("Server=example.com;Port=3306;Database=production;User=root;Password=dummy;")]
    [InlineData("Server=localhost;Port=3307;Database=test;User=root;Password=dummy;")]
    public void RechazarConexionRemotaOPuertoNoAislado(string cadena)
    {
        Assert.Throws<InvalidOperationException>(() => ExigirServidorEfimero(cadena));
    }

    [Fact]
    public async Task ClaimsReintentosYRolloverDurables_AisladosPorTenant_SinReplay()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("MySQL efimero 8.4 requerido desde GitHub Actions.");
        ExigirServidorEfimero(raw);

        var conexion = new MySqlConnectionStringBuilder(raw)
        {
            Database = "v19_c0904m0503_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(conexion, o => o.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            int tenantA, tenantB;
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var a = new Empresa("V19 Outbox integracion A");
                var b = new Empresa("V19 Outbox integracion B");
                db.Set<Empresa>().AddRange(a, b);
                await db.SaveChangesAsync();
                (tenantA, tenantB) = (a.Id, b.Id);
                Assert.NotEqual(tenantA, tenantB);
            }

            await using (var db = new AppDbContext(options))
            {
                var repo = new MensajeOutboxRepository(db);
                await repo.AddAsync(MensajeOutbox.Crear(
                    tenantA, "crm.mensaje.preparado", "{\"canal\":\"email\"}", "integracion-clave-a"));
                await repo.AddAsync(MensajeOutbox.Crear(
                    tenantB, "crm.mensaje.preparado", "{\"canal\":\"email\"}", "integracion-clave-b"));
                await db.SaveChangesAsync();
            }

            var ahora = DateTime.UtcNow.AddMinutes(3);
            await using var contextoA = new AppDbContext(options);
            await using var contextoB = new AppDbContext(options);
            var repoA = new MensajeOutboxRepository(contextoA);
            var repoB = new MensajeOutboxRepository(contextoB);

            var intentoA = Assert.Single(await repoA.ClaimDisponiblesAsync(tenantA, ahora, 10));
            var intentoB = Assert.Single(await repoB.ClaimDisponiblesAsync(tenantB, ahora, 10));
            Assert.Equal(1, intentoA.Intentos);
            Assert.Equal(1, intentoB.Intentos);
            Assert.NotEqual(intentoA.Id, intentoB.Id);
            Assert.Empty(await repoB.ClaimDisponiblesAsync(tenantA, ahora, 10));
            Assert.Empty(await repoA.ClaimDisponiblesAsync(tenantB, ahora, 10));

            // Un worker de B no puede confirmar ni fallar un claim de A.
            Assert.False(await repoB.MarcarEntregadoAsync(
                tenantB, intentoA.Id, intentoA.Intentos, ahora.AddMinutes(1)));
            Assert.False(await repoB.RegistrarFalloAsync(
                tenantB, intentoA.Id, intentoA.Intentos, "RETRYABLE",
                ahora.AddMinutes(1), ahora.AddMinutes(5), false));
            // Un numero de intento incorrecto tampoco confirma el claim de A.
            Assert.False(await repoA.MarcarEntregadoAsync(
                tenantA, intentoA.Id, intentoA.Intentos + 1, ahora.AddMinutes(1)));

            Assert.True(await repoA.RegistrarFalloAsync(
                tenantA, intentoA.Id, intentoA.Intentos, "RETRYABLE",
                ahora.AddMinutes(1), ahora.AddMinutes(5), false));
            Assert.Empty(await repoB.ClaimDisponiblesAsync(tenantA, ahora.AddMinutes(4), 10));

            var segundoIntento = Assert.Single(
                await repoB.ClaimDisponiblesAsync(tenantA, ahora.AddMinutes(6), 10));
            Assert.Equal(intentoA.Id, segundoIntento.Id);
            Assert.Equal(intentoA.Intentos + 1, segundoIntento.Intentos);

            // El worker stale no puede marcar entregado ni duplicar el efecto.
            Assert.False(await repoA.MarcarEntregadoAsync(
                tenantA, intentoA.Id, intentoA.Intentos, ahora.AddMinutes(7)));
            Assert.True(await repoB.MarcarEntregadoAsync(
                tenantA, segundoIntento.Id, segundoIntento.Intentos, ahora.AddMinutes(7)));
            Assert.True(await repoA.MarcarEntregadoAsync(
                tenantB, intentoB.Id, intentoB.Intentos, ahora.AddMinutes(7)));
            Assert.Empty(await repoA.ClaimDisponiblesAsync(tenantA, ahora.AddMinutes(8), 10));

            // Un SaveChanges en una transaccion abortada no publica un mensaje.
            await using (var transaccional = new AppDbContext(options))
            {
                await using var tx = await transaccional.Database.BeginTransactionAsync();
                await new MensajeOutboxRepository(transaccional).AddAsync(
                    MensajeOutbox.Crear(tenantA, "crm.mensaje.preparado",
                        "{\"canal\":\"email\"}", "rollback-no-publicar"));
                await transaccional.SaveChangesAsync();
                await tx.RollbackAsync();
            }

            await using (var verificacion = new AppDbContext(options))
            {
                var repositorio = new MensajeOutboxRepository(verificacion);
                var confirmadoA = await repositorio.GetByClaveIdempotenciaAsync(
                    tenantA, "integracion-clave-a");
                var confirmadoB = await repositorio.GetByClaveIdempotenciaAsync(
                    tenantB, "integracion-clave-b");
                Assert.NotNull(confirmadoA);
                Assert.NotNull(confirmadoB);
                Assert.Equal(EstadoMensajeOutbox.Entregado, confirmadoA.Estado);
                Assert.Equal(EstadoMensajeOutbox.Entregado, confirmadoB.Estado);
                Assert.Equal(2, confirmadoA.Intentos);
                Assert.Equal(1, confirmadoB.Intentos);
                Assert.Null(await repositorio.GetByClaveIdempotenciaAsync(
                    tenantB, "integracion-clave-a"));
                Assert.Null(await repositorio.GetByClaveIdempotenciaAsync(
                    tenantA, "integracion-clave-b"));
                Assert.Null(await repositorio.GetByClaveIdempotenciaAsync(
                    tenantA, "rollback-no-publicar"));
            }

            // Fallo fisico de ACK, sin fallo del efecto: el trigger existe solo
            // en esta base efimera. El procesador real no debe reprogramar el claim.
            await using (var ackDb = new AppDbContext(options))
            {
                var ackRepo = new MensajeOutboxRepository(ackDb);
                await ackRepo.AddAsync(MensajeOutbox.Crear(tenantA, "crm.mensaje.preparado", "{}", "ack-incierto-a"));
                await ackDb.SaveChangesAsync();
                await ackDb.Database.ExecuteSqlRawAsync("CREATE TRIGGER test_outbox_ack_fault BEFORE UPDATE ON MensajesOutbox FOR EACH ROW BEGIN IF NEW.EntregadoEnUtc IS NOT NULL AND OLD.EntregadoEnUtc IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ACK test fault'; END IF; END");
                try
                {
                    var dispatcher = new CountingDispatcher();
                    var processor = new OutboxRetryProcessor(ackRepo, new OutboxRetryProcessorOptions(), () => 0.5);
                    var error = await Record.ExceptionAsync(() => processor.ProcesarLoteAsync(tenantA, ahora.AddMinutes(9), dispatcher));
                    Assert.NotNull(error);
                    var sql = error;
                    while (sql is not null && sql is not MySqlException) sql = sql.InnerException;
                    Assert.Equal(1644, Assert.IsType<MySqlException>(sql).Number);
                    Assert.Equal(1, dispatcher.Calls);
                    var durable = await ackRepo.GetByClaveIdempotenciaAsync(tenantA, "ack-incierto-a");
                    Assert.NotNull(durable);
                    Assert.Equal(EstadoMensajeOutbox.Procesando, durable.Estado);
                    Assert.Equal(1, durable.Intentos);
                    Assert.Null(durable.UltimoError);
                    Assert.Null(durable.EntregadoEnUtc);
                    Assert.Empty(await ackRepo.ClaimDisponiblesAsync(tenantA, ahora.AddMinutes(10), 10));
                    Assert.Null(await ackRepo.GetByClaveIdempotenciaAsync(tenantB, "ack-incierto-a"));
                }
                finally
                {
                    await ackDb.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS test_outbox_ack_fault");
                }
            }

            // Carrera determinista en SQL real: el primer UPDATE gana, pero
            // antes de su readback un segundo DbContext recupera y reclama.
            // El primer worker no puede recibir el nuevo intento como propio.
            await using (var stage = new AppDbContext(options))
            {
                await new MensajeOutboxRepository(stage).AddAsync(MensajeOutbox.Crear(
                    tenantB, "crm.mensaje.preparado", "{}", "claim-readback-race-b"));
                await stage.SaveChangesAsync();
            }

            var claimAt = ahora.AddMinutes(20);
            MensajeOutbox? segundoClaim = null;
            var hook = new AfterClaimUpdateInterceptor(async () =>
            {
                await using var competidor = new AppDbContext(options);
                var otroRepo = new MensajeOutboxRepository(competidor);
                Assert.Equal(1, await otroRepo.RecuperarProcesandoStaleAsync(
                    tenantB, claimAt.AddMinutes(1), claimAt.AddMinutes(11), 10));
                segundoClaim = Assert.Single(await otroRepo.ClaimDisponiblesAsync(
                    tenantB, claimAt.AddMinutes(11), 10));
            });
            var racedOptions = new DbContextOptionsBuilder<AppDbContext>()
                .UseMySQL(conexion, o => o.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
                .AddInterceptors(hook)
                .Options;
            await using (var primeroDb = new AppDbContext(racedOptions))
            {
                var primeroRepo = new MensajeOutboxRepository(primeroDb);
                Assert.Empty(await primeroRepo.ClaimDisponiblesAsync(tenantB, claimAt, 10));
                Assert.Equal(1, hook.Calls);
                Assert.NotNull(segundoClaim);
                Assert.Equal(2, segundoClaim!.Intentos);
                Assert.False(await primeroRepo.MarcarEntregadoAsync(
                    tenantB, segundoClaim.Id, 1, claimAt.AddMinutes(12)));
            }
            await using (var finalDb = new AppDbContext(options))
            {
                var finalRepo = new MensajeOutboxRepository(finalDb);
                Assert.NotNull(segundoClaim);
                Assert.True(await finalRepo.MarcarEntregadoAsync(
                    tenantB, segundoClaim!.Id, segundoClaim.Intentos, claimAt.AddMinutes(12)));
                var durableB = await finalRepo.GetByClaveIdempotenciaAsync(tenantB, "claim-readback-race-b");
                Assert.NotNull(durableB);
                Assert.Equal(EstadoMensajeOutbox.Entregado, durableB!.Estado);
                Assert.Equal(2, durableB.Intentos);
                Assert.Null(await finalRepo.GetByClaveIdempotenciaAsync(tenantA, "claim-readback-race-b"));
                var durableA = await finalRepo.GetByClaveIdempotenciaAsync(tenantA, "ack-incierto-a");
                Assert.NotNull(durableA);
                Assert.Equal(EstadoMensajeOutbox.Procesando, durableA!.Estado);
                Assert.Equal(1, durableA.Intentos);
            }

            // El recuperador selecciona el intento 1; antes de su UPDATE otro
            // contexto recupera y gana el intento 2. Ambos relojes pueden
            // situar los dos claims dentro del corte del recuperador inicial.
            var staleAt = claimAt.AddMinutes(30);
            await using (var stage = new AppDbContext(options))
            {
                var stageRepo = new MensajeOutboxRepository(stage);
                await stageRepo.AddAsync(MensajeOutbox.Crear(
                    tenantB, "crm.mensaje.preparado", "{}", "stale-attempt-race-b"));
                await stage.SaveChangesAsync();
                var original = Assert.Single(await stageRepo.ClaimDisponiblesAsync(tenantB, staleAt, 10));
                Assert.Equal(1, original.Intentos);
            }
            MensajeOutbox? vigente = null;
            var staleHook = new BeforeRecoveryUpdateInterceptor(async () =>
            {
                await using var competidor = new AppDbContext(options);
                var otro = new MensajeOutboxRepository(competidor);
                Assert.Equal(1, await otro.RecuperarProcesandoStaleAsync(
                    tenantB, staleAt.AddMinutes(1), staleAt.AddMinutes(2), 10));
                vigente = Assert.Single(await otro.ClaimDisponiblesAsync(
                    tenantB, staleAt.AddMinutes(2), 10));
            });
            var staleOptions = new DbContextOptionsBuilder<AppDbContext>()
                .UseMySQL(conexion, o => o.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
                .AddInterceptors(staleHook)
                .Options;
            await using (var staleDb = new AppDbContext(staleOptions))
            {
                var staleRepo = new MensajeOutboxRepository(staleDb);
                Assert.Equal(0, await staleRepo.RecuperarProcesandoStaleAsync(
                    tenantB, staleAt.AddMinutes(10), staleAt.AddMinutes(11), 10));
                Assert.Equal(1, staleHook.Calls);
            }
            await using (var finalDb = new AppDbContext(options))
            {
                var finalRepo = new MensajeOutboxRepository(finalDb);
                Assert.NotNull(vigente);
                var actual = await finalRepo.GetByClaveIdempotenciaAsync(tenantB, "stale-attempt-race-b");
                Assert.NotNull(actual);
                Assert.Equal(EstadoMensajeOutbox.Procesando, actual!.Estado);
                Assert.Equal(2, actual.Intentos);
                Assert.Equal(vigente!.Id, actual.Id);
                Assert.Null(actual.UltimoError);
                Assert.False(await finalRepo.MarcarEntregadoAsync(
                    tenantB, actual.Id, 1, staleAt.AddMinutes(12)));
                Assert.True(await finalRepo.MarcarEntregadoAsync(
                    tenantB, actual.Id, actual.Intentos, staleAt.AddMinutes(12)));
                Assert.Null(await finalRepo.GetByClaveIdempotenciaAsync(tenantA, "stale-attempt-race-b"));
                var aislado = await finalRepo.GetByClaveIdempotenciaAsync(tenantA, "ack-incierto-a");
                Assert.NotNull(aislado);
                Assert.Equal(EstadoMensajeOutbox.Procesando, aislado!.Estado);
                Assert.Equal(1, aislado.Intentos);
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private sealed class AfterClaimUpdateInterceptor(Func<Task> afterClaim) : DbCommandInterceptor
    {
        private int _calls;
        public int Calls => _calls;

        public override async ValueTask<int> NonQueryExecutedAsync(
            DbCommand command, CommandExecutedEventData eventData, int result,
            CancellationToken cancellationToken = default)
        {
            if (result == 1 &&
                command.CommandText.Contains("UPDATE", StringComparison.OrdinalIgnoreCase) &&
                command.CommandText.Contains("MensajesOutbox", StringComparison.OrdinalIgnoreCase) &&
                Interlocked.CompareExchange(ref _calls, 1, 0) == 0)
            {
                await afterClaim();
            }
            return result;
        }
    }

    private sealed class BeforeRecoveryUpdateInterceptor(Func<Task> beforeRecovery) : DbCommandInterceptor
    {
        private int _calls;
        public int Calls => _calls;

        public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("UPDATE", StringComparison.OrdinalIgnoreCase) &&
                command.CommandText.Contains("MensajesOutbox", StringComparison.OrdinalIgnoreCase) &&
                Interlocked.CompareExchange(ref _calls, 1, 0) == 0)
            {
                await beforeRecovery();
            }
            return result;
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
