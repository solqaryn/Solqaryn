using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Aud07FactAttribute : FactAttribute
{
    public Aud07FactAttribute(){if(Environment.GetEnvironmentVariable("QA_AUD07_MYSQL")!="true")Skip="AUD07 requiere MySQL descartable de CI.";}
}

public sealed class QaAud07TransferenciaResidualMySqlTests
{
    private sealed record Fixture(int Empresa,int Usuario,int Origen,int Destino,int UbOrigen,int UbDestino,int Variante,int[] Series,int? Lote,bool Valorado);
    [Aud07Fact,Trait("Category","Integration")]
    public async Task A_B_Diferencias_Cancelacion_EnTransito_LoteSerie_Reserva_Kardex_Concurrencia()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_aud07_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using(var bootstrap=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(bootstrap);
            async Task<Fixture> Crear(string k,bool serial)
            {
                int empresa,user,origen,destino,ubOrigen,ubDestino;
                await using(var setup=new AppDbContext(opt))
                {
                    var owner=new Empresa("QA AUD07 "+k);setup.Add(owner);await setup.SaveChangesAsync();empresa=owner.Id;
                    var role=new Rol{Nombre="QA AUD07 "+k,NombreNormalizado="QA-AUD07-"+k,Activo=true};
                    setup.Add(role);await setup.SaveChangesAsync();
                    var u=new Usuario{NombreUsuario="qa.aud07."+k,NombreCompleto="Fixture "+k,PasswordHash="synthetic-disabled",RolId=role.Id};
                    setup.Add(u);await setup.SaveChangesAsync();user=u.Id;
                    setup.Add(new UsuarioEmpresa(user,empresa,role.Id));await setup.SaveChangesAsync();
                    await using var tx=await setup.Database.BeginTransactionAsync();
                    await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,empresa);
                    var suc=new Sucursal{EmpresaId=empresa,Codigo="A7"+k,Nombre="Sucursal "+k};
                    var src=new Almacen{Sucursal=suc,Codigo="A7O"+k,Nombre="Origen "+k,Tipo=TipoAlmacen.Bodega};
                    var dst=new Almacen{Sucursal=suc,Codigo="A7D"+k,Nombre="Destino "+k,Tipo=TipoAlmacen.Bodega};
                    setup.AddRange(suc,src,dst);await setup.SaveChangesAsync();origen=src.Id;destino=dst.Id;
                    var lo=new UbicacionAlmacen{AlmacenId=origen,Codigo="LOC-O",Nombre="Posición origen",Tipo=TipoUbicacionAlmacen.Bin};
                    var ld=new UbicacionAlmacen{AlmacenId=destino,Codigo="LOC-D",Nombre="Posición destino",Tipo=TipoUbicacionAlmacen.Bin};
                    setup.AddRange(lo,ld);await setup.SaveChangesAsync();ubOrigen=lo.Id;ubDestino=ld.Id;await tx.CommitAsync();
                }
                var http=Http(empresa);
                await using var db=new AppDbContext(opt,httpContextAccessor:http);
                var categoria=new Categoria{Nombre="QA AUD07 "+k};var proveedor=new Proveedor{Nombre="Proveedor sintético "+k};
                db.AddRange(categoria,proveedor);await db.SaveChangesAsync();
                var producto=new Producto{Nombre="Producto AUD07 "+k,CategoriaId=categoria.Id,Costo=10m,Precio=12m};
                db.Add(producto);await db.SaveChangesAsync();
                var variante=new ProductoVariante{ProductoId=producto.Id,Sku="QA-AUD07-"+k};
                variante.ConfigurarTrazabilidad(serial,serial,false);db.Add(variante);await db.SaveChangesAsync();
                LoteInventario? lote=null;var series=new List<SerieInventario>();
                if(serial)
                {
                    lote=new LoteInventario{ProductoVarianteId=variante.Id};lote.ConfigurarIdentidad("QA-AUD07-LOTE-"+k,null,null,false);db.Add(lote);await db.SaveChangesAsync();
                    foreach(var n in new[]{1,2}){var serie=new SerieInventario{ProductoVarianteId=variante.Id};serie.ConfigurarIdentidad("QA-AUD07-"+k+"-U"+n);serie.VincularLote(lote);series.Add(serie);db.Add(serie);}
                    await db.SaveChangesAsync();
                }
                var cantidad=serial?2:12;
                var eo=new ExistenciaVariante{ProductoVarianteId=variante.Id,AlmacenId=origen,UbicacionAlmacenId=ubOrigen};eo.EstablecerStocks(0,0,0,0,null);
                var ed=new ExistenciaVariante{ProductoVarianteId=variante.Id,AlmacenId=destino,UbicacionAlmacenId=ubDestino};ed.EstablecerStocks(0,0,0,0,null);
                db.AddRange(eo,ed);
                // El caso A no altera una política acreditada: es una posición sintética nueva,
                // sin asignaciones monetarias, con recepción física ya documentada.
                if(serial)await new PoliticaCosteoInventarioRepository(db).AddAsync(PoliticaCosteoInventario.Crear(empresa,MetodoCosteoInventario.FIFO,DateTime.UtcNow.AddMinutes(-10),"QA AUD07"));
                await db.SaveChangesAsync();
                var oc=new OrdenCompra{NumeroOrden="QA-AUD07-OC-"+k,ProveedorId=proveedor.Id,ProveedorNombreSnapshot=proveedor.Nombre};
                var linea=new OrdenCompraDetalle{OrdenCompra=oc,ProductoId=producto.Id,ProductoVarianteId=variante.Id};linea.EstablecerValores(cantidad,10m);
                db.AddRange(oc,linea);await db.SaveChangesAsync();
                var rec=new RecepcionCompra{NumeroRecepcion="QA-AUD07-REC-"+k,OrdenCompraId=oc.Id};
                var det=new RecepcionCompraDetalle{RecepcionCompra=rec,OrdenCompraDetalleId=linea.Id,ProductoId=producto.Id,ProductoVarianteId=variante.Id,AlmacenId=origen,UbicacionAlmacenId=ubOrigen,CostoUnitarioSnapshot=10m};
                det.EstablecerCantidades(cantidad);rec.Detalles.Add(det);db.Add(rec);await db.SaveChangesAsync();
                var current=Current(user);var writer=new KardexMovimientoWriter(new MovimientoInventarioRepository(db,new Mock<IUsuarioScopeService>().Object));
                var registrar=new RecepcionCompraKardexRegistrar(writer,current.Object,serial?new CosteoRecepcionConfirmada(db):null);
                var materializador=new RecepcionCompraExistenciaMaterializador(new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)));
                await using(var tx=db.Database.BeginTransaction())
                {
                    await registrar.PrepararCosteoConfirmacionAsync();
                    var cambios=await materializador.AplicarAsync(rec.Detalles);await registrar.RegistrarConfirmacionAsync(rec,cambios);
                    if(serial)
                    {
                        var partes=series.Select(x=>new PartidaTrazableComercial(lote!.Id,x.Id,1)).ToArray();
                        var asignacion=AsignacionTrazabilidadComercial.Crear(true,true,cantidad,partes);
                        var traza=new RecepcionTrazabilidadComercial(db,new TrazabilidadInventarioRepository(db));
                        await traza.RegistrarEntradaAsync(rec,[new EntradaRecepcionTrazable(det.Id,variante.Id,origen,ubOrigen,asignacion)]);
                    }
                    rec.Confirmar(user,"Fixture",DateTime.UtcNow);await db.SaveChangesAsync();await tx.CommitAsync();
                }
                return new(empresa,user,origen,destino,ubOrigen,ubDestino,variante.Id,series.Select(x=>x.Id).ToArray(),lote?.Id,serial);
            }
            Mock<IUnitOfWork> Uow(AppDbContext db)
            {
                var m=new Mock<IUnitOfWork>();m.Setup(x=>x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>())).Returns(async (Func<Task> action)=>{
                    await using var tx=await db.Database.BeginTransactionAsync();await action();await tx.CommitAsync();});return m;
            }
            var a=await Crear("A",false);var b=await Crear("B",true);
            async Task<(int Oro,int Res,int Dest,int Transit)> Stocks(Fixture f)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                var o=await db.Set<ExistenciaVariante>().SingleAsync(x=>x.ProductoVarianteId==f.Variante&&x.AlmacenId==f.Origen&&x.UbicacionAlmacenId==f.UbOrigen);
                var z=await db.Set<ExistenciaVariante>().SingleAsync(x=>x.ProductoVarianteId==f.Variante&&x.AlmacenId==f.Destino&&x.UbicacionAlmacenId==f.UbDestino);
                return(o.StockFisico,o.StockReservado,z.StockFisico,z.StockTransito);
            }
            async Task<int> Reservar(Fixture f)
            {
                var http=Http(f.Empresa);await using var db=new AppDbContext(opt,httpContextAccessor:http);
                var current=Current(f.Usuario);
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,http,NullLogger<AuditoriaService>.Instance);
                var svc=new ReservaInventarioService(new ReservaInventarioRepository(db),new ProductoVarianteRepository(db),
                    new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)),current.Object,audit,Uow(db).Object);
                var res=await svc.CreateAsync(new(){Detalles=[new(){ProductoVarianteId=f.Variante,AlmacenId=f.Origen,UbicacionAlmacenId=f.UbOrigen,Cantidad=3}]});
                var activa=await svc.ActivarAsync(res.Id);Assert.Equal("Activa",activa.Estado);
                return res.Id;
            }
            async Task<(int Id,int Det)> Traslado(Fixture f,int cantidad,int aprobado)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                var t=new TransferenciaInventario{Numero="QA-AUD07-TRF-"+Guid.NewGuid().ToString("N")[..8],AlmacenOrigenId=f.Origen,AlmacenDestinoId=f.Destino};
                var d=new TransferenciaInventarioDetalle{ProductoVarianteId=f.Variante,UbicacionOrigenId=f.UbOrigen,UbicacionDestinoId=f.UbDestino};
                d.EstablecerCantidadSolicitada(cantidad);t.Detalles.Add(d);t.Solicitar(f.Usuario,DateTime.UtcNow);d.AprobarCantidad(aprobado);t.Aprobar(f.Usuario,DateTime.UtcNow);db.Add(t);await db.SaveChangesAsync();
                return(t.Id,d.Id);
            }
            async Task<T> Mover<T>(Fixture f,Func<TransferenciaInventarioMovimientoService,Task<T>> op)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                var writer=new KardexMovimientoWriter(new MovimientoInventarioRepository(db,new Mock<IUsuarioScopeService>().Object));
                var svc=new TransferenciaInventarioMovimientoService(new TransferenciaInventarioRepository(db),
                    new TransferenciaInventarioExistenciaService(new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db))),
                    writer,Current(f.Usuario).Object,Uow(db).Object,new TransferenciaSerieCustodia(db,new TrazabilidadInventarioRepository(db)),
                    new CosteoTransferenciaInventario(db,f.Valorado?new CosteoSalidaPedidoConfirmado(db):null));
                return await op(svc);
            }
            static DespacharTransferenciaInventarioDto Des(int d,int q,params int[] p)=>new(){Detalles=[new(){DetalleId=d,CantidadDespachada=q,PartidasSerieIds=[..p]}]};
            static RecibirTransferenciaInventarioDto Rec(int d,int r,int f,int dan,int s,params int[] p)=>new(){Detalles=[new(){DetalleId=d,CantidadRecibida=r,CantidadFaltante=f,CantidadDanada=dan,CantidadSobrante=s,PartidasSerieIds=[..p]}]};
            Assert.Equal((12,0,0,0),await Stocks(a));Assert.Equal((2,0,0,0),await Stocks(b));
            var reserva=await Reservar(a);Assert.Equal((12,3,0,0),await Stocks(a));
            var tr=await Traslado(a,6,5);
            Assert.Equal("EnTransito",(await Mover(a,s=>s.DespacharAsync(tr.Id,Des(tr.Det,5))))!.Estado);
            Assert.Equal((7,3,0,5),await Stocks(a));
            Assert.Null(await Mover(b,s=>s.RecibirAsync(tr.Id,Rec(tr.Det,2,1,2,2))));
            Assert.Equal((2,0,0,0),await Stocks(b));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Mover(a,s=>s.RecibirAsync(tr.Id,Rec(tr.Det,1,1,0,0))));
            Assert.Equal((7,3,0,5),await Stocks(a));
            var exceso=await Traslado(a,5,5);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Mover(a,s=>s.DespacharAsync(exceso.Id,Des(exceso.Det,5))));
            Assert.Equal((7,3,0,5),await Stocks(a));
            var final=await Mover(a,s=>s.RecibirAsync(tr.Id,Rec(tr.Det,2,1,2,2)));
            Assert.Equal("Recibida",final!.Estado);
            var d=Assert.Single(final.Detalles);Assert.Equal((2,1,2,2),(d.CantidadRecibida,d.CantidadFaltante,d.CantidadDanada,d.CantidadSobrante));
            Assert.Equal((7,3,2,0),await Stocks(a));
            Assert.Equal("Recibida",(await Mover(a,s=>s.RecibirAsync(tr.Id,Rec(tr.Det,2,1,2,2))))!.Estado);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Mover(a,s=>s.CancelarAsync(tr.Id,new(){Motivo="No permitido"})));
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                var r=await db.Set<ReservaInventario>().SingleAsync(r=>r.Id==reserva);Assert.Equal(EstadoReservaInventario.Activa,r.Estado);
                var ms=await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==tr.Id).OrderBy(m=>m.Id).ToArrayAsync();
                Assert.Equal(2,ms.Length);Assert.Equal(CausaMovimientoInventario.TransferenciaDespacho,ms[0].Causa);
                Assert.Equal(CausaMovimientoInventario.TransferenciaRecepcion,ms[1].Causa);
                Assert.Equal((12,7,5),(ms[0].StockAnterior,ms[0].StockNuevo,ms[0].Cantidad));
                Assert.Equal((0,2,2),(ms[1].StockAnterior,ms[1].StockNuevo,ms[1].Cantidad));
                Assert.Equal(a.UbOrigen,ms[0].UbicacionAlmacenId);Assert.Equal(a.UbDestino,ms[1].UbicacionAlmacenId);
                Assert.Equal(0,await db.Set<AsignacionCostoMovimientoInventario>().CountAsync(x=>x.ProductoVarianteId==a.Variante));
                Assert.Empty(await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==exceso.Id).ToListAsync());
            }
            var tb=await Traslado(b,1,1);int partida,hermana;
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(b.Empresa)))
            {
                partida=await db.PartidasTrazabilidadComercial.Where(p=>p.SerieInventarioId==b.Series[0]).Select(p=>p.Id).SingleAsync();
                hermana=await db.PartidasTrazabilidadComercial.Where(p=>p.SerieInventarioId==b.Series[1]).Select(p=>p.Id).SingleAsync();
            }
            Assert.Null(await Mover(a,s=>s.DespacharAsync(tb.Id,Des(tb.Det,1,partida))));
            Assert.Equal("EnTransito",(await Mover(b,s=>s.DespacharAsync(tb.Id,Des(tb.Det,1,partida))))!.Estado);
            Assert.Equal((1,0,0,1),await Stocks(b));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Mover(b,s=>s.RecibirAsync(tb.Id,Rec(tb.Det,0,1,0,0,partida))));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Mover(b,s=>s.RecibirAsync(tb.Id,Rec(tb.Det,1,0,0,0,hermana))));
            Assert.Equal((1,0,0,1),await Stocks(b));
            var cancel=new CancelarTransferenciaInventarioDto{Motivo="QA serial retorna a posición original"};
            var concurrentes=await Task.WhenAll(Mover(b,s=>s.CancelarAsync(tb.Id,cancel)),Mover(b,s=>s.CancelarAsync(tb.Id,cancel)));
            Assert.All(concurrentes,x=>Assert.Equal("Cancelada",x!.Estado));
            Assert.Equal((2,0,0,0),await Stocks(b));Assert.Equal((7,3,2,0),await Stocks(a));
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(b.Empresa)))
            {
                var series=await db.Set<SerieInventario>().Where(x=>b.Series.Contains(x.Id)).ToListAsync();
                Assert.Equal(2,series.Count);Assert.All(series,x=>Assert.Equal(EstadoSerieInventario.Disponible,x.Estado));
                Assert.All(series,x=>Assert.Equal(b.Lote,x.LoteInventarioId));
                var p=await db.PartidasTrazabilidadComercial.SingleAsync(x=>x.Id==partida);
                Assert.Equal(b.Origen,p.AlmacenId);Assert.Equal(b.UbOrigen,p.UbicacionAlmacenId);Assert.Equal(b.Lote,p.LoteInventarioId);
                var e=await db.TransicionesTrazabilidadComercial.Where(x=>x.PartidaTrazabilidadComercialId==partida).OrderBy(x=>x.Id).ToListAsync();
                Assert.Equal(new[]{EtapaCustodiaComercial.Entrada,EtapaCustodiaComercial.DespachoTransferencia,EtapaCustodiaComercial.CancelacionTransferencia},e.Select(x=>x.Etapa));
                Assert.All(e,x=>Assert.NotNull(x.MovimientoInventarioId));
                Assert.Single(await db.TransicionesTrazabilidadComercial.Where(x=>x.PartidaTrazabilidadComercialId==hermana).ToListAsync());
                var ms=await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==tb.Id).OrderBy(m=>m.Id).ToArrayAsync();
                Assert.Equal(2,ms.Length);Assert.Equal(CausaMovimientoInventario.TransferenciaDespacho,ms[0].Causa);Assert.Equal(CausaMovimientoInventario.TransferenciaCancelacion,ms[1].Causa);
                Assert.Equal((2,1,1),(ms[0].StockAnterior,ms[0].StockNuevo,ms[0].Cantidad));Assert.Equal((1,2,1),(ms[1].StockAnterior,ms[1].StockNuevo,ms[1].Cantidad));
                var capa=Assert.Single(await db.Set<CapaCostoInventario>().Where(x=>x.ProductoVarianteId==b.Variante).ToListAsync());
                Assert.Equal(2,capa.CantidadRestante);Assert.Equal(20m,capa.ValorRestante);
                var ids=ms.Select(m=>m.Id).ToArray();var costos=await db.Set<AsignacionCostoMovimientoInventario>().Where(x=>ids.Contains(x.MovimientoInventarioId)).ToListAsync();
                Assert.Equal(2,costos.Count);Assert.All(costos,x=>{Assert.Equal(capa.Id,x.CapaCostoInventarioId);Assert.Equal(10m,x.CostoTotal);});
            }
            Console.WriteLine("QA_AUD07_CAUSAL=PASS; A_ORIGEN=7; RESERVA=3; DESTINO=2; TRANSITO=0; B_CANCEL=2; FIFO=20; SERIES=2; AISLAMIENTO=PASS");
        }
        finally{await using var cleanup=new AppDbContext(opt);await cleanup.Database.EnsureDeletedAsync();}
    }
    private static HttpContextAccessor Http(int empresa)
    {var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};h.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;return h;}
    private static Mock<ICurrentUserService> Current(int user)
    {var m=new Mock<ICurrentUserService>();m.SetupGet(x=>x.UsuarioId).Returns(user);m.SetupGet(x=>x.EstaAutenticado).Returns(true);m.SetupGet(x=>x.NombreUsuario).Returns("fixture");return m;}
}
