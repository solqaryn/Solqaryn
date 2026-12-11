using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaAccountingOwnershipV11Tests
{
    private static CuentaContable Account(string code) => new()
    {
        Codigo = code, Nombre = code, Tipo = TipoCuentaContable.Activo
    };

    private static void Own(AppDbContext db, object value, int owner) =>
        db.Entry(value).Property("EmpresaId").CurrentValue = owner;

    [Fact]
    public void Oracle_ModelAndSnapshot_ContainAccountingOwnership()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL("Server=127.0.0.1;Database=qa_accounting_snapshot;User=root;Password=unused;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        using var db = new AppDbContext(options);
        var snapshot = db.GetService<IMigrationsAssembly>().ModelSnapshot;
        Assert.NotNull(snapshot);
        foreach (var model in new[] { db.GetService<Microsoft.EntityFrameworkCore.Metadata.IDesignTimeModel>().Model, snapshot!.Model })
        {
            foreach (var table in QaAccountingOwnershipV11.Tables)
            {
                var entity = model.FindEntityType(table.Entity.FullName!);
                Assert.NotNull(entity);
                Assert.Equal(typeof(int?), entity!.FindProperty("EmpresaId")!.ClrType);
                Assert.Contains(entity.GetIndexes(), index => index.IsUnique &&
                    index.Properties.Select(p => p.Name).SequenceEqual(new[] { "EmpresaId", "Id" }));
            }
            foreach (var key in QaAccountingOwnershipV11.NaturalKeys)
            {
                var table = QaAccountingOwnershipV11.Tables.Single(t => t.Table == key.Table);
                var entity = model.FindEntityType(table.Entity.FullName!)!;
                Assert.Contains(entity.GetIndexes(), index => index.IsUnique &&
                    index.Properties.Select(p => p.Name).SequenceEqual(new[] { "EmpresaUnicidad" }.Concat(key.Columns)));
            }
        }
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task MySql_ClavesNaturalesYRelacionesEmpresarialesFisicas()
    {
        if (Environment.GetEnvironmentVariable("CI") != "true" ||
            Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
            Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection") !=
                "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;")
            throw new InvalidOperationException("The accounting integration test requires the disposable QA runner.");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_accounting_{Guid.NewGuid():N};User=root;Password=qa-local-fixture-only;SslMode=Required;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var start = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = start.AddMonths(1).AddSeconds(-1);
        try
        {
            int a, b, accountA, accountB, journalA, creditA;
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var ea = new Empresa("Empresa contable A");
                var eb = new Empresa("Empresa contable B");
                db.Set<Empresa>().AddRange(ea, eb);
                await db.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var ids = new Dictionary<int, (int Account, int Credit, int Journal)>();
                foreach (var owner in new[] { a, b })
                {
                    var debit = Account("101");
                    var credit = Account("102");
                    var period = new PeriodoContable(start, end);
                    db.AddRange(debit, credit, period);
                    Own(db, debit, owner); Own(db, credit, owner); Own(db, period, owner);
                    await db.SaveChangesAsync();
                    var journal = new AsientoContable { Numero = "ASI-001", Concepto = "Apertura", Fecha = start };
                    journal.AgregarDetalle(new AsientoDetalle(debit.Id, 10m, 0m, null));
                    journal.AgregarDetalle(new AsientoDetalle(credit.Id, 0m, 10m, null));
                    var config = new ConfiguracionContable
                    {
                        Evento = TipoEventoContable.Venta, CuentaDebeId = debit.Id, CuentaHaberId = credit.Id
                    };
                    db.AddRange(journal, config);
                    Own(db, journal, owner); Own(db, config, owner);
                    foreach (var detail in journal.Detalles) Own(db, detail, owner);
                    await db.SaveChangesAsync();
                    ids.Add(owner, (debit.Id, credit.Id, journal.Id));
                }
                (accountA, creditA, journalA) = ids[a];
                accountB = ids[b].Account;
                Assert.NotEqual(accountA, accountB);
                Assert.NotEqual(journalA, ids[b].Journal);
                await QaAccountingOwnershipV11.VerifyPhysicalAsync(db);
                Assert.Equal(4, await db.Set<CuentaContable>().CountAsync());
                Assert.Equal(2, await db.PeriodosContables.CountAsync());
                Assert.Equal(2, await db.AsientosContables.CountAsync());
                Assert.Equal(4, await db.AsientoDetalles.CountAsync());
                Assert.Equal(2, await db.Set<ConfiguracionContable>().CountAsync());
            }

            async Task Reject(object entity, int owner)
            {
                await using var db = new AppDbContext(options);
                db.Add(entity);
                Own(db, entity, owner);
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            }
            await Reject(Account("101"), a);
            await Reject(new PeriodoContable(start, end), a);
            await Reject(new AsientoContable { Numero = "ASI-001", Concepto = "Duplicado", Fecha = start }, a);
            await Reject(new ConfiguracionContable { Evento = TipoEventoContable.Venta, CuentaDebeId = accountA, CuentaHaberId = creditA }, a);
            var child = Account("CROSS"); child.CuentaPadreId = accountB;
            await Reject(child, a);
            await Reject(new AsientoDetalle(accountB, 10m, 0m, null) { AsientoContableId = journalA }, a);

            // A forged private HTTP context does not bypass the already certified transaction and audit policy.
            var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
            accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = a;
            try
            {
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                Assert.Empty(await db.Set<CuentaContable>().ToListAsync()); // no creation audit for these synthetic physical rows
                db.Add(Account("UNAUTHORIZED"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
            }
            finally { accessor.HttpContext = null; }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
