using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Com07MySqlFactAttribute : FactAttribute
{
    public Com07MySqlFactAttribute()
    {
        if(Environment.GetEnvironmentVariable("QA_COM07_MYSQL")!="true")
            Skip="COM07 requiere MySQL descartable de CI.";
    }
}

public sealed class QaCom07CampaignSecurityTests
{
    [Fact]
    public async Task ProyeccionNoRetienePrecioStockNiSeccionesEntreSolicitudes()
    {
        var repo=new Mock<ICampanaPublicaRepository>();
        var productos=new Mock<IProductoCatalogoPublicoRepository>();
        var catalogo=new Mock<ICatalogoPublicoService>();
        var a=10;var b=20;var tenant=1;var precio=100m;var disponible=8;var publicada=true;
        const string titulo="Misma sección <b>literal</b>";
        repo.Setup(x=>x.ListarPublicasAsync(It.IsAny<int>(),It.IsAny<DateTime>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync((int e,DateTime _,CancellationToken ct)=>{
                ct.ThrowIfCancellationRequested();
                if(e!=tenant || (e==1&&!publicada))return new List<CriterioCampanaPublica>();
                var id=e==1?a:b;
                return new List<CriterioCampanaPublica>{new(e,TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Manual,
                    titulo,1,new[]{id},Array.Empty<int>(),true)};
            });
        productos.Setup(x=>x.GetOrderedIdsAsync(It.IsAny<ProductoPagedRequest>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(()=>new List<int>{tenant==1?a:b});
        catalogo.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync((IEnumerable<int> ids,CancellationToken ct)=>{
                ct.ThrowIfCancellationRequested();
                return ids.Select(id=>new TiendaProductoResumenDto{Id=id,Nombre=id==a?"A":"B",
                    Precio=id==a?precio:120m,StockAutoritativoDisponible=true,
                    CantidadDisponible=id==a?disponible:8,EstaAgotado=id==a&&disponible==0}).ToList();
            });
        var sut=new CampanaPublicaService(repo.Object,productos.Object,catalogo.Object);
        async Task<TiendaProductoResumenDto> Una(int empresa)
        {
            tenant=empresa;
            var seccion=Assert.Single(await sut.ObtenerAsync(empresa));
            Assert.Equal(titulo,seccion.Titulo);
            return Assert.Single(seccion.Productos);
        }
        Assert.Equal(100m,(await Una(1)).Precio);Assert.Equal(b,(await Una(2)).Id);
        precio=75m;Assert.Equal(75m,(await Una(1)).Precio);Assert.Equal(120m,(await Una(2)).Precio);
        disponible=0;tenant=1;Assert.Empty(await sut.ObtenerAsync(1));Assert.Equal(b,(await Una(2)).Id);
        disponible=8;publicada=false;tenant=1;Assert.Empty(await sut.ObtenerAsync(1));Assert.Equal(b,(await Una(2)).Id);
        publicada=true;Assert.Equal(a,(await Una(1)).Id);
        catalogo.Verify(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()),Times.Exactly(8));
    }

    [Fact]
    public async Task CancelacionNoProduceUnaProyeccionParcial()
    {
        var repo=new Mock<ICampanaPublicaRepository>();
        var productos=new Mock<IProductoCatalogoPublicoRepository>();
        var catalogo=new Mock<ICatalogoPublicoService>();
        using var ct=new CancellationTokenSource();
        repo.Setup(x=>x.ListarPublicasAsync(1,It.IsAny<DateTime>(),ct.Token)).ReturnsAsync(
            new List<CriterioCampanaPublica>{new(1,TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Automatico,
                "QA",50,Array.Empty<int>(),Array.Empty<int>())});
        productos.Setup(x=>x.GetOrderedIdsAsync(It.IsAny<ProductoPagedRequest>(),ct.Token))
            .ReturnsAsync(new List<int>{1});
        catalogo.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),ct.Token))
            .ReturnsAsync(()=>{ct.Cancel();return new List<TiendaProductoResumenDto>{new(){Id=1,Nombre="QA",Precio=100,StockAutoritativoDisponible=true,CantidadDisponible=8}};});
        var sut=new CampanaPublicaService(repo.Object,productos.Object,catalogo.Object);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>sut.ObtenerAsync(1,ct.Token));
        catalogo.Verify(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),ct.Token),Times.Once);
    }

    [Com07MySqlFact,Trait("Category","Integration")]
    public async Task TransaccionConcurrenteAuditoriaCancelacionLimitesYVigenciaReal()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("root",c.UserID);
        Assert.Equal("solqaryn_qa_route_audit",c.Database);
        c.Database="test_qa_com07_"+Guid.NewGuid().ToString("N");
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString).Options;
        await using var db=new AppDbContext(opts);
        var ahora=new DateTime(DateTime.UtcNow.Ticks/10*10,DateTimeKind.Utc);
        var titulo="QA COM07 ' OR 1=1 --";
        try
        {
            await db.Database.EnsureCreatedAsync();
            await db.Database.ExecuteSqlRawAsync("CREATE TABLE QaCom07Audit (Id INT AUTO_INCREMENT PRIMARY KEY, Marca VARCHAR(80) NOT NULL)");
            var a=new Empresa("COM07 A");var b=new Empresa("COM07 B");db.AddRange(a,b);await db.SaveChangesAsync();
            CampanaVitrina Fila(int empresa,long v=1,int id=0,string? nombre=null,
                EstadoCampanaVitrina estado=EstadoCampanaVitrina.Publicada,DateTime? fin=null)=>new(){
                Id=id,EmpresaId=empresa,Version=v,Titulo=nombre??titulo,Tipo=TipoSeccionVitrina.Temporada,
                Estado=estado,Modo=ModoCampanaVitrina.Automatico,Prioridad=1,Limite=5,
                InicioUtc=ahora.AddDays(-1),FinUtc=fin,ActualizadaUtc=ahora};
            async Task Auditar(AppDbContext ctx,string marca,CancellationToken token=default)
            { await ctx.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO QaCom07Audit(Marca) VALUES ({marca})",token); }
            async Task<long> Audits()=>await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM QaCom07Audit").SingleAsync();
            var repo=new CampanaVitrinaRepository(db);
            var ca=Fila(a.Id,fin:ahora.AddMinutes(1));var cb=Fila(b.Id,fin:ahora.AddMinutes(2));
            await repo.GuardarAsync(ca,0,()=>Auditar(db,"creada A"));db.ChangeTracker.Clear();
            await repo.GuardarAsync(cb,0,()=>Auditar(db,"creada B"));db.ChangeTracker.Clear();
            Assert.Null(await repo.ObtenerAsync(a.Id,cb.Id));Assert.Null(await repo.ObtenerAsync(b.Id,ca.Id));
            Assert.Equal(titulo,(await repo.ObtenerAsync(a.Id,ca.Id))!.Titulo);
            var http=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using var pub=new AppDbContext(opts,httpContextAccessor:http);
            var rp=new CampanaVitrinaRepository(pub);
            http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            Assert.Equal(ca.Id,Assert.Single(await rp.ListarPublicasAsync(a.Id,ahora)).Id);
            Assert.Empty(await rp.ListarPublicasAsync(b.Id,ahora));
            Assert.Empty(await rp.ListarPublicasAsync(a.Id,ahora.AddMinutes(1)));
            http.HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=b.Id;
            Assert.Equal(cb.Id,Assert.Single(await rp.ListarPublicasAsync(b.Id,ahora)).Id);
            async Task<bool> Editar(string marca)
            {
                await using var otra=new AppDbContext(opts);
                var r=new CampanaVitrinaRepository(otra);
                try
                {
                    await r.GuardarAsync(Fila(a.Id,2,ca.Id,marca),1,()=>Auditar(otra,marca));
                    return true;
                }
                catch(ConflictException){return false;}
            }
            var resultados=await Task.WhenAll(Editar("ganador posible A"),Editar("ganador posible B"));
            Assert.Single(resultados,x=>x);
            db.ChangeTracker.Clear();Assert.Equal(2,(await repo.ObtenerAsync(a.Id,ca.Id))!.Version);
            Assert.Equal(3L,await Audits());
            await repo.GuardarAsync(Fila(a.Id,3,ca.Id,"reintento",EstadoCampanaVitrina.Pausada),2,()=>Auditar(db,"reintento"));
            db.ChangeTracker.Clear();Assert.Equal(4L,await Audits());
            http.HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            Assert.Empty(await rp.ListarPublicasAsync(a.Id,ahora)); // mismo scope, sin caché obsoleta
            http.HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=b.Id;
            Assert.Equal(cb.Id,Assert.Single(await rp.ListarPublicasAsync(b.Id,ahora)).Id);
            using(var cancel=new CancellationTokenSource())
            {
                await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>repo.GuardarAsync(
                    Fila(a.Id,4,ca.Id,"cancelada"),3,async()=>{await Auditar(db,"cancelada");cancel.Cancel();},cancel.Token));
            }
            db.ChangeTracker.Clear();
            Assert.Equal(3,(await repo.ObtenerAsync(a.Id,ca.Id))!.Version);Assert.Equal(4L,await Audits());
            await Assert.ThrowsAsync<InvalidOperationException>(()=>repo.GuardarAsync(
                Fila(a.Id,4,ca.Id,"fallo auditoría"),3,async()=>{await Auditar(db,"fallo");throw new InvalidOperationException("auditoría");}));
            db.ChangeTracker.Clear();Assert.Equal(3,(await repo.ObtenerAsync(a.Id,ca.Id))!.Version);Assert.Equal(4L,await Audits());
            db.AddRange(Enumerable.Range(1,99).Select(i=>Fila(a.Id,nombre:"cota "+i,estado:EstadoCampanaVitrina.Borrador)));
            await db.SaveChangesAsync();db.ChangeTracker.Clear();
            Assert.Equal(100,(await repo.ListarAsync(a.Id)).Count);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>repo.GuardarAsync(Fila(a.Id),0,()=>Auditar(db,"exceso")));
            Assert.Equal(4L,await Audits());
            Assert.Single(await repo.ListarAsync(b.Id));
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}
