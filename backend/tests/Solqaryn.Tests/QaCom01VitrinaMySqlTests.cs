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
public sealed class Com01MySqlFactAttribute : FactAttribute
{
    public Com01MySqlFactAttribute(){if(Environment.GetEnvironmentVariable("QA_COM01_MYSQL")!="true")Skip="COM01 requiere MySQL descartable de CI.";}
}
public sealed class QaCom01VitrinaMySqlTests
{
    private static DbContextOptions<AppDbContext> Opciones(string connection)=>
        new DbContextOptionsBuilder<AppDbContext>().UseMySQL(connection,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;

    [Com01MySqlFact,Trait("Category","Integration")]
    public async Task MigracionAditivaIntegridadAByConcurrenciaAuditoria()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_com01_"+Guid.NewGuid().ToString("N");
        await using var db=new AppDbContext(Opciones(c.ConnectionString));
        try
        {
            await db.Database.EnsureCreatedAsync();
            await db.Database.ExecuteSqlRawAsync("DROP INDEX IX_Ventas_QaRankingConfirmacion ON Ventas");
            await db.Database.ExecuteSqlRawAsync("DROP TABLE CampanaVitrinaCategorias");
            await db.Database.ExecuteSqlRawAsync("DROP TABLE CampanaVitrinaProductos");
            await db.Database.ExecuteSqlRawAsync("DROP TABLE CampanasVitrina");
            await db.Database.ExecuteSqlRawAsync("CREATE TABLE __EFMigrationsHistory (MigrationId varchar(150) NOT NULL PRIMARY KEY, ProductVersion varchar(32) NOT NULL)");
            var sql=db.GetService<IMigrator>().GenerateScript(QaTemaCalendarioPhysicalContract.MigrationId,QaCampanasVitrinaPhysicalContract.MigrationId);
            Assert.Contains("CREATE TABLE CampanasVitrina",sql);
            Assert.DoesNotContain("DROP TABLE",sql,StringComparison.OrdinalIgnoreCase);
            var destino=Environment.GetEnvironmentVariable("QA_COM01_SQL_OUTPUT");
            if(!string.IsNullOrWhiteSpace(destino))File.WriteAllText(destino,sql);
            foreach(var fragmento in sql.Split(';',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries))
                await db.Database.ExecuteSqlRawAsync(fragmento);
            await QaCampanasVitrinaPhysicalContract.VerificarAsync(db);
            var permisos=await db.Set<Permiso>().AsNoTracking().Where(p=>(int)p.Modulo==37).OrderBy(p=>p.Accion).ToListAsync();
            Assert.Equal(new[]{1,2,3,8,9},permisos.Select(p=>(int)p.Accion));
            Assert.All(permisos,p=>{Assert.Equal(1,(int)p.Ambito);Assert.True(p.Activo);Assert.False(p.Eliminado);Assert.True(p.EsSistema);});
            var ids=permisos.Select(p=>p.Id).ToArray();
            Assert.Empty(await db.Set<RolPermiso>().AsNoTracking().Where(x=>ids.Contains(x.PermisoId)).ToListAsync());
            Assert.Empty(await db.Set<RolPermisoRevisionPlataforma>().AsNoTracking().Where(x=>ids.Contains(x.PermisoEmpresaId)).ToListAsync());
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM PlanModulos WHERE ModuloClave='VITRINACOMERCIAL'").SingleAsync());
            // Repetir solamente el seed exacto conserva sus IDs y no crea asignaciones.
            await db.Database.ExecuteSqlRawAsync(QaCampanasVitrinaPhysicalContract.SemillaPermisosSql);
            Assert.Equal(ids,await db.Set<Permiso>().AsNoTracking().Where(p=>(int)p.Modulo==37).OrderBy(p=>p.Accion).Select(p=>p.Id).ToArrayAsync());
            Assert.Contains(QaCampanasVitrinaPhysicalContract.MigrationId,await db.Database.GetAppliedMigrationsAsync());
            // El contrato COM01 se acredita primero sin modificar su SQL. Antes de
            // usar el modelo actual, se aplica el delta aditivo posterior COM05.
            var rankingSql=db.GetService<IMigrator>().GenerateScript(QaCampanasVitrinaPhysicalContract.MigrationId,QaRankingVitrinaPhysicalContract.MigrationId);
            foreach(var fragmento in rankingSql.Split(';',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries))
                await db.Database.ExecuteSqlRawAsync(fragmento);
            await QaRankingVitrinaPhysicalContract.VerificarAsync(db);
            var a=new Empresa("COM01 synthetic A");var b=new Empresa("COM01 synthetic B");db.AddRange(a,b);
            await db.SaveChangesAsync();
            var pa=new Producto{Nombre="Producto A",Precio=123.45m};var pb=new Producto{Nombre="Producto B",Precio=456.78m};
            var ca=new Categoria{Nombre="Categoria A"};var cb=new Categoria{Nombre="Categoria B"};
            db.AddRange(pa,pb,ca,cb);
            db.Entry(pa).Property("EmpresaId").CurrentValue=a.Id;db.Entry(pb).Property("EmpresaId").CurrentValue=b.Id;
            db.Entry(ca).Property("EmpresaId").CurrentValue=a.Id;db.Entry(cb).Property("EmpresaId").CurrentValue=b.Id;
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            CampanaVitrina Fila(int empresa,int producto,int categoria,long v=1,int id=0)=>new(){
                Id=id,EmpresaId=empresa,Version=v,Tipo=TipoSeccionVitrina.Oferta,Estado=EstadoCampanaVitrina.Borrador,
                Modo=ModoCampanaVitrina.Manual,Titulo="QA",Prioridad=1,Limite=5,ActualizadaUtc=DateTime.UtcNow,
                Productos=[new(){EmpresaId=empresa,ProductoId=producto}],
                Categorias=[new(){EmpresaId=empresa,CategoriaId=categoria}]
            };
            var repo=new CampanaVitrinaRepository(db);int auditados=0;
            var propia=Fila(a.Id,pa.Id,ca.Id);
            await repo.GuardarAsync(propia,0,()=>{auditados++;return Task.CompletedTask;});
            db.ChangeTracker.Clear();
            Assert.Single(await repo.ListarAsync(a.Id));Assert.Empty(await repo.ListarAsync(b.Id));
            Assert.Null(await repo.ObtenerAsync(b.Id,propia.Id));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>repo.GuardarAsync(Fila(a.Id,pb.Id,ca.Id),0,()=>Task.CompletedTask));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>repo.GuardarAsync(Fila(a.Id,pa.Id,cb.Id),0,()=>Task.CompletedTask));
            // La base también niega una relación cruzada que no pasa por el repositorio.
            await Assert.ThrowsAsync<MySqlException>(()=>db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO CampanaVitrinaProductos (EmpresaId,CampanaId,ProductoId) VALUES ({a.Id},{propia.Id},{pb.Id})"));
            await Assert.ThrowsAsync<MySqlException>(()=>db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO CampanaVitrinaProductos (EmpresaId,CampanaId,ProductoId) VALUES ({a.Id},{propia.Id},{pa.Id})"));
            await repo.GuardarAsync(Fila(a.Id,pa.Id,ca.Id,2,propia.Id),1,()=>{auditados++;return Task.CompletedTask;});
            db.ChangeTracker.Clear();
            await using var otro=new AppDbContext(Opciones(c.ConnectionString));
            var segundo=new CampanaVitrinaRepository(otro);
            await Assert.ThrowsAsync<ConflictException>(()=>segundo.GuardarAsync(Fila(a.Id,pa.Id,ca.Id,2,propia.Id),1,()=>Task.CompletedTask));
            await Assert.ThrowsAsync<InvalidOperationException>(()=>repo.GuardarAsync(Fila(a.Id,pa.Id,ca.Id,3,propia.Id),2,()=>throw new InvalidOperationException("falla auditoría")));
            db.ChangeTracker.Clear();
            Assert.Equal(2,(await repo.ObtenerAsync(a.Id,propia.Id))!.Version);
            Assert.Equal(2,auditados);
            Assert.Equal(123.45m,(await db.Set<Producto>().AsNoTracking().SingleAsync(x=>x.Id==pa.Id)).Precio);
            Assert.Equal(456.78m,(await db.Set<Producto>().AsNoTracking().SingleAsync(x=>x.Id==pb.Id)).Precio);
        }finally{await db.Database.EnsureDeletedAsync();}
    }
}
