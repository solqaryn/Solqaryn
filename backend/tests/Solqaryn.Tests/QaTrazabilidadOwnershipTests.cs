using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaTrazabilidadOwnershipTests
{
    private const string Authority = "SOLQARYN_AUTHORIZED_EMPRESA_ID";
    private sealed record Fixture(int Owner, int Variant, int Lot, int Series, string Code, string Serial);

    [Fact]
    public async Task InMemory_PropiedadDerivadaLecturasYEscrituras()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("qa-trazabilidad-" + Guid.NewGuid().ToString("N")).Options;
        await VerifyAsync(options, false);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task MySql_PropiedadDerivadaYBloqueosTransaccionales()
    {
        if (Environment.GetEnvironmentVariable("CI") != "true" ||
            Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
            Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection") !=
                "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;")
            throw new InvalidOperationException("El ensayo requiere el MySQL descartable del runner QA.");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_trace_{Guid.NewGuid():N};User=root;Password=qa-local-fixture-only;SslMode=Required;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using (var setup = new AppDbContext(options))
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            await VerifyAsync(options, true);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private static async Task VerifyAsync(DbContextOptions<AppDbContext> options, bool relational)
    {
        var prefix = "QAT" + Guid.NewGuid().ToString("N")[..10].ToUpperInvariant();
        var fixtures = new List<Fixture>();
        await using (var seed = new AppDbContext(options))
        {
            foreach (var suffix in new[] { "A", "B", "L" })
            {
                int? owner = null;
                if (suffix != "L")
                {
                    var empresa = new Empresa(prefix + suffix);
                    seed.Add(empresa);
                    await seed.SaveChangesAsync();
                    owner = empresa.Id;
                }
                var product = new Producto { Nombre = prefix + suffix, Costo = 2, Precio = 3 };
                seed.Productos.Add(product);
                seed.Entry(product).Property("EmpresaId").CurrentValue = owner;
                await seed.SaveChangesAsync();
                var variant = new ProductoVariante { ProductoId = product.Id, Sku = prefix + suffix };
                variant.ConfigurarTrazabilidad(true, true, false, null);
                seed.ProductoVariantes.Add(variant);
                seed.Entry(variant).Property("EmpresaId").CurrentValue = owner;
                await seed.SaveChangesAsync();
                var lot = NewLot(variant.Id, prefix + "L" + suffix);
                seed.LotesInventario.Add(lot);
                await seed.SaveChangesAsync();
                var series = NewSeries(variant.Id, prefix + "S" + suffix, lot);
                seed.SeriesInventario.Add(series);
                await seed.SaveChangesAsync();
                fixtures.Add(new Fixture(owner ?? 0, variant.Id, lot.Id, series.Id, lot.Codigo, series.NumeroSerie));
            }
        }
        var a = fixtures[0]; var b = fixtures[1]; var legacy = fixtures[2];
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        var http = accessor.HttpContext!;
        try
        {
            http.Request.Headers["X-Empresa-Id"] = a.Owner.ToString();
            await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Empty(await denied.LotesInventario.ToListAsync());
                Assert.Empty(await denied.SeriesInventario.ToListAsync());
                denied.LotesInventario.Add(NewLot(a.Variant, prefix + "NOAUTH"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
            }
            http.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = a.Owner;
            http.Items[AppDbContext.PublicStoreTenantItemKey] = a.Owner;
            await using (var readOnly = new AppDbContext(options, httpContextAccessor: accessor))
            {
                Assert.Empty(await readOnly.LotesInventario.ToListAsync());
                Assert.Empty(await readOnly.SeriesInventario.ToListAsync());
                readOnly.SeriesInventario.Add(NewSeries(a.Variant, prefix + "READ"));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => readOnly.SaveChangesAsync());
            }
            http.Items.Clear();
            foreach (var (own, other) in new[] { (a, b), (b, a) })
            {
                http.Items[Authority] = own.Owner;
                await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var repo = new TrazabilidadInventarioRepository(db);
                    var lots = await repo.GetLotesPagedAsync(new LoteInventarioQueryDto());
                    var series = await repo.GetSeriesPagedAsync(new SerieInventarioQueryDto());
                    Assert.Equal(1, lots.Total);
                    Assert.Equal(own.Lot, Assert.Single(lots.Items).Id);
                    Assert.Equal(1, series.Total);
                    Assert.Equal(own.Series, Assert.Single(series.Items).Id);
                    Assert.Null(await repo.GetLoteByIdAsync(other.Lot));
                    Assert.Null(await repo.GetLoteByIdAsync(legacy.Lot));
                    Assert.Null(await repo.GetSerieByIdAsync(other.Series));
                    Assert.Null(await repo.GetSerieByIdAsync(legacy.Series));
                    Assert.Null(await repo.GetLoteByCodigoAsync(other.Variant, other.Code));
                    Assert.Null(await repo.GetSerieByNumeroAsync(other.Serial));
                    Assert.False(await repo.TieneSeriesActivasEnLoteAsync(other.Lot));
                    Assert.Equal(0, (await repo.GetLotesPagedAsync(new LoteInventarioQueryDto { ProductoVarianteId = other.Variant })).Total);
                    Assert.Equal(0, (await repo.GetSeriesPagedAsync(new SerieInventarioQueryDto { ProductoVarianteId = other.Variant })).Total);
                    if (relational)
                    {
                        await using var tx = await db.Database.BeginTransactionAsync();
                        Assert.Null(await repo.GetLoteByIdAsync(other.Lot, true));
                        Assert.Null(await repo.GetSerieByIdAsync(other.Series, true));
                        Assert.NotNull(await repo.GetLoteByIdAsync(own.Lot, true));
                        Assert.NotNull(await repo.GetSerieByIdAsync(own.Series, true));
                        await tx.RollbackAsync();
                    }
                }
                await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    denied.LotesInventario.Add(NewLot(other.Variant, prefix + "CROSS" + own.Owner));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
                }
                await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var foreign = await denied.SeriesInventario.IgnoreQueryFilters().SingleAsync(x => x.Id == other.Series);
                    foreign.DarDeBaja();
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
                }
                await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    // A forged detached record cannot replace the real variant owner.
                    var forged = NewSeries(own.Variant, other.Serial);
                    forged.Id = other.Series;
                    denied.Update(forged);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
                }
                await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var forged = NewSeries(own.Variant, prefix + "CROSSLOT" + own.Owner);
                    forged.LoteInventarioId = other.Lot;
                    denied.SeriesInventario.Add(forged);
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
                }
                await using (var denied = new AppDbContext(options, httpContextAccessor: accessor))
                {
                    var foreign = await denied.LotesInventario.IgnoreQueryFilters().SingleAsync(x => x.Id == other.Lot);
                    foreign.Desactivar();
                    await Assert.ThrowsAsync<ForbiddenAccessException>(() => denied.SaveChangesAsync());
                }
            }
            http.Items[Authority] = a.Owner;
            await using (var allowed = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var repo = new TrazabilidadInventarioRepository(allowed);
                var newLot = NewLot(a.Variant, prefix + "NEW");
                Assert.True(await repo.TryAddLoteAsync(newLot));
                var newSeries = NewSeries(a.Variant, prefix + "NEWS", newLot);
                Assert.True(await repo.TryAddSerieAsync(newSeries));
                var existing = await repo.GetSerieByIdAsync(a.Series, true);
                existing!.DarDeBaja();
                await repo.SaveChangesAsync();
                Assert.Equal(EstadoSerieInventario.Baja, (await repo.GetSerieByIdAsync(a.Series))!.Estado);
                Assert.Equal(newLot.Id, (await repo.GetSerieByIdAsync(newSeries.Id))!.LoteInventarioId);
            }
            await using (var physical = new AppDbContext(options))
            {
                Assert.True((await physical.LotesInventario.SingleAsync(x => x.Id == b.Lot)).Activo);
                Assert.Equal(EstadoSerieInventario.Disponible,
                    (await physical.SeriesInventario.SingleAsync(x => x.Id == b.Series)).Estado);
                Assert.Equal(EstadoSerieInventario.Disponible,
                    (await physical.SeriesInventario.SingleAsync(x => x.Id == legacy.Series)).Estado);
            }
        }
        finally { http.Items.Clear(); accessor.HttpContext = null; }
    }

    private static LoteInventario NewLot(int variant, string code)
    {
        var lot = new LoteInventario { ProductoVarianteId = variant };
        lot.ConfigurarIdentidad(code, null, null, false);
        return lot;
    }

    private static SerieInventario NewSeries(int variant, string serial, LoteInventario? lot = null)
    {
        var series = new SerieInventario { ProductoVarianteId = variant };
        series.ConfigurarIdentidad(serial);
        if (lot is not null) series.VincularLote(lot);
        return series;
    }
}
