using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services.Media;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public sealed class R2VisualOwnershipTests
{
    [Fact]
    public async Task Delivery_requires_verified_gallery_and_same_actual_category_owner()
    {
        await using var connection=new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using(var command=connection.CreateCommand())
        {
            command.CommandText="""
                CREATE TABLE Categorias (Id INTEGER PRIMARY KEY,EmpresaId INTEGER,Activa INTEGER NOT NULL,Eliminada INTEGER NOT NULL);
                CREATE TABLE CategoriasGalerias (EmpresaId INTEGER NOT NULL,CategoriaId INTEGER NOT NULL,CategoriaVerificadaId INTEGER,ImagenesJson TEXT NOT NULL,PRIMARY KEY(EmpresaId,CategoriaId));
                INSERT INTO Categorias VALUES (1,7,1,0),(2,NULL,1,0),(3,8,1,0),(4,7,1,0),(5,7,0,0),(6,7,1,1);
                INSERT INTO CategoriasGalerias VALUES (7,1,1,'valid'),(7,2,NULL,'unowned'),(7,3,3,'cross-tenant'),(7,4,NULL,'unverified'),(7,5,5,'hidden'),(7,6,6,'deleted'),(8,3,3,'tenant-eight');
                """;
            await command.ExecuteNonQueryAsync();
        }
        await using var db=new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
        Assert.Equal(new[]{"valid"},await R2VisualAuthority.CategoriasAcreditadas(db,7,true).ToArrayAsync());
        Assert.Equal(new[]{"hidden","valid"},await R2VisualAuthority.CategoriasAcreditadas(db,7,false).OrderBy(x=>x).ToArrayAsync());
        Assert.Equal(new[]{"tenant-eight"},await R2VisualAuthority.CategoriasAcreditadas(db,8,true).ToArrayAsync());
    }
}
