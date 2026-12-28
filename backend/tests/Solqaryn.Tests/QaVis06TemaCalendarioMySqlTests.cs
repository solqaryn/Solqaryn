using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;
public sealed class Vis06MySqlFactAttribute : FactAttribute
{
    public Vis06MySqlFactAttribute(){if(Environment.GetEnvironmentVariable("QA_VIS06_MYSQL")!="true")Skip="VIS06 requiere MySQL descartable de CI.";}
}
public sealed class QaVis06TemaCalendarioMySqlTests
{
    private static DbContextOptions<AppDbContext> Opciones(string connection)=>
        new DbContextOptionsBuilder<AppDbContext>().UseMySQL(connection,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
    [Vis06MySqlFact,Trait("Category","Integration")]
    public async Task MigracionAditivaYConcurrenciaRealSinAlterarTemaBase()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_vis06_"+Guid.NewGuid().ToString("N");
        await using var db=new AppDbContext(Opciones(c.ConnectionString));
        try
        {
            Assert.False(db.Database.HasPendingModelChanges());
            await db.Database.EnsureCreatedAsync();
            // Ensayo descartable: reproducir literalmente estado previo sin tabla VIS06.
            await db.Database.ExecuteSqlRawAsync("DROP TABLE TemaCalendarios");
            await db.Database.ExecuteSqlRawAsync("CREATE TABLE __EFMigrationsHistory (MigrationId varchar(150) NOT NULL PRIMARY KEY, ProductVersion varchar(32) NOT NULL)");
            var seed=await db.Set<TemaVisual>().AsNoTracking().SingleAsync();
            Assert.Equal("#6b7280",seed.TextoSecundario);
            var sql=db.GetService<IMigrator>().GenerateScript("20261226180500_QaMotorRecuperacion",QaTemaCalendarioPhysicalContract.MigrationId);
            Assert.Contains("CREATE TABLE TemaCalendarios",sql);Assert.DoesNotContain("UPDATE",sql,StringComparison.OrdinalIgnoreCase);
            var destino=Environment.GetEnvironmentVariable("QA_VIS06_SQL_OUTPUT");
            if(!string.IsNullOrWhiteSpace(destino))File.WriteAllText(destino,sql);
            // Aplicar el cuerpo canónico del script generado sin SQL multistatement arbitrario.
            foreach(var fragmento in sql.Split(';',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries))
                if(!string.IsNullOrWhiteSpace(fragmento))await db.Database.ExecuteSqlRawAsync(fragmento);
            await QaTemaCalendarioPhysicalContract.VerificarAsync(db);
            Assert.Contains(QaTemaCalendarioPhysicalContract.MigrationId,await db.Database.GetAppliedMigrationsAsync());
            Assert.Equal(seed.TextoSecundario,(await db.Set<TemaVisual>().AsNoTracking().SingleAsync()).TextoSecundario);
            var repo=new TemaCalendarioRepository(db);
            Assert.Null(await repo.ObtenerAsync(null));
            static TemaCalendario Fila(long v)=>new(){Id=0,Version=v,ActualizadaUtc=DateTime.UtcNow,ProgramacionesJson="[]",HistorialJson="[]"};
            await repo.GuardarAsync(Fila(1),0,()=>Task.CompletedTask);
            db.ChangeTracker.Clear();
            await using var otro=new AppDbContext(Opciones(c.ConnectionString));
            var segundo=new TemaCalendarioRepository(otro);
            Assert.Equal(1,(await segundo.ObtenerAsync(null))!.Version);
            await repo.GuardarAsync(Fila(2),1,()=>Task.CompletedTask);
            await Assert.ThrowsAsync<ConflictException>(()=>segundo.GuardarAsync(Fila(2),1,()=>Task.CompletedTask));
            Assert.Equal(2,(await repo.ObtenerAsync(null))!.Version);
            Assert.Null(await repo.ObtenerAsync(202)); // no fallback de documento privado global
        }finally{await db.Database.EnsureDeletedAsync();}
    }
}
