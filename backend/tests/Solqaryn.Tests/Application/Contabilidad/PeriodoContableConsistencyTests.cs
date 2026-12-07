using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests.Application.Contabilidad;

public sealed class PeriodoContableConsistencyTests
{
    private static readonly DateTime Start = new(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime End = new(2026, 11, 30, 23, 59, 59, DateTimeKind.Utc);
    private static AppDbContext Database() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    [Fact]
    public void NormalizesExplicitLocalDatesBeforeKeepingBoundaries()
    {
        var period = new PeriodoContable(Start.ToLocalTime(), End.ToLocalTime());
        Assert.Equal(Start, period.FechaInicio); Assert.Equal(End, period.FechaFin);
        Assert.Equal(DateTimeKind.Utc, period.FechaInicio.Kind); Assert.Equal(DateTimeKind.Utc, period.FechaFin.Kind);
        period.ValidarCambio(Start.ToLocalTime(), false); period.ValidarCambio(End.ToLocalTime(), false);
    }

    [Fact]
    public void RejectsUnspecifiedOperationDateAndInvertedRange()
    {
        var period = new PeriodoContable(Start, End);
        Assert.Throws<ArgumentException>(() => period.ValidarCambio(DateTime.SpecifyKind(Start, DateTimeKind.Unspecified), false));
        Assert.Throws<ArgumentException>(() => new PeriodoContable(End, Start));
        Assert.Throws<InvalidOperationException>(() => period.ValidarCambio(Start.AddTicks(-1), false));
        Assert.Throws<InvalidOperationException>(() => period.ValidarCambio(End.AddTicks(1), false));
    }

    [Fact]
    public void ClosedPeriodRequiresExplicitRetroactiveAuthorityAndCannotCloseTwice()
    {
        var period = new PeriodoContable(Start, End); period.Cerrar(End.AddDays(1));
        Assert.Throws<InvalidOperationException>(() => period.ValidarCambio(Start, false));
        period.ValidarCambio(Start, true);
        Assert.Throws<InvalidOperationException>(() => period.Cerrar(End.AddDays(2)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public void InvalidPersistedStateNeverBehavesAsOpen(int invalid)
    {
        var period = new PeriodoContable(Start, End);
        typeof(PeriodoContable).GetProperty(nameof(PeriodoContable.Estado))!.SetValue(period, (EstadoPeriodoContable)invalid);
        Assert.Throws<InvalidOperationException>(() => period.ValidarCambio(Start, true));
        Assert.Throws<InvalidOperationException>(() => period.Cerrar(End));
    }

    [Fact]
    public void ClosedStateWithoutCloseTimestampFailsClosed()
    {
        var period = new PeriodoContable(Start, End);
        typeof(PeriodoContable).GetProperty(nameof(PeriodoContable.Estado))!.SetValue(period, EstadoPeriodoContable.Cerrado);
        Assert.Throws<InvalidOperationException>(() => period.ValidarCambio(Start, true));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task AmbiguousDateNeverSelectsAnOpenPeriodArbitrarily(bool closedFirst)
    {
        await using var db = Database();
        var open = new PeriodoContable(Start, End) { Id = closedFirst ? 2 : 1 };
        var closed = new PeriodoContable(Start, End) { Id = closedFirst ? 1 : 2 };
        closed.Cerrar(End.AddDays(1)); db.PeriodosContables.AddRange(open, closed); await db.SaveChangesAsync();
        var repository = new PeriodoContableRepository(db);
        await Assert.ThrowsAsync<ConflictException>(() => repository.GetByDateAsync(Start.AddDays(2)));
        await Assert.ThrowsAsync<ConflictException>(() => repository.IsValidDateAsync(Start.AddDays(2)));
    }

    [Fact]
    public async Task DateLookupDistinguishesMissingOpenAndClosedWithoutTracking()
    {
        await using var db = Database(); var period = new PeriodoContable(Start, End);
        db.PeriodosContables.Add(period); await db.SaveChangesAsync(); db.ChangeTracker.Clear();
        var repository = new PeriodoContableRepository(db);
        Assert.Null(await repository.GetByDateAsync(Start.AddDays(-1)));
        Assert.False(await repository.IsValidDateAsync(Start.AddDays(-1)));
        Assert.True(await repository.IsValidDateAsync(Start)); Assert.True(await repository.IsValidDateAsync(End));
        Assert.Empty(db.ChangeTracker.Entries());
        var tracked = await repository.GetByIdAsync(period.Id, tracking: true);
        tracked!.Cerrar(End.AddDays(1)); await repository.SaveChangesAsync();
        Assert.False(await repository.IsValidDateAsync(Start));
    }

    [Fact]
    public async Task PaginationUsesAStableIdTieBreaker()
    {
        await using var db = Database();
        db.PeriodosContables.AddRange(new PeriodoContable(Start, End) { Id = 1 },
            new PeriodoContable(Start, End) { Id = 3 }, new PeriodoContable(Start, End) { Id = 2 });
        await db.SaveChangesAsync(); var repository = new PeriodoContableRepository(db); var ids = new List<int>();
        for (var page = 1; page <= 3; page++)
        {
            var result = await repository.GetPagedAsync(new PeriodoContableQueryDto { Page = page, PageSize = 1 });
            Assert.Equal(3, result.TotalCount); ids.Add(Assert.Single(result.Items).Id);
        }
        Assert.Equal(new[] { 3, 2, 1 }, ids);
    }
}
