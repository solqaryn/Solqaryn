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
public sealed class HistorialComercialMySqlTests
{
    private static readonly DateTime Fecha = new(2026, 11, 15, 12, 0, 0, DateTimeKind.Utc);
    private sealed record Fixture(int Empresa, int Sucursal, int Almacen, int Ubicacion,
        int Proveedor, int Cliente, int Producto, int Variante, int Categoria, int Compra1, int Compra2, int Orden, int Factura)
    {
        public Dictionary<string, int> Registros => new()
        {
            ["sucursales"] = Sucursal, ["almacenes"] = Almacen, ["ubicaciones-almacen"] = Ubicacion,
            ["proveedores"] = Proveedor, ["clientes"] = Cliente, ["productos"] = Producto,
            ["variantes"] = Variante, ["categorias"] = Categoria
        };
    }

    [Fact]
    public async Task TodasLasFuentes_TraducenEnMySql_AislamientoAB_PaginacionYRelacionesExactas()
    {
        // Deliberately uses only the disposable MySQL service in the QA runner.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_historial_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        try
        {
            int a, b, legacy;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var ea = new Empresa("Historial A"); var eb = new Empresa("Historial B");
                var old = new Categoria { Nombre = "Historica sin propietario" };
                setup.AddRange(ea, eb, old);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id; legacy = old.Id;
                await using var tx = await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, a);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, b);
                await tx.CommitAsync();
            }

            async Task<Fixture> Create(int owner)
            {
                var s = new Sucursal { EmpresaId = owner, Codigo = "HC", Nombre = "Sucursal QA" };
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
                return new(owner, s.Id, w.Id, u.Id, p.Id, cl.Id, prod.Id, v.Id, c.Id, first.Id, second.Id, orden.Id, factura.Id);
            }

            var aa = await Create(a); var bb = await Create(b);
            // The new read model must reject an inconsistent legacy downstream relationship,
            // even where the old independent foreign keys accept both IDs.
            await using (var setup = new AppDbContext(options))
            {
                setup.Add(new FacturaProveedor { NumeroFactura = "HC-CRUZADA", ProveedorId = aa.Proveedor,
                    OrdenCompraId = bb.Orden, ProveedorNombreSnapshot = "QA", FechaEmisionUtc = Fecha });
                await setup.SaveChangesAsync();
            }

            foreach (var scope in new[] { (Own: aa, Foreign: bb), (Own: bb, Foreign: aa) })
            {
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = scope.Own.Empresa;
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                var repo = new HistorialComercialRepository(db);
                foreach (var registro in scope.Own.Registros)
                {
                    Assert.True(await repo.ExisteAsync(scope.Own.Empresa, registro.Key, registro.Value, default));
                    Assert.False(await repo.ExisteAsync(scope.Own.Empresa, registro.Key, scope.Foreign.Registros[registro.Key], default));
                    foreach (var fuente in HistorialComercialCatalogo.Fuentes(registro.Key))
                    {
                        var resultado = await repo.ConsultarAsync(scope.Own.Empresa, registro.Key, registro.Value,
                            fuente.Codigo, 1, 20, null, null, default);
                        Assert.InRange(resultado.Items.Count, 0, 20);
                        Assert.Equal(resultado.Items.Count, resultado.Items.Select(x => x.Id).Distinct().Count());
                        var ajeno = await repo.ConsultarAsync(scope.Own.Empresa, registro.Key, scope.Foreign.Registros[registro.Key],
                            fuente.Codigo, 1, 20, null, null, default);
                        Assert.Empty(ajeno.Items);
                        if (registro.Key == "categorias" && fuente.Codigo != "existencias")
                        {
                            foreach (var modo in new[] { "origen", "no-determinable" })
                            {
                                var clasificado=await repo.ConsultarAsync(scope.Own.Empresa,registro.Key,registro.Value,fuente.Codigo,1,20,null,null,default,modo);
                                Assert.Equal(modo,clasificado.ModoCategoria);
                                Assert.Equal(clasificado.Items.Count,clasificado.Items.Select(x=>x.Id).Distinct().Count());
                                Assert.Empty((await repo.ConsultarAsync(scope.Own.Empresa,registro.Key,scope.Foreign.Categoria,fuente.Codigo,1,20,null,null,default,modo)).Items);
                            }
                        }
                    }
                }
                Assert.False(await repo.ExisteAsync(scope.Own.Empresa, "categorias", legacy, default));
                await Assert.ThrowsAsync<ForbiddenAccessException>(() => repo.ExisteAsync(scope.Foreign.Empresa, "proveedores", scope.Foreign.Proveedor, default));
                var pagina1 = await repo.ConsultarAsync(scope.Own.Empresa, "proveedores", scope.Own.Proveedor, "compras", 1, 1, null, null, default);
                var pagina2 = await repo.ConsultarAsync(scope.Own.Empresa, "proveedores", scope.Own.Proveedor, "compras", 2, 1, null, null, default);
                Assert.True(pagina1.HayMas); Assert.False(pagina2.HayMas);
                Assert.Equal(scope.Own.Compra2, Assert.Single(pagina1.Items).Id);
                Assert.Equal(scope.Own.Compra1, Assert.Single(pagina2.Items).Id);
                Assert.Equal(10m, Assert.Single(pagina1.Items).Importe);
                var porProducto = await repo.ConsultarAsync(scope.Own.Empresa, "productos", scope.Own.Producto, "compras", 1, 20, null, null, default);
                Assert.Equal(2, porProducto.Items.Count); Assert.All(porProducto.Items, x => Assert.Null(x.Importe));
                var porUbicacion = await repo.ConsultarAsync(scope.Own.Empresa, "ubicaciones-almacen", scope.Own.Ubicacion, "movimientos", 1, 20, null, null, default);
                Assert.Equal("Entrada", Assert.Single(porUbicacion.Items).Estado);
                var facturas = await repo.ConsultarAsync(scope.Own.Empresa, "proveedores", scope.Own.Proveedor, "facturas-proveedor", 1, 20, null, null, default);
                Assert.Equal(scope.Own.Factura, Assert.Single(facturas.Items).Id);
                var fuera = await repo.ConsultarAsync(scope.Own.Empresa, "proveedores", scope.Own.Proveedor, "compras", 1, 20,
                    new DateOnly(2026, 11, 16), null, default);
                Assert.Empty(fuera.Items);
                var incluido = await repo.ConsultarAsync(scope.Own.Empresa, "proveedores", scope.Own.Proveedor, "compras", 1, 20,
                    new DateOnly(2026, 11, 15), new DateOnly(2026, 11, 15), default);
                Assert.Equal(2, incluido.Items.Count);
            }

            // One physical fixture simulates the pre-migration legacy line, the
            // captured original X, the reassignment Y and a new Y document.
            accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = aa.Empresa;
            await using (var db = new AppDbContext(options, httpContextAccessor: accessor))
            {
                var repo=new HistorialComercialRepository(db);
                async Task<HistorialComercialPagina> Hist(int categoria, string modo, int pagina=1, int tamano=20) =>
                    await repo.ConsultarAsync(aa.Empresa,"categorias",categoria,"compras",pagina,tamano,null,null,default,modo);
                var original=await Hist(aa.Categoria,"origen");
                Assert.Equal(2,original.Items.Count); // Compra1 has two lines, one header
                var nuevaCategoria=new Categoria{Nombre="QA clasificación Y"};
                db.Add(nuevaCategoria);await db.SaveChangesAsync();
                var prod=await db.Productos.SingleAsync(x=>x.Id==aa.Producto);
                var proveedor=await db.Proveedores.SingleAsync(x=>x.Id==aa.Proveedor);
                var compraSource=QaHistorialCategoriaPhysicalContract.Fuentes.Select((f,i)=>(f,i)).Single(t=>t.f.Table=="CompraDetalles");
                var numero=compraSource.i+1;
                async Task<int> NuevaCompra(string referencia)
                {
                    var compra=new Compra{NumeroCompra=referencia,ProveedorId=proveedor.Id,ProveedorNombre=proveedor.Nombre,Fecha=Fecha,Subtotal=5,Total=5};
                    db.Add(compra);await db.SaveChangesAsync();
                    db.Add(new CompraDetalle{CompraId=compra.Id,ProductoId=prod.Id,ProductoVarianteId=aa.Variante,AlmacenId=aa.Almacen,UbicacionAlmacenId=aa.Ubicacion,Cantidad=1,CostoUnitario=5,Subtotal=5,ProductoNombreSnapshot=prod.Nombre});
                    await db.SaveChangesAsync();return compra.Id;
                }
                // DDL only in this disposable database to simulate insertion before PHY08.
                Assert.Equal(7,numero);
                await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_QAHC_07_BI");
                var legado=await NuevaCompra("HC-LEGADO");
                await db.Database.ExecuteSqlRawAsync(QaHistorialCategoriaPhysicalContract.Sentencias().Single(x=>x.StartsWith($"CREATE TRIGGER `TR_QAHC_{numero:00}_BI`")));
                prod.CategoriaId=nuevaCategoria.Id;await db.SaveChangesAsync();
                var nuevo=await NuevaCompra("HC-Y");
                // Raw attempted tampering cannot rewrite stored X or fabricate a legacy snapshot.
                await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE CompraDetalles SET CategoriaOrigenId={nuevaCategoria.Id} WHERE CompraId={aa.Compra1} AND EmpresaId={aa.Empresa}");
                await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE CompraDetalles SET CategoriaOrigenId={nuevaCategoria.Id} WHERE CompraId={legado} AND EmpresaId={aa.Empresa}");
                Assert.Empty((await Hist(aa.Categoria,"actual")).Items);
                Assert.Equal(new[]{aa.Compra1,aa.Compra2}.Order(),(await Hist(aa.Categoria,"origen")).Items.Select(x=>x.Id).Order());
                Assert.Equal(nuevo,Assert.Single((await Hist(nuevaCategoria.Id,"origen")).Items).Id);
                Assert.Equal(legado,Assert.Single((await Hist(nuevaCategoria.Id,"no-determinable")).Items).Id);
                Assert.Equal(4,(await Hist(nuevaCategoria.Id,"actual")).Items.Count);
                Assert.Empty((await Hist(bb.Categoria,"origen")).Items);
                Assert.True((await Hist(aa.Categoria,"origen",1,1)).HayMas);
                Assert.False((await Hist(aa.Categoria,"origen",2,1)).HayMas);
                // A newly written unclassified product is known (0), not legacy unknown.
                prod.CategoriaId=null;await db.SaveChangesAsync();
                var sinCategoria=await NuevaCompra("HC-SIN-CAT");
                prod.CategoriaId=nuevaCategoria.Id;await db.SaveChangesAsync();
                Assert.Equal(legado,Assert.Single((await Hist(nuevaCategoria.Id,"no-determinable")).Items).Id);
                Assert.DoesNotContain((await Hist(nuevaCategoria.Id,"origen")).Items,x=>x.Id==sinCategoria);
                Assert.Equal(0,await db.CompraDetalles.Where(x=>x.CompraId==sinCategoria).Select(x=>EF.Property<int?>(x,QaHistorialCategoriaPhysicalContract.Columna)).SingleAsync());
                Assert.All((await Hist(nuevaCategoria.Id,"actual")).Items,x=>Assert.Null(x.Importe));
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
