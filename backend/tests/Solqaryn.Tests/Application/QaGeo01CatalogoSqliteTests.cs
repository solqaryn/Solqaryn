using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaGeo01CatalogoSqliteTests
{
    [Fact]
    public async Task SQLite_modelo_completo_preserva_ISO_ASCII_mayusculo_y_no_duplica()
    {
        await using var conexion = new SqliteConnection("Data Source=:memory:");
        await conexion.OpenAsync();
        conexion.CreateFunction<string?, int?>("CHAR_LENGTH", value => value?.Length);
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conexion).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var fuente = new FuenteCatalogoGeografico{Proveedor="QA",Version="1",Documento="Fixture",Licencia="Sintética",Sha256=new string('a',64),FechaRegistroUtc=DateTime.UtcNow};
        db.Add(fuente);await db.SaveChangesAsync();
        var region = new RegionGeografica{Codigo="029",Nombre="QA",FuenteId=fuente.Id};
        db.Add(region);await db.SaveChangesAsync();
        Pais Nuevo(string a,string b)=>new(){IsoAlfa2=a,IsoAlfa3=b,Nombre="QA",RegionId=region.Id,FuenteId=fuente.Id};
        db.Add(Nuevo("US","USA"));await db.SaveChangesAsync();
        foreach(var (a,b) in new[]{("us","USX"),("ÜS","USX"),("U1","USX"),("XX","xxa"),("XX","AAA1"),("US","USX"),("XX","USA")})
        {
            db.Add(Nuevo(a,b));
            var error = await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());
            Assert.Equal(19, Assert.IsType<SqliteException>(error.InnerException).SqliteErrorCode);
            db.ChangeTracker.Clear();
        }
        Assert.Single(await db.Paises.AsNoTracking().ToListAsync());
    }

    [Fact]
    public async Task GEO09_SQLite_fiscal_identidad_y_clave_publicada_conservan_semantica()
    {
        await using var conexion = new SqliteConnection("Data Source=:memory:");
        await conexion.OpenAsync();
        conexion.CreateFunction<string?, int?>("CHAR_LENGTH", value => value?.Length);
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conexion).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var f=new FuenteCatalogoGeografico{Proveedor="QA",Version="1",Documento="Fixture",Licencia="Sintética",Sha256=new string('a',64),FechaRegistroUtc=DateTime.UtcNow};db.Add(f);await db.SaveChangesAsync();
        var r=new RegionGeografica{Codigo="029",Nombre="QA",FuenteId=f.Id};db.Add(r);await db.SaveChangesAsync();
        var pais=new Pais{IsoAlfa2="HN",IsoAlfa3="HND",Nombre="QA",RegionId=r.Id,FuenteId=f.Id};db.Add(pais);await db.SaveChangesAsync();
        var fuente=new FuenteNormativaFiscal{Autoridad="QA",Documento="Fixture",Version="1",UrlOficial="https://example.invalid",HuellaSha256=new string('b',64),RevisadoUtc=DateTime.UtcNow};db.Add(fuente);await db.SaveChangesAsync();
        Assert.True(fuente.Id>0);
        var perfil=new PerfilFiscalRegional{PaisId=pais.Id,FuenteId=fuente.Id,CodigoRegimen="QA",Version="1",Nombre="QA",VigenteDesdeUtc=DateTime.UtcNow.AddDays(-1)};
        db.Add(perfil);await db.SaveChangesAsync();Assert.True(perfil.Id>0);
        perfil.Publicado=true;perfil.ClavePublicada="otra-clave";
        var e=await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());Assert.Equal(19,Assert.IsType<SqliteException>(e.InnerException).SqliteErrorCode);
        perfil.ClavePublicada=pais.Id+":QA";await db.SaveChangesAsync();
        Assert.True((await db.Set<PerfilFiscalRegional>().AsNoTracking().SingleAsync()).Publicado);
        var otra=new PerfilFiscalRegional{PaisId=pais.Id,FuenteId=fuente.Id,CodigoRegimen="QA",Version="2",Nombre="QA",VigenteDesdeUtc=DateTime.UtcNow.AddDays(-1),Publicado=true,ClavePublicada=pais.Id+":QA"};
        db.Add(otra);var dup=await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());Assert.Equal(19,Assert.IsType<SqliteException>(dup.InnerException).SqliteErrorCode);
    }
}
