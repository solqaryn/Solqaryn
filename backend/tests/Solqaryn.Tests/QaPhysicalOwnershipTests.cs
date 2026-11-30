using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaPhysicalOwnershipTests
{
    [Fact]
    public async Task InMemory_Aislamiento_Fisico_AB_Legacy_Y_Escrituras()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("qa-physical-" + Guid.NewGuid().ToString("N")).Options;
        await VerifyAsync(options);
    }

    internal static async Task VerifyAsync(DbContextOptions<AppDbContext> options)
    {
        var prefix = "QAP" + Guid.NewGuid().ToString("N")[..12];
        int ea, eb, sa, sb, wa, wb, ua, ub;
        await using (var setup = new AppDbContext(options))
        {
            var empresaA = new Empresa(prefix + "A");
            var empresaB = new Empresa(prefix + "B");
            setup.Set<Empresa>().AddRange(empresaA, empresaB);
            await setup.SaveChangesAsync();
            ea = empresaA.Id; eb = empresaB.Id;
            Sucursal Branch(string suffix, int? owner) => new()
                { Codigo = prefix + "S" + suffix, Nombre = prefix + suffix, EmpresaId = owner, Activa = true };
            var branchA = Branch("A", ea);
            var branchB = Branch("B", eb);
            var branchLegacy = Branch("L", null);
            setup.Set<Sucursal>().AddRange(branchA, branchB, branchLegacy);
            await setup.SaveChangesAsync();
            sa = branchA.Id; sb = branchB.Id;
            Almacen Warehouse(string suffix, int branch, bool deleted = false) => new()
                { SucursalId = branch, Codigo = prefix + "W" + suffix, Nombre = prefix + suffix, Tipo = TipoAlmacen.Bodega, Activo = !deleted, Eliminado = deleted };
            var warehouseA = Warehouse("A", sa);
            var warehouseB = Warehouse("B", sb);
            var warehouseLegacy = Warehouse("L", branchLegacy.Id);
            var warehouseDeleted = Warehouse("D", sa, true);
            setup.Set<Almacen>().AddRange(warehouseA, warehouseB, warehouseLegacy, warehouseDeleted);
            await setup.SaveChangesAsync();
            wa = warehouseA.Id; wb = warehouseB.Id;
            UbicacionAlmacen Location(string suffix, int warehouse, bool deleted = false) => new()
                { AlmacenId = warehouse, Codigo = prefix + "U" + suffix, Nombre = prefix + suffix, Tipo = TipoUbicacionAlmacen.Rack, Activa = !deleted, Eliminado = deleted };
            var locationA = Location("A", wa);
            var locationB = Location("B", wb);
            setup.Set<UbicacionAlmacen>().AddRange(locationA, locationB, Location("L", warehouseLegacy.Id), Location("D", wa, true));
            await setup.SaveChangesAsync();
            ua = locationA.Id; ub = locationB.Id;
        }

        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        var http = accessor.HttpContext!;
        try
        {
            http.Request.Headers["X-Empresa-Id"] = ea.ToString();
            await using (var noGate = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Empty(await noGate.Set<Almacen>().ToListAsync());
                Assert.Empty(await noGate.Set<UbicacionAlmacen>().ToListAsync());
                noGate.Set<Almacen>().Add(new Almacen { SucursalId = sa, Codigo = prefix + "NOAUTH", Nombre = prefix, Tipo = TipoAlmacen.Bodega });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => noGate.SaveChangesAsync());
            }

            foreach (var (owner, ownWarehouse, otherWarehouse, ownLocation, otherLocation, ownBranch, otherBranch) in
                new[] { (ea, wa, wb, ua, ub, sa, sb), (eb, wb, wa, ub, ua, sb, sa) })
            {
                http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = owner;
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                var warehouses = new AlmacenRepository(db);
                var locations = new UbicacionAlmacenRepository(db);
                var branches = new SucursalRepository(db);
                var w = await warehouses.BuscarAsync(null, null, null, null, 1, 10);
                Assert.Equal(1, w.Total);
                Assert.Equal(ownWarehouse, Assert.Single(w.Items).Id);
                Assert.Equal(ownWarehouse, Assert.Single(await warehouses.GetActivosAsync()).Id);
                Assert.Null(await warehouses.GetByIdAsync(otherWarehouse));
                Assert.NotNull(await warehouses.GetByIdAsync(ownWarehouse));
                Assert.NotNull(await branches.GetByIdAsync(ownBranch));
                Assert.Null(await branches.GetByIdAsync(otherBranch));
                Assert.Equal(0, (await warehouses.BuscarAsync(null, null, otherBranch, null, 1, 10)).Total);

                var u = await locations.BuscarAsync(null, null, null, false, null, null, 1, 10);
                Assert.Equal(1, u.Total);
                Assert.Equal(ownLocation, Assert.Single(u.Items).Id);
                Assert.Equal(ownLocation, Assert.Single(await locations.GetActivasAsync(ownWarehouse)).Id);
                Assert.Empty(await locations.GetActivasAsync(otherWarehouse));
                Assert.Null(await locations.GetByIdAsync(otherLocation));
                Assert.NotNull(await locations.GetByIdAsync(ownLocation));
                Assert.Equal(0, (await locations.BuscarAsync(null, otherWarehouse, null, false, null, null, 1, 10)).Total);
                Assert.False(await db.Set<Almacen>().IgnoreQueryFilters(new[] { QaCommercialOwnershipV1.SoftDeleteFilter }).AnyAsync(x => x.Id == otherWarehouse));
            }

            http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = ea;
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                cross.Set<Almacen>().Add(new Almacen { SucursalId = sb, Codigo = prefix + "CROSS", Nombre = prefix, Tipo = TipoAlmacen.Bodega });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => cross.SaveChangesAsync());
            }
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                cross.Set<UbicacionAlmacen>().Add(new UbicacionAlmacen { AlmacenId = wb, Codigo = prefix + "CROSS", Nombre = prefix, Tipo = TipoUbicacionAlmacen.Rack });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => cross.SaveChangesAsync());
            }
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                cross.Set<Almacen>().Update(new Almacen { Id = wb, SucursalId = sa, Codigo = prefix + "DETACHED", Nombre = prefix, Tipo = TipoAlmacen.Bodega });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => cross.SaveChangesAsync());
            }
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                cross.Set<UbicacionAlmacen>().Update(new UbicacionAlmacen { Id = ub, AlmacenId = wa, Codigo = prefix + "DETACHED", Nombre = prefix, Tipo = TipoUbicacionAlmacen.Rack });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => cross.SaveChangesAsync());
            }
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var warehouse = await cross.Set<Almacen>().SingleAsync(x => x.Id == wa);
                warehouse.SucursalId = sb;
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => cross.SaveChangesAsync());
            }
            await using (var cross = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var location = await cross.Set<UbicacionAlmacen>().SingleAsync(x => x.Id == ua);
                location.AlmacenId = wb;
                // AlmacenId is part of the alternate key required by the
                // hierarchical FK. EF must reject a tracked key mutation even
                // before the ownership validator runs.
                var error = await Assert.ThrowsAsync<InvalidOperationException>(() => cross.SaveChangesAsync());
                Assert.Contains("UbicacionAlmacen.AlmacenId", error.Message);
                Assert.Contains("part of a key", error.Message);
            }

            http.Items.Remove("SOLQARYN_AUTHORIZED_EMPRESA_ID");
            http.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = ea;
            await using (var readOnly = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Equal(wa, (await readOnly.Set<Almacen>().SingleAsync()).Id);
                readOnly.Set<Almacen>().Add(new Almacen { SucursalId = sa, Codigo = prefix + "READ", Nombre = prefix, Tipo = TipoAlmacen.Bodega });
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => readOnly.SaveChangesAsync());
            }
            http.Items.Remove(AppDbContext.AuthorizedCommercialReadEmpresaItemKey);
            http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = ea;
            await using (var allowed = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var warehouse = await allowed.Set<Almacen>().SingleAsync(x => x.Id == wa);
                warehouse.Nombre = prefix + " actualizado";
                await allowed.SaveChangesAsync();
                var location = new UbicacionAlmacen { AlmacenId = wa, Codigo = prefix + "NEW", Nombre = prefix, Tipo = TipoUbicacionAlmacen.Rack };
                allowed.Set<UbicacionAlmacen>().Add(location);
                await allowed.SaveChangesAsync();
                Assert.True(location.Id > 0);
            }
            await using (var physical = new AppDbContext(options))
            {
                Assert.Equal(sb, (await physical.Set<Almacen>().SingleAsync(x => x.Id == wb)).SucursalId);
                Assert.Equal(wa, (await physical.Set<UbicacionAlmacen>().SingleAsync(x => x.Id == ua)).AlmacenId);
                Assert.Equal(wb, (await physical.Set<UbicacionAlmacen>().SingleAsync(x => x.Id == ub)).AlmacenId);
            }
        }
        finally { accessor.HttpContext = null; }
    }
}
