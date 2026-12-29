using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaPhy12HistorialFuentesMySqlTests
{
    private static readonly DateTime Fecha = new(2026, 11, 15, 12, 0, 0, DateTimeKind.Utc);
    private sealed record Fixture(int Empresa, int Sucursal, int Almacen, int Ubicacion,
        int Proveedor, int Cliente, int Producto, int Variante, int Categoria, int Compra1, int Compra2, int Orden, int Factura, int Venta)
    {
        public Dictionary<string, int> Registros => new()
        {
            ["sucursales"] = Sucursal, ["almacenes"] = Almacen, ["ubicaciones-almacen"] = Ubicacion,
            ["proveedores"] = Proveedor, ["clientes"] = Cliente, ["productos"] = Producto,
            ["variantes"] = Variante, ["categorias"] = Categoria
        };
    }

    [Fact]
    public async Task FuentesFisicasComprasAntesVacias_IdentidadExactaAB()
    {
        // Deliberately uses only the disposable MySQL service in the QA runner.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_historial_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        try
        {
            int a, b;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var ea = new Empresa("Historial A"); var eb = new Empresa("Historial B");
                setup.AddRange(ea, eb);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                await using var tx = await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, a);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, b);
                await tx.CommitAsync();
            }

            async Task<Fixture> Create(int owner)
            {
                var s = new Sucursal { EmpresaId = owner, Codigo = "PHY12", Nombre = "Sucursal QA" };
                // Almacenes has a global active-code unique index; fixture tenants need distinct codes.
                var w = new Almacen { Sucursal = s, Codigo = $"HC-{owner}", Nombre = "Bodega QA", Tipo = TipoAlmacen.Bodega };
                var u = new UbicacionAlmacen { Almacen = w, Codigo = "HC", Nombre = "Bin QA", Tipo = TipoUbicacionAlmacen.Bin };
                await using (var setup = new AppDbContext(options))
                {
                    setup.AddRange(s, w, u);
                    await setup.SaveChangesAsync();
                }
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = owner;
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                var c = new Categoria { Nombre = "Categoria QA" };
                var p = new Proveedor { Nombre = "Proveedor QA" };
                var tipo = await db.TipoClientes.Where(x => x.EsPredeterminado).Select(x => x.Id).SingleAsync();
                var cl = new Cliente { Nombre = "Cliente QA", TipoClienteId = tipo };
                db.AddRange(c, p, cl);
                await db.SaveChangesAsync();
                // Fixture histórico: sólo datos sintéticos pre-GEO04, fuera de la API.
                await using(var historico=new AppDbContext(options))
                {
                    var cLegado=await historico.Clientes.SingleAsync(x=>x.Id==cl.Id);
                    var pLegado=await historico.Proveedores.SingleAsync(x=>x.Id==p.Id);
                    cLegado.IdentidadORTN="0801199900001";pLegado.Documento="0801199900002";
                    await historico.SaveChangesAsync();
                }
                await db.Entry(cl).ReloadAsync();await db.Entry(p).ReloadAsync();
                var prod = new Producto { Nombre = "Producto QA", CategoriaId = c.Id, Costo = 5, Precio = 9 };
                db.Add(prod);
                await db.SaveChangesAsync();
                var v = new ProductoVariante { ProductoId = prod.Id, Sku = "HC-QA" };
                db.Add(v);
                await db.SaveChangesAsync();
                var first = new Compra { NumeroCompra = "HC-1", ProveedorId = p.Id, ProveedorNombre = p.Nombre, Fecha = Fecha, Subtotal = 10, Total = 10 };
                var second = new Compra { NumeroCompra = "HC-2", ProveedorId = p.Id, ProveedorNombre = p.Nombre, Fecha = Fecha, Subtotal = 10, Total = 10 };
                var venta = new Venta { NumeroVenta = "HC-V1", ClienteId = cl.Id, ClienteNombre = cl.Nombre, Fecha = Fecha, Subtotal = 9, Total = 9 };
                var orden = new OrdenCompra { NumeroOrden = "HC-O1", ProveedorId = p.Id, ProveedorNombreSnapshot = p.Nombre };
                db.AddRange(first, second, venta, orden);
                await db.SaveChangesAsync();
                CompraDetalle Line(int id) => new() { CompraId = id, ProductoId = prod.Id, ProductoVarianteId = v.Id,
                    AlmacenId = w.Id, UbicacionAlmacenId = u.Id, Cantidad = 1, CostoUnitario = 5, Subtotal = 5,
                    ProductoNombreSnapshot = prod.Nombre };
                db.AddRange(Line(first.Id), Line(first.Id), Line(second.Id));
                db.Add(new MovimientoInventario { ProductoId = prod.Id, ProductoVarianteId = v.Id, AlmacenId = w.Id,
                    UbicacionAlmacenId = u.Id, Tipo = TipoMovimientoInventario.Entrada, Cantidad = 1,
                    StockAnterior = 0, StockNuevo = 1, CompraId = first.Id, ReferenciaTipo = "Compra", ReferenciaId = first.Id,
                    CorrelationId = Guid.NewGuid().ToString("N"), Fecha = Fecha });
                var factura = new FacturaProveedor { NumeroFactura = "HC-F1", ProveedorId = p.Id, OrdenCompraId = orden.Id,
                    ProveedorNombreSnapshot = p.Nombre, FechaEmisionUtc = Fecha };
                db.Add(factura);
                await db.SaveChangesAsync();
                return new(owner, s.Id, w.Id, u.Id, p.Id, cl.Id, prod.Id, v.Id, c.Id, first.Id, second.Id, orden.Id, factura.Id, venta.Id);
            }


            var aa=await Create(a);
            var bb=await Create(b);
            var expectations=new Dictionary<int,Dictionary<(string Tipo,int Registro,string Fuente),int>>();
            async Task Populate(Fixture f)
            {
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=f.Empresa;
                await using var db=new AppDbContext(options,httpContextAccessor:accessor);
                var wanted=new Dictionary<(string,int,string),int>();
                expectations.Add(f.Empresa,wanted);
                var physical=new[]{"sucursales","almacenes","ubicaciones-almacen"};
                var products=new[]{"productos","variantes","categorias"};
                void Expect(string fuente,int id,IEnumerable<string> targets)
                {
                    foreach(var t in targets)wanted.Add((t,f.Registros[t],fuente),id);
                }
                async Task<int> Insert<T>(T entity,Func<T,int> identity) where T:class
                {
                    db.Add(entity);await db.SaveChangesAsync();return identity(entity);
                }
                var reserve=new ReservaInventario{Numero="PHY12-R",VentaId=f.Venta};
                await Insert(reserve,x=>x.Id);
                var reserveLine=new ReservaInventarioDetalle{ReservaInventarioId=reserve.Id,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion};
                reserveLine.EstablecerCantidadReservada(1);
                db.Add(reserveLine);await db.SaveChangesAsync();
                Expect("reservas",reserve.Id,physical.Concat(products).Append("clientes"));

                var count=new ConteoInventario{Numero="PHY12-C",AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,CategoriaId=f.Categoria};
                await Insert(count,x=>x.Id);
                var countLine=new ConteoInventarioDetalle{ConteoInventarioId=count.Id,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion};
                countLine.MaterializarSnapshot(1);
                db.Add(countLine);await db.SaveChangesAsync();
                Expect("conteos",count.Id,physical.Concat(products));
                var adjustment=new AjusteInventario{NumeroAjuste="PHY12-A",FechaAjuste=Fecha,Motivo="Prueba sintética de lectura"};
                await Insert(adjustment,x=>x.Id);
                db.Add(new AjusteInventarioDetalle{AjusteInventarioId=adjustment.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,CantidadObjetivo=1,NombreSnapshot="QA"});
                await db.SaveChangesAsync();
                Expect("ajustes",adjustment.Id,physical.Concat(products));

                var supply=new Producto{Nombre="Insumo QA independiente",CategoriaId=f.Categoria,Costo=2m,Precio=2m,TipoInventario=TipoInventario.InsumoAdministrativo};
                await Insert(supply,x=>x.Id);
                var supplyVariant=new ProductoVariante{ProductoId=supply.Id,Sku="PHY12-INS"};
                await Insert(supplyVariant,x=>x.Id);
                var use=new ConsumoInsumo{NumeroConsumo="PHY12-I",FechaConsumo=Fecha,AreaDestino="QA",Motivo="Prueba de lectura"};
                await Insert(use,x=>x.Id);
                db.Add(new ConsumoInsumoDetalle{ConsumoInsumoId=use.Id,ProductoId=supply.Id,ProductoVarianteId=supplyVariant.Id,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,Cantidad=1,CostoUnitarioSnapshot=2m,CostoTotalSnapshot=2m,NombreSnapshot="Insumo QA"});
                await db.SaveChangesAsync();
                Expect("consumos",use.Id,physical.Append("categorias"));
                wanted.Add(("productos",supply.Id,"consumos"),use.Id);
                wanted.Add(("variantes",supplyVariant.Id,"consumos"),use.Id);

                var request=new SolicitudCompra{NumeroSolicitud="PHY12-S",ProveedorId=f.Proveedor};
                await Insert(request,x=>x.Id);
                var requestLine=new SolicitudCompraDetalle{SolicitudCompraId=request.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                requestLine.EstablecerCantidad(2m);requestLine.EstablecerCostoEstimado(5m);
                db.Add(requestLine);await db.SaveChangesAsync();
                Expect("solicitudes",request.Id,products.Append("proveedores"));
                var orderLine=new OrdenCompraDetalle{OrdenCompraId=f.Orden,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                orderLine.EstablecerValores(2m,5m);
                await Insert(orderLine,x=>x.Id);
                Expect("ordenes",f.Orden,products.Append("proveedores"));
                var receipt=new RecepcionCompra{NumeroRecepcion="PHY12-RC",OrdenCompraId=f.Orden};
                await Insert(receipt,x=>x.Id);
                var receiptLine=new RecepcionCompraDetalle{RecepcionCompraId=receipt.Id,OrdenCompraDetalleId=orderLine.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,CostoUnitarioSnapshot=5m,ProductoNombreSnapshot="QA"};
                receiptLine.EstablecerCantidades(1m);
                db.Add(receiptLine);await db.SaveChangesAsync();
                Expect("recepciones",receipt.Id,physical.Concat(products).Append("proveedores"));
                var billLine=new FacturaProveedorDetalle{FacturaProveedorId=f.Factura,OrdenCompraDetalleId=orderLine.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                billLine.EstablecerValores(1m,5m);
                db.Add(billLine);await db.SaveChangesAsync();
                // Proveedor->factura ya acreditado; nuevas pruebas sólo para producto/variante/categoría.
                Expect("facturas-proveedor",f.Factura,products);
            }
            await Populate(aa);await Populate(bb);
            Assert.Equal(expectations[a].Count,expectations[b].Count);
            Assert.Equal(43,expectations[a].Count);
            foreach(var (own,foreign) in new[]{(aa,bb),(bb,aa)})
            {
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=own.Empresa;
                await using var db=new AppDbContext(options,httpContextAccessor:accessor);
                var repo=new HistorialComercialRepository(db);
                foreach(var ((tipo,registro,fuente),expected) in expectations[own.Empresa])
                {
                    Assert.Contains(HistorialComercialCatalogo.Fuentes(tipo),x=>x.Codigo==fuente);
                    var page=await repo.ConsultarAsync(own.Empresa,tipo,registro,fuente,1,20,null,null,default);
                    Assert.Equal(expected,Assert.Single(page.Items).Id);
                    Assert.False(page.HayMas);
                    Assert.All(page.Items,x=>Assert.Null(x.Importe));
                }
                foreach(var ((tipo,registro,fuente),_) in expectations[foreign.Empresa])
                {
                    Assert.False(await repo.ExisteAsync(own.Empresa,tipo,registro,default));
                    Assert.Empty((await repo.ConsultarAsync(own.Empresa,tipo,registro,fuente,1,20,null,null,default)).Items);
                }
            }
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
