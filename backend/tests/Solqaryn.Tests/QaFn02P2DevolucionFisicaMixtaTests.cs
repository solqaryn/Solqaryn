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
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaFn02P2DevolucionFisicaMixtaTests
{
    // One accessor per synthetic HTTP request. The default implementation's
    // ambient AsyncLocal must not be reassigned across sibling fixture calls.
    private sealed class FixtureHttpContextAccessor : IHttpContextAccessor
    {
        public HttpContext? HttpContext { get; set; }
    }

    [Fact]
    public Task DevolucionNoTrazable_PrimerDeposito_ReversaEIdempotencia() => EjecutarMixta(0);

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    public Task DevolucionTrazable_FIFO_PrimerDeposito_ReversaEIdempotencia(int modoTraza) => EjecutarMixta(modoTraza);

    private async Task EjecutarMixta(int modoTraza)
    {
        bool trazable=modoTraza>0;
        bool porSerie=modoTraza==2;
        // A unique, disposable DB on the workflow's local MySQL service only.
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_fn02_p2_mixta_{Guid.NewGuid():N};User=root;Password=root;",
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
            IHttpContextAccessor Authority(int tenant)
            {
                var accessor = new FixtureHttpContextAccessor { HttpContext=new DefaultHttpContext() };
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

            DevolucionClienteService Servicio(AppDbContext db,IHttpContextAccessor context, bool fallarConfirmacion = false)
            {
                var uow = new UnitOfWork(db);
                var ventas = new VentaRepository(db, current.Object, scope.Object);
                var existencias = new ExistenciaVarianteConcurrencyService(db, new ExistenciaVarianteRepository(db));
                var mv = new MovimientoInventarioRepository(db, scope.Object);
                var fisica = new DevolucionClienteOperacionFisica(db, new DevolucionClientePosicionReingreso(db),
                    new DevolucionClienteCostoPersistido(db),
                    new DevolucionClienteStockKardex(existencias, new KardexMovimientoWriter(mv), current.Object), existencias,
                    new DevolucionClienteCustodiaTrazable(db), new DevolucionClienteProyeccionVendible(
                        new InventarioConcurrencyService(db,new ProductoRepository(db),new ProductoVarianteRepository(db)),
                        new ProductoRepository(db),new ProductoVarianteRepository(db)));
                IAuditoriaService auditoria = new AuditoriaService(new AuditoriaRepository(db), current.Object,
                    context, NullLogger<AuditoriaService>.Instance);
                if (fallarConfirmacion)
                {
                    var mock = new Mock<IAuditoriaService>();
                    mock.Setup(x => x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(), AccionPermiso.Confirmar,
                        It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
                        It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
                        .ThrowsAsync(new InvalidOperationException("QA rollback de confirmación"));
                    auditoria = mock.Object;
                }
                return new(new DevolucionClienteRepository(db, scope.Object), ventas,
                    new FacturaRepository(db, scope.Object, context),
                    auditoria, current.Object, uow, new ReservaInventarioRepository(db), fisica);
            }

            VentaService Ventas(AppDbContext db, IHttpContextAccessor context)
            {
                var pr = new ProductoRepository(db);
                var vr = new ProductoVarianteRepository(db);
                return new(new VentaRepository(db,current.Object,scope.Object),new ClienteRepository(db),pr,vr,
                    new InventarioConcurrencyService(db,pr,vr),new FacturaRepository(db,scope.Object,context),
                    new MovimientoInventarioRepository(db,scope.Object),new MovimientoFinancieroRepository(db,scope.Object),
                    Mock.Of<IEmpresaConfiguracionService>(),
                    new CalculoService(new DescuentoRepository(db),new ImpuestoRepository(db),new CostoEnvioRepository(db)),
                    current.Object,new UnitOfWork(db),
                    new AuditoriaService(new AuditoriaRepository(db),current.Object,context,NullLogger<AuditoriaService>.Instance),
                    Mock.Of<ITipoClientePredeterminadoResolver>(),empresaDocumentoIdentity:new EmpresaDocumentoIdentity(db),
                    almacenes:new AlmacenRepository(db),devoluciones:new DevolucionClienteRepository(db,scope.Object));
            }
            int ventaId, lineaId, varianteId, bodegaId, cuarentenaId, productoId;
            var partidasSalida=new List<int>();
            var seriesSalida=new List<int>();
            List<PartidaDevolucionClienteDto> Seleccion(int cantidad, bool cuarentena=false) =>
                !trazable ? [] :
                porSerie ? (cantidad==2 ? partidasSalida.Select(idPartida=>new PartidaDevolucionClienteDto
                    { PartidaSalidaId=idPartida,Cantidad=1 }).ToList() :
                    [new() { PartidaSalidaId=partidasSalida[cuarentena?1:0],Cantidad=1 }]) :
                [new() { PartidaSalidaId=partidasSalida[0],Cantidad=cantidad }];
            var auth = Authority(a);
            await using (var db = new AppDbContext(options,httpContextAccessor:auth))
            {
                var sucursal = new Sucursal { EmpresaId=a, Codigo="QA-P2-MX", Nombre="QA devolución mixta" };
                var bodega = new Almacen { Sucursal=sucursal, Codigo="P2-B", Nombre="QA Bodega", Tipo=TipoAlmacen.Bodega };
                var cuarentena = new Almacen { Sucursal=sucursal, Codigo="P2-Q", Nombre="QA Cuarentena", Tipo=TipoAlmacen.Cuarentena };
                var producto = new Producto { Nombre="QA artículo mixto", Precio=100m, Costo=30m, Cantidad=5 };
                db.AddRange(sucursal,producto);
                await db.SaveChangesAsync();
                bodega.SucursalId=sucursal.Id;
                cuarentena.SucursalId=sucursal.Id;
                db.AddRange(bodega,cuarentena);
                await db.SaveChangesAsync();
                bodegaId=bodega.Id; cuarentenaId=cuarentena.Id; productoId=producto.Id;

                var variante = new ProductoVariante { ProductoId=producto.Id, Sku="QA-P2-MIXTA",
                    Precio=100m, Costo=30m, Cantidad=5, EsTecnica=true };
                if (trazable) variante.ConfigurarTrazabilidad(true,porSerie,false);
                db.Add(variante);
                await db.SaveChangesAsync();
                varianteId=variante.Id;
                var e = new ExistenciaVariante { ProductoVarianteId=varianteId, AlmacenId=bodegaId };
                e.EstablecerStocks(5,0,0,0,null);
                db.Add(e);

                var linea = new VentaDetalle { ProductoId=producto.Id, ProductoVarianteId=varianteId,
                    AlmacenId=bodegaId, Cantidad=2, PrecioUnitario=100m, CostoUnitarioSnapshot=30m,
                    Subtotal=200m, UtilidadBruta=140m };
                var venta = new Venta { NumeroVenta="QA-P2-MIXTA", Estado=EstadoDocumento.Confirmada, Total=200m,
                    Subtotal=200m, CostoTotal=60m, UtilidadBruta=140m, Detalles=new List<VentaDetalle> { linea } };
                db.Add(venta);
                await db.SaveChangesAsync();
                ventaId=venta.Id; lineaId=linea.Id;
                // Fixture de salida ya conciliada. Este ensayo valida la API
                // de servicio de devolución, no vuelve a probar la venta.
                var m = new MovimientoInventario { ProductoId=producto.Id, Tipo=TipoMovimientoInventario.Salida,
                    Causa=CausaMovimientoInventario.Venta, Cantidad=2, StockAnterior=7, StockNuevo=5, CostoUnitario=30m };
                await new KardexMovimientoWriter(new MovimientoInventarioRepository(db,scope.Object))
                    .RegistrarFisicoAsync(m, Solqaryn.Domain.Common.OrigenMovimientoInventario.DesdeVenta(ventaId),
                        Solqaryn.Domain.Common.ContextoFisicoMovimientoInventario.Crear(varianteId,bodegaId,null,"QA-P2-VENTA"));
                await db.SaveChangesAsync();
                int? capaId=null;
                if (trazable)
                {
                    var proveedor=new Proveedor { Nombre="QA devolución proveedor" };
                    db.Add(proveedor);
                    await db.SaveChangesAsync();
                    var orden=new OrdenCompra { NumeroOrden="QA-P2-MIXTA-OC", ProveedorId=proveedor.Id,
                        ProveedorNombreSnapshot=proveedor.Nombre };
                    var od=new OrdenCompraDetalle { ProductoId=producto.Id, ProductoVarianteId=varianteId };
                    od.EstablecerValores(7,30m);
                    orden.Detalles.Add(od);
                    db.Add(orden);
                    await db.SaveChangesAsync();
                    var recepcion = new RecepcionCompra { NumeroRecepcion="QA-P2-MIXTA-RC", OrdenCompraId=orden.Id };
                    var rd = new RecepcionCompraDetalle { OrdenCompraDetalleId=od.Id, ProductoId=producto.Id,
                        ProductoVarianteId=varianteId, AlmacenId=bodegaId, CostoUnitarioSnapshot=30m };
                    rd.EstablecerCantidades(7);
                    recepcion.Detalles.Add(rd);
                    db.Add(recepcion);
                    var lote=new LoteInventario { ProductoVarianteId=varianteId };
                    lote.ConfigurarIdentidad("QA-P2-LOTE",null,null,false);
                    db.Add(lote);
                    await db.SaveChangesAsync();
                    var ingreso=new MovimientoInventario { ProductoId=producto.Id, Tipo=TipoMovimientoInventario.Entrada,
                        Causa=CausaMovimientoInventario.RecepcionCompra, Cantidad=7, StockAnterior=0, StockNuevo=7, CostoUnitario=30m };
                    await new KardexMovimientoWriter(new MovimientoInventarioRepository(db,scope.Object))
                        .RegistrarFisicoAsync(ingreso,OrigenMovimientoInventario.DesdeRecepcionCompra(recepcion.Id),
                            ContextoFisicoMovimientoInventario.Crear(varianteId,bodegaId,null,"QA-P2-RECEPCION"));
                    await db.SaveChangesAsync();
                    var capa=CapaCostoInventario.CrearDesdeMovimiento(varianteId,bodegaId,null,ingreso.Id,7,30m,
                        DateTime.UtcNow.AddDays(-1),"QA-P2-RECEPCION");
                    capa.Consumir(2);
                    db.Add(capa);
                    await db.SaveChangesAsync();
                    capaId=capa.Id;
                    for (int n=0;n<(porSerie?7:1);n++)
                    {
                        var entra=porSerie?1:7;
                        var sale=porSerie?(n<2?1:0):2;
                        int? serieId=null;
                        if (porSerie)
                        {
                            var serie=new SerieInventario {ProductoVarianteId=varianteId};
                            serie.ConfigurarIdentidad($"QA-P2-SERIE-{n+1}");
                            serie.VincularLote(lote);
                            if (sale==1) { serie.Reservar(); serie.Vender(); }
                            db.Add(serie);
                            await db.SaveChangesAsync();
                            serieId=serie.Id;
                            if (sale==1) seriesSalida.Add(serie.Id);
                        }
                        var partida=new PartidaTrazabilidadComercial(new(a,varianteId,bodegaId,null,lote.Id,serieId),rd.Id,entra);
                        db.Add(partida);
                        await db.SaveChangesAsync();
                        db.Add(new TransicionTrazabilidadComercial(a,partida.Id,new(EtapaCustodiaComercial.Entrada,rd.Id,entra),ingreso.Id));
                        if (sale>0)
                        {
                            partidasSalida.Add(partida.Id);
                            db.Add(new TransicionTrazabilidadComercial(a,partida.Id,new(EtapaCustodiaComercial.Reserva,lineaId,sale),null));
                            db.Add(new TransicionTrazabilidadComercial(a,partida.Id,
                                new(EtapaCustodiaComercial.Salida,lineaId,sale,DetalleReservaId:lineaId),m.Id));
                        }
                    }
                }
                db.Add(AsignacionCostoMovimientoInventario.Crear(m.Id,varianteId,
                    trazable?MetodoCosteoInventario.FIFO:MetodoCosteoInventario.Estandar,2,30m,"QA-P2-VENTA",capaId));
                await db.SaveChangesAsync();
                Assert.False(await db.Set<ExistenciaVariante>().AnyAsync(x=>x.ProductoVarianteId==varianteId && x.AlmacenId==cuarentenaId));
            }

            int id, detalleId;
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var borrador=await Servicio(db,auth).CrearAsync(new(){VentaId=ventaId,Detalles=new(){
                    new(){VentaDetalleId=lineaId,Cantidad=2,Resolucion=TipoResolucionDevolucionCliente.Cambio}
                }},"qa-fn02-p2-mixta");
                id=borrador.Id;
                detalleId=Assert.Single(borrador.Detalles).Id;
            }

            var disposicion = new ConfirmarDevolucionClienteFisicaDto { Lineas = new() {
                new(){ DevolucionDetalleId=detalleId, Cantidad=1, Disposicion=DisposicionFisicaDevolucionCliente.Apta, Partidas=Seleccion(1) },
                new(){ DevolucionDetalleId=detalleId, Cantidad=1, Disposicion=DisposicionFisicaDevolucionCliente.Cuarentena,
                    AlmacenCuarentenaId=cuarentenaId, Partidas=Seleccion(1,cuarentena:true) }
            }};
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var error=await Assert.ThrowsAsync<InvalidOperationException>(()=>Servicio(db,auth,fallarConfirmacion:true).ConfirmarFisicaAsync(id,disposicion));
                Assert.Equal("QA rollback de confirmación",error.Message);
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                Assert.Equal(EstadoDevolucionCliente.Borrador,(await Servicio(db,auth).GetByIdAsync(id)).Estado);
                Assert.False(await db.Set<ExistenciaVariante>().AnyAsync(e=>e.ProductoVarianteId==varianteId && e.AlmacenId==cuarentenaId));
                Assert.Equal(5,(await db.Set<ExistenciaVariante>().SingleAsync(e=>e.ProductoVarianteId==varianteId)).StockFisico);
                Assert.False(await db.Set<MovimientoInventario>().AnyAsync(m=>m.DevolucionClienteId==id));
                Assert.False(await db.Set<ReingresoFisicoDevolucionCliente>().AnyAsync(h=>h.DevolucionDetalleId==detalleId));
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                Assert.Equal(EstadoDevolucionCliente.Confirmada,(await Servicio(db,auth).ConfirmarFisicaAsync(id,disposicion)).Estado);
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                Assert.Equal(EstadoDevolucionCliente.Confirmada,(await Servicio(db,auth).ConfirmarFisicaAsync(id,disposicion)).Estado);
                var saldos=await db.Set<ExistenciaVariante>().Where(x=>x.ProductoVarianteId==varianteId).ToDictionaryAsync(x=>x.AlmacenId,x=>x.StockFisico);
                Assert.Equal(6,saldos[bodegaId]);
                Assert.Equal(1,saldos[cuarentenaId]);
                Assert.Equal(6,(await db.ProductoVariantes.SingleAsync(x=>x.Id==varianteId)).Cantidad);
                Assert.Equal(6,(await db.Productos.SingleAsync(x=>x.Id==productoId)).Cantidad);
                var disponibles=await new ExistenciaVarianteRepository(db).GetOperativasPublicasPorVariantesAsync(new[]{varianteId});
                Assert.DoesNotContain(disponibles,x=>x.AlmacenId==cuarentenaId);
                Assert.Equal(6,disponibles.Where(x=>x.AlmacenId==bodegaId).Sum(x=>x.StockDisponible));
                var m=await db.Set<MovimientoInventario>().Where(x=>x.DevolucionClienteId==id).ToListAsync();
                Assert.Equal(2,m.Count);
                Assert.All(m,x=>Assert.Equal(CausaMovimientoInventario.DevolucionCliente,x.Causa));
                var tramos=await db.Set<ReingresoFisicoDevolucionCliente>().Where(x=>x.DevolucionDetalleId==detalleId).ToListAsync();
                Assert.Equal(2,tramos.Count);
                Assert.Single(tramos.Where(x=>x.EnCuarentena));
                Assert.Equal(60m,tramos.Sum(x=>x.CostoUnitarioOriginal*x.Cantidad));
                if (trazable)
                {
                    Assert.All(tramos,x=>Assert.True(x.CapaCostoReingresoId.HasValue && x.CapaCostoOriginalId.HasValue));
                    var custodia=await db.Set<TransicionTrazabilidadComercial>().Where(x=>x.DetalleOrigenId==detalleId &&
                        (x.Etapa==EtapaCustodiaComercial.DevolucionClienteApta ||
                        x.Etapa==EtapaCustodiaComercial.DevolucionClienteCuarentena)).ToListAsync();
                    Assert.Equal(2,custodia.Count);
                    Assert.All(custodia,x=>Assert.Contains(x.PartidaTrazabilidadComercialId,partidasSalida));
                    if (porSerie)
                    {
                        var aptaId=seriesSalida[0]; var qId=seriesSalida[1];
                        Assert.Equal(EstadoSerieInventario.Disponible,(await db.Set<SerieInventario>().SingleAsync(x=>x.Id==aptaId)).Estado);
                        Assert.Equal(EstadoSerieInventario.EnCuarentena,(await db.Set<SerieInventario>().SingleAsync(x=>x.Id==qId)).Estado);
                    }
                }
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var reservaSvc=new ReservaInventarioService(new ReservaInventarioRepository(db),new ProductoVarianteRepository(db),
                    new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)),current.Object,
                    new AuditoriaService(new AuditoriaRepository(db),current.Object,auth,NullLogger<AuditoriaService>.Instance),
                    new UnitOfWork(db));
                var reserva=await reservaSvc.CreateAsync(new(){ Detalles=new(){
                    new(){ ProductoVarianteId=varianteId, AlmacenId=cuarentenaId, Cantidad=1 }
                }});
                var noReserva=await Assert.ThrowsAsync<BusinessRuleException>(()=>reservaSvc.ActivarAsync(reserva.Id));
                Assert.Contains("Cuarentena",noReserva.Message);
                Assert.Equal(0,(await db.Set<ExistenciaVariante>().SingleAsync(x=>
                    x.ProductoVarianteId==varianteId&&x.AlmacenId==cuarentenaId)).StockReservado);
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var noAnula=await Assert.ThrowsAsync<BusinessRuleException>(()=>Ventas(db,auth).AnularAsync(ventaId,"QA probar dependencia"));
                Assert.Contains("devoluciones físicas vigentes",noAnula.Message);
                var borradorVenta=new Venta { NumeroVenta="QA-P2-INTENTO-Q",Estado=EstadoDocumento.Borrador,Total=100m,
                    Detalles=new List<VentaDetalle>{ new() { ProductoId=productoId,ProductoVarianteId=varianteId,
                        AlmacenId=cuarentenaId,Cantidad=1,PrecioUnitario=100m,Subtotal=100m}} };
                db.Add(borradorVenta);
                await db.SaveChangesAsync();
                var noVenta=await Assert.ThrowsAsync<BusinessRuleException>(()=>Ventas(db,auth).ConfirmarAsync(borradorVenta.Id));
                Assert.Contains("Cuarentena",noVenta.Message);
                Assert.Equal(EstadoDocumento.Borrador,(await db.Ventas.SingleAsync(x=>x.Id==borradorVenta.Id)).Estado);
            }
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                Assert.Equal(EstadoDevolucionCliente.Anulada,(await Servicio(db,auth).AnularAsync(id,"QA doble destino")).Estado);
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                Assert.Equal(EstadoDevolucionCliente.Anulada,(await Servicio(db,auth).AnularAsync(id,"QA doble destino")).Estado);
                var saldos=await db.Set<ExistenciaVariante>().Where(x=>x.ProductoVarianteId==varianteId).ToDictionaryAsync(x=>x.AlmacenId,x=>x.StockFisico);
                Assert.Equal(5,saldos[bodegaId]);
                Assert.Equal(0,saldos[cuarentenaId]);
                Assert.Equal(5,(await db.ProductoVariantes.SingleAsync(x=>x.Id==varianteId)).Cantidad);
                Assert.Equal(2,await db.Set<MovimientoInventario>().CountAsync(x=>x.DevolucionClienteId==id &&
                    x.Causa==CausaMovimientoInventario.AnulacionDevolucionCliente));
                var reversos=await db.Set<ReingresoFisicoDevolucionCliente>().Where(x=>x.DevolucionDetalleId==detalleId).ToListAsync();
                Assert.All(reversos,x=>Assert.True(x.MovimientoReversionId.HasValue));
                if (porSerie)
                {
                    var estados=await db.Set<SerieInventario>().Where(x=>seriesSalida.Contains(x.Id)).Select(x=>x.Estado).ToListAsync();
                    Assert.Equal(2,estados.Count);
                    Assert.All(estados,e=>Assert.Equal(EstadoSerieInventario.Vendida,e));
                }
            }
            var authB=Authority(b);
            await using(var db=new AppDbContext(options,httpContextAccessor:authB))
                await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Servicio(db,authB).GetByIdAsync(id));

            var potenciales = new List<(int Id, int DetalleId)>();
            foreach (var n in new[] { "uno", "dos" })
            {
                var contexto=Authority(a);
                await using var db = new AppDbContext(options,httpContextAccessor:contexto);
                var d = await Servicio(db,contexto).CrearAsync(new() { VentaId=ventaId, Detalles=new() {
                    new() { VentaDetalleId=lineaId,Cantidad=2,Resolucion=TipoResolucionDevolucionCliente.Cambio } }
                }, "qa-fn02-p2-simultanea-"+n);
                potenciales.Add((d.Id,Assert.Single(d.Detalles).Id));
            }

            async Task<bool> ConfirmarConcurrente(int doc, int det)
            {
                var tenant=Authority(a);
                await using var db=new AppDbContext(options,httpContextAccessor:tenant);
                try
                {
                    var result=await Servicio(db,tenant).ConfirmarFisicaAsync(doc,new(){ Lineas=new(){
                        new(){ DevolucionDetalleId=det, Cantidad=2, Disposicion=DisposicionFisicaDevolucionCliente.Apta, Partidas=Seleccion(2) }
                    }});
                    return result.Estado == EstadoDevolucionCliente.Confirmada;
                }
                catch (BusinessRuleException) { return false; }
            }
            var concurrentes=await Task.WhenAll(potenciales.Select(x=>ConfirmarConcurrente(x.Id,x.DetalleId)));
            Assert.Single(concurrentes.Where(x=>x));
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var uno=potenciales[0].Id;
                var dos=potenciales[1].Id;
                var movimiento=Assert.Single(await db.Set<MovimientoInventario>().Where(x=>
                    (x.DevolucionClienteId==uno || x.DevolucionClienteId==dos) &&
                    x.Causa==CausaMovimientoInventario.DevolucionCliente).ToListAsync());
                Assert.Equal(2,movimiento.Cantidad);
                Assert.Equal(7,(await db.Set<ExistenciaVariante>().SingleAsync(x=>
                    x.ProductoVarianteId==varianteId && x.AlmacenId==bodegaId)).StockFisico);
            }
            int ganador = concurrentes[0] ? potenciales[0].Id : potenciales[1].Id;
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
                await Servicio(db,auth).AnularAsync(ganador,"QA liberar concurrencia");
            await using(var db=new AppDbContext(options,httpContextAccessor:auth))
            {
                var svc=Servicio(db,auth);
                var parcial=await svc.CrearAsync(new(){VentaId=ventaId,Detalles=new(){
                    new(){ VentaDetalleId=lineaId,Cantidad=1,Resolucion=TipoResolucionDevolucionCliente.Cambio }
                }},"qa-fn02-p2-parcial");
                await svc.ConfirmarFisicaAsync(parcial.Id,new(){Lineas=new(){
                    new(){ DevolucionDetalleId=Assert.Single(parcial.Detalles).Id,Cantidad=1,
                        Disposicion=DisposicionFisicaDevolucionCliente.Apta,Partidas=Seleccion(1) }
                }});
                await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.CrearAsync(new(){VentaId=ventaId,Detalles=new(){
                    new(){VentaDetalleId=lineaId,Cantidad=2,Resolucion=TipoResolucionDevolucionCliente.Cambio}
                }},"qa-fn02-p2-exceso"));
                Assert.Equal(6,(await db.Set<ExistenciaVariante>().SingleAsync(x=>
                    x.ProductoVarianteId==varianteId && x.AlmacenId==bodegaId)).StockFisico);
            }
            Console.WriteLine("QA_FN02_P2_MIXTA=PASS primer_deposito=SI costo_y_kardex=SI anulacion_unica=SI rollback=SI concurrencia=SI");
        }
        finally
        {
            await using var cleanup=new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
