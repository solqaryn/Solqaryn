using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCreditoClienteOwnershipTests
{
    [Fact]
    public async Task InMemory_Credito_PropiedadDerivadaYEscriturasFailClosed()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("qa-credito-" + Guid.NewGuid().ToString("N")).Options;
        int a, b, ca, cb;
        await using (var seed = new AppDbContext(options))
        {
            var ea = new Empresa("Crédito A");
            var eb = new Empresa("Crédito B");
            seed.Set<Empresa>().AddRange(ea, eb);
            await seed.SaveChangesAsync();
            a = ea.Id; b = eb.Id;
            var clienteA = new Cliente { Nombre = "Cliente A" };
            var clienteB = new Cliente { Nombre = "Cliente B" };
            seed.Set<Cliente>().AddRange(clienteA, clienteB);
            seed.Entry(clienteA).Property("EmpresaId").CurrentValue = a;
            seed.Entry(clienteB).Property("EmpresaId").CurrentValue = b;
            await seed.SaveChangesAsync();
            ca = clienteA.Id; cb = clienteB.Id;
        }
        await VerifyAsync(options, a, b, ca, cb, relational: false);
    }

    internal static async Task VerifyAsync(DbContextOptions<AppDbContext> options,
        int a, int b, int ca, int cb, bool relational)
    {
        const string authority = "SOLQARYN_AUTHORIZED_EMPRESA_ID";
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        var http = accessor.HttpContext!;
        var ids = new Dictionary<int, int>();
        try
        {
            foreach (var pair in new[] { (Empresa: a, Cliente: ca), (Empresa: b, Cliente: cb) })
            {
                http.Items[authority] = pair.Empresa;
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                var client = await db.Set<Cliente>().SingleAsync(c => c.Id == pair.Cliente);
                var credit = CreditoCliente.Crear(client, "HNL", 100m, 30);
                var repo = new CreditoClienteRepository(db);
                await repo.AddAsync(credit);
                await repo.SaveChangesAsync();
                ids[pair.Empresa] = credit.Id;
            }
            foreach (var side in new[] { (Empresa: a, Cliente: ca, Ajena: b, ClienteAjeno: cb),
                                         (Empresa: b, Cliente: cb, Ajena: a, ClienteAjeno: ca) })
            {
                http.Items[authority] = side.Empresa;
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var repo = new CreditoClienteRepository(db);
                    Assert.Null(await repo.GetByIdAsync(ids[side.Ajena]));
                    Assert.Empty(await repo.GetByClienteIdAsync(side.ClienteAjeno));
                    Assert.Single(await repo.GetByClienteIdAsync(side.Cliente));
                    Assert.NotNull(await repo.GetByIdAsync(ids[side.Empresa]));
                    Assert.Single(await db.Set<CreditoCliente>().ToListAsync());
                    if (relational)
                    {
                        await using var tx = await db.Database.BeginTransactionAsync();
                        Assert.Null(await repo.GetByIdForUpdateAsync(ids[side.Ajena]));
                        Assert.NotNull(await repo.GetByIdForUpdateAsync(ids[side.Empresa]));
                        await tx.RollbackAsync();
                    }
                    var own = await repo.GetByIdAsync(ids[side.Empresa], tracking: true);
                    own!.ActualizarPolitica("HNL", 150m, 45, null);
                    await repo.SaveChangesAsync();
                    Assert.Equal(150m, (await repo.GetByIdAsync(own.Id))!.LimiteCredito);
                }
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var forged = await db.Set<CreditoCliente>().IgnoreQueryFilters().SingleAsync(c => c.Id == ids[side.Ajena]);
                    forged.ActualizarPolitica("HNL", 999m, 90, null);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
                }
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var credit = await db.Set<CreditoCliente>().SingleAsync(c => c.Id == ids[side.Empresa]);
                    db.Entry(credit).Property(c => c.ClienteId).CurrentValue = side.ClienteAjeno;
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
                }
            }
            http.Items.Clear();
            http.Request.Headers["X-Empresa-Id"] = a.ToString();
            http.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = a;
            http.Items[AppDbContext.PublicStoreTenantItemKey] = a;
            await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Empty(await denied.Set<CreditoCliente>().ToListAsync());
                var credit = await denied.Set<CreditoCliente>().IgnoreQueryFilters().FirstAsync();
                credit.ActualizarPolitica("HNL", 999m, 90, null);
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
            }
            await using (var offline = new AppDbContext(options))
            {
                var credits = await offline.Set<CreditoCliente>().ToListAsync();
                Assert.Equal(2, credits.Count);
                Assert.All(credits, c => Assert.Equal(150m, c.LimiteCredito));
                Assert.Equal(ca, credits.Single(c => c.Id == ids[a]).ClienteId);
                Assert.Equal(cb, credits.Single(c => c.Id == ids[b]).ClienteId);
            }
        }
        finally { accessor.HttpContext = null; }
    }
}
