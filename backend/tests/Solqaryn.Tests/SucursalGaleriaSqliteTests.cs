using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class SucursalGaleriaSqliteTests
{
    [Fact]
    public async Task EnsureCreated_ConservaCheckDeFormaVersionYLimitesEnSqlite()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        connection.CreateFunction<string?, int?>("CHAR_LENGTH", value => value?.Length);
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();

        var empresa = new Empresa("Empresa QA galería SQLite");
        db.Add(empresa);
        await db.SaveChangesAsync();
        var sucursal = new Sucursal { EmpresaId = empresa.Id, Codigo = "QA-SQLITE-GAL", Nombre = "Sucursal QA" };
        db.Add(sucursal);
        await db.SaveChangesAsync();

        var version = Guid.NewGuid().ToString("N");
        string Fotos(int count) => JsonSerializer.Serialize(Enumerable.Range(0, count)
            .Select(_ => new { Id = Guid.NewGuid().ToString("N"), ContentType = "image/png" }));
        string Pendientes(int count) => JsonSerializer.Serialize(Enumerable.Range(0, count)
            .Select(_ => Guid.NewGuid().ToString("N")));

        var fotos = Fotos(5);
        var pendientes = Pendientes(50);
        Assert.Equal(1, await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO SucursalesGalerias (EmpresaId,SucursalId,Version,ImagenesJson,PendientesRetiroJson)
            VALUES ({empresa.Id},{sucursal.Id},{version},{fotos},{pendientes})
            """));

        var invalidos = new (string Version, string Fotos, string Pendientes)[]
        {
            ("corta", fotos, pendientes),
            (version, Fotos(6), pendientes),
            (version, fotos, Pendientes(51)),
            (version, "{}", pendientes),
            (version, fotos, "{}"),
            (version, "null", pendientes),
            (version, fotos, "null"),
            (version, "{", pendientes),
            (version, fotos, "[")
        };
        foreach (var invalido in invalidos)
        {
            var error = await Assert.ThrowsAsync<SqliteException>(() =>
                db.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE SucursalesGalerias
                    SET Version={invalido.Version}, ImagenesJson={invalido.Fotos}, PendientesRetiroJson={invalido.Pendientes}
                    WHERE EmpresaId={empresa.Id} AND SucursalId={sucursal.Id}
                    """));
            // Rechazo por CHECK, no por ausencia de función, FK ni otra causa.
            Assert.Equal(19, error.SqliteErrorCode);
            Assert.Equal(275, error.SqliteExtendedErrorCode);
        }

        var actual = await db.Set<SucursalGaleria>().IgnoreQueryFilters().AsNoTracking()
            .SingleAsync(g => g.EmpresaId == empresa.Id && g.SucursalId == sucursal.Id);
        Assert.Equal(version, actual.Version);
        Assert.Equal(fotos, actual.ImagenesJson);
        Assert.Equal(pendientes, actual.PendientesRetiroJson);
        Assert.Equal(1, await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE SucursalesGalerias SET ImagenesJson='[]', PendientesRetiroJson='[]'
            WHERE EmpresaId={empresa.Id} AND SucursalId={sucursal.Id}
            """));
    }
}
