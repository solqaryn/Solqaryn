using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Moq;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCom04ColeccionesTests
{
    [Fact]
    public async Task ManualAutoAlcanceDisponibilidadCanonicaPrecioYDeduplicacion()
    {
        var repo=new Mock<ICampanaPublicaRepository>();
        repo.Setup(x=>x.ListarPublicasAsync(1,It.IsAny<DateTime>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<CriterioCampanaPublica>{
                new(11,TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Manual,"Temporada",5,[1,4],[10],true),
                new(12,TipoSeccionVitrina.Liquidacion,ModoCampanaVitrina.Automatico,"Liquidación de categoría",5,[],[20],true),
                new(13,TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Automatico,"Automática disponible",2,[],[]),
                new(14,TipoSeccionVitrina.Liquidacion,ModoCampanaVitrina.Automatico,"Selección inactiva",5,[],[],true),
                new(15,TipoSeccionVitrina.Oferta,ModoCampanaVitrina.Automatico,"Oferta anterior",5,[],[])
            });
        var productos=new Mock<IProductoCatalogoPublicoRepository>();
        productos.Setup(x=>x.GetOrderedIdsAsync(It.Is<ProductoPagedRequest>(q=>q.Activo==true),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<int>{1,2,3,4,5});
        TiendaProductoResumenDto Fila(int id,int cat,int cantidad,bool autoritativo,bool agotado=false,
            decimal precio=100,decimal? oferta=null)=>new(){Id=id,CategoriaId=cat,Nombre="QA "+id,Precio=precio,
                PrecioOferta=oferta,OfertaActiva=oferta.HasValue,CantidadDisponible=cantidad,
                StockAutoritativoDisponible=autoritativo,EstaAgotado=agotado};
        var catalogo=new Mock<ICatalogoPublicoService>();
        catalogo.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TiendaProductoResumenDto>{
                Fila(1,10,4,true),Fila(1,10,4,true),Fila(2,10,0,true,true),
                Fila(3,10,99,false),Fila(4,10,2,true,precio:120,oferta:90),Fila(5,20,5,true,precio:200)});
        var sut=new CampanaPublicaService(repo.Object,productos.Object,catalogo.Object);
        var activos=await sut.ObtenerAsync(1);
        Assert.Equal(new[]{11,12,13,15},activos.Select(x=>x.Id));
        Assert.Equal(new[]{1,4},activos[0].Productos.Select(x=>x.Id));
        Assert.Equal(100m,activos[0].Productos[0].Precio);
        Assert.Null(activos[0].Productos[0].PrecioOferta);
        Assert.False(activos[0].Productos[0].OfertaActiva);
        Assert.Equal(90m,activos[0].Productos[1].PrecioOferta);
        Assert.Equal(200m,Assert.Single(activos[1].Productos).Precio);
        Assert.False(activos[1].Productos[0].OfertaActiva);
        Assert.Equal(new[]{1,4},activos[2].Productos.Select(x=>x.Id));
        Assert.Equal(4,Assert.Single(activos[3].Productos).Id);
    }

    [Fact]
    public async Task SoloFuenteOperativaPositivaAcreditaLaColeccionYNoExponeIndicadorInterno()
    {
        var repo=new Mock<IProductoCatalogoPublicoRepository>();
        ProductoCatalogoResumenReadModel Fila(int id,int v)=>new(){Id=id,Nombre="QA "+id,PrecioFallback=100,
            CantidadFallback=99,Variantes=[new(){Id=v,ProductoId=id,Precio=100,CantidadFallback=99}]};
        repo.Setup(x=>x.GetSummariesByIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<ProductoCatalogoResumenReadModel>{Fila(1,11),Fila(2,22),Fila(3,33),
                new(){Id=4,Nombre="Sin variante",CantidadFallback=99,PrecioFallback=100}});
        var inv=new Mock<IInventarioPublicoService>();
        inv.Setup(x=>x.ObtenerPorVariantesAsync(It.IsAny<IEnumerable<int>>()))
            .ReturnsAsync(new Dictionary<int,InventarioPublicoVarianteDto>{
                [11]=new(){ProductoVarianteId=11,CantidadDisponible=3,TieneFuenteAutoritativa=true},
                [22]=new(){ProductoVarianteId=22,CantidadDisponible=0,TieneFuenteAutoritativa=true},
                [33]=new(){ProductoVarianteId=33,CantidadDisponible=0,TieneFuenteAutoritativa=false}});
        var promociones=new Mock<IPromocionPublicaService>();
        var sut=new CatalogoPublicoService(repo.Object,promociones.Object,inv.Object);
        var resultado=await sut.ObtenerResumenPorIdsAsync([1,2,3,4]);
        Assert.Equal(3,resultado[0].CantidadDisponible);
        Assert.True(resultado[0].StockAutoritativoDisponible);
        Assert.All(resultado.Skip(1),p=>Assert.False(p.StockAutoritativoDisponible));
        Assert.DoesNotContain("StockAutoritativoDisponible",JsonSerializer.Serialize(resultado));
    }

    [Com04MySqlFact,Trait("Category","Integration")]
    public async Task MySqlRealColeccionesVigenciaStockBorradoLogicoYTenant()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_com04_"+Guid.NewGuid().ToString("N");
        var opciones=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString).Options;
        await using var db=new AppDbContext(opciones);
        var ahora=DateTime.UtcNow;
        try
        {
            await db.Database.EnsureCreatedAsync();
            var a=new Empresa("COM04 sintética A");var b=new Empresa("COM04 sintética B");
            db.AddRange(a,b);await db.SaveChangesAsync();
            async Task<Categoria> CrearCategoria(int empresa,string nombre)
            {
                var cat=new Categoria{Nombre=nombre};db.Add(cat);db.Entry(cat).Property("EmpresaId").CurrentValue=empresa;
                await db.SaveChangesAsync();return cat;
            }
            var ca=await CrearCategoria(a.Id,"COM04 A");var cb=await CrearCategoria(b.Id,"COM04 B");
            async Task<Almacen> CrearAlmacen(int empresa,string codigo)
            {
                var suc=new Sucursal{EmpresaId=empresa,Codigo=codigo,Nombre="Sucursal "+codigo};
                db.Add(suc);await db.SaveChangesAsync();
                var alm=new Almacen{SucursalId=suc.Id,Codigo=codigo,Nombre="Almacén "+codigo,Tipo=TipoAlmacen.Bodega};
                db.Add(alm);await db.SaveChangesAsync();return alm;
            }
            var aa=await CrearAlmacen(a.Id,"COM04A");var ab=await CrearAlmacen(b.Id,"COM04B");
            async Task<(Producto Producto,ExistenciaVariante? Stock)> CrearProducto(int empresa,Categoria cat,
                Almacen alm,string nombre,decimal precio,int? existencia,bool activo=true)
            {
                var producto=new Producto{Nombre=nombre,CategoriaId=cat.Id,Precio=precio,Costo=20,Cantidad=99,Activo=activo};
                db.Add(producto);db.Entry(producto).Property("EmpresaId").CurrentValue=empresa;await db.SaveChangesAsync();
                var variante=new ProductoVariante{ProductoId=producto.Id,Cantidad=99,Precio=precio,Costo=20,Sku=nombre,EsTecnica=true};
                db.Add(variante);db.Entry(variante).Property("EmpresaId").CurrentValue=empresa;await db.SaveChangesAsync();
                if(existencia is null)return(producto,null);
                var stock=new ExistenciaVariante{ProductoVarianteId=variante.Id,AlmacenId=alm.Id};
                stock.EstablecerStocks(existencia.Value,0,0,1,null);
                db.Add(stock);db.Entry(stock).Property("EmpresaId").CurrentValue=empresa;await db.SaveChangesAsync();
                return(producto,stock);
            }
            var pa=await CrearProducto(a.Id,ca,aa,"Disponible A",100,5);
            var agotado=await CrearProducto(a.Id,ca,aa,"Agotado A",80,0);
            var noFuente=await CrearProducto(a.Id,ca,aa,"Sin fuente A",90,null);
            var inactivo=await CrearProducto(a.Id,ca,aa,"Inactivo A",70,8,false);
            var pb=await CrearProducto(b.Id,cb,ab,"Disponible B",120,6);
            CampanaVitrina Fila(int empresa,string titulo,TipoSeccionVitrina tipo,ModoCampanaVitrina modo,
                EstadoCampanaVitrina estado,int prioridad,DateTime? inicio=null,DateTime? fin=null)=>new()
                {EmpresaId=empresa,Titulo=titulo,Tipo=tipo,Estado=estado,Modo=modo,Prioridad=prioridad,Limite=5,
                    Version=1,InicioUtc=inicio??ahora.AddDays(-1),FinUtc=fin,ActualizadaUtc=ahora};
            var manual=Fila(a.Id,"A temporada",TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Manual,EstadoCampanaVitrina.Publicada,2,fin:ahora.AddDays(2));
            manual.Productos.Add(new(){EmpresaId=a.Id,ProductoId=pa.Producto.Id});
            manual.Categorias.Add(new(){EmpresaId=a.Id,CategoriaId=ca.Id});
            var auto=Fila(a.Id,"A liquidación",TipoSeccionVitrina.Liquidacion,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Publicada,1);
            auto.Categorias.Add(new(){EmpresaId=a.Id,CategoriaId=ca.Id});
            var pausa=Fila(a.Id,"A pausada",TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Pausada,3);
            var vencida=Fila(a.Id,"A vencida",TipoSeccionVitrina.Liquidacion,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Publicada,4,fin:ahora);
            var futura=Fila(a.Id,"A futura",TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Publicada,5,inicio:ahora.AddDays(1));
            var otro=Fila(a.Id,"A ranking futuro",TipoSeccionVitrina.MasVendido,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Publicada,6);
            var campB=Fila(b.Id,"B temporada",TipoSeccionVitrina.Temporada,ModoCampanaVitrina.Automatico,EstadoCampanaVitrina.Publicada,1);
            db.AddRange(manual,auto,pausa,vencida,futura,otro,campB);await db.SaveChangesAsync();
            var http=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using var publica=new AppDbContext(opciones,httpContextAccessor:http);
            var repo=new CampanaVitrinaRepository(publica);
            var catalogoRepo=new ProductoCatalogoPublicoRepository(publica);
            var inventario=new InventarioPublicoService(new ExistenciaVarianteRepository(publica));
            var catalogo=new CatalogoPublicoService(catalogoRepo,Mock.Of<IPromocionPublicaService>(),inventario);
            var sut=new CampanaPublicaService(repo,catalogoRepo,catalogo);
            Assert.Empty(await repo.ListarPublicasAsync(a.Id,ahora));
            http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            var inicial=await repo.ListarPublicasAsync(a.Id,ahora);
            Assert.Equal(new[]{"A liquidación","A temporada"},inicial.Select(x=>x.Titulo));
            Assert.All(inicial,x=>Assert.True(x.SeleccionConfigurada));
            Assert.Empty(await repo.ListarPublicasAsync(b.Id,ahora));
            Assert.DoesNotContain(await repo.ListarPublicasAsync(a.Id,ahora.AddDays(2)),x=>x.Id==manual.Id);
            async Task VerificarA(int esperado)
            {
                var secciones=await sut.ObtenerAsync(a.Id);
                if(esperado==0){Assert.Empty(secciones);return;}
                Assert.Equal(esperado,secciones.Count);
                Assert.All(secciones,s=>{var p=Assert.Single(s.Productos);Assert.Equal(pa.Producto.Id,p.Id);
                    Assert.Equal(100m,p.Precio);Assert.Null(p.PrecioOferta);Assert.True(p.StockAutoritativoDisponible);});
            }
            await VerificarA(2);
            pausa.Estado=EstadoCampanaVitrina.Publicada;await db.SaveChangesAsync();await VerificarA(3);
            pausa.Estado=EstadoCampanaVitrina.Pausada;await db.SaveChangesAsync();
            // Físico reservado por completo: el fallback legacy 99 no vuelve publicable el producto.
            pa.Stock!.EstablecerStocks(5,5,0,1,null);await db.SaveChangesAsync();await VerificarA(0);
            pa.Stock.EstablecerStocks(5,0,0,1,null);await db.SaveChangesAsync();await VerificarA(2);
            ca.Activa=false;await db.SaveChangesAsync();
            var cr=Assert.Single((await repo.ListarPublicasAsync(a.Id,ahora)).Where(x=>x.Id==auto.Id));
            Assert.True(cr.SeleccionConfigurada);Assert.Empty(cr.Categorias);
            await VerificarA(1); // sólo la selección directa manual; automática no se amplía.
            ca.Activa=true;await db.SaveChangesAsync();
            pa.Producto.Eliminado=true;await db.SaveChangesAsync();await VerificarA(0);
            http.HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=b.Id;
            var seccionB=Assert.Single(await sut.ObtenerAsync(b.Id));var pB=Assert.Single(seccionB.Productos);
            Assert.Equal(pb.Producto.Id,pB.Id);Assert.Equal(120m,pB.Precio);Assert.Equal(6,pB.CantidadDisponible);
            Assert.Empty(await sut.ObtenerAsync(a.Id));
            Assert.Equal(100m,(await db.Set<Producto>().IgnoreQueryFilters().SingleAsync(x=>x.Id==pa.Producto.Id)).Precio);
            Assert.Equal(120m,(await db.Set<Producto>().SingleAsync(x=>x.Id==pb.Producto.Id)).Precio);
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}

public sealed class Com04MySqlFactAttribute:FactAttribute
{
    public Com04MySqlFactAttribute(){if(Environment.GetEnvironmentVariable("QA_COM04_MYSQL")!="true")Skip="MySQL descartable COM04 requerido.";}
}
