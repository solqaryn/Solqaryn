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
public sealed class QaFn02P2DevolucionFisicaDiagnosticoTests
{
    [Fact]
    public async Task DevolucionDirecta_Documental_No_Reingresa_Stock_Ni_Kardex()
    {
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_fn02_p2_diag_{Guid.NewGuid():N};User=root;Password=root;",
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



            int productoId, varianteId, ventaId;
            var auth=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var producto=new Producto { Nombre="QA devolución cliente", Precio=100m, Costo=30m, Cantidad=7 };
                db.Productos.Add(producto);
                await db.SaveChangesAsync();
                productoId=producto.Id;
                var variante=new ProductoVariante { ProductoId=productoId, Sku="QA-P2-DEV", Cantidad=7,
                    Costo=30m, Precio=100m, EsTecnica=true };
                db.ProductoVariantes.Add(variante);
                await db.SaveChangesAsync();
                varianteId=variante.Id;
                var ventas=Services(db,auth).Ventas;
                ventaId=(await ventas.CreateAsync(new(){MetodoPago="Efectivo",EnvioExonerado=true,
                    MotivoExoneracionEnvio="QA retiro",Detalles=new(){new(){ProductoId=productoId,
                        ProductoVarianteId=varianteId,Cantidad=2,PrecioUnitario=100m}}})).Id;
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                await Services(db,auth).Ventas.ConfirmarAsync(ventaId);
            int facturaId,lineaId;
            decimal saldo;
            int kardexAntes;
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var v=await db.Ventas.Include(x=>x.Detalles).SingleAsync(x=>x.Id==ventaId);
                lineaId=Assert.Single(v.Detalles).Id;
                var factura=await db.Facturas.SingleAsync(x=>x.VentaId==ventaId);
                facturaId=factura.Id;
                saldo=factura.SaldoPendiente;
                Assert.Equal(5,(await db.ProductoVariantes.SingleAsync(x=>x.Id==varianteId)).Cantidad);
                kardexAntes=await db.MovimientosInventario.CountAsync(x=>x.ProductoId==productoId);
                Assert.True(kardexAntes>0);
            }
            int id;
            DevolucionClienteService Servicio(AppDbContext db,HttpContextAccessor context)=>new(
                new DevolucionClienteRepository(db,scope.Object),new VentaRepository(db,current.Object,scope.Object),
                new FacturaRepository(db,scope.Object,context),
                new AuditoriaService(new AuditoriaRepository(db),current.Object,context,NullLogger<AuditoriaService>.Instance),
                current.Object,new UnitOfWork(db),new ReservaInventarioRepository(db));
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var svc=Servicio(db,auth);
                id=(await svc.CrearAsync(new(){VentaId=ventaId,FacturaId=facturaId,Detalles=new(){
                    new(){VentaDetalleId=lineaId,Cantidad=1,Resolucion=TipoResolucionDevolucionCliente.Cambio}
                }},"qa-fn02-p2-baseline")).Id;
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                Assert.Equal(EstadoDevolucionCliente.Confirmada,(await Servicio(db,auth).ConfirmarAsync(id)).Estado);
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                Assert.Equal(5,(await db.ProductoVariantes.SingleAsync(x=>x.Id==varianteId)).Cantidad);
                Assert.Equal(kardexAntes,await db.MovimientosInventario.CountAsync(x=>x.ProductoId==productoId));
                Assert.Equal(saldo,(await db.Facturas.SingleAsync(x=>x.Id==facturaId)).SaldoPendiente);
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                Assert.Equal(EstadoDevolucionCliente.Anulada,(await Servicio(db,auth).AnularAsync(id,"QA reversión documental")).Estado);
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                Assert.Equal(5,(await db.ProductoVariantes.SingleAsync(x=>x.Id==varianteId)).Cantidad);
                Assert.Equal(kardexAntes,await db.MovimientosInventario.CountAsync(x=>x.ProductoId==productoId));
            }
            Console.WriteLine("QA_FN02_P2_BASELINE=DOCUMENTAL_SIN_REINGRESO_SIN_CAMBIO_KARDEX");
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
