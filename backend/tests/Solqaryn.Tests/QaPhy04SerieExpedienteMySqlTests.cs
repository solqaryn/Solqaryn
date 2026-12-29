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

public sealed class Phy04FactAttribute : FactAttribute
{
    public Phy04FactAttribute(){if(Environment.GetEnvironmentVariable("QA_PHY04_MYSQL")!="true")Skip="PHY04 requiere MySQL descartable de CI.";}
}
public sealed class QaPhy04SerieExpedienteMySqlTests
{
    private sealed record Fixture(int Empresa,int Usuario,int Almacen,int Variante,int Serie,int? SerieHermana,int? Lote,int Evento,int? EventoHermano);
    [Phy04Fact,Trait("Category","Integration")]
    public async Task A_B_Serie_Hermana_LoteOpcional_Retencion_Historial_Saldo_Kardex_Intactos()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy04_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using(var bootstrap=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(bootstrap);
            async Task<Fixture> CrearFixture(string k,bool hermano)
            {
                int empresa,user,almacen;
                await using(var setup=new AppDbContext(opt))
                {
                    var owner=new Empresa("PHY04 "+k);setup.Add(owner);await setup.SaveChangesAsync();empresa=owner.Id;
                    var role=new Rol{Nombre="PHY04 "+k,NombreNormalizado="PHY04-"+k,Activo=true};
                    setup.Add(role);await setup.SaveChangesAsync();
                    var u=new Usuario{NombreUsuario="phy04"+k,NombreCompleto="Fixture "+k,PasswordHash="synthetic-disabled",RolId=role.Id};
                    setup.Add(u);await setup.SaveChangesAsync();user=u.Id;
                    setup.Add(new UsuarioEmpresa(user,empresa,role.Id));await setup.SaveChangesAsync();
                    await using var tx=await setup.Database.BeginTransactionAsync();
                    await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,empresa);
                    var suc=new Sucursal{EmpresaId=empresa,Codigo="P3"+k,Nombre="Sucursal "+k};
                    var w=new Almacen{Sucursal=suc,Codigo="W3"+k,Nombre="Bodega "+k,Tipo=TipoAlmacen.Bodega};
                    setup.AddRange(suc,w);await setup.SaveChangesAsync();almacen=w.Id;await tx.CommitAsync();
                }
                var http=Http(empresa);
                await using var db=new AppDbContext(opt,httpContextAccessor:http);
                var categoria=new Categoria{Nombre="PHY04 "+k};
                var proveedor=new Proveedor{Nombre="Proveedor sintético "+k};
                db.AddRange(categoria,proveedor);await db.SaveChangesAsync();
                var producto=new Producto{Nombre="Producto "+k,CategoriaId=categoria.Id,Costo=10m,Precio=12m};
                db.Add(producto);await db.SaveChangesAsync();
                var variante=new ProductoVariante{ProductoId=producto.Id,Sku="PHY04-"+k};
                variante.ConfigurarTrazabilidad(!hermano,true,false);db.Add(variante);await db.SaveChangesAsync();
                LoteInventario? lote=null;
                if(!hermano){lote=new LoteInventario{ProductoVarianteId=variante.Id};lote.ConfigurarIdentidad("LOTE-B",null,null,false);db.Add(lote);await db.SaveChangesAsync();}
                var unidad=new SerieInventario{ProductoVarianteId=variante.Id};unidad.ConfigurarIdentidad("QA-PHY04-"+k+"-U1");
                var unidad2=new SerieInventario{ProductoVarianteId=variante.Id};unidad2.ConfigurarIdentidad("QA-PHY04-"+k+"-U2");
                if(lote is not null)unidad.VincularLote(lote);
                db.Add(unidad);if(hermano)db.Add(unidad2);await db.SaveChangesAsync();
                var cantidad=hermano?2:1;
                var existencia=new ExistenciaVariante{ProductoVarianteId=variante.Id,AlmacenId=almacen};
                existencia.EstablecerStocks(0,0,0,0,null);db.Add(existencia);
                await new PoliticaCosteoInventarioRepository(db).AddAsync(PoliticaCosteoInventario.Crear(empresa,MetodoCosteoInventario.FIFO,DateTime.UtcNow.AddMinutes(-10),"QA PHY04"));
                await db.SaveChangesAsync();
                var oc=new OrdenCompra{NumeroOrden="OC-PHY04-"+k,ProveedorId=proveedor.Id,ProveedorNombreSnapshot=proveedor.Nombre};
                var linea=new OrdenCompraDetalle{OrdenCompra=oc,ProductoId=producto.Id,ProductoVarianteId=variante.Id};linea.EstablecerValores(cantidad,10m);
                db.AddRange(oc,linea);await db.SaveChangesAsync();
                var rec=new RecepcionCompra{NumeroRecepcion="REC-PHY04-"+k,OrdenCompraId=oc.Id};
                var det=new RecepcionCompraDetalle{RecepcionCompra=rec,OrdenCompraDetalleId=linea.Id,ProductoId=producto.Id,ProductoVarianteId=variante.Id,AlmacenId=almacen,CostoUnitarioSnapshot=10m};
                det.EstablecerCantidades(cantidad);rec.Detalles.Add(det);db.Add(rec);await db.SaveChangesAsync();
                var current=Current(user);var scopeMock=new Mock<IUsuarioScopeService>();
                var writer=new KardexMovimientoWriter(new MovimientoInventarioRepository(db,scopeMock.Object));
                var registrar=new RecepcionCompraKardexRegistrar(writer,current.Object,new CosteoRecepcionConfirmada(db));
                var materializador=new RecepcionCompraExistenciaMaterializador(new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)));
                var traza=new RecepcionTrazabilidadComercial(db,new TrazabilidadInventarioRepository(db));
                var partes=hermano?new[]{new PartidaTrazableComercial(null,unidad.Id,1),new PartidaTrazableComercial(null,unidad2.Id,1)}:
                    new[]{new PartidaTrazableComercial(lote!.Id,unidad.Id,1)};
                var asignacion=AsignacionTrazabilidadComercial.Crear(!hermano,true,cantidad,partes);
                await using(var tx=db.Database.BeginTransaction())
                {
                    await registrar.PrepararCosteoConfirmacionAsync();
                    var cambios=await materializador.AplicarAsync(rec.Detalles);await registrar.RegistrarConfirmacionAsync(rec,cambios);
                    await traza.RegistrarEntradaAsync(rec,[new EntradaRecepcionTrazable(det.Id,variante.Id,almacen,null,asignacion)]);
                    rec.Confirmar(user,"Fixture",DateTime.UtcNow);await db.SaveChangesAsync();await tx.CommitAsync();
                }
                var p=await db.PartidasTrazabilidadComercial.Where(p=>p.EmpresaId==empresa&&p.SerieInventarioId==unidad.Id).SingleAsync();
                var eventId=await db.TransicionesTrazabilidadComercial.Where(e=>e.EmpresaId==empresa&&e.PartidaTrazabilidadComercialId==p.Id).Select(e=>e.Id).SingleAsync();
                int? other=null;
                if(hermano)
                {
                    var p2=await db.PartidasTrazabilidadComercial.Where(p=>p.EmpresaId==empresa&&p.SerieInventarioId==unidad2.Id).SingleAsync();
                    other=await db.TransicionesTrazabilidadComercial.Where(e=>e.EmpresaId==empresa&&e.PartidaTrazabilidadComercialId==p2.Id).Select(e=>e.Id).SingleAsync();
                }
                return new(empresa,user,almacen,variante.Id,unidad.Id,hermano?unidad2.Id:null,lote?.Id,eventId,other);
            }
            var a=await CrearFixture("A",true);var b=await CrearFixture("B",false);
            async Task<T> Run<T>(Fixture f,Func<SerieExpedienteRepository,StorageTenantContext,Task<T>> action)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                var audit=new AuditoriaService(new AuditoriaRepository(db),Current(f.Usuario).Object,Http(f.Empresa),NullLogger<AuditoriaService>.Instance);
                return await action(new SerieExpedienteRepository(db,audit,new Mock<IPermisoService>().Object),StorageTenantContext.Desde(new UsuarioTenantScopeActual(f.Usuario,f.Empresa,1,"Admin",true)));
            }
            async Task<(int Stock,int Movimientos,int Eventos,int Fotos)> Snap(Fixture f)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                return (await db.Set<ExistenciaVariante>().Where(x=>x.ProductoVarianteId==f.Variante).Select(x=>x.StockFisico).SingleAsync(),
                    await db.MovimientosInventario.CountAsync(x=>x.ProductoVarianteId==f.Variante),
                    await db.TransicionesTrazabilidadComercial.CountAsync(x=>x.EmpresaId==f.Empresa),
                    await db.ProductoImagenes.CountAsync(x=>x.ProductoVarianteId==f.Variante));
            }
            var beforeA=await Snap(a);var beforeB=await Snap(b);
            Assert.Equal(2,beforeA.Stock);Assert.Equal(1,beforeB.Stock);
            var e=await Run(a,(r,t)=>r.EventoAsync(t,a.Variante,a.Serie,a.Evento,default));Assert.NotNull(e);
            Assert.Null(await Run(a,(r,t)=>r.EventoAsync(t,a.Variante,a.Serie,a.EventoHermano!.Value,default)));
            Assert.Null(await Run(b,(r,t)=>r.EventoAsync(t,a.Variante,a.Serie,a.Evento,default)));
            var raw=new byte[]{1,2,3,4};using var preparado=new EvidenciaLotePreparada(new MemoryStream(raw),"image/png",
                Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(raw)).ToLowerInvariant());
            var u=new EvidenciaSerieUpload{Id=Guid.NewGuid().ToString("N"),EventoId=a.Evento,Tipo=TipoEvidenciaSerie.Condicion,RetencionDias=365};
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,(r,t)=>r.ReservarAsync(t,e with{SerieId=a.SerieHermana!.Value},u,preparado,default)));
            var reservado=await Run(a,(r,t)=>r.ReservarAsync(t,e,u,preparado,default));Assert.Equal(0,reservado.Estado);
            var confirmed=await Run(a,(r,t)=>r.ConfirmarAsync(t,reservado,(_,_)=>Task.CompletedTask,default));Assert.Equal(1,confirmed.Estado);
            Assert.Equal(e.EventoId,confirmed.EventoId);Assert.Equal(a.Serie,confirmed.SerieId);Assert.Null(confirmed.LoteId);Assert.Equal(a.Usuario,confirmed.ResponsableUsuarioId);
            Assert.Equal(e.FechaEventoUtc,confirmed.FechaEventoUtc);Assert.True(confirmed.FechaRegistroUtc>=confirmed.FechaEventoUtc);
            Assert.Null(await Run(b,(r,t)=>r.ObtenerAsync(t,a.Variante,a.Serie,a.Evento,u.Id,default)));
            Assert.Null(await Run(a,(r,t)=>r.ObtenerAsync(t,a.Variante,a.SerieHermana!.Value,a.EventoHermano!.Value,u.Id,default)));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,(r,t)=>r.IniciarRetiroAsync(t,confirmed,default)));
            var replay=await Run(a,(r,t)=>r.ReservarAsync(t,e,u,preparado,default));Assert.Equal(confirmed,replay);
            var notSame=new EvidenciaSerieUpload{Id=u.Id,EventoId=a.Evento,Tipo=TipoEvidenciaSerie.Mantenimiento,RetencionDias=365};
            await Assert.ThrowsAsync<ConflictException>(()=>Run(a,(r,t)=>r.ReservarAsync(t,e,notSame,preparado,default)));
            var inmediata=new EvidenciaSerieUpload{Id=Guid.NewGuid().ToString("N"),EventoId=a.Evento,Tipo=TipoEvidenciaSerie.Condicion,RetencionDias=0};
            var temp=await Run(a,(r,t)=>r.ReservarAsync(t,e,inmediata,preparado,default));
            var lista=await Run(a,(r,t)=>r.ConfirmarAsync(t,temp,(_,_)=>Task.CompletedTask,default));
            var retiro=await Run(a,(r,t)=>r.IniciarRetiroAsync(t,lista,default));Assert.Equal(2,retiro.Estado);
            var final=await Run(a,(r,t)=>r.TerminarRetiroAsync(t,retiro,default));Assert.Equal(3,final.Estado);Assert.NotNull(final.RetiradoUtc);
            await using(var verify=new AppDbContext(opt))
            {
                await QaSerieExpedientePhysicalContract.VerificarAsync(verify);
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE SeriesExpedienteEvidencias SET FechaRegistroUtc=UTC_TIMESTAMP(6) WHERE EmpresaId={a.Empresa} AND Id={u.Id}"));
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE SeriesExpedienteEvidencias SET SerieId={a.SerieHermana!.Value} WHERE EmpresaId={a.Empresa} AND Id={u.Id}"));
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM SeriesExpedienteEvidencias WHERE EmpresaId={a.Empresa} AND Id={inmediata.Id}"));
                var contrato=TenantBackupContract.Cargar();Assert.Equal(205,contrato.Tablas);
                var consulta=Assert.Single(contrato.Preparar(contrato.EsquemaEsperado(),contrato.MigracionBase).Where(x=>x.Tabla=="SeriesExpedienteEvidencias"));
                Assert.Equal("expediente-serie",consulta.Adjuntos);Assert.DoesNotContain("ResponsableUsuarioId",consulta.Columnas);Assert.Contains("t.EmpresaId=@empresa",consulta.Sql);
            }
            Assert.Equal(beforeA,await Snap(a));Assert.Equal(beforeB,await Snap(b));
            // Ejercicio físico real: se mueve sólo A1, no su hermana ni B.
            int destino,partida,detalleId,traslado;
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                var origen=await db.Set<Almacen>().SingleAsync(w=>w.Id==a.Almacen);
                var bodega=new Almacen{SucursalId=origen.SucursalId,Codigo="PHY04DEST",Nombre="Destino PHY04",Tipo=TipoAlmacen.Bodega};
                db.Add(bodega);await db.SaveChangesAsync();destino=bodega.Id;
                var pos=new ExistenciaVariante{ProductoVarianteId=a.Variante,AlmacenId=destino};pos.EstablecerStocks(0,0,0,0,null);db.Add(pos);
                var t=new TransferenciaInventario{Numero="TRF-PHY04",AlmacenOrigenId=a.Almacen,AlmacenDestinoId=destino};
                var d=new TransferenciaInventarioDetalle{ProductoVarianteId=a.Variante};d.EstablecerCantidadSolicitada(1);t.Detalles.Add(d);
                t.Solicitar(a.Usuario,DateTime.UtcNow);d.AprobarCantidad(1);t.Aprobar(a.Usuario,DateTime.UtcNow);
                db.Add(t);await db.SaveChangesAsync();traslado=t.Id;detalleId=d.Id;
                partida=await db.PartidasTrazabilidadComercial.Where(p=>p.SerieInventarioId==a.Serie).Select(p=>p.Id).SingleAsync();
            }
            // El contrato físico guarda el estado de transferencia como texto, no ordinal.
            async Task<IReadOnlyList<OpcionSerieTransferencia>> Opciones(Fixture f,int cursor=0)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                return await new TransferenciaSerieCustodia(db,new TrazabilidadInventarioRepository(db)).OpcionesAsync(traslado,detalleId,cursor,default);
            }
            var opciones=await Opciones(a);
            Assert.Equal(2,opciones.Count);
            Assert.Equal(new[]{a.Serie,a.SerieHermana!.Value}.Order(),opciones.Select(x=>x.SerieId).Order());
            Assert.Contains(opciones,x=>x.PartidaId==partida&&x.SerieId==a.Serie);
            Assert.Empty(await Opciones(b));
            var siguiente=Assert.Single(await Opciones(a,opciones[0].PartidaId));
            Assert.Equal(opciones[1].PartidaId,siguiente.PartidaId);
            async Task<T> Movimiento<T>(Func<TransferenciaInventarioMovimientoService,Task<T>> op)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa));
                var uow=new Mock<IUnitOfWork>();uow.Setup(x=>x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>())).Returns(async (Func<Task> action)=>{
                    await using var tx=await db.Database.BeginTransactionAsync();await action();await tx.CommitAsync();});
                var writer=new KardexMovimientoWriter(new MovimientoInventarioRepository(db,new Mock<IUsuarioScopeService>().Object));
                var service=new TransferenciaInventarioMovimientoService(new TransferenciaInventarioRepository(db),
                    new TransferenciaInventarioExistenciaService(new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db))),
                    writer,Current(a.Usuario).Object,uow.Object,new TransferenciaSerieCustodia(db,new TrazabilidadInventarioRepository(db)),
                    new CosteoTransferenciaInventario(db,new CosteoSalidaPedidoConfirmado(db)));
                return await op(service);
            }
            DespacharTransferenciaInventarioDto Despacho(params int[] ids)=>new(){Detalles=[new(){DetalleId=detalleId,CantidadDespachada=1,PartidasSerieIds=[..ids]}]};
            RecibirTransferenciaInventarioDto Recepcion(params int[] ids)=>new(){Detalles=[new(){DetalleId=detalleId,CantidadRecibida=1,PartidasSerieIds=[..ids]}]};
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Movimiento(s=>s.DespacharAsync(traslado,Despacho())));
            Assert.Equal("EnTransito",(await Movimiento(s=>s.DespacharAsync(traslado,Despacho(partida))))!.Estado);
            Assert.Equal(partida,Assert.Single(await Opciones(a)).PartidaId);
            Assert.Empty(await Opciones(b));
            Assert.Equal("EnTransito",(await Movimiento(s=>s.DespacharAsync(traslado,Despacho(partida))))!.Estado);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Movimiento(s=>s.RecibirAsync(traslado,Recepcion())));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Movimiento(s=>s.RecibirAsync(traslado,new(){Detalles=[new(){DetalleId=detalleId,CantidadFaltante=1,PartidasSerieIds=[partida]}]})));
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                Assert.Equal(EstadoSerieInventario.EnTransito,(await db.Set<SerieInventario>().SingleAsync(s=>s.Id==a.Serie)).Estado);
                Assert.Equal(EstadoSerieInventario.Disponible,(await db.Set<SerieInventario>().SingleAsync(s=>s.Id==a.SerieHermana)).Estado);
                Assert.Equal(0,(await db.Set<ExistenciaVariante>().SingleAsync(x=>x.ProductoVarianteId==a.Variante&&x.AlmacenId==destino)).StockFisico);
                var consulta=new ConsultaTrazabilidadComercial(db);
                Assert.DoesNotContain((await consulta.ListarAsync(a.Variante,a.Almacen,null,0,default))!,p=>p.Id==partida);
                var capa=Assert.Single(await db.Set<CapaCostoInventario>().Where(c=>c.ProductoVarianteId==a.Variante).ToListAsync());
                Assert.Equal(a.Almacen,capa.AlmacenId);Assert.Equal(1,capa.CantidadRestante);
                var momento=Assert.Single(await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==traslado).ToListAsync());
                var costo=Assert.Single(await db.Set<AsignacionCostoMovimientoInventario>().Where(c=>c.MovimientoInventarioId==momento.Id).ToListAsync());
                Assert.Equal(1,costo.Cantidad);Assert.Equal(capa.Id,costo.CapaCostoInventarioId);Assert.Equal(10m,costo.CostoTotal);
            }
            Assert.Equal("Recibida",(await Movimiento(s=>s.RecibirAsync(traslado,Recepcion(partida))))!.Estado);
            Assert.Equal(partida,Assert.Single(await Opciones(a)).PartidaId);
            Assert.Empty(await Opciones(b));
            Assert.Equal("Recibida",(await Movimiento(s=>s.RecibirAsync(traslado,Recepcion(partida))))!.Estado);
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                Assert.Equal(EstadoSerieInventario.Disponible,(await db.Set<SerieInventario>().SingleAsync(s=>s.Id==a.Serie)).Estado);
                var consulta=new ConsultaTrazabilidadComercial(db);
                var nueva=Assert.Single((await consulta.ListarAsync(a.Variante,destino,null,0,default))!);
                Assert.Equal(partida,nueva.Id);Assert.Equal(1,nueva.Disponible);
                var orig=await db.PartidasTrazabilidadComercial.SingleAsync(p=>p.Id==partida);Assert.Equal(a.Almacen,orig.AlmacenId);
                var eventos=await db.TransicionesTrazabilidadComercial.Where(e=>e.PartidaTrazabilidadComercialId==partida).OrderBy(e=>e.Id).ToListAsync();
                Assert.Equal(new[]{EtapaCustodiaComercial.Entrada,EtapaCustodiaComercial.DespachoTransferencia,EtapaCustodiaComercial.RecepcionTransferencia},eventos.Select(e=>e.Etapa));
                Assert.All(eventos,e=>Assert.NotNull(e.MovimientoInventarioId));
                var capas=await db.Set<CapaCostoInventario>().Where(c=>c.ProductoVarianteId==a.Variante).OrderBy(c=>c.Id).ToListAsync();
                Assert.Equal(2,capas.Count);
                var capaOrigen=Assert.Single(capas.Where(c=>c.AlmacenId==a.Almacen));
                var capaDestino=Assert.Single(capas.Where(c=>c.AlmacenId==destino));
                Assert.Equal(1,capaOrigen.CantidadRestante);Assert.Equal(1,capaDestino.CantidadRestante);
                Assert.Equal(capaOrigen.Id,capaDestino.CapaCostoOrigenId);
                Assert.Equal(capaOrigen.CostoUnitario,capaDestino.CostoUnitario);
                Assert.Equal(capaOrigen.FechaOrigenUtc,capaDestino.FechaOrigenUtc);
                Assert.Equal(20m,capas.Sum(c=>c.ValorRestante));
                var m=await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==traslado).OrderBy(m=>m.Id).ToArrayAsync();
                Assert.Equal(2,m.Length);Assert.Equal(capaOrigen.CostoUnitario,m[0].CostoUnitario);
                Assert.Equal(capaOrigen.CostoUnitario,m[1].CostoUnitario);
                var ids=m.Select(x=>x.Id).ToArray();
                var costo=await db.Set<AsignacionCostoMovimientoInventario>().Where(x=>ids.Contains(x.MovimientoInventarioId)).OrderBy(x=>x.MovimientoInventarioId).ToArrayAsync();
                Assert.Equal(2,costo.Length);Assert.Equal(capaOrigen.Id,costo[0].CapaCostoInventarioId);Assert.Equal(capaDestino.Id,costo[1].CapaCostoInventarioId);
                Assert.Equal(costo[0].CostoTotal,costo[1].CostoTotal);

            }
            // Cancelación de la hermana: restaurar la capa original, no crear una nueva adquisición.
            int cancelarId,cancelarDetalle,hermana;
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                var t=new TransferenciaInventario{Numero="TRF-PHY04-CANCEL",AlmacenOrigenId=a.Almacen,AlmacenDestinoId=destino};
                var d=new TransferenciaInventarioDetalle{ProductoVarianteId=a.Variante};d.EstablecerCantidadSolicitada(1);t.Detalles.Add(d);
                t.Solicitar(a.Usuario,DateTime.UtcNow);d.AprobarCantidad(1);t.Aprobar(a.Usuario,DateTime.UtcNow);
                db.Add(t);await db.SaveChangesAsync();cancelarId=t.Id;cancelarDetalle=d.Id;
                hermana=await db.PartidasTrazabilidadComercial.Where(p=>p.SerieInventarioId==a.SerieHermana).Select(p=>p.Id).SingleAsync();
            }
            Assert.Equal("EnTransito",(await Movimiento(s=>s.DespacharAsync(cancelarId,new(){Detalles=[new(){DetalleId=cancelarDetalle,CantidadDespachada=1,PartidasSerieIds=[hermana]}]})))!.Estado);
            Assert.Equal("Cancelada",(await Movimiento(s=>s.CancelarAsync(cancelarId,new(){Motivo="Control cancelación de costo QA"})))!.Estado);
            Assert.Equal("Cancelada",(await Movimiento(s=>s.CancelarAsync(cancelarId,new(){Motivo="Control cancelación de costo QA"})))!.Estado);
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa)))
            {
                var capas=await db.Set<CapaCostoInventario>().Where(c=>c.ProductoVarianteId==a.Variante).ToListAsync();
                Assert.Equal(2,capas.Count);Assert.Equal(20m,capas.Sum(c=>c.ValorRestante));
                var capa=Assert.Single(capas.Where(c=>c.AlmacenId==a.Almacen));Assert.Equal(1,capa.CantidadRestante);
                var io=await db.MovimientosInventario.Where(m=>m.TransferenciaInventarioId==cancelarId).OrderBy(m=>m.Id).ToArrayAsync();
                Assert.Equal(2,io.Length);
                var ids=io.Select(m=>m.Id).ToArray();
                var costos=await db.Set<AsignacionCostoMovimientoInventario>().Where(x=>ids.Contains(x.MovimientoInventarioId)).ToArrayAsync();
                Assert.Equal(2,costos.Length);Assert.All(costos,c=>Assert.Equal(capa.Id,c.CapaCostoInventarioId));
                Assert.Equal(EstadoSerieInventario.Disponible,(await db.Set<SerieInventario>().SingleAsync(x=>x.Id==a.SerieHermana)).Estado);
            }
            var expediente=await Run(a,(r,t)=>r.EventosAsync(t,a.Variante,a.Serie,0,default));
            Assert.Equal(new[]{1,13,14},expediente.Select(x=>x.Etapa));Assert.All(expediente,x=>Assert.Equal(a.Serie,x.SerieId));
            Assert.Equal(confirmed,await Run(a,(r,t)=>r.ObtenerAsync(t,a.Variante,a.Serie,a.Evento,u.Id,default)));
            Assert.Equal(beforeB,await Snap(b));
            await using(var db=new AppDbContext(opt,httpContextAccessor:Http(b.Empresa)))
            {
                var capa=Assert.Single(await db.Set<CapaCostoInventario>().Where(c=>c.ProductoVarianteId==b.Variante).ToListAsync());
                Assert.Equal(1,capa.CantidadRestante);Assert.Equal(10m,capa.ValorRestante);
            }
        }
        finally{await using var cleanup=new AppDbContext(opt);await cleanup.Database.EnsureDeletedAsync();}
    }
    private static HttpContextAccessor Http(int empresa)
    {var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};h.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;return h;}
    private static Mock<ICurrentUserService> Current(int user)
    {var m=new Mock<ICurrentUserService>();m.SetupGet(x=>x.UsuarioId).Returns(user);m.SetupGet(x=>x.EstaAutenticado).Returns(true);m.SetupGet(x=>x.NombreUsuario).Returns("fixture");return m;}
}
