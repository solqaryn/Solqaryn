using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaPedidoFacturaMySqlTests
{
    private sealed record Fixture(int Pedido, int Producto, int Variante, int Almacen, int Almacen2, int? Impuesto, decimal Total);

    [Fact]
    public async Task PedidoFactura_Atomico_Historico_Reserva_A_B_Replay_Y_SinCobro()
    {
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_pedido_factura_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int a, b, actor, rol;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                await QaCommercialOwnershipV4.VerifyPhysicalAsync(setup);
                var ea = new Empresa("QA factura A");
                ea.ActualizarIdentidadLegal("QA-A", "Dirección A", null, null);
                var eb = new Empresa("QA factura B");
                eb.ActualizarIdentidadLegal("QA-B", "Dirección B", null, null);
                setup.AddRange(ea, eb);
                var role = new Rol { Nombre="Fixture factura", NombreNormalizado="FIXTURE_FACTURA", EsAdministrador=true };
                setup.Roles.Add(role);
                await setup.SaveChangesAsync();
                a=ea.Id; b=eb.Id; rol=role.Id;
                var user = new Usuario { NombreUsuario="fixture_factura", NombreCompleto="QA factura", PasswordHash="unused", RolId=rol };
                setup.Usuarios.Add(user);
                setup.AddRange(new ConfigEmpresa(a) { Moneda="HNL" }, new ConfigEmpresa(b) { Moneda="USD" });
                await setup.SaveChangesAsync();
                actor=user.Id;
                await using var tx=await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b);
                await tx.CommitAsync();
            }
            // The service-level integration test supplies the already authorized
            // server-side scope, not a client header. HTTP grants are tested separately.
            HttpContextAccessor Authority(int tenant)
            {
                var accessor = new HttpContextAccessor { HttpContext=new DefaultHttpContext() };
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=tenant;
                return accessor;
            }
            var current = new Mock<ICurrentUserService>();
            current.SetupGet(x=>x.UsuarioId).Returns(actor);
            current.SetupGet(x=>x.NombreUsuario).Returns("fixture_factura");
            current.SetupGet(x=>x.NombreCompleto).Returns("QA factura");
            current.SetupGet(x=>x.RolId).Returns(rol);
            current.SetupGet(x=>x.EstaAutenticado).Returns(true);
            var scope=new Mock<IUsuarioScopeService>();
            scope.Setup(x=>x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(actor,rol,"Fixture",true));

            (PedidoVentaService Pedidos, VentaService Ventas) Services(AppDbContext db,HttpContextAccessor accessor,bool failAudit=false)
            {
                var pr=new ProductoRepository(db);
                var vr=new ProductoVarianteRepository(db);
                var rr=new ReservaInventarioRepository(db);
                var or=new PedidoVentaRepository(db);
                var iv=new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db));
                var sales=new VentaRepository(db,current.Object,scope.Object);
                var uow=new UnitOfWork(db);
                IAuditoriaService audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,accessor,NullLogger<AuditoriaService>.Instance);
                if(failAudit)
                {
                    var failed=new Mock<IAuditoriaService>();
                    failed.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                        .ThrowsAsync(new InvalidOperationException("QA rollback audit"));
                    audit=failed.Object;
                }
                return (new PedidoVentaService(or,new CotizacionRepository(db),audit,current.Object,uow,rr,vr,iv,sales),
                    new VentaService(sales,new ClienteRepository(db),pr,vr,new InventarioConcurrencyService(db,pr,vr),
                        new FacturaRepository(db,scope.Object,accessor),new MovimientoInventarioRepository(db,scope.Object),
                        new MovimientoFinancieroRepository(db,scope.Object),Mock.Of<IEmpresaConfiguracionService>(),
                        new CalculoService(new DescuentoRepository(db),new ImpuestoRepository(db),new CostoEnvioRepository(db)),
                        current.Object,uow,audit,Mock.Of<ITipoClientePredeterminadoResolver>(),
                        empresaDocumentoIdentity:new EmpresaDocumentoIdentity(db),pedidos:or,reservasPedido:rr,
                        existenciasPedido:iv,preparacionesPedido:new PreparacionPedidoVentaRepository(db)));
            }

            async Task<Fixture> Seed(int tenant,bool fiscal)
            {
                var authority=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:authority);
                var tipo=await db.TipoClientes.SingleAsync(x=>x.EsPredeterminado);
                var cliente=new Cliente { Nombre="Cliente QA "+tenant,TipoClienteId=tipo.Id };
                var p=new Producto { Nombre="Producto QA "+tenant,Precio=100m,Costo=30m,Cantidad=7 };
                var suc=new Sucursal { EmpresaId=tenant,Codigo="QA-"+tenant,Nombre="Sucursal QA" };
                db.AddRange(cliente,p,suc);
                await db.SaveChangesAsync();
                var v=new ProductoVariante { ProductoId=p.Id,Sku="QA-"+tenant,Cantidad=7,Costo=30m,Precio=100m,EsTecnica=true };
                var w1=new Almacen { SucursalId=suc.Id,Codigo="A-"+tenant,Nombre="Almacén 1",Tipo=TipoAlmacen.Bodega };
                var w2=new Almacen { SucursalId=suc.Id,Codigo="B-"+tenant,Nombre="Almacén 2",Tipo=TipoAlmacen.Bodega };
                db.AddRange(v,w1,w2);
                await db.SaveChangesAsync();
                var e1=new ExistenciaVariante { ProductoVarianteId=v.Id,AlmacenId=w1.Id };
                e1.EstablecerStocks(3,0,0,0,null);
                var e2=new ExistenciaVariante { ProductoVarianteId=v.Id,AlmacenId=w2.Id };
                e2.EstablecerStocks(4,0,0,0,null);
                db.AddRange(e1,e2);
                await db.SaveChangesAsync();
                PedidoVenta pedido;
                int? impuesto=null;
                if(fiscal)
                {
                    var tax=new Impuesto { Nombre="QA IVA adicional",Codigo="QA-ADD",Tipo=TipoImpuesto.Porcentaje,Tasa=15,
                        Operaciones={ new ImpuestoOperacion { Operacion=OperacionImpuesto.Venta } } };
                    var inc=new Impuesto { Nombre="QA incluido",Codigo="QA-INC",Tipo=TipoImpuesto.Porcentaje,Tasa=10,IncluidoEnPrecio=true,
                        Operaciones={ new ImpuestoOperacion { Operacion=OperacionImpuesto.Venta } } };
                    db.AddRange(tax,inc);
                    await db.SaveChangesAsync();
                    impuesto=tax.Id;
                    var snapshot=new FiscalCheckoutSnapshot(1,new[]{new FiscalCheckoutLinea(p.Id,v.Id,2,100m,90m)},
                        new[]{new FiscalCheckoutImpuesto(tax.Id,tax.Nombre,tax.Codigo,15m,180m,27m,false),
                              new FiscalCheckoutImpuesto(inc.Id,inc.Nombre,inc.Codigo,10m,181.82m,18.18m,true)});
                    pedido=PedidoVenta.CrearDesdeCheckout(cliente,new[]{new LineaPedidoCheckout(p.Id,v.Id,p.Nombre,null,v.Sku,2,90m)},37.25m,"HNL","QA tarifa","{}",null,true,snapshot);
                    pedido.EstablecerIdempotencia("qa-factura-"+tenant,new string('a',64));
                    db.Add(pedido);
                    await db.SaveChangesAsync();
                }
                else
                {
                    var d=new CotizacionDetalle { ProductoId=p.Id,ProductoVarianteId=v.Id,ProductoNombreSnapshot=p.Nombre,ProductoSkuSnapshot=v.Sku };
                    d.EstablecerValores(2,90m);
                    var cot=new Cotizacion { ClienteId=cliente.Id,ClienteNombreSnapshot=cliente.Nombre,Detalles=new List<CotizacionDetalle>{d} };
                    db.Add(cot);
                    await db.SaveChangesAsync();
                    cot.Enviar(actor,DateTime.UtcNow);
                    cot.Aceptar(actor,DateTime.UtcNow);
                    pedido=PedidoVenta.CrearDesdeCotizacion(cot);
                    pedido.EstablecerIdempotencia("qa-factura-"+tenant,new string('b',64));
                    cot.Convertir(actor,DateTime.UtcNow);
                    db.Add(pedido);
                    await db.SaveChangesAsync();
                }
                return new Fixture(pedido.Id,p.Id,v.Id,w1.Id,w2.Id,impuesto,pedido.Total);
            }
            var fa=await Seed(a,true);
            var fb=await Seed(b,false);
            Assert.Equal(244.25m,fa.Total);
            Assert.Equal(180m,fb.Total);
            FacturarPedidoVentaDto Request(Fixture f)=>new(){MetodoPago="Efectivo",TotalEsperado=f.Total};
            async Task Confirm(int tenant,Fixture f)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                await Services(db,auth).Pedidos.ConfirmarAsync(f.Pedido,new ConfirmarPedidoVentaDto {
                    Asignaciones=new List<AsignacionReservaPedidoDto>{
                        new(){ProductoVarianteId=f.Variante,AlmacenId=f.Almacen,Cantidad=1},
                        new(){ProductoVarianteId=f.Variante,AlmacenId=f.Almacen2,Cantidad=1}
                    }});
            }
            async Task<VentaDto> Convert(int tenant,Fixture f,bool failAudit=false,FacturarPedidoVentaDto? dto=null)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Services(db,auth,failAudit).Ventas.FacturarPedidoAsync(f.Pedido,dto??Request(f));
            }
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Convert(a,fa));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Convert(b,fa));
            await Confirm(a,fa);
            await Confirm(b,fb);
            // Change the active tax rule after the order, before invoicing.
            var change=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:change))
            {
                var tax=await db.Impuestos.SingleAsync(x=>x.Id==fa.Impuesto);
                tax.Tasa=20m;
                await db.SaveChangesAsync();
            }
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Convert(a,fa,dto:new(){MetodoPago="Efectivo",TotalEsperado=253.25m}));
            await Assert.ThrowsAsync<InvalidOperationException>(()=>Convert(a,fa,failAudit:true));
            var authA=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authA))
            {
                Assert.Empty(await db.Ventas.ToListAsync());
                Assert.Empty(await db.Facturas.ToListAsync());
                Assert.Empty(await db.MovimientosFinancieros.ToListAsync());
                Assert.Empty(await db.MovimientosInventario.ToListAsync());
                Assert.Empty(await db.HistorialAplicacionImpuestos.ToListAsync());
                var reserva=await db.Set<ReservaInventario>().SingleAsync();
                Assert.Equal(EstadoReservaInventario.Activa,reserva.Estado);
                Assert.Null(reserva.VentaId);
                Assert.Equal(2,await db.ExistenciasVariante.SumAsync(x=>x.StockReservado));
                Assert.Equal(7,await db.ExistenciasVariante.SumAsync(x=>x.StockFisico));
            }
            // First conversion and replay both race on the same durable order lock.
            var ambas=await Task.WhenAll(Convert(a,fa),Convert(a,fa));
            Assert.Equal(ambas[0].Id,ambas[1].Id);
            Assert.Equal(ambas[0].FacturaId,ambas[1].FacturaId);
            Assert.NotNull(ambas[0].FacturaId);
            Assert.Equal(244.25m,ambas[0].Total);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Convert(a,fa,dto:new(){MetodoPago="Transferencia",TotalEsperado=fa.Total}));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Convert(b,fa));
            var ventaB=await Convert(b,fb);
            Assert.NotEqual(ambas[0].Id,ventaB.Id);

            foreach(var side in new[]{(Tenant:a,F:fa,Otro:fb,V:ambas[0],Moneda:"HNL"),(Tenant:b,F:fb,Otro:fa,V:ventaB,Moneda:"USD")})
            {
                var auth=Authority(side.Tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var services=Services(db,auth);
                var detail=await services.Pedidos.GetByIdAsync(side.F.Pedido);
                Assert.True(detail.Facturado);
                Assert.Equal(side.V.Id,detail.VentaId);
                Assert.Equal(side.V.FacturaId,detail.FacturaId);
                Assert.Null(await new PedidoVentaRepository(db).GetByIdAsync(side.Otro.Pedido));
                var venta=await db.Ventas.SingleAsync();
                var factura=await db.Facturas.Include(x=>x.Detalles).Include(x=>x.Pagos).SingleAsync();
                Assert.Equal(side.F.Total,venta.Total);
                Assert.Equal(side.F.Total,factura.Total);
                Assert.Equal(factura.Total,factura.SaldoPendiente);
                Assert.Equal(0m,factura.TotalPagado);
                Assert.Equal(EstadoDocumento.Confirmada,venta.Estado);
                Assert.Equal(EstadoPago.Pendiente,venta.EstadoPago);
                Assert.Equal(EstadoFactura.Emitida,factura.Estado);
                Assert.Equal(side.Moneda,factura.Moneda);
                Assert.Equal("PED-"+side.F.Pedido,factura.Referencia);
                Assert.Empty(factura.Pagos);
                Assert.Equal(factura.Total,factura.Detalles.Sum(d=>d.TotalLinea)+factura.CostoEnvio);
                Assert.Equal(2,factura.Detalles.Count);
                if(side.Tenant==a)
                {
                    Assert.Equal(20m,factura.Descuento);
                    Assert.Equal(45.18m,factura.Impuesto);
                    Assert.Equal(37.25m,factura.CostoEnvio);
                    Assert.All(factura.Detalles,d=>Assert.Equal(10m,d.Descuento));
                    Assert.Equal(15m,(await db.VentaImpuestos.SingleAsync(x=>x.ImpuestoId==fa.Impuesto)).TasaSnapshot);
                    Assert.Equal(2,await db.HistorialAplicacionImpuestos.CountAsync());
                }
                var reserva=await db.Set<ReservaInventario>().Include(x=>x.Detalles).SingleAsync();
                Assert.Equal(venta.Id,reserva.VentaId);
                Assert.Equal(EstadoReservaInventario.Consumida,reserva.Estado);
                Assert.Equal(2,reserva.Detalles.Sum(x=>x.CantidadConsumida));
                Assert.Equal(0,await db.ExistenciasVariante.SumAsync(x=>x.StockReservado));
                Assert.Equal(5,await db.ExistenciasVariante.SumAsync(x=>x.StockFisico));
                Assert.Equal(5,(await db.Productos.SingleAsync()).Cantidad);
                Assert.Equal(5,(await db.ProductoVariantes.SingleAsync()).Cantidad);
                var movimientos=await db.MovimientosInventario.ToListAsync();
                Assert.Equal(2,movimientos.Count);
                Assert.All(movimientos,m=>{Assert.Equal(venta.Id,m.VentaId);Assert.Equal(TipoMovimientoInventario.Salida,m.Tipo);Assert.NotNull(m.AlmacenId);});
                var cuenta=await db.MovimientosFinancieros.SingleAsync();
                Assert.Equal(EstadoMovimientoFinanciero.Pendiente,cuenta.Estado);
                Assert.Equal(factura.Total,cuenta.Monto);
                Assert.Equal(venta.Id,cuenta.VentaId);
                Assert.Equal(0,await db.FacturaPagos.CountAsync());
                await Assert.ThrowsAsync<BusinessRuleException>(()=>services.Ventas.AnularAsync(venta.Id,"QA"));
            }
            Console.WriteLine("QA_PEDIDO_FACTURA_MYSQL=PASS snapshot=244.25 quote=180.00 rollback=PASS concurrency=PASS physical=PASS tenant=PASS no_payment=PASS");
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
