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
public sealed class QaFn02P1VentaCobroMySqlTests
{
    [Fact]
    public async Task VentaDirecta_Emision_Y_Cobro_Comparten_Autoridad()
    {
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_fn02_p1_{Guid.NewGuid():N};User=root;Password=root;",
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



            async Task<(int Producto,int Variante)> SeedDirect(int tenant,string sku)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var p=new Producto { Nombre=sku,Precio=100m,Costo=30m,Cantidad=7 };
                db.Productos.Add(p);
                await db.SaveChangesAsync();
                var v=new ProductoVariante { ProductoId=p.Id,Sku=sku,Cantidad=7,Costo=30m,Precio=100m,EsTecnica=true };
                db.ProductoVariantes.Add(v);
                await db.SaveChangesAsync();
                return (p.Id,v.Id);
            }
            var pa=await SeedDirect(a,"QA-P1-A");
            var pb=await SeedDirect(b,"QA-P1-B");
            List<VentaDetalleInputDto> Lineas((int Producto,int Variante) p)=>new(){new(){
                ProductoId=p.Producto,ProductoVarianteId=p.Variante,Cantidad=2,PrecioUnitario=100m}};
            FacturaService Facturas(AppDbContext db,HttpContextAccessor auth)=>new(
                new FacturaRepository(db,scope.Object,auth),Mock.Of<IEmpresaConfiguracionService>(),
                new MovimientoFinancieroRepository(db,scope.Object),
                auditoria:new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance));
            async Task<int> Crear(int tenant,(int Producto,int Variante) p,bool borradorAnterior)
            {
                var auth=Authority(tenant);
                int id;
                await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                {
                    var ventas=Services(db,auth).Ventas;
                    foreach(var estado in new[]{"Pagado","Parcial","desconocido"})
                        await Assert.ThrowsAsync<BusinessRuleException>(()=>ventas.CreateAsync(new(){
                            MetodoPago="Efectivo",EnvioExonerado=true,MotivoExoneracionEnvio="QA retiro",EstadoPago=estado,Detalles=Lineas(p)}));
                    Assert.Empty(await db.Ventas.ToListAsync());
                    id=(await ventas.CreateAsync(new(){MetodoPago="Efectivo",EnvioExonerado=true,MotivoExoneracionEnvio="QA retiro",Detalles=Lineas(p)})).Id;
                    foreach(var estado in new[]{"Pagado","Parcial","desconocido"})
                        await Assert.ThrowsAsync<BusinessRuleException>(()=>ventas.UpdateAsync(id,new(){
                            MetodoPago="Efectivo",EnvioExonerado=true,MotivoExoneracionEnvio="QA retiro",EstadoPago=estado,Detalles=Lineas(p)}));
                }
                await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                {
                    var draft=await db.Ventas.SingleAsync(x=>x.Id==id);
                    Assert.Equal(EstadoPago.Pendiente,draft.EstadoPago);
                    Assert.Empty(await db.Facturas.ToListAsync());
                    Assert.Empty(await db.MovimientosFinancieros.ToListAsync());
                    if(borradorAnterior)
                    {
                        draft.EstadoPago=EstadoPago.Pagado;
                        await db.SaveChangesAsync();
                    }
                }
                await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                    await Services(db,auth).Ventas.ConfirmarAsync(id);
                return id;
            }
            var va=await Crear(a,pa,true);
            var vb=await Crear(b,pb,false);
            async Task<int> Comprobar(int tenant,int ventaId,string moneda,decimal pagado,int pagos,int activos,
                EstadoFactura estado,decimal saldo)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var venta=await db.Ventas.SingleAsync(x=>x.Id==ventaId);
                var f=await db.Facturas.Include(x=>x.Pagos).SingleAsync(x=>x.VentaId==ventaId);
                var m=await db.MovimientosFinancieros.SingleAsync(x=>x.VentaId==ventaId && x.EsAutomatico);
                Assert.Equal(venta.Total,f.Total);
                Assert.Equal(f.Total,m.Monto);
                Assert.Equal(moneda,f.Moneda);
                Assert.Equal(estado,f.Estado);
                Assert.Equal(pagado,f.TotalPagado);
                Assert.Equal(saldo,f.SaldoPendiente);
                Assert.Equal(pagos,f.Pagos.Count);
                Assert.Equal(activos,f.Pagos.Count(x=>!x.Anulado));
                Assert.Equal(pagado,f.Pagos.Where(x=>!x.Anulado).Sum(x=>x.Monto));
                Assert.Equal(pagado==0m?EstadoPago.Pendiente:saldo==0m?EstadoPago.Pagado:EstadoPago.Parcial,venta.EstadoPago);
                Assert.Equal(saldo==0m?EstadoMovimientoFinanciero.Pagado:EstadoMovimientoFinanciero.Pendiente,m.Estado);
                var resp=Assert.IsType<OkObjectResult>(await new CuentasPorCobrarController(Facturas(db,auth)).GetAll());
                var cxc=Assert.IsType<ApiResponse<List<FacturaDto>>>(resp.Value).Data!;
                if(saldo==0m) Assert.Empty(cxc);
                else
                {
                    var cuenta=Assert.Single(cxc);
                    Assert.Equal(f.Id,cuenta.Id);
                    Assert.Equal(saldo,cuenta.SaldoPendiente);
                    Assert.Equal(moneda,cuenta.Moneda);
                    Assert.Equal(f.FechaVencimiento,cuenta.FechaVencimiento);
                }
                return f.Id;
            }
            const decimal total=200m;
            var fa=await Comprobar(a,va,"HNL",0m,0,0,EstadoFactura.Emitida,total);
            var fb=await Comprobar(b,vb,"USD",0m,0,0,EstadoFactura.Emitida,total);
            RegistrarFacturaPagoDto Pago(decimal monto,decimal saldo)=>new(){
                ClaveIdempotencia=Guid.NewGuid().ToString("D"),Monto=monto,SaldoEsperado=saldo,MetodoPago="Efectivo"};
            async Task<FacturaDto> Cobrar(int tenant,int f,RegistrarFacturaPagoDto dto)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Facturas(db,auth).RegistrarPagoAsync(f,dto,actor,"fixture_factura");
            }
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Cobrar(b,fa,Pago(50m,total)));
            var parcial=Pago(50m,total);
            var primer=await Cobrar(a,fa,parcial);
            var replay=await Cobrar(a,fa,parcial);
            Assert.Equal(Assert.Single(primer.Pagos).Id,Assert.Single(replay.Pagos).Id);
            await Comprobar(a,va,"HNL",50m,1,1,EstadoFactura.ParcialmentePagada,150m);
            async Task<FacturaDto?> Competir(RegistrarFacturaPagoDto dto)
            {
                try { return await Cobrar(a,fa,dto); }
                catch(BusinessRuleException e) when(e.Message=="La factura ya se encuentra pagada.") { return null; }
                catch(ConflictException e) when(e.Message.StartsWith("El saldo cambió",StringComparison.Ordinal)) { return null; }
            }
            var carrera=await Task.WhenAll(Competir(Pago(150m,150m)),Competir(Pago(150m,150m)));
            var ganador=Assert.Single(carrera.OfType<FacturaDto>());
            await Comprobar(a,va,"HNL",total,2,2,EstadoFactura.Pagada,0m);
            var final=Assert.Single(ganador.Pagos.Where(x=>x.Monto==150m));
            async Task Anular(int pago)
            {
                var aa=Authority(a);
                await using var db=new AppDbContext(options,httpContextAccessor:aa);
                await Facturas(db,aa).AnularPagoAsync(fa,pago,new(){Motivo="QA deshacer cobro interno"},actor,"fixture_factura");
            }
            await Anular(final.Id);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Anular(final.Id));
            await Comprobar(a,va,"HNL",50m,2,1,EstadoFactura.ParcialmentePagada,150m);
            var aa=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:aa))
            {
                // A dated invoice fixture, without inventing payment terms at issuance.
                var f=await db.Facturas.SingleAsync(x=>x.Id==fa);
                f.FechaVencimiento=DateTime.UtcNow.AddDays(-1);
                await db.SaveChangesAsync();
            }
            await Anular(Assert.Single(primer.Pagos).Id);
            await Comprobar(a,va,"HNL",0m,2,0,EstadoFactura.Vencida,total);
            await Cobrar(b,fb,Pago(total,total));
            await Comprobar(b,vb,"USD",total,1,1,EstadoFactura.Pagada,0m);
            Console.WriteLine("QA_FN02_P1_DIRECTA=PASS factura_pago_cxc sentencia=contado_credito_interno moneda=HNL_USD");
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
