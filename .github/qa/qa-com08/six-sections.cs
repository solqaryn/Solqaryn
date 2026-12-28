using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCom08SixSectionsTests
{
    [Fact]
    public async Task SeisCampanasPersistidasPorEmpresaProyeccionConjuntaOrdenVigenciaYFrescura()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var cs=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",cs.Server);
        Assert.Equal("root",cs.UserID);
        Assert.Equal("solqaryn_qa_route_audit",cs.Database);
        cs.Database="test_qa_com08_"+Guid.NewGuid().ToString("N");
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(cs.ConnectionString).Options;
        await using var db=new AppDbContext(opts);
        try
        {
            await db.Database.EnsureCreatedAsync();
            var a=new Empresa("COM08 A");var b=new Empresa("COM08 B");db.AddRange(a,b);await db.SaveChangesAsync();
            var now=DateTime.UtcNow;
            var tipos=Enum.GetValues<TipoSeccionVitrina>();
            Assert.Equal(6,tipos.Length);
            CampanaVitrina Fila(int e,TipoSeccionVitrina tipo,int prioridad,EstadoCampanaVitrina estado,DateTime? fin=null)=>new()
            {
                EmpresaId=e,Tipo=tipo,Estado=estado,Modo=ModoCampanaVitrina.Automatico,
                Titulo="QA COM08 "+tipo,Prioridad=prioridad,Limite=5,Version=1,ActualizadaUtc=now,
                InicioUtc=now.AddDays(-1),FinUtc=fin,
                RankingDias=tipo==TipoSeccionVitrina.MasVendido?30:null,
                RankingCanal=tipo==TipoSeccionVitrina.MasVendido?CanalRankingVitrina.Todos:null,
                RankingCriterio=tipo==TipoSeccionVitrina.MasVendido?CriterioRankingVitrina.Unidades:null
            };
            db.AddRange(tipos.Select((t,i)=>Fila(a.Id,t,i+1,EstadoCampanaVitrina.Publicada)));
            db.AddRange(tipos.Select((t,i)=>Fila(b.Id,t,i+1,EstadoCampanaVitrina.Publicada)));
            var pausada=Fila(a.Id,TipoSeccionVitrina.Temporada,20,EstadoCampanaVitrina.Pausada);
            var vencida=Fila(a.Id,TipoSeccionVitrina.Oferta,21,EstadoCampanaVitrina.Publicada,now.AddMinutes(-1));
            db.AddRange(pausada,vencida);await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var http=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using var pub=new AppDbContext(opts,httpContextAccessor:http);
            var real=new CampanaVitrinaRepository(pub);
            int scope=a.Id;decimal precioA=100m;int stockA=8;bool ofertaA=true;
            var ia=101;var ib=201;
            var la=new[]{"https://media.qa.invalid/a-1.png","https://media.qa.invalid/a-2.png"};
            var lb=new[]{"https://media.qa.invalid/b-1.png","https://media.qa.invalid/b-2.png"};
            var repo=new Mock<ICampanaPublicaRepository>(MockBehavior.Strict);
            repo.Setup(x=>x.ListarPublicasAsync(It.IsAny<int>(),It.IsAny<DateTime>(),It.IsAny<CancellationToken>()))
                .Returns((int e,DateTime utc,CancellationToken ct)=>real.ListarPublicasAsync(e,utc,ct));
            repo.Setup(x=>x.ListarRankingAsync(It.IsAny<int>(),It.IsAny<CriterioCampanaPublica>(),It.IsAny<DateTime>(),It.IsAny<string?>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync((int e,CriterioCampanaPublica c,DateTime utc,string? moneda,CancellationToken ct)=>{
                    Assert.Equal(scope,e);Assert.Equal(TipoSeccionVitrina.MasVendido,c.Tipo);
                    Assert.Equal(e==a.Id?"HNL":"USD",moneda);
                    return new[]{e==a.Id?ia:ib};
                });
            var prods=new Mock<IProductoCatalogoPublicoRepository>(MockBehavior.Strict);
            prods.Setup(x=>x.GetOrderedIdsAsync(It.IsAny<ProductoPagedRequest>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync(()=>new List<int>{scope==a.Id?ia:ib});
            var cat=new Mock<ICatalogoPublicoService>(MockBehavior.Strict);
            cat.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync((IEnumerable<int> ids,CancellationToken ct)=>{
                    var id=scope==a.Id?ia:ib;Assert.All(ids,n=>Assert.Equal(id,n));
                    var precio=scope==a.Id?precioA:120m;var oferta=scope==a.Id?ofertaA:true;
                    var stock=scope==a.Id?stockA:9;
                    return new List<TiendaProductoResumenDto>{new(){
                        Id=id,Nombre=scope==a.Id?"A":"B",Precio=precio,
                        PrecioOferta=oferta?precio*0.75m:null,OfertaActiva=oferta,
                        CantidadDisponible=stock,StockAutoritativoDisponible=true,EstaAgotado=stock==0,
                        Imagenes=(scope==a.Id?la:lb).ToList()
                    }};
                });
            var sut=new CampanaPublicaService(repo.Object,prods.Object,cat.Object);
            void Scope(int e){scope=e;http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=e;}
            async Task<List<SeccionCampanaPublicaDto>> Leer(int e)
            {
                Scope(e);
                return await sut.ObtenerAsync(e,default,e==a.Id?"HNL":"USD");
            }
            static void Verificar(List<SeccionCampanaPublicaDto> s,int id,decimal price,int stock,string[] gallery)
            {
                Assert.Equal(Enum.GetNames<TipoSeccionVitrina>(),s.Select(x=>x.Tipo));
                Assert.All(s,x=>{
                    var p=Assert.Single(x.Productos);
                    Assert.Equal(id,p.Id);Assert.Equal(price,p.Precio);Assert.Equal(price*0.75m,p.PrecioOferta);
                    Assert.Equal(stock,p.CantidadDisponible);Assert.Equal(gallery,p.Imagenes);
                });
                var json=JsonSerializer.Serialize(s);
                Assert.DoesNotContain("RankingDias",json);Assert.DoesNotContain("StockAutoritativoDisponible",json);
            }
            var sa=await Leer(a.Id);var sb=await Leer(b.Id);
            Verificar(sa,ia,100,8,la);Verificar(sb,ib,120,9,lb);
            Assert.Empty(sa.Select(x=>x.Id).Intersect(sb.Select(x=>x.Id)));
            Scope(a.Id);Assert.Empty(await real.ListarPublicasAsync(b.Id,now));
            Scope(b.Id);Assert.Empty(await real.ListarPublicasAsync(a.Id,now));
            precioA=80;Verificar(await Leer(a.Id),ia,80,8,la);Verificar(await Leer(b.Id),ib,120,9,lb);
            ofertaA=false;
            var colecciones=await Leer(a.Id);
            Assert.Equal(new[]{"Temporada","Liquidacion","MasVendido"},colecciones.Select(x=>x.Tipo));
            Assert.All(colecciones,x=>Assert.Null(Assert.Single(x.Productos).PrecioOferta));
            stockA=0;Assert.Empty(await Leer(a.Id));Verificar(await Leer(b.Id),ib,120,9,lb);
            stockA=8;ofertaA=true;precioA=100;Verificar(await Leer(a.Id),ia,100,8,la);
            Verificar(await Leer(b.Id),ib,120,9,lb);
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}
