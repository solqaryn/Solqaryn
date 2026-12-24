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
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaRegistroGaleriaMySqlTests
{
    private static string Id() => Guid.NewGuid().ToString("N");

    // Selección cerrada de SQL de fixture. Sólo los valores se enlazan como parámetros.
    internal static (string Insert, string ChangeOwner, string Count) SqlFixture(TipoRegistroGaleria tipo) => tipo switch
    {
        TipoRegistroGaleria.Almacen => (
            "INSERT INTO AlmacenesGalerias (EmpresaId,AlmacenId,Version,ImagenesJson,PendientesRetiroJson) VALUES ({0},{1},{2},{3},'[]')",
            "UPDATE AlmacenesGalerias SET EmpresaId={0} WHERE AlmacenId={1}",
            "SELECT COUNT(*) AS Value FROM AlmacenesGalerias WHERE EmpresaId={0} AND AlmacenId={1}"),
        TipoRegistroGaleria.UbicacionAlmacen => (
            "INSERT INTO UbicacionesAlmacenGalerias (EmpresaId,UbicacionAlmacenId,Version,ImagenesJson,PendientesRetiroJson) VALUES ({0},{1},{2},{3},'[]')",
            "UPDATE UbicacionesAlmacenGalerias SET EmpresaId={0} WHERE UbicacionAlmacenId={1}",
            "SELECT COUNT(*) AS Value FROM UbicacionesAlmacenGalerias WHERE EmpresaId={0} AND UbicacionAlmacenId={1}"),
        TipoRegistroGaleria.Proveedor => (
            "INSERT INTO ProveedoresGalerias (EmpresaId,ProveedorId,Version,ImagenesJson,PendientesRetiroJson) VALUES ({0},{1},{2},{3},'[]')",
            "UPDATE ProveedoresGalerias SET EmpresaId={0} WHERE ProveedorId={1}",
            "SELECT COUNT(*) AS Value FROM ProveedoresGalerias WHERE EmpresaId={0} AND ProveedorId={1}"),
        _ => throw new InvalidOperationException("Tipo de galería fuera del fixture.")
    };

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen)]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen)]
    [InlineData(TipoRegistroGaleria.Proveedor)]
    public async Task ContratoV9_Propiedad_Concurrencia_Retiros_Auditoria_YTraslados(TipoRegistroGaleria tipo)
    {
        // Base nueva y descartable; no se lee ConnectionStrings ni Aiven.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_reg_gal_{Id()};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        int a, b, sa, sa2, sb, aa, aa2, ab, ia, ib, legacy;
        string entidad;
        var sqlFixture = SqlFixture(tipo);
        ModuloSistema modulo;
        try
        {
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var applied = (await setup.Database.GetAppliedMigrationsAsync()).ToArray();
                Assert.Contains(QaSucursalGaleriaSchema.MigrationId, applied);
                Assert.Contains(QaRegistroGaleriaSchema.MigrationId, applied);
                Assert.Empty(await setup.Database.GetPendingMigrationsAsync());
                Assert.False(setup.Database.HasPendingModelChanges());
                await QaSucursalGaleriaSchema.VerifyPhysicalAsync(setup);
                var ea = new Empresa("Registros A"); var eb = new Empresa("Registros B");
                setup.AddRange(ea, eb);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var s1 = new Sucursal { EmpresaId = a, Nombre = "A1", Codigo = "RG-A1" };
                var s2 = new Sucursal { EmpresaId = a, Nombre = "A2", Codigo = "RG-A2" };
                var s3 = new Sucursal { EmpresaId = b, Nombre = "B", Codigo = "RG-B" };
                var sl = new Sucursal { EmpresaId = null, Nombre = "Legacy", Codigo = "RG-L" };
                setup.AddRange(s1, s2, s3, sl);
                await setup.SaveChangesAsync();
                sa = s1.Id; sa2 = s2.Id; sb = s3.Id;
                Almacen Al(Sucursal s, string codigo) => new() { SucursalId = s.Id, Sucursal = s, Codigo = codigo, Nombre = codigo, Tipo = TipoAlmacen.Bodega };
                var a1 = Al(s1, "RG-A1"); var a2 = Al(s2, "RG-A2"); var b1 = Al(s3, "RG-B"); var al = Al(sl, "RG-L");
                setup.AddRange(a1, a2, b1, al);
                await setup.SaveChangesAsync();
                aa = a1.Id; aa2 = a2.Id; ab = b1.Id;
                UbicacionAlmacen Ub(Almacen al, string codigo) => new() { AlmacenId = al.Id, Almacen = al, Codigo = codigo, Nombre = codigo, Tipo = TipoUbicacionAlmacen.Bin };
                var u1 = Ub(a1, "RG-U1"); var u2 = Ub(b1, "RG-U2"); var ul = Ub(al, "RG-UL");
                setup.AddRange(u1, u2, ul);
                await setup.SaveChangesAsync();
                var p1 = new Proveedor { Nombre = "Proveedor A" };
                var p2 = new Proveedor { Nombre = "Proveedor B" };
                var pl = new Proveedor { Nombre = "Proveedor sin propietario" };
                setup.AddRange(p1, p2, pl);
                setup.Entry(p1).Property<int?>("EmpresaId").CurrentValue = a;
                setup.Entry(p2).Property<int?>("EmpresaId").CurrentValue = b;
                await setup.SaveChangesAsync();
                (ia, ib, legacy, entidad, modulo) = tipo switch
                {
                    TipoRegistroGaleria.Almacen => (a1.Id, b1.Id, al.Id, "AlmacenGaleria", ModuloSistema.Almacenes),
                    TipoRegistroGaleria.UbicacionAlmacen => (u1.Id, u2.Id, ul.Id, "UbicacionAlmacenGaleria", ModuloSistema.UbicacionesAlmacen),
                    TipoRegistroGaleria.Proveedor => (p1.Id, p2.Id, pl.Id, "ProveedorGaleria", ModuloSistema.Proveedores),
                    _ => throw new InvalidOperationException()
                };
                var insert = sqlFixture.Insert;
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlRawAsync(insert, a, ib, Id(), "[]"));
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlRawAsync(insert, a, legacy, Id(), "[]"));
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlRawAsync(insert, a, ia, Id(), "[1,2,3,4,5,6]"));
                await Assert.ThrowsAnyAsync<DbException>(() => setup.Database.ExecuteSqlRawAsync(insert, a, ia, Id(), "{}"));
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>(sqlFixture.Count, a, ia).SingleAsync());
                await using (var tx = await setup.Database.BeginTransactionAsync())
                {
                    Assert.Equal(1, await setup.Database.ExecuteSqlRawAsync(insert, a, ia, Id(), "[]"));
                    Assert.Equal(1L, await setup.Database.SqlQueryRaw<long>(sqlFixture.Count, a, ia).SingleAsync());
                    await tx.RollbackAsync();
                }
                Assert.Equal(0L, await setup.Database.SqlQueryRaw<long>(sqlFixture.Count, a, ia).SingleAsync());
            }

            HttpContextAccessor Authority(int? empresa)
            {
                var access = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
                if (empresa.HasValue) access.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa.Value;
                return access;
            }
            StorageTenantContext Tenant(int empresa) => StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, empresa, 1, "QA", true));
            IAuditoriaService Audit(AppDbContext db, HttpContextAccessor access)
            {
                var current = new Mock<ICurrentUserService>();
                current.SetupGet(u => u.UsuarioId).Returns(2);
                current.SetupGet(u => u.NombreUsuario).Returns("fixture-registros");
                return new AuditoriaService(new AuditoriaRepository(db), current.Object, access, NullLogger<AuditoriaService>.Instance);
            }
            RegistroGaleriaClave Clave(int id) => new(tipo, id);
            RegistroGaleriaEstado Gal(int empresa, int id, string version, string[] fotos, string[]? pendientes = null) => new()
            {
                EmpresaId = empresa, Clave = Clave(id), Version = version,
                ImagenesJson = JsonSerializer.Serialize(fotos.Select(f => new { Id = f, ContentType = "image/png" })),
                PendientesRetiroJson = JsonSerializer.Serialize(pendientes ?? Array.Empty<string>())
            };
            async Task<bool> Guardar(int empresa, RegistroGaleriaEstado galeria, string version, int antes, int despues)
            {
                var access = Authority(empresa);
                await using var db = new AppDbContext(options, httpContextAccessor: access);
                return await new RegistroGaleriaRepository(db, Audit(db, access)).IntentarGuardarAsync(Tenant(empresa), galeria, version, antes, despues, default);
            }

            var f1 = Id(); var f2 = Id(); var v1 = Id(); var v2 = Id();
            var race = await Task.WhenAll(Guardar(a, Gal(a, ia, v1, new[] { f1 }), "", 0, 1),
                                          Guardar(a, Gal(a, ia, v2, new[] { f2 }), "", 0, 1));
            Assert.Single(race.Where(x => x));
            var foto = race[0] ? f1 : f2; var version = race[0] ? v1 : v2;
            var versionB = Id(); var fotoB = Id();
            Assert.True(await Guardar(b, Gal(b, ib, versionB, new[] { fotoB }), "", 0, 1));

            // Comprobar el contrato físico independientemente de la API.
            await using (var raw = new AppDbContext(options))
            {
                await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlRawAsync(
                    sqlFixture.ChangeOwner, b, ia));
                switch (tipo)
                {
                    case TipoRegistroGaleria.Almacen:
                        Assert.Equal(1, await raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Almacenes SET SucursalId={sa2} WHERE Id={aa}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Almacenes SET SucursalId={sb} WHERE Id={aa}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Sucursales SET EmpresaId={b} WHERE Id={sa2}"));
                        break;
                    case TipoRegistroGaleria.UbicacionAlmacen:
                        Assert.Equal(1, await raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE UbicacionesAlmacen SET AlmacenId={aa2} WHERE Id={ia}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE UbicacionesAlmacen SET AlmacenId={ab} WHERE Id={ia}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Almacenes SET SucursalId={sb} WHERE Id={aa2}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Sucursales SET EmpresaId={b} WHERE Id={sa2}"));
                        break;
                    case TipoRegistroGaleria.Proveedor:
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Proveedores SET EmpresaId={b} WHERE Id={ia}"));
                        await Assert.ThrowsAnyAsync<DbException>(() => raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Proveedores SET EmpresaId=NULL WHERE Id={ia}"));
                        break;
                }
            }

            var accessA = Authority(a);
            await using (var db = new AppDbContext(options, httpContextAccessor: accessA))
            {
                var repo = new RegistroGaleriaRepository(db, Audit(db, accessA));
                var propiedad = new RegistroGaleriaPropiedad(db);
                Assert.True(await propiedad.PerteneceAsync(Tenant(a), Clave(ia), default));
                Assert.False(await propiedad.PerteneceAsync(Tenant(a), Clave(ib), default));
                Assert.False(await propiedad.PerteneceAsync(Tenant(a), Clave(legacy), default));
                var actual = await repo.ObtenerAsync(Tenant(a), Clave(ia), default);
                Assert.NotNull(actual);
                Assert.Equal(version, actual.Version);
                Assert.Contains(foto, actual.ImagenesJson);
                Assert.Equal(Clave(ia), actual.Clave);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(a), Clave(ib), default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(a), Clave(legacy), default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(b), Clave(ib), default));
                Assert.False(await repo.IntentarGuardarAsync(Tenant(a), Gal(a, ib, Id(), new[] { Id() }), "", 0, 1, default));
                Assert.False(await repo.IntentarGuardarAsync(Tenant(a), Gal(a, ia, Id(), Array.Empty<string>()), "", 1, 0, default));
                Assert.False(await repo.ConfirmarRetirosAsync(Tenant(a), Clave(ia), version, new[] { foto }, default));
                var siguiente = Id();
                Assert.True(await repo.IntentarGuardarAsync(Tenant(a), Gal(a, ia, siguiente, Array.Empty<string>(), new[] { foto }), version, 1, 0, default));
                Assert.False(await repo.ConfirmarRetirosAsync(Tenant(a), Clave(ia), version, new[] { foto }, default));
                Assert.True(await repo.ConfirmarRetirosAsync(Tenant(a), Clave(ia), siguiente, new[] { foto }, default));
                var retirada = await repo.ObtenerAsync(Tenant(a), Clave(ia), default);
                Assert.NotNull(retirada);
                Assert.Equal(siguiente, retirada.Version);
                Assert.Equal("[]", retirada.ImagenesJson);
                Assert.Equal("[]", retirada.PendientesRetiroJson);
                var roto = new RegistroGaleriaRepository(db, new Mock<IAuditoriaService>(MockBehavior.Strict).Object);
                await Assert.ThrowsAnyAsync<Exception>(() => roto.IntentarGuardarAsync(Tenant(a), Gal(a, ia, Id(), new[] { Id() }), siguiente, 0, 1, default));
                Assert.Equal(siguiente, (await repo.ObtenerAsync(Tenant(a), Clave(ia), default))!.Version);
                Assert.Equal(3, await db.RegistrosAuditoria.CountAsync(x => x.EmpresaId == a && x.Entidad == entidad && x.Modulo == modulo));
            }
            var accessB = Authority(b);
            await using (var db = new AppDbContext(options, httpContextAccessor: accessB))
            {
                var repo = new RegistroGaleriaRepository(db, Audit(db, accessB));
                Assert.Equal(versionB, (await repo.ObtenerAsync(Tenant(b), Clave(ib), default))!.Version);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ObtenerAsync(Tenant(b), Clave(ia), default));
            }
            var publico = Authority(null);
            publico.HttpContext!.Items[AppDbContext.PublicStoreTenantItemKey] = a;
            await using (var db = new AppDbContext(options, httpContextAccessor: publico))
            {
                Assert.False(await new RegistroGaleriaPropiedad(db).PerteneceAsync(Tenant(a), Clave(ia), default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => new RegistroGaleriaRepository(db, Audit(db, publico)).ObtenerAsync(Tenant(a), Clave(ia), default));
            }
            if (tipo != TipoRegistroGaleria.Proveedor)
            {
                await using var raw = new AppDbContext(options);
                if (tipo == TipoRegistroGaleria.Almacen)
                    await raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE Almacenes SET Eliminado=1 WHERE Id={ia}");
                else
                    await raw.Database.ExecuteSqlInterpolatedAsync($"UPDATE UbicacionesAlmacen SET Eliminado=1 WHERE Id={ia}");
                await using var privado = new AppDbContext(options, httpContextAccessor: accessA);
                Assert.False(await new RegistroGaleriaPropiedad(privado).PerteneceAsync(Tenant(a), Clave(ia), default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => new RegistroGaleriaRepository(privado, Audit(privado, accessA)).ObtenerAsync(Tenant(a), Clave(ia), default));
            }
        }
        finally
        {
            await using var db = new AppDbContext(options);
            await db.Database.EnsureDeletedAsync();
        }
    }
}
