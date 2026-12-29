using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaInt03CorreoDurableMySqlTests
{
    [Fact]
    public async Task ReservaDurable_Autoridad_AB_Carrera_Reinicio_Conciliacion()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_int03_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        AppDbContext Contexto(int empresa)
        {
            var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
            accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa;
            return new AppDbContext(options, httpContextAccessor: accessor);
        }

        await using var setup = new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var ea = new Empresa("Empresa QA A"); var eb = new Empresa("Empresa QA B");
            setup.AddRange(ea, eb);
            await setup.SaveChangesAsync();
            await using (var tx = await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, ea.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, eb.Id);
                await tx.CommitAsync();
            }
            async Task<int> CrearFactura(int empresa)
            {
                await using var db = Contexto(empresa);
                var tipo = await db.TipoClientes.Where(x => x.EsPredeterminado).Select(x => x.Id).SingleAsync();
                var cliente = new Cliente { Nombre = "Cliente sintético", TipoClienteId = tipo };
                db.Add(cliente);
                await db.SaveChangesAsync();
                var venta = new Venta { NumeroVenta = $"QA-V-{empresa}", ClienteId = cliente.Id,
                    ClienteNombre = cliente.Nombre, Fecha = DateTime.UtcNow, Subtotal = 10, Total = 10 };
                db.Add(venta);
                await db.SaveChangesAsync();
                var factura = new Factura { VentaId = venta.Id, NumeroFactura = $"QA-F-{empresa}",
                    EmpresaNombre = "Empresa QA", ClienteNombre = cliente.Nombre, VendedorNombreUsuario = "QA",
                    Estado = EstadoFactura.Emitida, Subtotal = 10, Total = 10 };
                db.Add(factura);
                await db.SaveChangesAsync();
                return factura.Id;
            }
            var fa = await CrearFactura(ea.Id);
            var fb = await CrearFactura(eb.Id);
            const string clave = "factura-correo-v1:prueba";
            const string huella = "huella-sintetica-sin-pii";
            async Task<ReservaCorreoFactura> Reserva(int empresa, int factura, string k, string h)
            {
                await using var db = Contexto(empresa);
                return await new FacturaCompartirRepository(db).ReservarCorreoAsync(factura, k, h);
            }

            // HttpContextAccessor usa AsyncLocal. Cada llamada se ejecuta en su
            // contexto de ejecución propio para que el fixture no mezcle el tenant.
            var carreras = await Task.WhenAll(Enumerable.Range(0, 8)
                .Select(_ => Task.Run(() => Reserva(ea.Id, fa, clave, huella))));
            var ganador = Assert.Single(carreras.Where(x => x.Adquirida));
            Assert.All(carreras.Where(x => !x.Adquirida), x => Assert.Equal("SMTP_ESTADO_INCIERTO", x.Codigo));
            var otra = await Reserva(eb.Id, fb, clave, huella);
            Assert.True(otra.Adquirida);
            Assert.NotEqual(ganador.Id, otra.Id);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Reserva(eb.Id, fa, clave, huella));
            Assert.Equal("CLAVE_REUTILIZADA", (await Reserva(ea.Id, fa, clave, "otro-destinatario")).Codigo);

            await using (var db = Contexto(ea.Id))
            {
                var repo = new FacturaCompartirRepository(db);
                var generico = new MensajeOutboxRepository(db);
                var futuro = DateTime.UtcNow.AddDays(1);
                Assert.Equal(0, await generico.RecuperarProcesandoStaleAsync(ea.Id, futuro, futuro, 200));
                Assert.Empty(await generico.ClaimDisponiblesAsync(ea.Id, futuro, 200));
                Assert.False(await generico.MarcarEntregadoAsync(ea.Id, ganador.Id, ganador.Intento, futuro));
                Assert.False(await repo.FinalizarCorreoAsync(fa, ganador.Id, ganador.Intento + 1, "ENVIADO", true, false, null));
                Assert.True(await repo.FinalizarCorreoAsync(fa, ganador.Id, ganador.Intento, "ENVIADO", true, false,
                    "solqaryn-11111111111111111111111111111111"));
                Assert.False(await repo.FinalizarCorreoAsync(fa, ganador.Id, ganador.Intento, "SMTP_TEMPORAL", false, true, null));
            }
            var replay = await Reserva(ea.Id, fa, clave, huella);
            Assert.False(replay.Adquirida);
            Assert.Equal("ENVIADO", replay.Codigo);
            Assert.Equal("solqaryn-11111111111111111111111111111111", replay.MensajeId);

            await using (var db = Contexto(eb.Id))
            {
                var repo = new FacturaCompartirRepository(db);
                Assert.True(await repo.FinalizarCorreoAsync(fb, otra.Id, otra.Intento, "SMTP_TEMPORAL", false, true, null));
            }
            Assert.Equal("SMTP_TEMPORAL", (await Reserva(eb.Id, fb, clave, huella)).Codigo);
            // Reloj adelantado solo en esta base descartable; no toca los registros de QA.
            await setup.MensajesOutbox.Where(x => x.Id == otra.Id).ExecuteUpdateAsync(s =>
                s.SetProperty(x => x.DisponibleDesdeUtc, DateTime.UtcNow.AddSeconds(-1)));
            var retry = await Reserva(eb.Id, fb, clave, huella);
            Assert.True(retry.Adquirida);
            Assert.Equal(2, retry.Intento);
            await using (var db = Contexto(eb.Id))
            {
                var repo = new FacturaCompartirRepository(db);
                Assert.False(await repo.FinalizarCorreoAsync(fb, retry.Id, 1, "ENVIADO", true, false, null));
                Assert.True(await repo.FinalizarCorreoAsync(fb, retry.Id, retry.Intento, "SMTP_ESTADO_INCIERTO", false, false, null));
            }
            var incierto = await Reserva(eb.Id, fb, clave, huella);
            Assert.False(incierto.Adquirida);
            Assert.Equal("SMTP_ESTADO_INCIERTO", incierto.Codigo);

            var filas = await setup.MensajesOutbox.AsNoTracking().Where(x =>
                x.TipoEvento == ReservaCorreoFactura.TipoEvento).ToListAsync();
            Assert.Equal(2, filas.Count);
            Assert.All(filas, f => Assert.DoesNotContain("@", f.PayloadJson));
            Assert.Equal(EstadoMensajeOutbox.Entregado, filas.Single(f=>f.EmpresaId==ea.Id).Estado);
            Assert.Equal(EstadoMensajeOutbox.DeadLetter, filas.Single(f=>f.EmpresaId==eb.Id).Estado);
        }
        finally
        {
            await setup.Database.EnsureDeletedAsync();
        }
    }
}
