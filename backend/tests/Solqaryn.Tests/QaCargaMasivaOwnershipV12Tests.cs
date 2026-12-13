using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCargaMasivaOwnershipV12Tests
{
    private static DbContextOptions<AppDbContext> Options(string connection) =>
        new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(connection, mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;

    private static CargaMasiva NewCarga(int? owner, string name, string hash) => new()
    {
        EmpresaId = owner, Tipo = TipoCargaMasiva.Clientes, Estado = EstadoCargaMasiva.Validada,
        NombreArchivo = name, Extension = ".csv", ContentType = "text/csv", TamanoBytes = 10,
        HashArchivo = hash, CreadoPorUsuarioId = 1,
        Errores = new List<CargaMasivaError> { new() { NumeroFila = 1, Codigo = "TEST", Mensaje = name } }
    };

    [Fact]
    public void Oracle_ModelAndSnapshot_ContainScopedBulkImportKey()
    {
        using var db = new AppDbContext(Options("Server=127.0.0.1;Database=qa_carga_snapshot;User=root;Password=unused;"));
        var snapshot = db.GetService<IMigrationsAssembly>().ModelSnapshot;
        Assert.NotNull(snapshot);
        foreach (var model in new[] { db.GetService<Microsoft.EntityFrameworkCore.Metadata.IDesignTimeModel>().Model, snapshot!.Model })
        {
            var entity = model.FindEntityType(typeof(CargaMasiva).FullName!)!;
            Assert.Equal(typeof(int?), entity.FindProperty("EmpresaId")!.ClrType);
            Assert.Contains(entity.GetIndexes(), index => index.IsUnique &&
                index.Properties.Select(p => p.Name).SequenceEqual(new[] { "EmpresaUnicidad", "Tipo", "HashArchivo" }));
            Assert.Contains(entity.GetForeignKeys(), fk => fk.Properties.Select(p => p.Name).SequenceEqual(new[] { "EmpresaId" }));
        }
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task MySql_OwnerScopedHash_Errors_AndHistoricalIsolation()
    {
        if (Environment.GetEnvironmentVariable("CI") != "true" ||
            Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
            Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection") !=
                "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=root;SslMode=Required;")
            throw new InvalidOperationException("The V12 integration test requires the disposable QA runner.");

        var options = Options($"Server=127.0.0.1;Port=3306;Database=test_qa_carga_{Guid.NewGuid():N};User=root;Password=root;SslMode=Required;");
        var hash = new string('a', 64);
        try
        {
            int a, b, idA, idB, idHistorical, errorB;
            await using (var db = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                var ea = new Empresa("Empresa cargas A"); var eb = new Empresa("Empresa cargas B");
                db.Set<Empresa>().AddRange(ea, eb); await db.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var ca = NewCarga(a, "A.csv", hash);
                var cb = NewCarga(b, "B.csv", hash);
                var historical = NewCarga(null, "historical.csv", hash);
                db.AddRange(ca, cb, historical);
                await db.SaveChangesAsync();
                idA = ca.Id; idB = cb.Id; idHistorical = historical.Id; errorB = cb.Errores.Single().Id;
                await QaCargaMasivaOwnershipV12.VerifyPhysicalAsync(db);
                Assert.Equal(3, await db.CargasMasivas.CountAsync());
            }

            await using (var db = new AppDbContext(options))
            {
                db.Add(NewCarga(a, "duplicate.csv", hash));
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            }
            await using (var db = new AppDbContext(options))
            {
                db.Add(NewCarga(null, "historical-duplicate.csv", hash));
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            }

            var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
            try
            {
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    Assert.Empty(await db.CargasMasivas.AsNoTracking().ToListAsync());
                    Assert.Empty(await db.Set<CargaMasivaError>().AsNoTracking().ToListAsync());
                }
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = a;
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    Assert.Equal(idA, (await db.CargasMasivas.AsNoTracking().SingleAsync()).Id);
                    Assert.Equal(idA, (await db.Set<CargaMasivaError>().AsNoTracking().SingleAsync()).CargaMasivaId);
                    Assert.Null(await db.CargasMasivas.FirstOrDefaultAsync(x => x.Id == idB));
                    Assert.Null(await db.CargasMasivas.FirstOrDefaultAsync(x => x.Id == idHistorical));
                    db.Add(NewCarga(b, "forged.csv", new string('b', 64)));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
                }
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var forged = new CargaMasivaError { Id = errorB, CargaMasivaId = idB, Mensaje = "forged" };
                    db.Update(forged);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => db.SaveChangesAsync());
                }
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = b;
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    Assert.Equal(idB, (await db.CargasMasivas.AsNoTracking().SingleAsync()).Id);
                    Assert.Equal(errorB, (await db.Set<CargaMasivaError>().AsNoTracking().SingleAsync()).Id);
                    Assert.Null(await db.CargasMasivas.FirstOrDefaultAsync(x => x.Id == idA));
                }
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
