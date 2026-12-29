using System.Data.Common;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaSucursalGaleriaMySqlTests
{
    private static string Id() => Guid.NewGuid().ToString("N");

    [Fact]
    public async Task V8_Concurrencia_A_B_Retiro_Auditoria_Rollback()
    {
        // Exclusivamente MySQL descartable del runner, nunca Aiven ni secretos.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_suc_gal_{Id()};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var a = 0; var b = 0; var sa = 0; var sb = 0; var legacy = 0;
        try
        {
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                await QaSucursalGaleriaSchema.VerifyPhysicalAsync(setup);
                await QaCentroCostoOwnershipV10.VerifyPhysicalAsync(setup);
                // Reconstruir únicamente el delta pre-V8 en la base descartable vacía.
                // V10 añadió otra FK que depende del índice creado por V8. Desmontar
                // temporalmente esa dependencia antes del índice y restaurarla con
                // el DDL canónico de V10 antes de cualquier prueba funcional.
                // No se desactivan globalmente las restricciones ni se cambian
                // migraciones históricas o marcadores V10.
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM SucursalesGalerias").SingleAsync());
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM CentrosCosto").SingleAsync());
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Cajas").SingleAsync());
                // PHY01 reusa el mismo índice V8. Desmontar sólo su FK en el banco descartable.
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ActivosFijos").SingleAsync());
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ActivosFijosEventos").SingleAsync());
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE ActivosFijosEventos DROP FOREIGN KEY FK_ActivoEvento_Sucursal");
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE ActivosFijos DROP FOREIGN KEY FK_Activos_Sucursal");
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE Cajas DROP FOREIGN KEY FK_Cajas_Fisica_EmpresaSucursal");
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE CentrosCosto DROP FOREIGN KEY FK_CentrosCosto_SucursalOwner");
                await setup.Database.ExecuteSqlRawAsync("DROP TABLE SucursalesGalerias");
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE Sucursales DROP INDEX UX_Sucursales_EmpresaId_Id");
                await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaSucursalGaleriaSchema.MigrationId}");
                var ea = new Empresa("Galería A");
                var eb = new Empresa("Galería B");
                setup.AddRange(ea, eb);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var sucA = new Sucursal { EmpresaId = a, Nombre = "Sucursal A", Codigo = "QA-GAL" };
                var sucB = new Sucursal { EmpresaId = b, Nombre = "Sucursal B", Codigo = "QA-GAL" };
                var sinOwner = new Sucursal { EmpresaId = null, Nombre = "Histórica", Codigo = "QA-GAL-LEGACY" };
                setup.AddRange(sucA, sucB, sinOwner);
                await setup.SaveChangesAsync();
                sa = sucA.Id; sb = sucB.Id; legacy = sinOwner.Id;
                // Reejecutar la migración EF V8 exacta y reponer la FK que depende
                // de su índice. La comprobación V10 debe pasar antes de continuar.
                await setup.Database.MigrateAsync();
                await setup.Database.ExecuteSqlRawAsync(QaCentroCostoOwnershipV10.CompositeForeignKeyDdl);
                await setup.Database.ExecuteSqlRawAsync(QaCajaFisicaPhysicalContract.ForeignKeys.Single(x=>x.Contains("FK_Cajas_Fisica_EmpresaSucursal",StringComparison.Ordinal)));
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE ActivosFijos ADD CONSTRAINT FK_Activos_Sucursal FOREIGN KEY(EmpresaId,SucursalId) REFERENCES Sucursales(EmpresaId,Id) ON DELETE RESTRICT");
                await setup.Database.ExecuteSqlRawAsync("ALTER TABLE ActivosFijosEventos ADD CONSTRAINT FK_ActivoEvento_Sucursal FOREIGN KEY(EmpresaId,SucursalNuevaId) REFERENCES Sucursales(EmpresaId,Id) ON DELETE RESTRICT");
                await QaActivoFijoPhysicalContract.VerificarAsync(setup);
                await QaActivoCicloPhysicalContract.VerificarAsync(setup);
                await QaCajaFisicaPhysicalContract.VerificarAsync(setup);
                Assert.Empty(await setup.Database.GetPendingMigrationsAsync());
                Assert.False(setup.Database.HasPendingModelChanges());
                await QaSucursalGaleriaSchema.VerifyPhysicalAsync(setup);
                await QaCentroCostoOwnershipV10.VerifyPhysicalAsync(setup);
                Assert.Equal(3, await setup.Set<Sucursal>().CountAsync());
                Assert.Null((await setup.Set<Sucursal>().SingleAsync(x => x.Id == legacy)).EmpresaId);
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM SucursalesGalerias").SingleAsync());
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM CentrosCosto").SingleAsync());

                // Probar que la FK repuesta rechaza realmente el cruce, aun sin
                // contexto HTTP ni el guard de escritura de la aplicación.
                await using (var physical = new AppDbContext(options))
                {
                    physical.Set<Solqaryn.Domain.Entities.Contabilidad.CentroCosto>().Add(new()
                    {
                        EmpresaId = a, SucursalId = sb,
                        Tipo = Solqaryn.Domain.Entities.Contabilidad.TipoCentroCosto.Sucursal,
                        Codigo = "QA-GAL-CRUCE", Nombre = "QA GAL cruce"
                    });
                    var failure = await Assert.ThrowsAsync<DbUpdateException>(() => physical.SaveChangesAsync());
                    var mysql = Assert.IsType<MySql.Data.MySqlClient.MySqlException>(failure.GetBaseException());
                    Assert.Equal(1452, mysql.Number);
                    Assert.Contains("FK_CentrosCosto_SucursalOwner", mysql.Message);
                }
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM CentrosCosto").SingleAsync());

                var version = Id();
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO SucursalesGalerias (EmpresaId,SucursalId,Version,ImagenesJson,PendientesRetiroJson)
                    VALUES ({a},{sb},{version},'[]','[]')
                    """));
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO SucursalesGalerias (EmpresaId,SucursalId,Version,ImagenesJson,PendientesRetiroJson)
                    VALUES ({a},{legacy},{version},'[]','[]')
                    """));
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO SucursalesGalerias (EmpresaId,SucursalId,Version,ImagenesJson,PendientesRetiroJson)
                    VALUES ({a},{sa},{version},'[1,2,3,4,5,6]','[]')
                    """));
            }

            HttpContextAccessor Authority(int? empresa)
            {
                var access = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
                if (empresa.HasValue) access.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa.Value;
                return access;
            }
            StorageTenantContext Tenant(int empresa) => StorageTenantContext.Desde(
                new UsuarioTenantScopeActual(2, empresa, 1, "QA", true));
            IAuditoriaService Audit(AppDbContext db, HttpContextAccessor access)
            {
                var current = new Mock<ICurrentUserService>();
                current.SetupGet(u => u.UsuarioId).Returns(2);
                current.SetupGet(u => u.NombreUsuario).Returns("fixture-galeria");
                return new AuditoriaService(new AuditoriaRepository(db), current.Object, access,
                    NullLogger<AuditoriaService>.Instance);
            }
            SucursalGaleria Gallery(int empresa, int suc, string version, string[] fotos, string[]? pendientes = null) => new()
            {
                EmpresaId = empresa, SucursalId = suc, Version = version,
                ImagenesJson = JsonSerializer.Serialize(fotos.Select(id => new { Id = id, ContentType = "image/png" })),
                PendientesRetiroJson = JsonSerializer.Serialize(pendientes ?? Array.Empty<string>())
            };
            async Task<bool> Guardar(int empresa, int suc, SucursalGaleria galeria, string version, int antes, int despues)
            {
                var access = Authority(empresa);
                await using var db = new AppDbContext(options, httpContextAccessor: access);
                return await new SucursalGaleriaRepository(db, Audit(db, access)).IntentarGuardarAsync(
                    Tenant(empresa), galeria, version, antes, despues, default);
            }

            var fa = Id(); var fb = Id(); var fc = Id();
            var va = Id(); var vb = Id(); var vc = Id();
            var race = await Task.WhenAll(
                Guardar(a, sa, Gallery(a, sa, va, new[] { fa }), "", 0, 1),
                Guardar(a, sa, Gallery(a, sa, vb, new[] { fb }), "", 0, 1));
            Assert.Single(race.Where(x => x));
            var ganadora = race[0] ? fa : fb;
            var versionGanadora = race[0] ? va : vb;
            Assert.True(await Guardar(b, sb, Gallery(b, sb, vc, new[] { fc }), "", 0, 1));
            {
                var access = Authority(a);
                await using var db = new AppDbContext(options, httpContextAccessor: access);
                var repo = new SucursalGaleriaRepository(db, Audit(db, access));
                var actual = await repo.ObtenerAsync(Tenant(a), sa, default);
                Assert.NotNull(actual);
                Assert.Contains(ganadora, actual.ImagenesJson);
                Assert.Equal(versionGanadora, actual.Version);
                Assert.Single(await db.Set<SucursalGaleria>().ToListAsync());
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(a), sb, default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(a), legacy, default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(b), sb, default));
                Assert.False(await repo.IntentarGuardarAsync(Tenant(a), Gallery(a, sa, Id(), Array.Empty<string>()), "", 1, 0, default));
                Assert.False(await repo.ConfirmarRetirosAsync(Tenant(a), sa, versionGanadora, new[] { ganadora }, default));
                var siguiente = Id();
                Assert.True(await repo.IntentarGuardarAsync(Tenant(a),
                    Gallery(a, sa, siguiente, Array.Empty<string>(), new[] { ganadora }), versionGanadora, 1, 0, default));
                Assert.False(await repo.ConfirmarRetirosAsync(Tenant(a), sa, versionGanadora, new[] { ganadora }, default));
                Assert.True(await repo.ConfirmarRetirosAsync(Tenant(a), sa, siguiente, new[] { ganadora }, default));
                var retirada = await repo.ObtenerAsync(Tenant(a), sa, default);
                Assert.NotNull(retirada);
                Assert.Equal("[]", retirada.PendientesRetiroJson);
                Assert.Equal(siguiente, retirada.Version);
                // Fallo de auditoría: rollback de la modificación.
                var auditoriaRota = new Mock<IAuditoriaService>(MockBehavior.Strict);
                var roto = new SucursalGaleriaRepository(db, auditoriaRota.Object);
                await Assert.ThrowsAnyAsync<Exception>(() => roto.IntentarGuardarAsync(Tenant(a),
                    Gallery(a, sa, Id(), new[] { Id() }), siguiente, 0, 1, default));
                Assert.Equal(siguiente, (await repo.ObtenerAsync(Tenant(a), sa, default))!.Version);
                Assert.Equal(3, await db.RegistrosAuditoria.CountAsync(x => x.EmpresaId == a && x.Entidad == nameof(SucursalGaleria)));
            }
            {
                var access = Authority(null);
                access.HttpContext!.Items[AppDbContext.PublicStoreTenantItemKey] = a;
                await using var db = new AppDbContext(options, httpContextAccessor: access);
                Assert.Empty(await db.Set<SucursalGaleria>().ToListAsync());
                await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                    new SucursalGaleriaRepository(db, Audit(db, access)).ObtenerAsync(Tenant(a), sa, default));
            }
            {
                await using var db = new AppDbContext(options);
                db.Add(Gallery(b, sb, Id(), Array.Empty<string>()));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
            }
            {
                await using var db = new AppDbContext(options);
                await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE Sucursales SET Eliminado=1 WHERE Id={sb}");
                var access = Authority(b);
                await using var privado = new AppDbContext(options, httpContextAccessor: access);
                Assert.Empty(await privado.Set<SucursalGaleria>().ToListAsync());
                await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                    new SucursalGaleriaRepository(privado, Audit(privado, access)).ObtenerAsync(Tenant(b), sb, default));
            }
        }
        finally
        {
            await using var db = new AppDbContext(options);
            await db.Database.EnsureDeletedAsync();
        }
    }
}
