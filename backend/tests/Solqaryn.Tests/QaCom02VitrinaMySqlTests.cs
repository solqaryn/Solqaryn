using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;
public sealed class Com02MySqlFactAttribute:FactAttribute
{
    public Com02MySqlFactAttribute(){if(Environment.GetEnvironmentVariable("QA_COM02_MYSQL")!="true")Skip="COM02 requiere MySQL descartable de CI.";}
}
public sealed class QaCom02VitrinaMySqlTests
{
    [Com02MySqlFact,Trait("Category","Integration")]
    public async Task ConsultaDeReferenciasPaginadaTenantYVersionesSoloLectura()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_com02_"+Guid.NewGuid().ToString("N");
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        try
        {
            await db.Database.EnsureCreatedAsync();
            var a=new Empresa("COM02 A");var b=new Empresa("COM02 B");db.AddRange(a,b);await db.SaveChangesAsync();
            var pa=Enumerable.Range(1,13).Select(i=>new Producto{Nombre=$"QA A {i:00}",Precio=10.25m}).ToArray();
            var pb=new Producto{Nombre="QA B secreto",Precio=99m};var inactivo=new Producto{Nombre="QA A retirado",Activo=false};
            var ca=new Categoria{Nombre="QA A categoria"};var cb=new Categoria{Nombre="QA B categoria"};
            db.AddRange(pa);db.AddRange(pb,inactivo,ca,cb);
            foreach(var p in pa.Append(inactivo))db.Entry(p).Property("EmpresaId").CurrentValue=a.Id;
            db.Entry(pb).Property("EmpresaId").CurrentValue=b.Id;db.Entry(ca).Property("EmpresaId").CurrentValue=a.Id;db.Entry(cb).Property("EmpresaId").CurrentValue=b.Id;
            await db.SaveChangesAsync();
            var va=new ProductoVariante{ProductoId=pa[0].Id,Activo=true,Precio=10.25m};
            db.Add(va);db.Entry(va).Property("EmpresaId").CurrentValue=a.Id;await db.SaveChangesAsync();
            db.ChangeTracker.Clear();var repo=new CampanaVitrinaRepository(db);
            var p1=await repo.BuscarReferenciasAsync(a.Id,true,"QA",1,12);
            Assert.Equal(13,p1.TotalCount);Assert.Equal(12,p1.Items.Count);Assert.Equal(va.Id,Assert.Single(p1.Items.First().Variantes));
            Assert.Equal(pa[12].Id,Assert.Single((await repo.BuscarReferenciasAsync(a.Id,true,"QA",2,12)).Items).Id);
            Assert.Equal(pb.Id,Assert.Single((await repo.BuscarReferenciasAsync(b.Id,true,"QA",1,12)).Items).Id);
            Assert.False(Assert.Single(await repo.LeerReferenciasAsync(a.Id,true,[inactivo.Id,pb.Id])).Activa);
            Assert.Equal(ca.Id,Assert.Single(await repo.LeerReferenciasAsync(a.Id,false,[ca.Id,cb.Id])).Id);
            Assert.Empty(await repo.LeerReferenciasAsync(b.Id,true,[pa[0].Id]));
            Assert.Empty(await repo.ListarAsync(a.Id));Assert.Empty(await repo.ListarAsync(b.Id));
            Assert.Equal(10.25m,(await db.Set<Producto>().AsNoTracking().SingleAsync(x=>x.Id==pa[0].Id)).Precio);
        }finally{await db.Database.EnsureDeletedAsync();}
    }
}
