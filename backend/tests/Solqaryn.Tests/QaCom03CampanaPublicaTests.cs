using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Moq;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;
public sealed class QaCom03CampanaPublicaTests
{
    [Fact]
    public async Task ProyeccionSoloOfertaRealYPromocionVisualNoMonetariaSinDuplicados()
    {
        var repo=new Mock<ICampanaPublicaRepository>();
        repo.Setup(x=>x.ListarPublicasAsync(1,It.IsAny<DateTime>(),It.IsAny<CancellationToken>())).ReturnsAsync(
            new List<CriterioCampanaPublica>{
                new(1,TipoSeccionVitrina.Oferta,ModoCampanaVitrina.Manual,"Oferta",2,new[]{10,20},new[]{5}),
                new(2,TipoSeccionVitrina.Promocion,ModoCampanaVitrina.Manual,"Presentación",1,new[]{20},Array.Empty<int>()),
                new(3,TipoSeccionVitrina.Descuento,ModoCampanaVitrina.Automatico,"Descuento",1,Array.Empty<int>(),Array.Empty<int>())
            });
        var productos=new Mock<IProductoCatalogoPublicoRepository>();
        productos.Setup(x=>x.GetOrderedIdsAsync(It.IsAny<ProductoPagedRequest>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<int>{10,20});
        var catalogo=new Mock<ICatalogoPublicoService>();
        catalogo.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TiendaProductoResumenDto>{
                new(){Id=10,CategoriaId=5,Nombre="Producto A",Precio=100,PrecioOferta=80,OfertaActiva=true},
                new(){Id=20,CategoriaId=5,Nombre="Producto B",Precio=200}
            });
        var sut=new CampanaPublicaService(repo.Object,productos.Object,catalogo.Object);
        var resultado=await sut.ObtenerAsync(1);
        Assert.Equal(new[]{1,2,3},resultado.Select(x=>x.Id));
        var oferta=Assert.Single(resultado[0].Productos);Assert.Equal(10,oferta.Id);
        Assert.Equal(80m,oferta.PrecioOferta);
        var promocion=Assert.Single(resultado[1].Productos);Assert.Equal(20,promocion.Id);
        Assert.Equal(200m,promocion.Precio);Assert.Null(promocion.PrecioOferta);Assert.False(promocion.OfertaActiva);
        Assert.Equal(10,Assert.Single(resultado[2].Productos).Id);
    }

    [Com03MySqlFact,Trait("Category","Integration")]
    public async Task LecturaRealMySqlSoloRegistroPublicoVerificadoVigenciaYTenant()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_com03_"+Guid.NewGuid().ToString("N");
        var opciones=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString).Options;
        await using var db=new AppDbContext(opciones);
        var ahora=DateTime.UtcNow;
        try
        {
            await db.Database.EnsureCreatedAsync();
            var a=new Empresa("COM03 A");var b=new Empresa("COM03 B");db.AddRange(a,b);await db.SaveChangesAsync();
            CampanaVitrina Fila(int empresa,string titulo,TipoSeccionVitrina tipo,EstadoCampanaVitrina estado,
                DateTime? fin=null,int prioridad=10)=>new(){EmpresaId=empresa,Titulo=titulo,Tipo=tipo,Estado=estado,
                    Modo=ModoCampanaVitrina.Automatico,Prioridad=prioridad,Limite=3,Version=1,InicioUtc=ahora.AddDays(-1),
                    FinUtc=fin,ActualizadaUtc=ahora};
            db.AddRange(Fila(a.Id,"A válida",TipoSeccionVitrina.Oferta,EstadoCampanaVitrina.Publicada,ahora.AddMinutes(1),1),
                Fila(a.Id,"A vencida",TipoSeccionVitrina.Oferta,EstadoCampanaVitrina.Publicada,ahora),
                Fila(a.Id,"A privada",TipoSeccionVitrina.Promocion,EstadoCampanaVitrina.Borrador),
                Fila(a.Id,"A otro punto",TipoSeccionVitrina.MasVendido,EstadoCampanaVitrina.Publicada),
                Fila(b.Id,"B válida",TipoSeccionVitrina.Descuento,EstadoCampanaVitrina.Publicada));
            await db.SaveChangesAsync();
            var http=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using var publica=new AppDbContext(opciones,httpContextAccessor:http);
            var repo=new CampanaVitrinaRepository(publica);
            Assert.Empty(await repo.ListarPublicasAsync(a.Id,ahora));
            http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            Assert.Equal("A válida",Assert.Single(await repo.ListarPublicasAsync(a.Id,ahora)).Titulo);
            Assert.Empty(await repo.ListarPublicasAsync(b.Id,ahora));
            Assert.Empty(await repo.ListarPublicasAsync(a.Id,ahora.AddMinutes(1)));
            http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=b.Id;
            Assert.Equal("B válida",Assert.Single(await repo.ListarPublicasAsync(b.Id,ahora)).Titulo);
            Assert.Empty(await repo.ListarPublicasAsync(a.Id,ahora));
        }finally{await db.Database.EnsureDeletedAsync();}
    }
}
public sealed class Com03MySqlFactAttribute:FactAttribute
{
    public Com03MySqlFactAttribute(){if(Environment.GetEnvironmentVariable("QA_COM03_MYSQL")!="true")Skip="MySQL descartable COM03 requerido.";}
}
