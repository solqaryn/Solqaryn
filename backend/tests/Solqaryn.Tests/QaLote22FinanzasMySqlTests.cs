using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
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
public sealed class QaLote22FinanzasMySqlTests
{
    [Fact]
    public async Task MySql_AnulacionObsoleta_NoSobrescribeAuditoria_Y_AislamientoAB()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_finanzas_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        try
        {
            int a, b, ownId, foreignId, revisionA, revisionB;
            await using (var seed = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
                var ea = new Empresa("Finanzas A");
                var eb = new Empresa("Finanzas B");
                seed.Set<Empresa>().AddRange(ea, eb);
                await seed.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var own = NewMovement("Propio");
                var other = NewMovement("Ajeno");
                var ra = NewRevision("Revisión A");
                var rb = NewRevision("Revisión B");
                seed.MovimientosFinancieros.AddRange(own, other);
                seed.RevisionesFinancieras.AddRange(ra, rb);
                seed.Entry(own).Property("EmpresaId").CurrentValue = a;
                seed.Entry(other).Property("EmpresaId").CurrentValue = b;
                seed.Entry(ra).Property("EmpresaId").CurrentValue = a;
                seed.Entry(rb).Property("EmpresaId").CurrentValue = b;
                await seed.SaveChangesAsync();
                ownId = own.Id; foreignId = other.Id; revisionA = ra.Id; revisionB = rb.Id;
            }

            var scope = new Mock<IUsuarioScopeService>();
            scope.Setup(s => s.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(9, 1, "Administrador", true));
            accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = a;
            await using (var first = new AppDbContext(options, httpContextAccessor: accessor))
            await using (var second = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var ra = new MovimientoFinancieroRepository(first, scope.Object);
                var rb = new MovimientoFinancieroRepository(second, scope.Object);
                Assert.Null(await ra.GetByIdAsync(foreignId));
                Assert.Equal(ownId, Assert.Single(await ra.GetFilteredAsync(null, null)).Id);
                Assert.Equal(revisionA, Assert.Single(await new RevisionFinancieraRepository(first).GetAllAsync()).Id);
                var winner = (await ra.GetByIdAsync(ownId))!;
                var stale = (await rb.GetByIdAsync(ownId))!;
                Assert.Equal(EstadoMovimientoFinanciero.Pagado, winner.Estado);
                Assert.Equal(EstadoMovimientoFinanciero.Pagado, stale.Estado);
                winner.Estado = EstadoMovimientoFinanciero.Anulado;
                winner.MotivoAnulacion = "Primera anulación";
                winner.AnuladoPorUsuarioId = 9;
                winner.FechaAnulacion = new DateTime(2026, 12, 10, 10, 0, 0, DateTimeKind.Utc);
                ra.Update(winner);
                Assert.True(await ra.SaveChangesAsync());
                stale.Estado = EstadoMovimientoFinanciero.Anulado;
                stale.MotivoAnulacion = "Segunda anulación";
                stale.AnuladoPorUsuarioId = 10;
                stale.FechaAnulacion = new DateTime(2026, 12, 10, 11, 0, 0, DateTimeKind.Utc);
                rb.Update(stale);
                await Assert.ThrowsAsync<ConflictException>(() => rb.SaveChangesAsync());
            }

            await using (var read = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var saved = (await new MovimientoFinancieroRepository(read, scope.Object).GetByIdAsync(ownId))!;
                Assert.Equal(EstadoMovimientoFinanciero.Anulado, saved.Estado);
                Assert.Equal("Primera anulación", saved.MotivoAnulacion);
                Assert.Equal(9, saved.AnuladoPorUsuarioId);
                Assert.Equal(new DateTime(2026, 12, 10, 10, 0, 0), saved.FechaAnulacion);
            }
            accessor.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = b;
            await using (var other = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var repo = new MovimientoFinancieroRepository(other, scope.Object);
                Assert.Null(await repo.GetByIdAsync(ownId));
                Assert.Equal(foreignId, Assert.Single(await repo.GetFilteredAsync(null, null)).Id);
                Assert.Equal(EstadoMovimientoFinanciero.Pagado, (await repo.GetByIdAsync(foreignId))!.Estado);
                Assert.Equal(revisionB, Assert.Single(await new RevisionFinancieraRepository(other).GetAllAsync()).Id);
            }
        }
        finally
        {
            accessor.HttpContext = null;
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private static MovimientoFinanciero NewMovement(string concept) => new()
    {
        Tipo = TipoMovimientoFinanciero.Egreso, Categoria = CategoriaMovimientoFinanciero.GastoOperativo,
        Concepto = concept, Monto = 50m, Estado = EstadoMovimientoFinanciero.Pagado,
        ModuloOrigen = "Manual", EsAutomatico = false, CreadoPorUsuarioId = 9
    };

    private static RevisionFinanciera NewRevision(string reviewer) => new()
    {
        FechaDesde = new DateTime(2026, 12, 1), FechaHasta = new DateTime(2026, 12, 10),
        RevisadoPorUsuarioId = 9, RevisadoPorNombreUsuario = reviewer, EstadoRevision = EstadoRevisionFinanciera.Revisado
    };
}
