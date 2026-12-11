using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCentroCostoOwnershipTests
{
    [Fact]
    public async Task InMemory_CentrosCosto_AislamientoYEscrituras()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await VerifyAsync(options, relational: false);
    }

    [Fact]
    public async Task InMemory_CentrosCosto_LecturaRechazaSucursalAjenaYAutoridadPublica()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        int owner, foreignOwner, ownId, historicalId, crossId, unknownId;
        await using (var seed = new AppDbContext(options))
        {
            var company = new Empresa("Centro propietario");
            var other = new Empresa("Centro ajeno");
            seed.Set<Empresa>().AddRange(company, other);
            await seed.SaveChangesAsync();
            owner = company.Id;
            foreignOwner = other.Id;
            var ownBranch = new Sucursal { EmpresaId = owner, Codigo = "PROPIA", Nombre = "Propia" };
            var oldBranch = new Sucursal { EmpresaId = owner, Codigo = "ANTERIOR", Nombre = "Anterior", Eliminado = true };
            var foreignBranch = new Sucursal { EmpresaId = foreignOwner, Codigo = "AJENA", Nombre = "Ajena" };
            var unknownBranch = new Sucursal { Codigo = "SIN-EMPRESA", Nombre = "Sin empresa" };
            seed.Set<Sucursal>().AddRange(ownBranch, oldBranch, foreignBranch, unknownBranch);
            await seed.SaveChangesAsync();
            var own = NewCenter(TipoCentroCosto.Sucursal, ownBranch.Id, "PROPIO");
            var historical = NewCenter(TipoCentroCosto.Sucursal, oldBranch.Id, "HISTORICO");
            var cross = NewCenter(TipoCentroCosto.Sucursal, foreignBranch.Id, "CRUZADO");
            var unknown = NewCenter(TipoCentroCosto.Sucursal, unknownBranch.Id, "INCIERTO");
            foreach (var center in new[] { own, historical, cross, unknown })
                center.EmpresaId = owner;
            // Seed inconsistent rows only in a disposable provider without physical FKs.
            seed.Set<CentroCosto>().AddRange(own, historical, cross, unknown);
            await seed.SaveChangesAsync();
            ownId = own.Id;
            historicalId = historical.Id;
            crossId = cross.Id;
            unknownId = unknown.Id;
        }

        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        try
        {
            var context = accessor.HttpContext!;
            context.Items[AppDbContext.PublicStoreTenantItemKey] = owner;
            context.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = owner;
            await using (var publicRead = new AppDbContext(options, httpContextAccessor: accessor))
                Assert.Empty(await publicRead.Set<CentroCosto>().ToListAsync());

            context.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = owner;
            await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var repository = new Solqaryn.Infrastructure.Repositories.CentroCostoRepository(db);
                Assert.Null(await repository.GetByIdAsync(crossId));
                Assert.Null(await repository.GetByIdAsync(unknownId));
                Assert.Null(await repository.GetByCodigoAsync("CRUZADO"));
                Assert.False(await repository.ExisteCodigoAsync("CRUZADO"));
                var own = await repository.GetByIdAsync(ownId);
                Assert.NotNull(own);
                Assert.Equal(owner, own.Sucursal?.EmpresaId);
                Assert.NotNull(await repository.GetByIdAsync(historicalId));
                var page = await repository.BuscarAsync(null, null, null, null, 1, 25);
                Assert.Equal(2, page.Total);
                Assert.Equal(new[] { ownId, historicalId }.OrderBy(x => x), page.Items.Select(x => x.Id).OrderBy(x => x));
                var active = await repository.GetActivosAsync();
                Assert.Equal(new[] { ownId, historicalId }.OrderBy(x => x), active.Select(x => x.Id).OrderBy(x => x));
            }
            context.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = foreignOwner;
            await using (var other = new AppDbContext(options, httpContextAccessor: accessor))
                Assert.Empty(await other.Set<CentroCosto>().ToListAsync());
        }
        finally { accessor.HttpContext = null; }
    }

    internal static async Task VerifyAsync(DbContextOptions<AppDbContext> options, bool relational)
    {
        int a, b, sa, sb, legacy;
        await using (var seed = new AppDbContext(options))
        {
            if (relational) await QaCentroCostoOwnershipV10.VerifyPhysicalAsync(seed);
            var ea = new Empresa("Centro A");
            var eb = new Empresa("Centro B");
            seed.Set<Empresa>().AddRange(ea, eb);
            await seed.SaveChangesAsync();
            a = ea.Id; b = eb.Id;
            var ba = new Sucursal { EmpresaId = a, Nombre = "Sucursal A", Codigo = "SA" };
            var bb = new Sucursal { EmpresaId = b, Nombre = "Sucursal B", Codigo = "SB" };
            seed.Set<Sucursal>().AddRange(ba, bb);
            await seed.SaveChangesAsync();
            sa = ba.Id; sb = bb.Id;
            var old = NewCenter(TipoCentroCosto.Proyecto, null, "LEGACY");
            seed.Set<CentroCosto>().Add(old);
            await seed.SaveChangesAsync();
            legacy = old.Id;
        }

        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        var context = accessor.HttpContext!;
        try
        {
            context.Request.Headers["X-Empresa-Id"] = a.ToString();
            await using (var untrusted = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Empty(await untrusted.Set<CentroCosto>().ToListAsync());
                untrusted.Set<CentroCosto>().Add(NewCenter(TipoCentroCosto.Departamento, null, "RAW"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => untrusted.SaveChangesAsync());
            }
            var ids = new Dictionary<int, int[]>();
            foreach (var owner in new[] { a, b })
            {
                context.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = owner;
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                Assert.Empty(await db.Set<CentroCosto>().ToListAsync());
                var centers = Enum.GetValues<TipoCentroCosto>().Select(t =>
                    NewCenter(t, t == TipoCentroCosto.Sucursal ? (owner == a ? sa : sb) : null, "CC-" + (int)t)).ToArray();
                db.Set<CentroCosto>().AddRange(centers);
                await db.SaveChangesAsync();
                Assert.All(centers, c => Assert.Equal(owner, c.EmpresaId));
                ids[owner] = centers.Select(c => c.Id).ToArray();
            }

            foreach (var owner in new[] { a, b })
            {
                var other = owner == a ? b : a;
                context.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = owner;
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var rows = await db.Set<CentroCosto>().AsNoTracking().ToListAsync();
                    Assert.Equal(4, rows.Count);
                    Assert.All(rows, x => Assert.Equal(owner, x.EmpresaId));
                    Assert.DoesNotContain(rows, x => ids[other].Contains(x.Id) || x.Id == legacy);
                    var own = await db.Set<CentroCosto>().SingleAsync(c => c.Id == ids[owner][1]);
                    own.Nombre = "Editado";
                    await db.SaveChangesAsync();
                    own.MarcarEliminado(null);
                    await db.SaveChangesAsync();
                    Assert.Equal(3, await db.Set<CentroCosto>().CountAsync());
                }
                await using (var wrongBranch = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    wrongBranch.Set<CentroCosto>().Add(NewCenter(TipoCentroCosto.Sucursal, owner == a ? sb : sa, "CRUCE"));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => wrongBranch.SaveChangesAsync());
                }
                await using (var forged = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var target = NewCenter(TipoCentroCosto.Proyecto, null, "AJENO");
                    target.Id = ids[other][2]; target.EmpresaId = owner;
                    forged.Set<CentroCosto>().Update(target);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => forged.SaveChangesAsync());
                }
            }
            if (relational)
            {
                await using (var physical = new AppDbContext(options))
                {
                    var cross = NewCenter(TipoCentroCosto.Sucursal, sb, "FK"); cross.EmpresaId = a;
                    physical.Set<CentroCosto>().Add(cross);
                    await Assert.ThrowsAsync<DbUpdateException>(() => physical.SaveChangesAsync());
                }
                await using (var duplicate = new AppDbContext(options))
                {
                    var same = NewCenter(TipoCentroCosto.Proyecto, null, "CC-3"); same.EmpresaId = a;
                    duplicate.Set<CentroCosto>().Add(same);
                    await Assert.ThrowsAsync<DbUpdateException>(() => duplicate.SaveChangesAsync());
                }
            }
        }
        finally { accessor.HttpContext = null; }
    }

    private static CentroCosto NewCenter(TipoCentroCosto tipo, int? sucursal, string codigo) =>
        new() { Tipo = tipo, SucursalId = sucursal, Codigo = codigo, Nombre = codigo };
}
