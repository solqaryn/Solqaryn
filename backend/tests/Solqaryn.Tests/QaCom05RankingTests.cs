using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.Data.MySqlClient;
using Moq;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCom05RankingTests
{
    private static CriterioCampanaPublica Criterio(int id,CriterioRankingVitrina criterio= CriterioRankingVitrina.Unidades,
        CanalRankingVitrina canal=CanalRankingVitrina.Todos,int dias=30,int limite=10) =>
        new(id,TipoSeccionVitrina.MasVendido,ModoCampanaVitrina.Automatico,"Más vendido",limite,[],[],false,dias,canal,criterio);

    [Fact]
    public void ParametrosExplicitosYModoAutomaticoSinContaminarColecciones()
    {
        var dto=new GuardarCampanaVitrinaDto(0,TipoSeccionVitrina.MasVendido,
            EstadoCampanaVitrina.Publicada,ModoCampanaVitrina.Automatico," Más vendido ",1,10,null,null,[],[]);
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(dto));
        var valido=dto with {RankingDias=30,RankingCanal=CanalRankingVitrina.Todos,RankingCriterio=CriterioRankingVitrina.Unidades};
        Assert.Equal(30,CampanaVitrinaPolicy.Normalizar(valido).RankingDias);
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(valido with {RankingDias=366}));
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(valido with {RankingCanal=(CanalRankingVitrina)99}));
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(valido with {RankingCriterio=(CriterioRankingVitrina)99}));
        Assert.Throws<BusinessRuleException>(()=>CampanaVitrinaPolicy.Normalizar(valido with {Modo=ModoCampanaVitrina.Manual,Productos=[1]}));
        var otra=CampanaVitrinaPolicy.Normalizar(valido with {Tipo=TipoSeccionVitrina.Temporada});
        Assert.Null(otra.RankingDias);Assert.Null(otra.RankingCanal);Assert.Null(otra.RankingCriterio);
    }

    [Fact]
    public async Task OrdenAutoritativoStockLimiteYNoExponerVolumenPrivado()
    {
        var campanas=new Mock<ICampanaPublicaRepository>();
        var c=Criterio(1,limite:2);var vacia=Criterio(2);
        campanas.Setup(x=>x.ListarPublicasAsync(10,It.IsAny<DateTime>(),It.IsAny<CancellationToken>())).ReturnsAsync(new[]{c,vacia});
        campanas.Setup(x=>x.ListarRankingAsync(10,c,It.IsAny<DateTime>(),"HNL",It.IsAny<CancellationToken>())).ReturnsAsync(new[]{3,1,2,2,4});
        campanas.Setup(x=>x.ListarRankingAsync(10,vacia,It.IsAny<DateTime>(),"HNL",It.IsAny<CancellationToken>())).ReturnsAsync(Array.Empty<int>());
        var catalogo=new Mock<ICatalogoPublicoService>();
        TiendaProductoResumenDto Fila(int id,bool disponible)=>new(){Id=id,Nombre="QA "+id,Precio=100,
            CantidadDisponible=disponible?8:0,StockAutoritativoDisponible=disponible,EstaAgotado=!disponible};
        catalogo.Setup(x=>x.ObtenerResumenPorIdsAsync(It.IsAny<IEnumerable<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TiendaProductoResumenDto>{Fila(4,true),Fila(2,true),Fila(1,true),Fila(3,false)});
        var productos=new Mock<IProductoCatalogoPublicoRepository>(MockBehavior.Strict);
        var sut=new CampanaPublicaService(campanas.Object,productos.Object,catalogo.Object);
        var lista=Assert.Single(await sut.ObtenerAsync(10,default,"HNL"));
        Assert.Equal("MasVendido",lista.Tipo);Assert.Equal(new[]{1,2},lista.Productos.Select(x=>x.Id));
        Assert.All(lista.Productos,x=>{Assert.Equal(100m,x.Precio);Assert.Null(x.PrecioOferta);Assert.False(x.OfertaActiva);});
        var json=JsonSerializer.Serialize(lista);
        Assert.DoesNotContain("UnidadesVendidas",json);Assert.DoesNotContain("Importe",json);
        productos.VerifyNoOtherCalls();
    }

    [Com05MySqlFact,Trait("Category","Integration")]
    public async Task MySqlRankingVentasNetasCanalMonedaFechaEmpateStockYTenant()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_com05_"+Guid.NewGuid().ToString("N");
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        var ahora=DateTime.UtcNow;var fecha=ahora.AddDays(-5);
        try
        {
            await db.Database.EnsureCreatedAsync();
            var a=new Empresa("Ranking synthetic A");var b=new Empresa("Ranking synthetic B");
            db.AddRange(a,b);await db.SaveChangesAsync();
            // Ensayar el delta exacto sobre esquema anterior a COM05, sin tocar QA real.
            await db.Database.ExecuteSqlRawAsync("DROP INDEX IX_Ventas_QaRankingConfirmacion ON Ventas");
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE CampanasVitrina DROP COLUMN RankingDias, DROP COLUMN RankingCanal, DROP COLUMN RankingCriterio");
            await db.Database.ExecuteSqlRawAsync("CREATE TABLE __EFMigrationsHistory (MigrationId varchar(150) NOT NULL PRIMARY KEY, ProductVersion varchar(32) NOT NULL)");
            await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO CampanasVitrina(EmpresaId,Tipo,Estado,Modo,Titulo,Prioridad,Limite,Version,ActualizadaUtc) VALUES({a.Id},6,2,2,'QA legado no habilitado',2,4,1,{ahora})");
            var sql=db.GetService<IMigrator>().GenerateScript(QaCampanasVitrinaPhysicalContract.MigrationId,QaRankingVitrinaPhysicalContract.MigrationId);
            Assert.Contains("ADD COLUMN RankingDias",sql);Assert.Contains("CREATE INDEX IX_Ventas_QaRankingConfirmacion",sql);
            Assert.DoesNotContain("DROP TABLE",sql,StringComparison.OrdinalIgnoreCase);
            var destino=Environment.GetEnvironmentVariable("QA_COM05_SQL_OUTPUT");
            if(!string.IsNullOrWhiteSpace(destino))File.WriteAllText(destino,sql);
            foreach(var fragmento in sql.Split(';',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries))
                await db.Database.ExecuteSqlRawAsync(fragmento);
            await QaRankingVitrinaPhysicalContract.VerificarAsync(db);
            var legado=await db.Set<CampanaVitrina>().AsNoTracking().SingleAsync(x=>x.Titulo=="QA legado no habilitado");
            Assert.Null(legado.RankingDias);Assert.Null(legado.RankingCanal);Assert.Null(legado.RankingCriterio);Assert.Equal(1,legado.Version);
            void Own<T>(T entity,int tenant) where T:class => db.Entry(entity).Property("EmpresaId").CurrentValue=tenant;
            async Task<(Categoria Cat,Almacen Alm)> Catalogo(int empresa,string k)
            {
                var cat=new Categoria{Nombre="QA ranking "+k};db.Add(cat);Own(cat,empresa);
                var suc=new Sucursal{EmpresaId=empresa,Codigo="R-"+k,Nombre="QA sucursal "+k};
                db.Add(suc);await db.SaveChangesAsync();
                var alm=new Almacen{SucursalId=suc.Id,Codigo="R-"+k,Nombre="QA almacén "+k,Tipo=TipoAlmacen.Bodega};
                db.Add(alm);await db.SaveChangesAsync();return(cat,alm);
            }
            var ca=await Catalogo(a.Id,"A");var cb=await Catalogo(b.Id,"B");
            async Task<(Producto P,ProductoVariante V,ExistenciaVariante S)> Producto(int empresa,Categoria cat,Almacen alm,string nombre,decimal precio,int stock,bool activo=true)
            {
                var p=new Producto{Nombre=nombre,CategoriaId=cat.Id,Precio=precio,Costo=1,Cantidad=99,Activo=activo};
                db.Add(p);Own(p,empresa);await db.SaveChangesAsync();
                var v=new ProductoVariante{ProductoId=p.Id,Sku=nombre,Cantidad=99,Precio=precio,Costo=1,EsTecnica=true};
                db.Add(v);Own(v,empresa);await db.SaveChangesAsync();
                var s=new ExistenciaVariante{ProductoVarianteId=v.Id,AlmacenId=alm.Id};
                s.EstablecerStocks(stock,0,0,1,null);db.Add(s);Own(s,empresa);await db.SaveChangesAsync();return(p,v,s);
            }
            var web=await Producto(a.Id,ca.Cat,ca.Alm,"QA WEB A",100,8);
            var directa=await Producto(a.Id,ca.Cat,ca.Alm,"QA ERP A",50,8);
            var empate=await Producto(a.Id,ca.Cat,ca.Alm,"QA EMPATE A",25,8);
            var agotado=await Producto(a.Id,ca.Cat,ca.Alm,"QA AGOTADO A",10,0);
            var inactivo=await Producto(a.Id,ca.Cat,ca.Alm,"QA INACTIVO A",50,8,false);
            var usd=await Producto(a.Id,ca.Cat,ca.Alm,"QA USD A",1,8);
            var otro=await Producto(b.Id,cb.Cat,cb.Alm,"QA B",120,8);
            int n=0;
            async Task<(Venta V,VentaDetalle D,Factura? F)> Venta(int empresa,Producto p,ProductoVariante v,int cantidad,DateTime cuando,
                EstadoDocumento estado=EstadoDocumento.Confirmada,EstadoFactura estadoFactura=EstadoFactura.Emitida,string moneda="HNL",bool conFactura=true)
            {
                var total=cantidad*v.Precio.GetValueOrDefault();
                var venta=new Venta{NumeroVenta="QA-R-"+(++n),Fecha=cuando,FechaConfirmacion=estado==EstadoDocumento.Borrador?null:cuando,
                    Estado=estado,ClienteNombre="QA synthetic",ImporteBruto=total,ImporteProductos=total,Subtotal=total,Total=total};
                var det=new VentaDetalle{ProductoId=p.Id,ProductoVarianteId=v.Id,Cantidad=cantidad,PrecioUnitario=v.Precio.GetValueOrDefault(),
                    Subtotal=total,ProductoNombreSnapshot=p.Nombre,ProductoSkuSnapshot=v.Sku};
                venta.Detalles.Add(det);db.Add(venta);Own(venta,empresa);Own(det,empresa);await db.SaveChangesAsync();
                if(!conFactura)return(venta,det,null);
                var factura=new Factura{VentaId=venta.Id,NumeroFactura="QA-F-"+n,FechaEmision=cuando,Estado=estadoFactura,Moneda=moneda,
                    EmpresaNombre="QA synthetic",ClienteNombre="QA synthetic",VendedorNombreUsuario="QA",ImporteBruto=total,Subtotal=total,Total=total};
                var fd=new FacturaDetalle{ProductoId=p.Id,ProductoVarianteId=v.Id,ProductoNombre=p.Nombre,Cantidad=cantidad,PrecioUnitario=det.PrecioUnitario,Subtotal=total,TotalLinea=total};
                factura.Detalles.Add(fd);db.Add(factura);Own(factura,empresa);Own(fd,empresa);await db.SaveChangesAsync();
                return(venta,det,factura);
            }
            var vw=await Venta(a.Id,web.P,web.V,5,fecha);
            var tipo=new TipoCliente{Codigo="QA-RANK",Nombre="QA ranking",NombreNormalizado="QA RANKING"};
            db.Add(tipo);Own(tipo,a.Id);await db.SaveChangesAsync();
            var cliente=new Cliente{Nombre="QA synthetic",TipoClienteId=tipo.Id};db.Add(cliente);Own(cliente,a.Id);await db.SaveChangesAsync();
            var pedido=PedidoVenta.CrearDesdeCheckout(cliente,[new(web.P.Id,web.V.Id,web.P.Nombre,null,web.V.Sku,5,100m)],0,"HNL","QA","{}",null,true);
            pedido.Confirmar(1,"QA",fecha.AddMinutes(-2));db.Add(pedido);Own(pedido,a.Id);
            foreach(var l in pedido.Detalles)Own(l,a.Id);
            await db.SaveChangesAsync();
            var reserva=new ReservaInventario{Numero="QA-RANK-WEB",VentaId=vw.V.Id,PedidoVentaId=pedido.Id};
            var rd=new ReservaInventarioDetalle{ProductoVarianteId=web.V.Id,AlmacenId=ca.Alm.Id};
            rd.EstablecerCantidadReservada(5);reserva.Detalles.Add(rd);reserva.Activar(1,fecha.AddMinutes(-1));rd.RegistrarConsumo(5);reserva.Consumir(1,fecha);
            db.Add(reserva);Own(reserva,a.Id);Own(rd,a.Id);await db.SaveChangesAsync();
            var devuelve=DevolucionCliente.CrearDesdeVenta(vw.V,vw.F);
            devuelve.AgregarDetalle(vw.D,2,0,TipoResolucionDevolucionCliente.Reintegro);
            devuelve.EstablecerIdempotencia("QA-RANK-RETURN-A",new string('a',64));
            devuelve.Confirmar(1,"QA",ahora.AddDays(-2));db.Add(devuelve);await db.SaveChangesAsync();
            var anulada=DevolucionCliente.CrearDesdeVenta(vw.V,vw.F);
            anulada.AgregarDetalle(vw.D,1,2,TipoResolucionDevolucionCliente.Reintegro);
            anulada.EstablecerIdempotencia("QA-RANK-RETURN-VOID",new string('b',64));
            anulada.Confirmar(1,"QA",ahora.AddDays(-2));anulada.Anular(1,"QA","QA synthetic",ahora.AddDays(-1));
            db.Add(anulada);await db.SaveChangesAsync();
            await Venta(a.Id,directa.P,directa.V,4,fecha);
            await Venta(a.Id,empate.P,empate.V,4,fecha);
            await Venta(a.Id,agotado.P,agotado.V,20,fecha);
            await Venta(a.Id,inactivo.P,inactivo.V,500,fecha);
            await Venta(a.Id,usd.P,usd.V,10,fecha,moneda:"USD");
            await Venta(a.Id,web.P,web.V,99,fecha,EstadoDocumento.Anulada,EstadoFactura.Anulada);
            await Venta(a.Id,web.P,web.V,99,fecha,EstadoDocumento.Borrador,EstadoFactura.Borrador);
            await Venta(a.Id,web.P,web.V,99,fecha,estadoFactura:EstadoFactura.Cancelada);
            await Venta(a.Id,web.P,web.V,99,fecha,conFactura:false);
            await Venta(a.Id,empate.P,empate.V,100,ahora.AddDays(-31));
            await Venta(a.Id,empate.P,empate.V,100,ahora.AddDays(1));
            await Venta(b.Id,otro.P,otro.V,1000,fecha);
            var camp=new CampanaVitrina{EmpresaId=a.Id,Tipo=TipoSeccionVitrina.MasVendido,Estado=EstadoCampanaVitrina.Publicada,
                Modo=ModoCampanaVitrina.Automatico,Titulo="QA Ranking",Prioridad=1,Limite=3,Version=1,ActualizadaUtc=ahora,
                RankingDias=30,RankingCanal=CanalRankingVitrina.Todos,RankingCriterio=CriterioRankingVitrina.Unidades};
            db.Add(camp);await db.SaveChangesAsync();
            await QaRankingVitrinaPhysicalContract.VerificarAsync(db);
            var http=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            // Sólo diagnóstico de CI sintético. No se imprimen clientes ni datos de QA real.
            var publicOptions=new DbContextOptionsBuilder<AppDbContext>(options)
                .LogTo(m=>{if(m.Contains("GROUP BY",StringComparison.OrdinalIgnoreCase) &&
                    m.Contains("DevolucionesCliente",StringComparison.Ordinal))Console.WriteLine("QA_COM05_AGG_SQL "+m);},
                    Microsoft.Extensions.Logging.LogLevel.Information).Options;
            await using var publicDb=new AppDbContext(publicOptions,httpContextAccessor:http);
            var repo=new CampanaVitrinaRepository(publicDb);
            var unidades=Criterio(camp.Id);var importe=Criterio(camp.Id,CriterioRankingVitrina.Importe);
            Assert.Empty(await repo.ListarRankingAsync(a.Id,unidades,ahora,"HNL"));
            http.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            Assert.Equal(new[]{agotado.P.Id,usd.P.Id,directa.P.Id,empate.P.Id,web.P.Id},await repo.ListarRankingAsync(a.Id,unidades,ahora,"HNL"));
            var diagnostico=await db.Database.SqlQuery<string>($"""
SELECT CONCAT(d.ProductoId,':',d.Cantidad,':',d.PrecioUnitario,':',f.Moneda,':',v.Estado,':',f.Estado,':',
 COALESCE((SELECT SUM(rd.Cantidad) FROM DevolucionClienteDetalles rd JOIN DevolucionesCliente r ON r.Id=rd.DevolucionClienteId
 WHERE r.VentaId=v.Id AND rd.VentaDetalleId=d.Id AND r.Estado=2),0)) AS Value
FROM Ventas v JOIN VentaDetalles d ON d.VentaId=v.Id JOIN Facturas f ON f.VentaId=v.Id
WHERE v.EmpresaId={a.Id} AND d.EmpresaId={a.Id} AND f.EmpresaId={a.Id} ORDER BY v.Id
""").ToListAsync();
            Console.WriteLine("QA_COM05_SYNTHETIC_FACTS "+string.Join("|",diagnostico));
            var porImporte=await repo.ListarRankingAsync(a.Id,importe,ahora,"HNL");
            Assert.Equal(new[]{web.P.Id,directa.P.Id,agotado.P.Id,empate.P.Id},porImporte);
            Assert.Equal(new[]{usd.P.Id},await repo.ListarRankingAsync(a.Id,importe,ahora,"USD"));
            Assert.Empty(await repo.ListarRankingAsync(a.Id,importe,ahora,null));
            Assert.Equal(new[]{web.P.Id},await repo.ListarRankingAsync(a.Id,unidades with {RankingCanal=CanalRankingVitrina.Web},ahora,"HNL"));
            Assert.Equal(new[]{agotado.P.Id,usd.P.Id,directa.P.Id,empate.P.Id},await repo.ListarRankingAsync(a.Id,unidades with {RankingCanal=CanalRankingVitrina.ERP},ahora,"HNL"));
            Assert.Empty(await repo.ListarRankingAsync(a.Id,unidades with {RankingDias=1},ahora,"HNL"));
            Assert.Equal(new[]{directa.P.Id},await repo.ListarRankingAsync(a.Id,unidades with {Productos=[directa.P.Id],SeleccionConfigurada=true},ahora,"HNL"));
            Assert.Empty(await repo.ListarRankingAsync(a.Id,unidades with {SeleccionConfigurada=true},ahora,"HNL"));
            Assert.Empty(await repo.ListarRankingAsync(b.Id,unidades,ahora,"HNL"));
            var catalogoRepo=new ProductoCatalogoPublicoRepository(publicDb);
            var inventario=new InventarioPublicoService(new ExistenciaVarianteRepository(publicDb));
            var catalogo=new CatalogoPublicoService(catalogoRepo,Mock.Of<IPromocionPublicaService>(),inventario);
            var service=new CampanaPublicaService(repo,catalogoRepo,catalogo);
            var seccion=Assert.Single(await service.ObtenerAsync(a.Id,default,"HNL"));
            Assert.Equal(new[]{usd.P.Id,directa.P.Id,empate.P.Id},seccion.Productos.Select(x=>x.Id));
            camp.RankingCriterio=CriterioRankingVitrina.Importe;camp.Version++;await db.SaveChangesAsync();
            Assert.Equal(new[]{web.P.Id,directa.P.Id,empate.P.Id},Assert.Single(await service.ObtenerAsync(a.Id,default,"HNL")).Productos.Select(x=>x.Id));
            web.S.EstablecerStocks(8,8,0,1,null);await db.SaveChangesAsync();
            Assert.DoesNotContain(Assert.Single(await service.ObtenerAsync(a.Id,default,"HNL")).Productos,x=>x.Id==web.P.Id);
            camp.RankingDias=1;camp.Version++;await db.SaveChangesAsync();Assert.Empty(await service.ObtenerAsync(a.Id,default,"HNL"));
            http.HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=b.Id;
            Assert.Equal(new[]{otro.P.Id},await repo.ListarRankingAsync(b.Id,unidades,ahora,"HNL"));
            Assert.Empty(await repo.ListarRankingAsync(a.Id,unidades,ahora,"HNL"));
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}

public sealed class Com05MySqlFactAttribute : FactAttribute
{
    public Com05MySqlFactAttribute()
    {
        if(Environment.GetEnvironmentVariable("QA_COM05_MYSQL")!="1")Skip="Prueba MySQL aislada sólo en runner QA autorizado.";
    }
}
