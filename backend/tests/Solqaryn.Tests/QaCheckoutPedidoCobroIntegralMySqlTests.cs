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
    public Task Checkout_Pedido_Reserva_Factura_Cobro_MismaOperacion_A_B()=>EjecutarAsync(false);

    [Fact]
    public Task GEO07_Checkout_Destino_Resuelto_Snapshot_Cuenta_A_B()=>EjecutarAsync(true);

    [Fact]
    public Task GEO11_USD_Checkout_Factura_Cobro_Interno_A_B()=>EjecutarAsync(false,true);

    [Fact]
    public Task COM03_Catalogo_Cotizacion_Cambio_Regla_Conflicto_FacturaSnapshot_A_B()=>EjecutarAsync(false,false,true);

    private async Task EjecutarAsync(bool normalizado,bool usd=false,bool com03=false)
    {
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_checkout_integral_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            int a, b, actor, rol;
            DireccionGeograficaEntrada? destino=null,otroDestino=null;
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
                if(normalizado)
                {
                    var f=new FuenteCatalogoGeografico{Proveedor="QA",Version="GEO07 integral",Documento="Fixture",Licencia="Sintético",Sha256=new string('c',64),FechaRegistroUtc=DateTime.UtcNow};
                    setup.Add(f);await setup.SaveChangesAsync();
                    var r=new RegionGeografica{Codigo="901",Nombre="QA cobertura",FuenteId=f.Id};setup.Add(r);await setup.SaveChangesAsync();
                    async Task<DireccionGeograficaEntrada> Pais(string iso2,string iso3)
                    {
                        var pais=new Pais{IsoAlfa2=iso2,IsoAlfa3=iso3,Nombre="País "+iso2,RegionId=r.Id,FuenteId=f.Id};
                        setup.Add(pais);await setup.SaveChangesAsync();
                        var nivel=new NivelDivisionAdministrativa{PaisId=pais.Id,Orden=1,Codigo="DEP",NombreSingular="Departamento",NombrePlural="Departamentos",FuenteId=f.Id};
                        setup.Add(nivel);await setup.SaveChangesAsync();
                        var division=new DivisionAdministrativa{PaisId=pais.Id,NivelId=nivel.Id,Nombre="Centro",NombreNormalizado="CENTRO",FuenteId=f.Id};
                        setup.Add(division);await setup.SaveChangesAsync();
                        var localidad=new LocalidadGeografica{PaisId=pais.Id,DivisionId=division.Id,Nombre="Ciudad",NombreNormalizado="CIUDAD",FuenteId=f.Id};
                        setup.Add(localidad);await setup.SaveChangesAsync();
                        return new(pais.Id,division.Id,localidad.Id,"Zona QA","00100","Domicilio de prueba");
                    }
                    destino=await Pais("XZ","XZZ");otroDestino=await Pais("YZ","YZZ");
                }
                await using var tx=await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b);
                await tx.CommitAsync();
            }
            TelefonoEntradaDto? contactoUsd=null;
            if(usd)
            {
                contactoUsd=await QaGeo01CatalogoMySqlTests.PrepararTelefonoCheckoutAsync(options);
                await QaGeo01CatalogoMySqlTests.PrepararUsdCheckoutAsync(options,a);
            }
            var codigo=usd?"USD":"HNL";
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

            IMonedaOperacionService? Unidad(AppDbContext db)=>usd?new MonedaBaseService(db,current.Object,scope.Object,Mock.Of<IPermisoService>()):null;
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
                        new CalculoService(new DescuentoRepository(db),new ImpuestoRepository(db),new CostoEnvioRepository(db),Unidad(db)),
                        current.Object,uow,audit,Mock.Of<ITipoClientePredeterminadoResolver>(),
                        empresaDocumentoIdentity:new EmpresaDocumentoIdentity(db),pedidos:or,reservasPedido:rr,
                        existenciasPedido:iv,preparacionesPedido:new PreparacionPedidoVentaRepository(db),monedaOperacion:Unidad(db)));
            }

            // Isolated MySQL, actual controller and services. Only the already
            // resolved HTTP authority/current actor and unused external storage
            // are test doubles; no document or payment is inserted by the fixture.
            int product, variant, warehouse, taxId, incId;
            await using (var db=new AppDbContext(options,httpContextAccessor:Authority(a)))
            {
                // Fixture product writes use the same verified unit required by the permission filter.
                if(usd) Assert.Equal("USD",(await Unidad(db)!.ResolverOperacionAsync()).Codigo);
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
                db.AddRange(e,tax,inc,new Descuento { Nombre="QA integral promoción",Tipo=TipoDescuento.Porcentaje,Valor=10m,Activo=true });
                if(!normalizado)db.Add(new CostoEnvio { Nombre="QA integral envío",Departamento="QA-INT-D",Ciudad="QA-INT-C",Monto=37.25m,Activo=true });
                await db.SaveChangesAsync();
                if(normalizado)
                {
                    var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,Authority(a),NullLogger<AuditoriaService>.Instance);
                    var tarifas=new CostoEnvioService(new CostoEnvioRepository(db),current.Object,audit,new DireccionGeograficaResolver(db));
                    await tarifas.CreateAsync(new(){Nombre="QA integral envío",Monto=37.25m,Activo=true,CoberturaEntrada=destino! with{CodigoPostal=null,Complemento=null}});
                }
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
                    new CostoEnvioService(envio,current.Object,audit,normalizado?new DireccionGeograficaResolver(db):null),new CalculoService(descuentos,new ImpuestoRepository(db),envio,Unidad(db)),Unidad(db));
            }
            var request=new ValidarCheckoutTiendaDto { Items=new(){new(){ProductoId=product,ProductoVarianteId=variant,Unidades=2}},
                Envio=new(){Departamento="QA-INT-D",Ciudad="QA-INT-C",DestinoGeografico=destino} };
            CheckoutTiendaValidadoDto quote;
            var quoteAuth=Public(a,"/tienda/checkout/validar","POST");
            await using(var db=new AppDbContext(options,httpContextAccessor:quoteAuth))
            {
                if(com03)
                {
                    var catalogo=new CatalogoPublicoService(new ProductoCatalogoPublicoRepository(db),
                        new PromocionPublicaService(new DescuentoRepository(db)),
                        new InventarioPublicoService(new ExistenciaVarianteRepository(db)));
                    var item=Assert.Single((await catalogo.BuscarAsync(new(){Page=1,PageSize=24})).Items);
                    Assert.Equal(product,item.Id);Assert.Equal(90m,Assert.Single(item.Modelos).PrecioOferta);
                }
                quote=(await Checkout(db,quoteAuth).ValidarAsync(request)).Datos!;
                Assert.NotNull(quote);
                Assert.Equal(180m,quote.Subtotal);
                Assert.Equal(37.25m,quote.CostoEnvio);
                Assert.Equal(244.25m,quote.Total);
                if(normalizado)
                {
                    Assert.Equal(destino!.PaisId,quote.DestinoResuelto!.PaisId);
                    Assert.Equal("Centro",quote.DestinoResuelto.DivisionNombre);
                    Assert.Equal("Ciudad",quote.DestinoResuelto.LocalidadNombre);
                    // Identical labels in another country cannot resolve the priced coverage.
                    var distinta=await Checkout(db,quoteAuth).ValidarAsync(new(){Items=request.Items,Envio=new(){DestinoGeografico=otroDestino}});
                    Assert.Null(distinta.Datos!.CostoEnvio);
                    await Assert.ThrowsAsync<BusinessRuleException>(()=>Checkout(db,quoteAuth).ValidarAsync(new(){Items=request.Items,
                        Envio=new(){DestinoGeografico=destino! with{LocalidadId=otroDestino!.LocalidadId}}}));
                }
                Assert.Equal(20m,quote.Fiscal!.TotalDescuento);
                Assert.Equal(27m,quote.Fiscal.ImpuestoAdicional);
                Assert.Equal(18.18m,quote.Fiscal.ImpuestoIncluido);
                Assert.Equal(new[]{taxId,incId}.OrderBy(x=>x),quote.Fiscal.Impuestos.Select(x=>x.ImpuestoId).OrderBy(x=>x));
            }
            var contacto=contactoUsd??await QaGeo01CatalogoMySqlTests.PrepararTelefonoCheckoutAsync(options);
            var dto=new CrearPedidoCheckoutDto {
                Nombre="Invitado QA integral",Telefono="+7721234567",TelefonoEntrada=contacto,Correo="integral@example.invalid",Notas="QA sintético, sin entrega externa",
                Checkout=request,SubtotalEsperado=180m,EnvioEsperado=37.25m,MonedaEsperada=codigo,HuellaFiscalEsperada=quote.HuellaFiscal,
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
            if(usd)
            {
                dto.MonedaEsperada="HNL";
                Assert.IsType<ConflictObjectResult>(await PublicOrder(a,key));
                dto.MonedaEsperada=codigo;
            }
            if(com03)
            {
                // Update the existing authoritative rule from another context/runtime.
                await using(var admin=new AppDbContext(options,httpContextAccessor:Authority(a)))
                {
                    (await admin.Descuentos.SingleAsync(x=>x.Nombre=="QA integral promoción")).Activo=false;
                    await admin.SaveChangesAsync();
                }
                var fresh=Public(a,"/tienda/checkout/validar","POST");
                await using(var db=new AppDbContext(options,httpContextAccessor:fresh))
                {
                    var catalogo=new CatalogoPublicoService(new ProductoCatalogoPublicoRepository(db),
                        new PromocionPublicaService(new DescuentoRepository(db)),
                        new InventarioPublicoService(new ExistenciaVarianteRepository(db)));
                    var item=Assert.Single((await catalogo.BuscarAsync(new(){Page=1,PageSize=24})).Items);
                    Assert.False(Assert.Single(item.Modelos).OfertaActiva);
                    Assert.Equal(100m,Assert.Single(item.Modelos).Precio);
                    Assert.Equal(200m,(await Checkout(db,fresh).ValidarAsync(request)).Datos!.Subtotal);
                }
                Assert.IsType<ConflictObjectResult>(await PublicOrder(a,key));
                await using(var admin=new AppDbContext(options,httpContextAccessor:Authority(a)))
                {
                    Assert.Empty(await admin.Set<PedidoVenta>().ToListAsync());
                    (await admin.Descuentos.SingleAsync(x=>x.Nombre=="QA integral promoción")).Activo=true;
                    await admin.SaveChangesAsync();
                }
            }
            var first=Assert.IsType<ObjectResult>(await PublicOrder(a,key));
            Assert.Equal(201,first.StatusCode);
            var receipt=Assert.IsType<ApiResponse<TiendaPedidoCuentaDto>>(first.Value).Data!;
            var oid=receipt.Id;
            Assert.Equal("Borrador",receipt.Estado);
            Assert.Equal(244.25m,receipt.Total);
            if(usd)Assert.Equal("USD",receipt.Moneda);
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
                if(normalizado)
                {
                    using var json=System.Text.Json.JsonDocument.Parse(snapshot!);
                    var root=json.RootElement;
                    Assert.Equal(1,root.GetProperty("VersionGeografica").GetInt32());
                    Assert.Equal(destino!.PaisId,root.GetProperty("DestinoGeografico").GetProperty("PaisId").GetInt32());
                    Assert.Equal(destino!.LocalidadId,root.GetProperty("DestinoGeografico").GetProperty("LocalidadId").GetInt32());
                    Assert.Equal("Centro",root.GetProperty("Cobertura").GetProperty("Departamento").GetString());
                    Assert.Equal("Ciudad",root.GetProperty("Cobertura").GetProperty("Ciudad").GetString());
                    Assert.Equal("00100",root.GetProperty("DestinoGeografico").GetProperty("CodigoPostal").GetString());
                }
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
                // The HTTP permission filter resolves the unit before the real service call.
                if(usd) Assert.Equal("USD",(await Unidad(db)!.ResolverOperacionAsync()).Codigo);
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
                if(usd) Assert.Equal("USD",(await Unidad(db)!.ResolverOperacionAsync()).Codigo);
                (await db.Impuestos.SingleAsync(x=>x.Id==taxId)).Tasa=20m;
                if(com03) (await db.Descuentos.SingleAsync(x=>x.Nombre=="QA integral promoción")).Activo=false;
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
                    auditoria:new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance),monedaOperacion:Unidad(db));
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
                Assert.Equal(codigo,invoice.Moneda);
                if(usd)Assert.Equal("USD",order.MonedaCheckout);
                Assert.Equal(244.25m,sale.Total);
                Assert.Equal(244.25m,invoice.Total);
                Assert.Equal(20m,invoice.Descuento);
                Assert.Equal(45.18m,invoice.Impuesto);
                Assert.Equal(37.25m,invoice.CostoEnvio);
                if(normalizado)
                {
                    Assert.Equal("Centro",sale.CostoEnvioDepartamentoSnapshot);
                    Assert.Equal("Ciudad",sale.CostoEnvioCiudadSnapshot);
                    Assert.Equal("Zona QA",sale.CostoEnvioZonaSnapshot);
                }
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
            if(com03)
            {
                await using var db=new AppDbContext(options,httpContextAccessor:Authority(b));
                Assert.Empty(await db.Set<PedidoVenta>().ToListAsync());
                Assert.Empty(await db.Facturas.ToListAsync());
                Console.WriteLine("QA_COM03_CATALOGO_CHECKOUT_FACTURA=PASS CAMBIO_CONFLICTO SNAPSHOT_HISTORICO A_B SIN_COBROS");
                return;
            }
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
            if(normalizado)
            {
                async Task<string> RegistrarCuenta(int tenant,string email)
                {
                    var auth=Public(tenant,"/tienda/cuenta/registrar","POST");
                    auth.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=tenant;
                    await using var db=new AppDbContext(options,httpContextAccessor:auth);
                    var resolver=new TipoClientePredeterminadoResolver(new TipoClienteRepository(db),NullLogger<TipoClientePredeterminadoResolver>.Instance);
                    var c=new TiendaCuentaController(db,resolver,new ContactoTelefonicoService(db),new DireccionGeograficaResolver(db)){ControllerContext=new ControllerContext{HttpContext=auth.HttpContext!}};
                    var cuenta=Assert.IsType<ApiResponse<TiendaCuentaSesionDto>>(Assert.IsType<OkObjectResult>(
                        await c.Registrar(new(){Nombre="Cliente de prueba",Correo=email,Clave="fixture-no-real-123!"})).Value).Data!;
                    Assert.NotEmpty(cuenta.Token);
                    return cuenta.Token;
                }
                async Task<IActionResult> DireccionCuenta(int tenant,string token,DireccionGeograficaEntrada? entrada)
                {
                    var auth=Public(tenant,"/tienda/cuenta/direcciones",entrada is null?"GET":"POST");
                    auth.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=tenant;
                    auth.HttpContext!.Request.Headers["X-Storefront-Session"]=token;
                    await using var db=new AppDbContext(options,httpContextAccessor:auth);
                    var resolver=new TipoClientePredeterminadoResolver(new TipoClienteRepository(db),NullLogger<TipoClientePredeterminadoResolver>.Instance);
                    var c=new TiendaCuentaController(db,resolver,new ContactoTelefonicoService(db),new DireccionGeograficaResolver(db)){ControllerContext=new ControllerContext{HttpContext=auth.HttpContext!}};
                    return entrada is null?await c.Direcciones():await c.GuardarDireccion(new(){Alias="Casa QA",Recibe="Cliente QA",Direccion="Texto privado conservado",TelefonoEntrada=contacto,DireccionEntrada=entrada});
                }
                var tokenA=await RegistrarCuenta(a,"direccion-a@example.invalid");
                var tokenB=await RegistrarCuenta(b,"direccion-b@example.invalid");
                var guardada=Assert.IsType<ApiResponse<TiendaDireccionDto>>(Assert.IsType<OkObjectResult>(await DireccionCuenta(a,tokenA,destino)).Value).Data!;
                Assert.Equal(destino!.PaisId,guardada.DireccionGeografica!.PaisId);
                Assert.Equal("Texto privado conservado",guardada.Direccion);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>DireccionCuenta(a,tokenA,destino! with{LocalidadId=otroDestino!.LocalidadId}));
                var propias=Assert.IsType<ApiResponse<List<TiendaDireccionDto>>>(Assert.IsType<OkObjectResult>(await DireccionCuenta(a,tokenA,null)).Value).Data!;
                Assert.Equal(guardada.Id,Assert.Single(propias).Id);
                Assert.IsType<UnauthorizedObjectResult>(await DireccionCuenta(b,tokenA,null));
                Assert.IsType<UnauthorizedObjectResult>(await DireccionCuenta(b,tokenA,destino));
                var ajenas=Assert.IsType<ApiResponse<List<TiendaDireccionDto>>>(Assert.IsType<OkObjectResult>(await DireccionCuenta(b,tokenB,null)).Value).Data!;
                Assert.Empty(ajenas);
                Console.WriteLine("QA_GEO07_CHECKOUT_NORMALIZADO=PASS snapshot, factura, cobro, direccion propia y aislamiento");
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
