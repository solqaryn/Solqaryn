using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Common;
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
public sealed class QaCheckoutPedidoCobroIntegralMySqlTests
{
    [Fact]
    public async Task Checkout_Pedido_Reserva_Factura_Cobro_MismaOperacion_A_B()
    {
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_checkout_integral_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int a, b, actor, rol;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                await QaCommercialOwnershipV4.VerifyPhysicalAsync(setup);
                var ea = new Empresa("QA integral A");
                ea.ActualizarIdentidadLegal("QA-A", "Dirección A", null, null);
                var eb = new Empresa("QA integral B");
                eb.ActualizarIdentidadLegal("QA-B", "Dirección B", null, null);
                setup.AddRange(ea, eb);
                var role = new Rol { Nombre="Fixture factura", NombreNormalizado="FIXTURE_FACTURA", EsAdministrador=true };
                setup.Roles.Add(role);
                await setup.SaveChangesAsync();
                a=ea.Id; b=eb.Id; rol=role.Id;
                var user = new Usuario { NombreUsuario="fixture_factura", NombreCompleto="QA factura", PasswordHash="unused", RolId=rol };
                setup.Usuarios.Add(user);
                setup.AddRange(new ConfigEmpresa(a) { Moneda="HNL" }, new ConfigEmpresa(b) { Moneda="HNL" });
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

            // Isolated MySQL, actual controller and services. Only the already
            // resolved HTTP authority/current actor and unused external storage
            // are test doubles; no document or payment is inserted by the fixture.
            int product, variant, warehouse, taxId, incId;
            await using (var db=new AppDbContext(options,httpContextAccessor:Authority(a)))
            {
                var cfg=await db.EmpresaConfiguraciones.SingleOrDefaultAsync(x=>x.Activa);
                if(cfg is null) db.EmpresaConfiguraciones.Add(new EmpresaConfiguracion { Moneda="HNL", NombreComercial="QA integral A" });
                else { cfg.Moneda="HNL"; cfg.NombreComercial="QA integral A"; }
                var p=new Producto { Nombre="QA integral SKU",Precio=100m,Costo=30m,Cantidad=8,Activo=true };
                var suc=new Sucursal { EmpresaId=a,Codigo="QA-INT-S",Nombre="QA integral",Activa=true };
                db.AddRange(p,suc);
                await db.SaveChangesAsync();
                var v=new ProductoVariante { ProductoId=p.Id,Sku="QA-INT-SKU",Cantidad=8,Costo=30m,Precio=100m,EsTecnica=true,Activo=true };
                var w=new Almacen { SucursalId=suc.Id,Codigo="QA-INT-W",Nombre="QA integral",Tipo=TipoAlmacen.Bodega,Activo=true };
                db.AddRange(v,w);
                await db.SaveChangesAsync();
                var e=new ExistenciaVariante { ProductoVarianteId=v.Id,AlmacenId=w.Id };
                e.EstablecerStocks(8,0,0,0,null);
                var tax=new Impuesto { Nombre="QA integral adicional",Codigo="QA-INT-ADD",Tipo=TipoImpuesto.Porcentaje,Tasa=15m,Acumulativo=true,Prioridad=1,
                    Operaciones={new ImpuestoOperacion { Operacion=OperacionImpuesto.Venta }} };
                var inc=new Impuesto { Nombre="QA integral incluido",Codigo="QA-INT-INC",Tipo=TipoImpuesto.Porcentaje,Tasa=10m,IncluidoEnPrecio=true,Acumulativo=true,Prioridad=2,
                    Operaciones={new ImpuestoOperacion { Operacion=OperacionImpuesto.Venta }} };
                db.AddRange(e,tax,inc,new Descuento { Nombre="QA integral promoción",Tipo=TipoDescuento.Porcentaje,Valor=10m,Activo=true },
                    new CostoEnvio { Nombre="QA integral envío",Departamento="QA-INT-D",Ciudad="QA-INT-C",Monto=37.25m,Activo=true });
                await db.SaveChangesAsync();
                product=p.Id; variant=v.Id; warehouse=w.Id; taxId=tax.Id; incId=inc.Id;
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:Authority(b)))
            {
                db.Impuestos.Add(new Impuesto { Nombre="QA integral B",Codigo="QA-INT-B",Tipo=TipoImpuesto.Porcentaje,Tasa=99m,
                    Operaciones={new ImpuestoOperacion { Operacion=OperacionImpuesto.Venta }} });
                await db.SaveChangesAsync();
            }

            HttpContextAccessor Public(int tenant,string path,string method,string? key=null)
            {
                var ctx=new DefaultHttpContext();
                ctx.Items[AppDbContext.PublicStoreTenantItemKey]=tenant;
                ctx.Request.Path=path;
                ctx.Request.Method=method;
                if(key is not null) ctx.Request.Headers["X-Storefront-Order-Key"]=key;
                return new HttpContextAccessor { HttpContext=ctx };
            }
            CheckoutTiendaService Checkout(AppDbContext db,HttpContextAccessor auth)
            {
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance);
                var descuentos=new DescuentoRepository(db);
                var envio=new CostoEnvioRepository(db);
                return new CheckoutTiendaService(
                    new ProductoService(new ProductoRepository(db),Mock.Of<ICategoriaRepository>(),Mock.Of<IImageStorageService>(),current.Object,audit),
                    new PromocionPublicaService(descuentos),new InventarioPublicoService(new ExistenciaVarianteRepository(db)),
                    new CostoEnvioService(envio,current.Object,audit),new CalculoService(descuentos,new ImpuestoRepository(db),envio));
            }
            var request=new ValidarCheckoutTiendaDto { Items=new(){new(){ProductoId=product,ProductoVarianteId=variant,Unidades=2}},
                Envio=new(){Departamento="QA-INT-D",Ciudad="QA-INT-C"} };
            CheckoutTiendaValidadoDto quote;
            var quoteAuth=Public(a,"/tienda/checkout/validar","POST");
            await using(var db=new AppDbContext(options,httpContextAccessor:quoteAuth))
            {
                quote=(await Checkout(db,quoteAuth).ValidarAsync(request)).Datos!;
                Assert.NotNull(quote);
                Assert.Equal(180m,quote.Subtotal);
                Assert.Equal(37.25m,quote.CostoEnvio);
                Assert.Equal(244.25m,quote.Total);
                Assert.Equal(20m,quote.Fiscal!.TotalDescuento);
                Assert.Equal(27m,quote.Fiscal.ImpuestoAdicional);
                Assert.Equal(18.18m,quote.Fiscal.ImpuestoIncluido);
                Assert.Equal(new[]{taxId,incId}.OrderBy(x=>x),quote.Fiscal.Impuestos.Select(x=>x.ImpuestoId).OrderBy(x=>x));
            }
            var contacto=await QaGeo01CatalogoMySqlTests.PrepararTelefonoCheckoutAsync(options);
            var dto=new CrearPedidoCheckoutDto {
                Nombre="Invitado QA integral",Telefono="+7721234567",TelefonoEntrada=contacto,Correo="integral@example.invalid",Notas="QA sintético, sin entrega externa",
                Checkout=request,SubtotalEsperado=180m,EnvioEsperado=37.25m,MonedaEsperada="HNL",HuellaFiscalEsperada=quote.HuellaFiscal,
                TotalEsperado=244.25m,LineasEsperadas=new(){new(){ProductoId=product,ProductoVarianteId=variant,Unidades=2,PrecioUnitario=90m}}
            };
            var key=new string('a',64);
            async Task<IActionResult> PublicOrder(int tenant,string? capability,int? id=null)
            {
                var path="/tienda/cuenta/pedidos/checkout"+(id.HasValue?"/"+id.Value:"");
                var auth=Public(tenant,path,id.HasValue?"GET":"POST",capability);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var resolver=new TipoClientePredeterminadoResolver(new TipoClienteRepository(db),NullLogger<TipoClientePredeterminadoResolver>.Instance);
                var controller=new TiendaCuentaController(db,resolver,new ContactoTelefonicoService(db)){ControllerContext=new ControllerContext{HttpContext=auth.HttpContext!}};
                return id.HasValue?await controller.PedidoCheckout(id.Value,default):await controller.CrearPedidoCheckout(dto,Checkout(db,auth),default);
            }
            var first=Assert.IsType<ObjectResult>(await PublicOrder(a,key));
            Assert.Equal(201,first.StatusCode);
            var receipt=Assert.IsType<ApiResponse<TiendaPedidoCuentaDto>>(first.Value).Data!;
            var oid=receipt.Id;
            Assert.Equal("Borrador",receipt.Estado);
            Assert.Equal(244.25m,receipt.Total);
            var duplicate=Assert.IsType<ApiResponse<TiendaPedidoCuentaDto>>(Assert.IsType<OkObjectResult>(await PublicOrder(a,key)).Value).Data!;
            Assert.Equal(oid,duplicate.Id);
            Assert.IsType<UnauthorizedObjectResult>(await PublicOrder(a,null,oid));
            Assert.IsType<NotFoundObjectResult>(await PublicOrder(b,key,oid));
            Assert.IsType<NotFoundObjectResult>(await PublicOrder(a,new string('b',64),oid));
            int client;
            string? snapshot;
            await using(var db=new AppDbContext(options,httpContextAccessor:Authority(a)))
            {
                var order=await db.Set<PedidoVenta>().Include(x=>x.Detalles).SingleAsync();
                Assert.Equal(oid,order.Id);
                Assert.Null(order.CotizacionId);
                Assert.Equal(244.25m,order.Total);
                Assert.Equal(product,Assert.Single(order.Detalles).ProductoId);
                Assert.Equal(variant,Assert.Single(order.Detalles).ProductoVarianteId);
                client=order.ClienteId; snapshot=order.EntregaCheckoutJson;
                Assert.False(string.IsNullOrWhiteSpace(snapshot));
                Assert.Empty(await db.Ventas.ToListAsync());
                Assert.Empty(await db.Facturas.ToListAsync());
                Assert.Equal(8,await db.ExistenciasVariante.SumAsync(x=>x.StockFisico));
                Assert.Equal(0,await db.ExistenciasVariante.SumAsync(x=>x.StockReservado));
            }
            var invoiceRequest=new FacturarPedidoVentaDto {MetodoPago="Efectivo",TotalEsperado=244.25m};
            async Task<VentaDto> Convert(int tenant,FacturarPedidoVentaDto request)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Services(db,auth).Ventas.FacturarPedidoAsync(oid,request);
            }
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Convert(a,invoiceRequest));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Convert(b,invoiceRequest));
            var authA=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authA))
            {
                await Services(db,authA).Pedidos.ConfirmarAsync(oid,new ConfirmarPedidoVentaDto {
                    Asignaciones=new List<AsignacionReservaPedidoDto>{new(){ProductoVarianteId=variant,AlmacenId=warehouse,Cantidad=2}}});
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:Authority(a)))
            {
                var reserve=await db.Set<ReservaInventario>().Include(x=>x.Detalles).SingleAsync();
                Assert.Equal(oid,reserve.PedidoVentaId);
                Assert.Equal(EstadoReservaInventario.Activa,reserve.Estado);
                Assert.Null(reserve.VentaId);
                Assert.Equal(2,Assert.Single(reserve.Detalles).CantidadReservada);
                Assert.Equal(8,await db.ExistenciasVariante.SumAsync(x=>x.StockFisico));
                Assert.Equal(2,await db.ExistenciasVariante.SumAsync(x=>x.StockReservado));
                // Change an isolated tax rule after acceptance; invoice must keep the snapshot.
                (await db.Impuestos.SingleAsync(x=>x.Id==taxId)).Tasa=20m;
                await db.SaveChangesAsync();
            }
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Convert(a,new(){MetodoPago="Efectivo",TotalEsperado=253.25m}));
            var sales=await Task.WhenAll(Convert(a,invoiceRequest),Convert(a,invoiceRequest));
            Assert.Equal(sales[0].Id,sales[1].Id);
            Assert.Equal(sales[0].FacturaId,sales[1].FacturaId);
            Assert.NotNull(sales[0].FacturaId);
            var saleId=sales[0].Id; var invoiceId=sales[0].FacturaId!.Value;
            Assert.Equal(244.25m,sales[0].Total);
            FacturaService Payments(AppDbContext db,HttpContextAccessor auth)
                =>new FacturaService(new FacturaRepository(db,scope.Object,auth),Mock.Of<IEmpresaConfiguracionService>(),
                    new MovimientoFinancieroRepository(db,scope.Object),
                    auditoria:new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance));
            async Task<FacturaDto> Apply(int tenant,RegistrarFacturaPagoDto payment)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Payments(db,auth).RegistrarPagoAsync(invoiceId,payment,actor,"fixture_factura");
            }
            async Task<FacturaDto?> Recover(int tenant,string paymentKey)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Payments(db,auth).RecuperarPagoAsync(invoiceId,paymentKey);
            }
            async Task Verify(decimal paid,int count)
            {
                var auth=Authority(a);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var order=await db.Set<PedidoVenta>().SingleAsync();
                Assert.Equal(oid,order.Id);
                Assert.Equal(client,order.ClienteId);
                Assert.Equal(snapshot,order.EntregaCheckoutJson);
                var view=await Services(db,auth).Pedidos.GetByIdAsync(oid);
                Assert.True(view.Facturado);
                Assert.Equal(saleId,view.VentaId);
                Assert.Equal(invoiceId,view.FacturaId);
                var sale=await db.Ventas.SingleAsync();
                var invoice=await db.Facturas.Include(x=>x.Detalles).Include(x=>x.Pagos).SingleAsync();
                Assert.Equal(saleId,sale.Id);
                Assert.Equal(client,sale.ClienteId);
                Assert.Equal(invoiceId,invoice.Id);
                Assert.Equal(saleId,invoice.VentaId);
                Assert.Equal("PED-"+oid,invoice.Referencia);
                Assert.Equal("HNL",invoice.Moneda);
                Assert.Equal(244.25m,sale.Total);
                Assert.Equal(244.25m,invoice.Total);
                Assert.Equal(20m,invoice.Descuento);
                Assert.Equal(45.18m,invoice.Impuesto);
                Assert.Equal(37.25m,invoice.CostoEnvio);
                Assert.Equal(invoice.Total,invoice.Detalles.Sum(x=>x.TotalLinea)+invoice.CostoEnvio);
                Assert.Equal(15m,(await db.VentaImpuestos.SingleAsync(x=>x.ImpuestoId==taxId)).TasaSnapshot);
                Assert.Equal(10m,(await db.VentaImpuestos.SingleAsync(x=>x.ImpuestoId==incId)).TasaSnapshot);
                Assert.Equal(2,await db.HistorialAplicacionImpuestos.CountAsync());
                Assert.Equal(paid,invoice.TotalPagado);
                Assert.Equal(244.25m-paid,invoice.SaldoPendiente);
                Assert.Equal(paid==244.25m?EstadoFactura.Pagada:paid==0?EstadoFactura.Emitida:EstadoFactura.ParcialmentePagada,invoice.Estado);
                Assert.Equal(paid==244.25m?EstadoPago.Pagado:paid==0?EstadoPago.Pendiente:EstadoPago.Parcial,sale.EstadoPago);
                Assert.Equal(count,invoice.Pagos.Count);
                Assert.Equal(count,invoice.Pagos.Select(x=>x.ClaveIdempotenciaHash).Distinct().Count());
                Assert.Equal(paid,invoice.Pagos.Where(x=>!x.Anulado).Sum(x=>x.Monto));
                Assert.All(invoice.Pagos,x=>{Assert.False(x.Anulado);Assert.Equal(64,x.ClaveIdempotenciaHash!.Length);Assert.Equal(64,x.HuellaSolicitud!.Length);});
                var reserve=await db.Set<ReservaInventario>().Include(x=>x.Detalles).SingleAsync();
                Assert.Equal(oid,reserve.PedidoVentaId);
                Assert.Equal(saleId,reserve.VentaId);
                Assert.Equal(EstadoReservaInventario.Consumida,reserve.Estado);
                Assert.Equal(2,Assert.Single(reserve.Detalles).CantidadConsumida);
                Assert.Equal(6,await db.ExistenciasVariante.SumAsync(x=>x.StockFisico));
                Assert.Equal(0,await db.ExistenciasVariante.SumAsync(x=>x.StockReservado));
                Assert.Equal(6,(await db.Productos.SingleAsync()).Cantidad);
                Assert.Equal(6,(await db.ProductoVariantes.SingleAsync()).Cantidad);
                var kardex=await db.MovimientosInventario.SingleAsync();
                Assert.Equal(saleId,kardex.VentaId);
                Assert.Equal(TipoMovimientoInventario.Salida,kardex.Tipo);
                Assert.Equal(2,kardex.Cantidad);
                var ledger=await db.MovimientosFinancieros.SingleAsync();
                Assert.Equal(saleId,ledger.VentaId);
                Assert.Equal(244.25m,ledger.Monto);
                Assert.Equal(paid==244.25m?EstadoMovimientoFinanciero.Pagado:EstadoMovimientoFinanciero.Pendiente,ledger.Estado);
                Assert.Equal(count,await db.RegistrosAuditoria.CountAsync(x=>x.EmpresaId==a&&x.Modulo==ModuloSistema.Facturacion&&x.Accion==AccionPermiso.Aplicar&&x.ReferenciaId==invoiceId));
            }
            await Verify(0m,0);
            var partialKey=Guid.NewGuid().ToString("D");
            RegistrarFacturaPagoDto Payment(string k,decimal m,decimal balance)=>new(){ClaveIdempotencia=k,Monto=m,SaldoEsperado=balance,MetodoPago="Efectivo"};
            var same=await Task.WhenAll(Apply(a,Payment(partialKey,100m,244.25m)),Apply(a,Payment(partialKey,100m,244.25m)));
            Assert.All(same,x=>Assert.Equal(100m,x.TotalPagado));
            Assert.Equal(100m,(await Recover(a,partialKey))!.TotalPagado);
            await Assert.ThrowsAsync<ConflictException>(()=>Apply(a,Payment(partialKey,101m,244.25m)));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Apply(b,Payment(partialKey,100m,244.25m)));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Recover(b,partialKey));
            await Verify(100m,1);
            var finalKey=Guid.NewGuid().ToString("D");
            Assert.Equal(244.25m,(await Apply(a,Payment(finalKey,144.25m,144.25m))).TotalPagado);
            Assert.Equal(244.25m,(await Apply(a,Payment(finalKey,144.25m,144.25m))).TotalPagado);
            await Verify(244.25m,2);
            await using(var db=new AppDbContext(options,httpContextAccessor:Authority(b)))
            {
                Assert.Empty(await db.Set<PedidoVenta>().ToListAsync());
                Assert.Empty(await db.Ventas.ToListAsync());
                Assert.Empty(await db.Facturas.ToListAsync());
                Assert.Empty(await db.FacturaPagos.ToListAsync());
            }
            Console.WriteLine("QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_MYSQL=PASS total=244.25 payments=2 balance=0 existencias=6 isolation=PASS");
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
