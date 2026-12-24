using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaPublicErpIntegrationMySqlTests
{
    [Fact]
    public async Task PublishedCatalogReadsOwnErpAndRefreshesAfterAdministrativeChange()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_public_erp_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        using var memory = new MemoryCache(new MemoryCacheOptions());
        var cache = new PublicStoreMemoryCache(memory);
        await using var setup = new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var a = new Empresa("Empresa QA A");
            var b = new Empresa("Empresa QA B");
            a.ActualizarIdentidadLegal(null,null,"https://images.example.invalid/a-logo.png",null);
            b.ActualizarIdentidadLegal(null,null,"https://images.example.invalid/b-logo.png",null);
            setup.AddRange(a,b);
            await setup.SaveChangesAsync();
            setup.Set<ConfigEmpresa>().AddRange(
                Config(a.Id,"USD","#112233"),Config(b.Id,"EUR","#445566"));
            await setup.SaveChangesAsync();
            await using (var tx=await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b.Id);
                await tx.CommitAsync();
            }
            (int Product,int Variant,int Category,int Marca,int Warehouse)[] ids = new (int,int,int,int,int)[2];
            for(var i=0;i<2;i++)
            {
                var tenant=i==0?a.Id:b.Id;
                var letter=i==0?"a":"b";
                await using var db=new AppDbContext(options,cache,Authority(tenant,true));
                var category=new Categoria{Nombre="Bolsos",Activa=true};
                var marca=new Marca{Nombre="Marca "+letter,Activo=true};
                var marcaInactiva=new Marca{Nombre="Marca inactiva "+letter,Activo=true};
                var branch=new Sucursal{EmpresaId=tenant,Codigo="P4-S-"+letter,Nombre="QA P4",Activa=true};
                db.AddRange(category,marca,marcaInactiva,branch);
                await db.SaveChangesAsync();
                var p=new Producto{Nombre="Bolso negro",CategoriaId=category.Id,MarcaId=marca.Id,
                    Precio=i==0?100m:230m,Costo=10m,Cantidad=50,Activo=true,EsDestacado=true};
                var w=new Almacen{SucursalId=branch.Id,Codigo="P4-W-"+letter,Nombre="Bodega QA P4",Tipo=TipoAlmacen.Bodega,Activo=true};
                db.AddRange(p,w);await db.SaveChangesAsync();
                var v=new ProductoVariante{ProductoId=p.Id,MarcaId=marca.Id,Precio=p.Precio,Costo=10m,
                    Sku="P4-SKU-"+letter,Cantidad=50,EsTecnica=true,Activo=true};
                var inactive = new ProductoVariante{ProductoId=p.Id,MarcaId=marcaInactiva.Id,Precio=p.Precio,Costo=10m,
                    Sku="P3-inactiva-"+letter,Cantidad=0,EsTecnica=false,Activo=false};
                db.AddRange(v,inactive);await db.SaveChangesAsync();
                var e=new ExistenciaVariante{ProductoVarianteId=v.Id,AlmacenId=w.Id};
                e.EstablecerStocks(i==0?7:11,i==0?2:3,0,0,null);
                db.AddRange(e,new ProductoImagen{ProductoId=p.Id,Url=$"https://images.example.invalid/{letter}-product.png",
                    PublicId=$"qa-p4-{letter}",EsPrincipal=true,Orden=0});
                db.AddRange(
                    new ProductoImagen{ProductoId=p.Id,Url=$"https://images.example.invalid/{letter}-product-2.png",
                        PublicId=$"qa-p3-product-2-{letter}",Orden=1},
                    new ProductoImagen{ProductoId=p.Id,ProductoVarianteId=v.Id,Url=$"https://images.example.invalid/{letter}-variant.png",
                        PublicId=$"qa-p3-variant-{letter}",EsPrincipal=true,Orden=0},
                    new ProductoImagen{ProductoId=p.Id,ProductoVarianteId=v.Id,Url=$"https://images.example.invalid/{letter}-variant-2.png",
                        PublicId=$"qa-p3-variant-2-{letter}",Orden=1},
                    new ProductoImagen{ProductoId=p.Id,ProductoVarianteId=inactive.Id,Url=$"https://images.example.invalid/{letter}-inactive.png",
                        PublicId=$"qa-p3-inactive-{letter}",Orden=0});
                if(i==0)db.Add(new Descuento{Nombre="QA P4 oferta A",Tipo=TipoDescuento.Porcentaje,Valor=10m,Activo=true});
                db.CategoriasGalerias.Add(new CategoriaGaleria{EmpresaId=tenant,CategoriaId=category.Id,
                    Version=Guid.NewGuid().ToString("N"),ImagenesJson=$"[{{\"Id\":\"{Guid.NewGuid():N}\",\"Url\":\"https://images.example.invalid/{letter}-category.png\",\"PublicId\":\"qa-p4-cat-{letter}\"}}]"});
                await db.SaveChangesAsync();
                ids[i]=(p.Id,v.Id,category.Id,marca.Id,w.Id);
            }

            var imageChanged = false;
            async Task<(TiendaBootstrapDto Bootstrap,ProductoCatalogoPublicoDto Detail)> Read(int tenant,int index,decimal price,int available)
            {
                var access=Authority(tenant,false);
                await using var db=new AppDbContext(options,cache,access);
                var configs=new EmpresaConfiguracionRepository(db);
                var empresas=new EmpresaRepository(db);
                var tenantProvider=new PublicStoreTenantKeyProvider(cache,configs,empresas,access);
                var categories=new CategoriaRepository(db);
                var catalog=new CatalogoPublicoService(new ProductoCatalogoPublicoRepository(db),new PromocionPublicaService(new DescuentoRepository(db)),
                    new InventarioPublicoService(new ExistenciaVarianteRepository(db)),cache,tenantProvider);
                var bootstrap=new TiendaBootstrapService(Mock.Of<IEmpresaConfiguracionService>(MockBehavior.Strict),Mock.Of<ITemaVisualService>(MockBehavior.Strict),
                    new CategoriaService(categories,Mock.Of<ICurrentUserService>(),Mock.Of<IAuditoriaService>()),catalog,cache,tenantProvider,
                    new CategoriaGaleriaService(categories,new CategoriaGaleriaRepository(db),Mock.Of<IImageStorageService>(),Mock.Of<IAuditoriaService>(),NullLogger<CategoriaGaleriaService>.Instance),
                    configs,empresas);
                var port=Assert.IsType<TiendaBootstrapDto>(await bootstrap.ObtenerPublicacionAsync(tenant));
                Assert.Equal(index==0?"Empresa QA A":"Empresa QA B",port.Identidad.NombreComercial);
                Assert.Equal(index==0?"USD":"EUR",port.Identidad.Moneda);
                Assert.Equal(index==0?"#112233":"#445566",port.Tema.ColorPrimario);
                var letter=index==0?"a":"b";
                Assert.Equal($"https://images.example.invalid/{letter}-logo.png",port.Identidad.LogoUrl);
                Assert.Equal($"https://images.example.invalid/{letter}-category.png",Assert.Single(port.Categorias.Single(c=>c.Id==ids[index].Category).Imagenes));
                Assert.DoesNotContain(port.Categorias,x=>x.Id==ids[1-index].Category);
                var detail=Assert.IsType<ProductoCatalogoPublicoDto>(await catalog.ObtenerDetallePorRutaPublicaAsync("bolso-negro"));
                Assert.Equal(ids[index].Product,detail.Id);Assert.Equal(price,detail.Precio);Assert.Equal(available,detail.CantidadDisponible);
                Assert.Equal("Marca "+letter,detail.MarcaNombre);
                Assert.Equal($"https://images.example.invalid/{letter}-product.png",detail.ImagenPrincipalUrl);
                Assert.Equal(index==0?price*0.9m:(decimal?)null,detail.PrecioOferta);
                Assert.Null(await catalog.ObtenerDetalleAsync(ids[1-index].Product));
                Assert.Equal(detail.Id,(await catalog.ObtenerDetallePorRutaPublicaAsync(detail.Slug))!.Id);
                Assert.Null(await catalog.ObtenerDetallePorRutaPublicaAsync(PublicSlug.Create("bolso negro",ids[1-index].Product)));
                Assert.Empty(await catalog.ObtenerPorIdsAsync(new[]{ids[1-index].Product}));
                var list=await catalog.BuscarAsync(new(){Page=1,PageSize=10,Search="Bolso negro",MarcaId=ids[index].Marca});
                var item=Assert.Single(list.Items);Assert.Equal(ids[index].Product,item.Id);Assert.Equal(price,item.Precio);Assert.Equal(available,item.CantidadDisponible);
                var publicImages = new[] { $"https://images.example.invalid/{letter}-product.png", $"https://images.example.invalid/{letter}-product-{(index==0 && imageChanged ? "updated" : "2")}.png" };
                var variantImages = new[] { $"https://images.example.invalid/{letter}-variant.png", $"https://images.example.invalid/{letter}-variant-2.png" };
                Assert.Equal(publicImages,item.Imagenes);
                Assert.Equal(variantImages,Assert.Single(item.Modelos).Imagenes);
                var featured=port.Destacados.Single(x=>x.Id==item.Id);
                Assert.Equal(publicImages,featured.Imagenes);
                Assert.Equal(variantImages,Assert.Single(featured.Modelos).Imagenes);
                Assert.All(item.Imagenes.Concat(item.Modelos.SelectMany(v=>v.Imagenes)),url=>Assert.Contains($"/{letter}-",url));
                var wrongFilter=await catalog.BuscarAsync(new(){Page=1,PageSize=10,Search="Bolso negro",MarcaId=ids[1-index].Marca});
                Assert.Empty(wrongFilter.Items);
                var noFilter=await catalog.BuscarAsync(new(){Page=1,PageSize=10,Search="Bolso negro"});
                Assert.Equal(ids[index].Product,Assert.Single(noFilter.Items).Id);
                Assert.Null(await bootstrap.ObtenerPublicacionAsync(index==0?b.Id:a.Id));
                return (port,detail);
            }
            await Read(a.Id,0,100m,5);await Read(b.Id,1,230m,8);await Read(a.Id,0,100m,5);
            await using(var admin=new AppDbContext(options,cache,Authority(a.Id,true)))
            {
                var variant=await admin.ProductoVariantes.SingleAsync(x=>x.Id==ids[0].Variant);
                variant.Precio=160m;
                var image=await admin.ProductoImagenes.SingleAsync(x=>x.ProductoId==ids[0].Product && x.ProductoVarianteId==null && x.Orden==1);
                image.Url="https://images.example.invalid/a-product-updated.png";
                imageChanged=true;
                var stock=await admin.ExistenciasVariante.SingleAsync(x=>x.ProductoVarianteId==variant.Id);
                stock.EstablecerStocks(4,1,0,0,null);
                await admin.SaveChangesAsync();
            }
            await Read(a.Id,0,160m,3);await Read(b.Id,1,230m,8);
            // Pausing the ERP warehouse invalidates public availability even if
            // the variant's legacy stock remains at 50.
            await using(var admin=new AppDbContext(options,cache,Authority(a.Id,true)))
            {
                (await admin.Set<Almacen>().SingleAsync(x=>x.Id==ids[0].Warehouse)).Activo=false;
                await admin.SaveChangesAsync();
            }
            await Read(a.Id,0,160m,0);await Read(b.Id,1,230m,8);
            await using(var admin=new AppDbContext(options,cache,Authority(a.Id,true)))
            {
                admin.Productos.Add(new Producto{Nombre="Bolso-negro",Precio=10m,Costo=1m,Activo=true});
                await admin.SaveChangesAsync();
            }
            await using(var publicA=new AppDbContext(options,cache,Authority(a.Id,false)))
                Assert.Equal(2,(await new ProductoCatalogoPublicoRepository(publicA).GetPublicNameAliasIdsAsync("bolso-negro")).Count);
            await using(var publicB=new AppDbContext(options,cache,Authority(b.Id,false)))
                Assert.Equal(ids[1].Product,Assert.Single(await new ProductoCatalogoPublicoRepository(publicB).GetPublicNameAliasIdsAsync("bolso-negro")));
            var numericName="Bolso "+ids[0].Product;
            int numericId;
            await using(var admin=new AppDbContext(options,cache,Authority(a.Id,true)))
            {
                var numeric=new Producto{Nombre=numericName,Precio=20m,Costo=1m,Activo=true};
                admin.Add(numeric);await admin.SaveChangesAsync();numericId=numeric.Id;
            }
            await using(var db=new AppDbContext(options,cache,Authority(a.Id,false)))
            {
                var catalog=new CatalogoPublicoService(new ProductoCatalogoPublicoRepository(db),new PromocionPublicaService(new DescuentoRepository(db)),
                    new InventarioPublicoService(new ExistenciaVarianteRepository(db)));
                Assert.Equal(numericId,(await catalog.ObtenerDetallePorRutaPublicaAsync("bolso-"+ids[0].Product))!.Id);
                Assert.Equal(ids[0].Product,(await catalog.ObtenerDetallePorRutaPublicaAsync("bolso-negro-"+ids[0].Product))!.Id);
                Assert.Null(await catalog.ObtenerDetallePorRutaPublicaAsync("bolso-negro"));
            }
            await using(var noTenant=new AppDbContext(options,cache,new HttpContextAccessor{HttpContext=new DefaultHttpContext()}))
                Assert.Empty(await new ProductoCatalogoPublicoRepository(noTenant).GetPublicNameAliasIdsAsync("bolso-negro"));
        }
        finally { await setup.Database.EnsureDeletedAsync(); }
    }

    static ConfigEmpresa Config(int tenant,string currency,string color)=>new(tenant)
    {
        Moneda=currency,IdentidadVisualJson=IdentidadVisualEmpresaCodec.Guardar(new IdentidadVisualEmpresaDto{Tema=new TemaVisualDto{ColorPrimario=color}})
    };
    static HttpContextAccessor Authority(int tenant,bool admin)
    {
        var http=new DefaultHttpContext();
        http.Items[admin?"SOLQARYN_AUTHORIZED_EMPRESA_ID":AppDbContext.PublicStoreRegistryTenantItemKey]=tenant;
        if(!admin)http.Items[AppDbContext.PublicStoreTenantItemKey]=tenant;
        return new(){HttpContext=http};
    }
}
