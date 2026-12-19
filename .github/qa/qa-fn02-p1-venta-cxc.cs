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


            int producto, variante;
            var aa=Authority(a);
            await using (var db=new AppDbContext(options,httpContextAccessor:aa))
            {
                var p=new Producto { Nombre="QA venta cobro",Precio=100m,Costo=30m,Cantidad=7 };
                db.Productos.Add(p);
                await db.SaveChangesAsync();
                producto=p.Id;
                var v=new ProductoVariante { ProductoId=producto,Sku="QA-P1-DIRECTA",Cantidad=7,Costo=30m,Precio=100m,EsTecnica=true };
                db.ProductoVariantes.Add(v);
                await db.SaveChangesAsync();
                variante=v.Id;
            }
            List<VentaDetalleInputDto> Lineas()=>new(){new(){ProductoId=producto,ProductoVarianteId=variante,Cantidad=2,PrecioUnitario=100m}};
            int id;
            await using(var db=new AppDbContext(options,httpContextAccessor:aa))
            {
                var ventas=Services(db,aa).Ventas;
                id=(await ventas.CreateAsync(new(){MetodoPago="Efectivo",EnvioExonerado=true,MotivoExoneracionEnvio="QA retiro",EstadoPago="Pagado",Detalles=Lineas()})).Id;
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:aa))
                await Services(db,aa).Ventas.ConfirmarAsync(id);
            await using(var db=new AppDbContext(options,httpContextAccessor:aa))
            {
                var v=await db.Ventas.SingleAsync(x=>x.Id==id);
                var f=await db.Facturas.Include(x=>x.Pagos).SingleAsync(x=>x.VentaId==id);
                var m=await db.MovimientosFinancieros.SingleAsync(x=>x.VentaId==id&&x.EsAutomatico);
                Assert.Equal(EstadoPago.Pagado,v.EstadoPago);
                Assert.Equal(EstadoMovimientoFinanciero.Pagado,m.Estado);
                Assert.Equal(EstadoFactura.Emitida,f.Estado);
                Assert.True(f.Total>0);
                Assert.Equal(f.Total,f.SaldoPendiente);
                Assert.Equal(0m,f.TotalPagado);
                Assert.Empty(f.Pagos);
                var facturaService=new FacturaService(new FacturaRepository(db,scope.Object,aa),
                    Mock.Of<IEmpresaConfiguracionService>(),new MovimientoFinancieroRepository(db,scope.Object));
                var resp=Assert.IsType<OkObjectResult>(await new CuentasPorCobrarController(facturaService).GetAll());
                var items=Assert.IsType<ApiResponse<List<FacturaDto>>>(resp.Value).Data!;
                Assert.Contains(items, x=>x.Id==f.Id && x.SaldoPendiente==f.Total);
                Console.WriteLine("QA_FN02_P1_BRECHA_REPRODUCIDA venta=Pagado ingreso=Pagado factura=Emitida cxc=Total pagos=0");
            }
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
