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
public sealed class QaPhy12HistorialComercialMySqlTests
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
    public async Task FuentesComercialesPendientes_IdentidadEstadoYMontoAB()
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
            var expectations=new Dictionary<int,Dictionary<(string Tipo,int Registro,string Fuente),(int[] Ids,decimal? Importe,string? Estado)>>();
            async Task Populate(Fixture f)
            {
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=f.Empresa;
                await using var db=new AppDbContext(options,httpContextAccessor:accessor);
                var wanted=new Dictionary<(string,int,string),(int[],decimal?,string?)>();
                expectations.Add(f.Empresa,wanted);
                var physical=new[]{"sucursales","almacenes","ubicaciones-almacen"};
                var products=new[]{"productos","variantes","categorias"};
                var locationsAndGoods=physical.Concat(products).ToArray();
                void Expect(string fuente,int id,IEnumerable<string> targets,string? estado=null,decimal? importe=null)
                {
                    foreach(var t in targets)wanted.Add((t,f.Registros[t],fuente),(new[]{id},importe,estado));
                }
                async Task<int> Insert<T>(T entity,Func<T,int> identity) where T:class
                {db.Add(entity);await db.SaveChangesAsync();return identity(entity);}
                var role=new Rol{Nombre="PHY12 fixture comercial",NombreNormalizado="PHY12 FIXTURE COMERCIAL",EmpresaId=f.Empresa,Ambito=AmbitoAutorizacion.Empresa};
                await Insert(role,x=>x.Id);
                var actor=new Usuario{NombreUsuario="phy12-comercial-"+f.Empresa,NombreCompleto="QA actor",RolId=role.Id,PasswordHash="synthetic-disabled",Activo=false};
                await Insert(actor,x=>x.Id);
                var ownCliente=await db.Clientes.SingleAsync(x=>x.Id==f.Cliente);
                var stock=new ExistenciaVariante{ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion};
                stock.EstablecerStocks(1,0,0,0,null);
                await Insert(stock,x=>x.Id);
                Expect("existencias",stock.Id,locationsAndGoods.Where(x=>x!="ubicaciones-almacen"));
                var kardex=await db.Set<MovimientoInventario>().SingleAsync(x=>x.ProductoVarianteId==f.Variante);
                Expect("movimientos",kardex.Id,locationsAndGoods.Where(x=>x!="ubicaciones-almacen"),"Entrada");
                var dest=new Almacen{SucursalId=f.Sucursal,Codigo=$"PHY12-DEST-{f.Empresa}",Nombre="Destino sintético",Tipo=TipoAlmacen.Bodega};
                await Insert(dest,x=>x.Id);
                var destLoc=new UbicacionAlmacen{AlmacenId=dest.Id,Codigo="D",Nombre="Destino sintético",Tipo=TipoUbicacionAlmacen.Bin};
                await Insert(destLoc,x=>x.Id);
                var tr=new TransferenciaInventario{Numero="PHY12-TR",AlmacenOrigenId=f.Almacen,AlmacenDestinoId=dest.Id};
                await Insert(tr,x=>x.Id);
                var trd=new TransferenciaInventarioDetalle{TransferenciaInventarioId=tr.Id,ProductoVarianteId=f.Variante,UbicacionOrigenId=f.Ubicacion,UbicacionDestinoId=destLoc.Id};
                trd.EstablecerCantidadSolicitada(1);db.Add(trd);await db.SaveChangesAsync();
                Expect("transferencias",tr.Id,locationsAndGoods.Where(x=>x!="ubicaciones-almacen"),"Borrador");
                foreach(var t in new[]{"sucursales","almacenes","variantes"})
                    wanted.Add((t,f.Registros[t],"compras"),(new[]{f.Compra1,f.Compra2},null,"Borrador"));

                var order=await db.Set<OrdenCompra>().SingleAsync(x=>x.Id==f.Orden);
                var od=new OrdenCompraDetalle{OrdenCompraId=order.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                od.EstablecerValores(2m,5m);order.Detalles.Add(od);db.Add(od);
                order.FechaEsperadaUtc=Fecha;
                order.EnviarAprobacion(actor.Id,Fecha);order.Aprobar(actor.Id,actor.NombreUsuario,Fecha);
                await db.SaveChangesAsync();
                var reception=new RecepcionCompra{NumeroRecepcion="PHY12-RC-C",OrdenCompraId=order.Id};
                await Insert(reception,x=>x.Id);
                var rd=new RecepcionCompraDetalle{RecepcionCompraId=reception.Id,OrdenCompraDetalleId=od.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,CostoUnitarioSnapshot=5m,ProductoNombreSnapshot="QA"};
                rd.EstablecerCantidades(2m);reception.Detalles.Add(rd);db.Add(rd);
                reception.Confirmar(actor.Id,actor.NombreUsuario,Fecha);await db.SaveChangesAsync();
                var bill=await db.Set<FacturaProveedor>().SingleAsync(x=>x.Id==f.Factura);
                var fd=new FacturaProveedorDetalle{FacturaProveedorId=bill.Id,OrdenCompraDetalleId=od.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                fd.EstablecerValores(2m,5m);bill.Detalles.Add(fd);db.Add(fd);
                bill.Registrar(actor.Id,actor.NombreUsuario,Fecha);await db.SaveChangesAsync();
                var dr=new DevolucionProveedor{NumeroDevolucion="PHY12-DP-"+f.Empresa,ProveedorId=f.Proveedor,OrdenCompraId=order.Id,RecepcionCompraId=reception.Id,FacturaProveedorId=bill.Id,ProveedorNombreSnapshot="QA",Moneda="HNL",Motivo="Fixture de lectura"};
                await Insert(dr,x=>x.Id);
                var drd=new DevolucionProveedorDetalle{DevolucionProveedorId=dr.Id,RecepcionCompraDetalleId=rd.Id,OrdenCompraDetalleId=od.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,Cantidad=1m,CostoUnitarioSnapshot=5m,ProductoNombreSnapshot="QA"};
                dr.Detalles.Add(drd);db.Add(drd);dr.Confirmar(actor.Id,actor.NombreUsuario,Fecha);await db.SaveChangesAsync();
                Expect("devoluciones-proveedor",dr.Id,locationsAndGoods.Append("proveedores"),"Confirmada");
                var creditNote=new NotaCreditoProveedor{NumeroNotaCredito="PHY12-NCP",ProveedorId=f.Proveedor,FacturaProveedorId=bill.Id,DevolucionProveedorId=dr.Id,ProveedorNombreSnapshot="QA",Moneda="HNL",FechaEmisionUtc=Fecha,Motivo="Fixture de crédito",SubtotalCredito=5m,ImpuestoCredito=0m};
                creditNote.Registrar(actor.Id,actor.NombreUsuario,Fecha);await Insert(creditNote,x=>x.Id);
                Expect("notas-credito-proveedor",creditNote.Id,new[]{"proveedores"},"Registrada",5m);
                var payable=new CuentaPorPagar{FacturaProveedorId=bill.Id,ProveedorId=f.Proveedor,Moneda="HNL",CondicionPago=CondicionPagoProveedor.Credito,FechaEmisionUtc=Fecha,FechaVencimientoUtc=Fecha.AddDays(30),MontoOriginal=10m};
                payable.Validar();await Insert(payable,x=>x.Id);
                var app=payable.Aplicar(TipoAplicacionCuentaPorPagar.NotaCredito,5m,"phy12-nc-"+f.Empresa,Fecha,"QA");
                db.Add(app);await db.SaveChangesAsync();
                Expect("cuentas-por-pagar",payable.Id,new[]{"proveedores"},"Parcial",10m);
                Expect("aplicaciones-proveedor",app.Id,new[]{"proveedores"},"Vigente",5m);
                var evaluation=new EvaluacionProveedor(f.Proveedor,order.Id,reception.Id,Fecha,Fecha);
                evaluation.EstablecerCantidades(2m,2m,2m,0m,0m);await Insert(evaluation,x=>x.Id);
                Expect("evaluaciones-proveedor",evaluation.Id,new[]{"proveedores"});

                var quote=new Cotizacion{ClienteId=f.Cliente,Cliente=ownCliente,ClienteNombreSnapshot="QA"};
                await Insert(quote,x=>x.Id);
                var qd=new CotizacionDetalle{CotizacionId=quote.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombreSnapshot="QA"};
                qd.EstablecerValores(1m,9m);quote.Detalles.Add(qd);db.Add(qd);
                quote.Enviar(actor.Id,Fecha);quote.Aceptar(actor.Id,Fecha);await db.SaveChangesAsync();
                var orderSale=PedidoVenta.CrearDesdeCotizacion(quote);await Insert(orderSale,x=>x.Id);
                quote.Convertir(actor.Id,Fecha);orderSale.Confirmar(actor.Id,actor.NombreUsuario,Fecha);await db.SaveChangesAsync();
                Expect("cotizaciones",quote.Id,new[]{"productos","variantes","clientes"},"Convertida");
                Expect("pedidos",orderSale.Id,products.Append("clientes"),"Confirmado");
                var rs=new ReservaInventario{Numero="PHY12-RV",PedidoVentaId=orderSale.Id};
                await Insert(rs,x=>x.Id);
                var rsd=new ReservaInventarioDetalle{ReservaInventarioId=rs.Id,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion};
                rsd.EstablecerCantidadReservada(1);rs.Detalles.Add(rsd);db.Add(rsd);rs.Activar(actor.Id,Fecha);await db.SaveChangesAsync();
                var prep=PreparacionPedidoVenta.Crear(orderSale,rs);
                await Insert(prep,x=>x.Id);
                Expect("preparaciones",prep.Id,locationsAndGoods.Append("clientes"),"PendientePicking");

                var sale=await db.Set<Venta>().SingleAsync(x=>x.Id==f.Venta);
                var line=new VentaDetalle{VentaId=sale.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,UbicacionAlmacenId=f.Ubicacion,Cantidad=1,PrecioUnitario=9m,CostoUnitarioSnapshot=5m,Subtotal=9m,UtilidadBruta=4m,ProductoNombreSnapshot="QA"};
                sale.Detalles.Add(line);db.Add(line);await db.SaveChangesAsync();
                sale.Estado=EstadoDocumento.Confirmada;sale.ConfirmadoPorUsuarioId=actor.Id;sale.ConfirmadoPorNombreUsuario=actor.NombreUsuario;sale.FechaConfirmacion=Fecha;
                await db.SaveChangesAsync();
                Expect("ventas",sale.Id,locationsAndGoods,"Confirmada");
                Expect("ventas",sale.Id,new[]{"clientes"},"Confirmada",9m);
                // Documento histórico sintético sin emisión fiscal externa. No se llama a un proveedor.
                var inv=new Factura{VentaId=sale.Id,NumeroFactura="PHY12-FV-"+f.Empresa,FechaEmision=Fecha,Estado=EstadoFactura.Emitida,Moneda="HNL",EmpresaNombre="QA",ClienteNombre="QA",VendedorUsuarioId=actor.Id,VendedorNombreUsuario=actor.NombreUsuario,ImporteBruto=9m,Subtotal=9m,Total=9m};
                await Insert(inv,x=>x.Id);
                db.Add(new FacturaDetalle{FacturaId=inv.Id,ProductoId=f.Producto,ProductoVarianteId=f.Variante,ProductoNombre="QA",Cantidad=1,PrecioUnitario=9m,Subtotal=9m,TotalLinea=9m});
                await db.SaveChangesAsync();
                Expect("facturas",inv.Id,locationsAndGoods,"Emitida");
                Expect("facturas",inv.Id,new[]{"clientes"},"Emitida",9m);
                var pay=new FacturaPago{FacturaId=inv.Id,FechaPago=Fecha,Monto=1m,MontoRecibido=1m,MetodoPago=MetodoPago.Efectivo};
                await Insert(pay,x=>x.Id);Expect("pagos-factura",pay.Id,new[]{"clientes"},"Vigente",1m);
                var ret=DevolucionCliente.CrearDesdeVenta(sale,inv);
                ret.AgregarDetalle(line,1,0,TipoResolucionDevolucionCliente.CreditoAFavor);
                ret.EstablecerIdempotencia("phy12-cliente-"+f.Empresa,new string('a',64));
                ret.Confirmar(actor.Id,actor.NombreUsuario,Fecha);await Insert(ret,x=>x.Id);
                Expect("devoluciones-cliente",ret.Id,locationsAndGoods.Append("clientes"),"Confirmada");
                var note=NotaCreditoCliente.CrearDesdeFactura(inv,2m,"Fixture histórico de crédito");
                await Insert(note,x=>x.Id);Expect("notas-credito-cliente",note.Id,new[]{"clientes"},null,2m);
                var policy=CreditoCliente.Crear(ownCliente,"HNL",50m,30,75m);
                await Insert(policy,x=>x.Id);Expect("credito-cliente",policy.Id,new[]{"clientes"},"Vigente",50m);
            }
            await Populate(aa);await Populate(bb);
            Assert.Equal(67,expectations[a].Count);
            Assert.Equal(67,expectations[b].Count);
            foreach(var (own,foreign) in new[]{(aa,bb),(bb,aa)})
            {
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=own.Empresa;
                await using var db=new AppDbContext(options,httpContextAccessor:accessor);
                var repo=new HistorialComercialRepository(db);
                foreach(var ((tipo,registro,fuente),expected) in expectations[own.Empresa])
                {
                    Assert.Contains(HistorialComercialCatalogo.Fuentes(tipo),x=>x.Codigo==fuente);
                    var page=await repo.ConsultarAsync(own.Empresa,tipo,registro,fuente,1,20,null,null,default);
                    Assert.Equal(expected.Ids.Order(),page.Items.Select(x=>x.Id).Order());
                    Assert.False(page.HayMas);
                    Assert.All(page.Items,x=>{
                        Assert.Equal(expected.Importe,x.Importe);
                        if(expected.Estado is not null)Assert.Equal(expected.Estado,x.Estado);
                    });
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
