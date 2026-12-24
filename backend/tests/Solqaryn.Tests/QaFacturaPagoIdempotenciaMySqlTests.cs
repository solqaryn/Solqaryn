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
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaFacturaPagoIdempotenciaMySqlTests
{
    [Fact]
    public async Task Cobro_Concurrente_Replay_Conflicto_Rollback_Y_Aislamiento()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_cobros_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int a, b, actor, rol;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var ea = new Empresa("QA cobros A");
                var eb = new Empresa("QA cobros B");
                var role = new Rol { Nombre="Fixture cobros", NombreNormalizado="FIXTURE_COBROS", EsAdministrador=true };
                setup.AddRange(ea, eb, role);
                await setup.SaveChangesAsync();
                a=ea.Id; b=eb.Id; rol=role.Id;
                var user = new Usuario { NombreUsuario="fixture_cobros", NombreCompleto="QA cobros", PasswordHash="unused", RolId=rol };
                setup.Usuarios.Add(user);
                setup.AddRange(new ConfigEmpresa(a) { Moneda="HNL" }, new ConfigEmpresa(b) { Moneda="HNL" });
                await setup.SaveChangesAsync();
                actor=user.Id;
                await using var tx=await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b);
                await tx.CommitAsync();
            }
            HttpContextAccessor Authority(int tenant)
            {
                var accessor=new HttpContextAccessor { HttpContext=new DefaultHttpContext() };
                accessor.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=tenant;
                return accessor;
            }
            var scope=new Mock<IUsuarioScopeService>();
            scope.Setup(x=>x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(actor,rol,"Fixture",true));
            var current=new Mock<ICurrentUserService>();
            current.SetupGet(x=>x.UsuarioId).Returns(actor);
            current.SetupGet(x=>x.NombreUsuario).Returns("fixture_cobros");
            current.SetupGet(x=>x.NombreCompleto).Returns("QA cobros");
            current.SetupGet(x=>x.RolId).Returns(rol);
            current.SetupGet(x=>x.EstaAutenticado).Returns(true);

            async Task<int> Seed(int tenant,string sufijo = "")
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var tipo=await db.TipoClientes.SingleAsync(x=>x.EsPredeterminado);
                var cliente=new Cliente { Nombre="Cliente QA "+tenant,TipoClienteId=tipo.Id };
                db.Clientes.Add(cliente);
                await db.SaveChangesAsync();
                var metodo=await new FacturaRepository(db,scope.Object,auth).GetMetodoPagoPorCodigoONombreAsync("Efectivo")
                    ?? throw new InvalidOperationException("No hay catálogo de pago QA.");
                var venta=new Venta { NumeroVenta="QA-V-"+tenant+sufijo,ClienteId=cliente.Id,ClienteNombre=cliente.Nombre,
                    Estado=EstadoDocumento.Confirmada,EstadoPago=EstadoPago.Pendiente,MetodoPagoId=metodo.Id,
                    MetodoPago=MetodoPago.Efectivo,Total=300m,Subtotal=300m,ImporteBruto=300m,CreadoPorUsuarioId=actor };
                var producto = new Producto { Nombre="Producto QA cobro "+tenant, Precio=300m, Costo=100m, Cantidad=5 };
                db.Productos.Add(producto);
                await db.SaveChangesAsync();
                venta.Detalles.Add(new VentaDetalle { ProductoId=producto.Id, Cantidad=1, PrecioUnitario=300m,
                    Subtotal=300m, CostoUnitarioSnapshot=100m, ProductoNombreSnapshot=producto.Nombre });
                db.Ventas.Add(venta);
                await db.SaveChangesAsync();
                var factura=new Factura { VentaId=venta.Id,NumeroFactura="QA-F-"+tenant+sufijo,EmpresaNombre="QA cobros",
                    ClienteNombre=cliente.Nombre,Estado=EstadoFactura.Emitida,Moneda="HNL",Total=300m,
                    SaldoPendiente=300m,Subtotal=300m,ImporteBruto=300m,VendedorUsuarioId=actor,
                    VendedorNombreUsuario="QA cobros",GeneradaPorUsuarioId=actor };
                db.Facturas.Add(factura);
                db.MovimientosFinancieros.Add(new MovimientoFinanciero { VentaId=venta.Id,ReferenciaId=venta.Id,
                    ModuloOrigen="Venta",Tipo=TipoMovimientoFinanciero.Ingreso,Categoria=CategoriaMovimientoFinanciero.Venta,
                    Estado=EstadoMovimientoFinanciero.Pendiente,EsAutomatico=true,Concepto="QA cobros",Monto=300m });
                await db.SaveChangesAsync();
                return factura.Id;
            }
            FacturaService Service(AppDbContext db,HttpContextAccessor auth,bool failAudit=false)
            {
                IAuditoriaService audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance);
                if(failAudit)
                {
                    var failed=new Mock<IAuditoriaService>();
                    failed.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),
                        It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                        .ThrowsAsync(new InvalidOperationException("QA rollback audit"));
                    audit=failed.Object;
                }
                return new FacturaService(new FacturaRepository(db,scope.Object,auth),Mock.Of<IEmpresaConfiguracionService>(),
                    new MovimientoFinancieroRepository(db,scope.Object),auditoria:audit);
            }
            var fa=await Seed(a);
            var fb=await Seed(b);
            RegistrarFacturaPagoDto Request(string key,decimal monto,decimal? saldo=null)=>new()
                { ClaveIdempotencia=key,Monto=monto,SaldoEsperado=saldo,MetodoPago="Efectivo" };
            string Key()=>Guid.NewGuid().ToString("D");
            async Task<FacturaDto> Apply(int tenant,int invoice,RegistrarFacturaPagoDto dto,bool failAudit=false)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Service(db,auth,failAudit).RegistrarPagoAsync(invoice,dto,actor,"fixture_cobros");
            }
            async Task<FacturaDto?> Recover(int tenant,int invoice,string key)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                return await Service(db,auth).RecuperarPagoAsync(invoice,key);
            }
            async Task Check(int tenant,int invoice,decimal total,int count,int active,EstadoMovimientoFinanciero estado,int auditCount)
            {
                var auth=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:auth);
                var f=await db.Facturas.Include(x=>x.Pagos).Include(x=>x.Venta).SingleAsync(x=>x.Id==invoice);
                Assert.Equal(total,f.TotalPagado);
                Assert.Equal(300m-total,f.SaldoPendiente);
                Assert.Equal(count,f.Pagos.Count);
                Assert.Equal(active,f.Pagos.Count(p=>!p.Anulado));
                Assert.Equal(total,f.Pagos.Where(p=>!p.Anulado).Sum(p=>p.Monto));
                Assert.Equal(count,f.Pagos.Select(p=>p.ClaveIdempotenciaHash).Distinct().Count());
                Assert.All(f.Pagos,p=>{Assert.Equal(64,p.ClaveIdempotenciaHash!.Length);Assert.Equal(64,p.HuellaSolicitud!.Length);});
                Assert.Equal(total==300m?EstadoFactura.Pagada:total==0m?EstadoFactura.Emitida:EstadoFactura.ParcialmentePagada,f.Estado);
                Assert.Equal(total==300m?EstadoPago.Pagado:total==0m?EstadoPago.Pendiente:EstadoPago.Parcial,f.Venta!.EstadoPago);
                var mov=await db.MovimientosFinancieros.SingleAsync(m=>m.VentaId==f.VentaId && m.EsAutomatico);
                Assert.Equal(estado,mov.Estado);
                Assert.Equal(300m,mov.Monto);
                Assert.Equal(auditCount,await db.RegistrosAuditoria.CountAsync(x=>x.EmpresaId==tenant &&
                    x.Modulo==ModuloSistema.Facturacion && x.Accion==AccionPermiso.Aplicar && x.ReferenciaId==invoice));
            }
            // Un método sólo de B no se puede usar para cobrar la factura de A.
            var authCatalogoB = Authority(b);
            await using (var db = new AppDbContext(options, httpContextAccessor: authCatalogoB))
            {
                var metodo = new Solqaryn.Domain.Entities.Catalogos.MetodoPago
                {
                    Codigo = "QA-SOLO-B", Nombre = "Método de prueba B", Tipo = "Otro", Activo = true
                };
                db.Add(metodo);
                await db.SaveChangesAsync();
                Assert.Equal(b, db.Entry(metodo).Property<int?>("EmpresaId").CurrentValue);
                Assert.NotNull(await new FacturaRepository(db, scope.Object, authCatalogoB)
                    .GetMetodoPagoPorCodigoONombreAsync("QA-SOLO-B"));
            }
            var authCatalogoA = Authority(a);
            await using (var db = new AppDbContext(options, httpContextAccessor: authCatalogoA))
                Assert.Null(await new FacturaRepository(db, scope.Object, authCatalogoA)
                    .GetMetodoPagoPorCodigoONombreAsync("QA-SOLO-B"));

            foreach (var metodo in new string?[] { null, "", "   ", "QA-SOLO-B", "QA-INEXISTENTE" })
            {
                var solicitud = new RegistrarFacturaPagoDto { ClaveIdempotencia = Key(), Monto = 1m, MetodoPago = metodo };
                await Assert.ThrowsAsync<BusinessRuleException>(() => Apply(a, fa, solicitud));
                await Check(a, fa, 0m, 0, 0, EstadoMovimientoFinanciero.Pendiente, 0);
                await Check(b, fb, 0m, 0, 0, EstadoMovimientoFinanciero.Pendiente, 0);
            }

            // Actual shared repository callers must retain the existing invoice graph.
            // Both operations used to fail after GetByIdAsync became no-tracking.
            int ventaA, detalleA;
            var authRead=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authRead))
            {
                var repoFacturas=new FacturaRepository(db,scope.Object,authRead);
                var original=await repoFacturas.GetByIdAsync(fa);
                Assert.NotNull(original);
                Assert.Equal(EntityState.Unchanged,db.Entry(original!).State);
                ventaA=original.VentaId;
                detalleA=await db.VentaDetalles.Where(d=>d.VentaId==ventaA).Select(d=>d.Id).SingleAsync();
            }
            var authReturn=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authReturn))
            {
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,authReturn,NullLogger<AuditoriaService>.Instance);
                var devoluciones=new DevolucionClienteService(new DevolucionClienteRepository(db,scope.Object),
                    new VentaRepository(db,current.Object,scope.Object),new FacturaRepository(db,scope.Object,authReturn),
                    audit,current.Object,new UnitOfWork(db),new ReservaInventarioRepository(db));
                var creada=await devoluciones.CrearAsync(new CreateDevolucionClienteDto {
                    VentaId=ventaA,FacturaId=fa,Detalles=new List<CreateDevolucionClienteDetalleDto>{
                        new(){VentaDetalleId=detalleA,Cantidad=1,Resolucion=TipoResolucionDevolucionCliente.CreditoAFavor}
                    }},Key());
                Assert.Equal(fa,creada.FacturaId);
                Assert.Equal(ventaA,creada.VentaId);
                Assert.Single(creada.Detalles);
                Assert.Equal(1,await db.Set<DevolucionCliente>().CountAsync(x=>x.FacturaId==fa));
                Assert.Single(await db.Facturas.ToListAsync());
                Assert.Single(await db.Ventas.ToListAsync());
            }
            var authCredit=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authCredit))
            {
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,authCredit,NullLogger<AuditoriaService>.Instance);
                var notas=new NotaCreditoClienteService(new NotaCreditoClienteRepository(db,scope.Object),new FacturaRepository(db,scope.Object,authCredit),
                    current.Object,new UnitOfWork(db),audit);
                var creada=await notas.CreateAsync(new CreateNotaCreditoClienteDto {FacturaId=fa,MontoCredito=1m,Motivo="QA regresión de cobro"});
                Assert.Equal(fa,creada.FacturaId);
                Assert.Equal(ventaA,creada.VentaId);
                Assert.Equal(1m,creada.MontoCredito);
                Assert.Equal(1,await db.Set<NotaCreditoCliente>().CountAsync(x=>x.FacturaId==fa));
                Assert.Single(await db.Facturas.ToListAsync());
                Assert.Single(await db.Ventas.ToListAsync());
            }

            var k=Key();
            var same=await Task.WhenAll(Apply(a,fa,Request(k,100m,300m)),Apply(a,fa,Request(k,100m,300m)));
            Assert.Equal(100m,same[0].TotalPagado);
            Assert.Equal(100m,same[1].TotalPagado);
            Assert.Equal(Assert.Single(same[0].Pagos).Id,Assert.Single(same[1].Pagos).Id);
            await Check(a,fa,100m,1,1,EstadoMovimientoFinanciero.Pendiente,1);
            Assert.Equal(100m,(await Recover(a,fa,k))!.TotalPagado);
            await Assert.ThrowsAsync<ConflictException>(()=>Apply(a,fa,Request(k,101m)));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Apply(b,fa,Request(k,100m)));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Recover(b,fa,k));
            await Task.WhenAll(Apply(a,fa,Request(Key(),50m)),Apply(a,fa,Request(Key(),50m)));
            await Check(a,fa,200m,3,3,EstadoMovimientoFinanciero.Pendiente,3);
            async Task<bool> Race()
            {
                try { await Apply(a,fa,Request(Key(),80m,100m)); return true; }
                catch(ConflictException) { return false; }
            }
            Assert.Single((await Task.WhenAll(Race(),Race())).Where(x=>x));
            await Check(a,fa,280m,4,4,EstadoMovimientoFinanciero.Pendiente,4);
            var final=Key();
            await Assert.ThrowsAsync<InvalidOperationException>(()=>Apply(a,fa,Request(final,20m,20m),true));
            await Check(a,fa,280m,4,4,EstadoMovimientoFinanciero.Pendiente,4);
            await Task.WhenAll(Apply(a,fa,Request(final,20m,20m)),Apply(a,fa,Request(final,20m,20m)));
            await Check(a,fa,300m,5,5,EstadoMovimientoFinanciero.Pagado,5);
            Assert.Equal(300m,(await Apply(a,fa,Request(k,100m,300m))).TotalPagado);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Apply(a,fa,Request(Key(),1m)));
            var authA=Authority(a);
            await using(var db=new AppDbContext(options,httpContextAccessor:authA))
                await Service(db,authA).AnularPagoAsync(fa,same[0].Pagos.Single().Id,new AnularFacturaPagoDto{Motivo="QA"},actor,"fixture_cobros");
            await using(var db=new AppDbContext(options,httpContextAccessor:authA))
                Assert.Equal(1,await db.RegistrosAuditoria.CountAsync(x=>x.EmpresaId==a &&
                    x.Modulo==ModuloSistema.Facturacion && x.Accion==AccionPermiso.Anular &&
                    x.ReferenciaId==same[0].Pagos.Single().Id));
            Assert.Equal(200m,(await Apply(a,fa,Request(k,100m))).TotalPagado);
            await Check(a,fa,200m,5,4,EstadoMovimientoFinanciero.Pendiente,5);
            await Apply(b,fb,Request(k,100m,300m));
            await Check(b,fb,100m,1,1,EstadoMovimientoFinanciero.Pendiente,1);
            async Task<T> NotaOp<T>(int tenant, Func<NotaCreditoClienteService,Task<T>> action, bool fallarAudit = false)
            {
                var authority=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:authority);
                IAuditoriaService audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,authority,NullLogger<AuditoriaService>.Instance);
                if (fallarAudit)
                {
                    var failed=new Mock<IAuditoriaService>();
                    failed.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),
                        It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),
                        It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                        .ThrowsAsync(new InvalidOperationException("QA rollback crédito"));
                    audit=failed.Object;
                }
                var svc=new NotaCreditoClienteService(new NotaCreditoClienteRepository(db,scope.Object),
                    new FacturaRepository(db,scope.Object,authority),current.Object,new UnitOfWork(db),audit);
                return await action(svc);
            }
            async Task<(decimal C, decimal P, decimal E)> Saldos(int invoice)
            {
                var authority=Authority(a);
                await using var db=new AppDbContext(options,httpContextAccessor:authority);
                var read=await Service(db,authority).GetByIdAsync(invoice);
                var row=await db.Facturas.AsNoTracking().SingleAsync(x=>x.Id==invoice);
                Assert.NotNull(read);
                Assert.Equal(row.TotalCreditoAplicado,read!.TotalCreditoAplicado);
                Assert.Equal(row.SaldoPendiente,read.SaldoPendiente);
                Assert.Equal(row.TotalPagado,read.TotalPagado);
                return (row.TotalCreditoAplicado,row.SaldoPendiente,row.TotalPagado);
            }
            var borrador=await NotaOp(a,s=>s.CreateAsync(new(){FacturaId=fa,MontoCredito=120m,Motivo="QA crédito"}));
            Assert.Equal("Borrador",borrador.Estado);
            Assert.Equal((0m,100m,200m),await Saldos(fa));
            var em=await NotaOp(a,s=>s.EmitirAsync(borrador.Id,new()));
            Assert.Equal("Emitida",em.Estado);
            Assert.Equal(120m,em.SaldoAFavor);
            Assert.Equal(120m,(await NotaOp(a,s=>s.EmitirAsync(borrador.Id,new()))).SaldoAFavor);
            var excesiva=await NotaOp(a,s=>s.CreateAsync(new(){FacturaId=fa,MontoCredito=181m,Motivo="QA tope"}));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>NotaOp(a,s=>s.EmitirAsync(excesiva.Id,new())));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>NotaOp(b,s=>s.EmitirAsync(borrador.Id,new())));
            var impago=await Seed(a,"-I");
            var otra=await NotaOp(a,s=>s.CreateAsync(new(){FacturaId=impago,MontoCredito=100m,Motivo="QA factura abierta"}));
            await NotaOp(a,s=>s.EmitirAsync(otra.Id,new()));
            var otroReq=new AplicarNotaCreditoClienteDto {FacturaId=impago,Importe=100m,ClaveOperacion=Key()};
            await NotaOp(a,s=>s.AplicarAsync(otra.Id,otroReq));
            Assert.Equal((100m,200m,0m),await Saldos(impago));
            var req=new AplicarNotaCreditoClienteDto {FacturaId=fa,Importe=60m,ClaveOperacion=Key()};
            await Assert.ThrowsAsync<InvalidOperationException>(()=>NotaOp(a,s=>s.AplicarAsync(borrador.Id,req),true));
            Assert.Equal((0m,100m,200m),await Saldos(fa));
            var misma=await Task.WhenAll(NotaOp(a,s=>s.AplicarAsync(borrador.Id,req)),NotaOp(a,s=>s.AplicarAsync(borrador.Id,req)));
            var primera=Assert.Single(misma[0].Aplicaciones);
            Assert.Equal(primera.Id,Assert.Single(misma[1].Aplicaciones).Id);
            Assert.Equal((60m,40m,200m),await Saldos(fa));
            await Assert.ThrowsAsync<ConflictException>(()=>NotaOp(a,s=>s.AplicarAsync(borrador.Id,
                new(){FacturaId=fa,Importe=61m,ClaveOperacion=req.ClaveOperacion})));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>NotaOp(a,s=>s.AnularAsync(borrador.Id,new(){Motivo="No todavía"})));
            var rev=new MotivoNotaCreditoClienteDto {Motivo="QA restituir"};
            await NotaOp(a,s=>s.RevertirAplicacionAsync(borrador.Id,primera.Id,rev));
            Assert.Equal((0m,100m,200m),await Saldos(fa));
            var revertida=await NotaOp(a,s=>s.RevertirAplicacionAsync(borrador.Id,primera.Id,rev));
            Assert.Equal(120m,revertida.SaldoAFavor);
            Assert.Equal("Anulada",(await NotaOp(a,s=>s.AnularAsync(borrador.Id,new(){Motivo="QA anular"}))).Estado);
            var pagada=await Seed(a,"-P");
            await Apply(a,pagada,Request(Key(),300m,300m));
            var notaPagada=await NotaOp(a,s=>s.CreateAsync(new(){FacturaId=pagada,MontoCredito=25m,Motivo="QA saldo a favor"}));
            Assert.Equal(25m,(await NotaOp(a,s=>s.EmitirAsync(notaPagada.Id,new()))).SaldoAFavor);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>NotaOp(a,s=>s.AplicarAsync(notaPagada.Id,
                new(){FacturaId=pagada,Importe=1m,ClaveOperacion=Key()})));
            Assert.Equal((0m,0m,300m),await Saldos(pagada));


            var segunda=await Seed(a,"-SEGUNDA");
            async Task<decimal> AdquirirPar(int tenant, int primera, int otra)
            {
                var authority=Authority(tenant);
                await using var db=new AppDbContext(options,httpContextAccessor:authority);
                var repo=new FacturaRepository(db,scope.Object,authority);
                return await repo.EjecutarOperacionConjuntaAsync(new[]{primera,otra}, async facturas =>
                {
                    Assert.Equal(2,facturas.Count);
                    Assert.Contains(primera,facturas.Keys);
                    Assert.Contains(otra,facturas.Keys);
                    // Hold both aggregates briefly while the opposing request queues.
                    await Task.Delay(150);
                    return facturas.Values.Sum(x=>x.SaldoPendiente);
                });
            }
            var ambos=await Task.WhenAll(AdquirirPar(a,fa,segunda),AdquirirPar(a,segunda,fa));
            Assert.All(ambos,saldo=>Assert.Equal(400m,saldo));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>AdquirirPar(a,fa,fb));
            await Check(a,fa,200m,5,4,EstadoMovimientoFinanciero.Pendiente,5);
        }
        finally
        {
            await using var db=new AppDbContext(options);
            await db.Database.EnsureDeletedAsync();
        }
    }
}
