using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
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

public sealed class Phy03FactAttribute : FactAttribute
{
    public Phy03FactAttribute(){if(Environment.GetEnvironmentVariable("QA_PHY03_MYSQL")!="true")Skip="PHY03 requiere MySQL descartable de CI.";}
}
public sealed class QaPhy03LoteExpedienteMySqlTests
{
    private sealed record Fixture(int Empresa,int Usuario,int Almacen,int Variante,int Lote,int? LoteHermano,int Evento,int? EventoHermano);
    [Phy03Fact,Trait("Category","Integration")]
    public async Task A_B_Evento_Hermano_Retencion_Historial_Saldo_Kardex_Intactos()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy03_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using(var bootstrap=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(bootstrap);
            async Task<Fixture> CrearFixture(string k,bool hermano)
            {
                int empresa,user,almacen;
                await using(var setup=new AppDbContext(opt))
                {
                    var owner=new Empresa("PHY03 "+k);setup.Add(owner);await setup.SaveChangesAsync();empresa=owner.Id;
                    var role=new Rol{Nombre="PHY03 "+k,NombreNormalizado="PHY03-"+k,Activo=true};
                    setup.Add(role);await setup.SaveChangesAsync();
                    var u=new Usuario{NombreUsuario="phy03"+k,NombreCompleto="Fixture "+k,PasswordHash="synthetic-disabled",RolId=role.Id};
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
                var categoria=new Categoria{Nombre="PHY03 "+k};
                var proveedor=new Proveedor{Nombre="Proveedor sintético "+k};
                db.AddRange(categoria,proveedor);await db.SaveChangesAsync();
                var producto=new Producto{Nombre="Producto "+k,CategoriaId=categoria.Id,Costo=10m,Precio=12m};
                db.Add(producto);await db.SaveChangesAsync();
                var variante=new ProductoVariante{ProductoId=producto.Id,Sku="PHY03-"+k};
                variante.ConfigurarTrazabilidad(true,false,false);db.Add(variante);await db.SaveChangesAsync();
                var lote=new LoteInventario{ProductoVarianteId=variante.Id};lote.ConfigurarIdentidad("LOTE-1",null,null,false);
                var l2=new LoteInventario{ProductoVarianteId=variante.Id};l2.ConfigurarIdentidad("LOTE-2",null,null,false);
                db.Add(lote);if(hermano)db.Add(l2);await db.SaveChangesAsync();
                var existencia=new ExistenciaVariante{ProductoVarianteId=variante.Id,AlmacenId=almacen};
                existencia.EstablecerStocks(0,0,0,0,null);db.Add(existencia);
                await new PoliticaCosteoInventarioRepository(db).AddAsync(PoliticaCosteoInventario.Crear(empresa,MetodoCosteoInventario.FIFO,DateTime.UtcNow.AddMinutes(-10),"QA PHY03"));
                await db.SaveChangesAsync();
                var oc=new OrdenCompra{NumeroOrden="OC-PHY03-"+k,ProveedorId=proveedor.Id,ProveedorNombreSnapshot=proveedor.Nombre};
                var linea=new OrdenCompraDetalle{OrdenCompra=oc,ProductoId=producto.Id,ProductoVarianteId=variante.Id};linea.EstablecerValores(10m,10m);
                db.AddRange(oc,linea);await db.SaveChangesAsync();
                var rec=new RecepcionCompra{NumeroRecepcion="REC-PHY03-"+k,OrdenCompraId=oc.Id};
                var det=new RecepcionCompraDetalle{RecepcionCompra=rec,OrdenCompraDetalleId=linea.Id,ProductoId=producto.Id,ProductoVarianteId=variante.Id,AlmacenId=almacen,CostoUnitarioSnapshot=10m};
                det.EstablecerCantidades(10m);rec.Detalles.Add(det);db.Add(rec);await db.SaveChangesAsync();
                var current=Current(user);var scopeMock=new Mock<IUsuarioScopeService>();
                var writer=new KardexMovimientoWriter(new MovimientoInventarioRepository(db,scopeMock.Object));
                var registrar=new RecepcionCompraKardexRegistrar(writer,current.Object,new CosteoRecepcionConfirmada(db));
                var materializador=new RecepcionCompraExistenciaMaterializador(new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)));
                var traza=new RecepcionTrazabilidadComercial(db,new TrazabilidadInventarioRepository(db));
                var partes=hermano?new[]{new PartidaTrazableComercial(lote.Id,null,5),new PartidaTrazableComercial(l2.Id,null,5)}:
                    new[]{new PartidaTrazableComercial(lote.Id,null,10)};
                var asignacion=AsignacionTrazabilidadComercial.Crear(true,false,10,partes);
                await using(var tx=db.Database.BeginTransaction())
                {
                    await registrar.PrepararCosteoConfirmacionAsync();
                    var cambios=await materializador.AplicarAsync(rec.Detalles);await registrar.RegistrarConfirmacionAsync(rec,cambios);
                    await traza.RegistrarEntradaAsync(rec,[new EntradaRecepcionTrazable(det.Id,variante.Id,almacen,null,asignacion)]);
                    rec.Confirmar(user,"Fixture",DateTime.UtcNow);await db.SaveChangesAsync();await tx.CommitAsync();
                }
                var p=await db.PartidasTrazabilidadComercial.Where(p=>p.EmpresaId==empresa&&p.LoteInventarioId==lote.Id).SingleAsync();
                var eventId=await db.TransicionesTrazabilidadComercial.Where(e=>e.EmpresaId==empresa&&e.PartidaTrazabilidadComercialId==p.Id).Select(e=>e.Id).SingleAsync();
                int? other=null;
                if(hermano)
                {
                    var p2=await db.PartidasTrazabilidadComercial.Where(p=>p.EmpresaId==empresa&&p.LoteInventarioId==l2.Id).SingleAsync();
                    other=await db.TransicionesTrazabilidadComercial.Where(e=>e.EmpresaId==empresa&&e.PartidaTrazabilidadComercialId==p2.Id).Select(e=>e.Id).SingleAsync();
                }
                return new(empresa,user,almacen,variante.Id,lote.Id,hermano?l2.Id:null,eventId,other);
            }
            var a=await CrearFixture("A",true);var b=await CrearFixture("B",false);
            async Task<T> Run<T>(Fixture f,Func<LoteExpedienteRepository,StorageTenantContext,Task<T>> action)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(f.Empresa));
                var audit=new AuditoriaService(new AuditoriaRepository(db),Current(f.Usuario).Object,Http(f.Empresa),NullLogger<AuditoriaService>.Instance);
                return await action(new LoteExpedienteRepository(db,audit),StorageTenantContext.Desde(new UsuarioTenantScopeActual(f.Usuario,f.Empresa,1,"Admin",true)));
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
            Assert.Equal(10,beforeA.Stock);Assert.Equal(10,beforeB.Stock);
            var e=await Run(a,(r,t)=>r.EventoAsync(t,a.Variante,a.Lote,a.Evento,default));Assert.NotNull(e);
            Assert.Null(await Run(a,(r,t)=>r.EventoAsync(t,a.Variante,a.Lote,a.EventoHermano!.Value,default)));
            Assert.Null(await Run(b,(r,t)=>r.EventoAsync(t,a.Variante,a.Lote,a.Evento,default)));
            var raw=new byte[]{1,2,3,4};using var preparado=new EvidenciaLotePreparada(new MemoryStream(raw),"image/png",
                Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(raw)).ToLowerInvariant());
            var u=new EvidenciaLoteUpload{Id=Guid.NewGuid().ToString("N"),EventoId=a.Evento,Tipo=TipoEvidenciaLote.ControlCalidad,RetencionDias=365};
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,(r,t)=>r.ReservarAsync(t,e with{LoteId=a.LoteHermano!.Value},u,preparado,default)));
            var reservado=await Run(a,(r,t)=>r.ReservarAsync(t,e,u,preparado,default));Assert.Equal(0,reservado.Estado);
            var confirmed=await Run(a,(r,t)=>r.ConfirmarAsync(t,reservado,(_,_)=>Task.CompletedTask,default));Assert.Equal(1,confirmed.Estado);
            Assert.Equal(e.EventoId,confirmed.EventoId);Assert.Equal(a.Lote,confirmed.LoteId);Assert.Equal(a.Usuario,confirmed.ResponsableUsuarioId);
            Assert.Equal(e.FechaEventoUtc,confirmed.FechaEventoUtc);Assert.True(confirmed.FechaRegistroUtc>=confirmed.FechaEventoUtc);
            Assert.Null(await Run(b,(r,t)=>r.ObtenerAsync(t,a.Variante,a.Lote,a.Evento,u.Id,default)));
            Assert.Null(await Run(a,(r,t)=>r.ObtenerAsync(t,a.Variante,a.LoteHermano!.Value,a.EventoHermano!.Value,u.Id,default)));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,(r,t)=>r.IniciarRetiroAsync(t,confirmed,default)));
            var replay=await Run(a,(r,t)=>r.ReservarAsync(t,e,u,preparado,default));Assert.Equal(confirmed,replay);
            var notSame=new EvidenciaLoteUpload{Id=u.Id,EventoId=a.Evento,Tipo=TipoEvidenciaLote.Danos,RetencionDias=365};
            await Assert.ThrowsAsync<ConflictException>(()=>Run(a,(r,t)=>r.ReservarAsync(t,e,notSame,preparado,default)));
            var inmediata=new EvidenciaLoteUpload{Id=Guid.NewGuid().ToString("N"),EventoId=a.Evento,Tipo=TipoEvidenciaLote.Inspeccion,RetencionDias=0};
            var temp=await Run(a,(r,t)=>r.ReservarAsync(t,e,inmediata,preparado,default));
            var lista=await Run(a,(r,t)=>r.ConfirmarAsync(t,temp,(_,_)=>Task.CompletedTask,default));
            var retiro=await Run(a,(r,t)=>r.IniciarRetiroAsync(t,lista,default));Assert.Equal(2,retiro.Estado);
            var final=await Run(a,(r,t)=>r.TerminarRetiroAsync(t,retiro,default));Assert.Equal(3,final.Estado);Assert.NotNull(final.RetiradoUtc);
            await using(var verify=new AppDbContext(opt))
            {
                await QaLoteExpedientePhysicalContract.VerificarAsync(verify);
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE LotesExpedienteEvidencias SET FechaRegistroUtc=UTC_TIMESTAMP(6) WHERE EmpresaId={a.Empresa} AND Id={u.Id}"));
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE LotesExpedienteEvidencias SET LoteId={a.LoteHermano!.Value} WHERE EmpresaId={a.Empresa} AND Id={u.Id}"));
                await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM LotesExpedienteEvidencias WHERE EmpresaId={a.Empresa} AND Id={inmediata.Id}"));
                var contrato=TenantBackupContract.Cargar();Assert.Equal(203,contrato.Tablas);
                var consulta=Assert.Single(contrato.Preparar(contrato.EsquemaEsperado(),contrato.MigracionBase).Where(x=>x.Tabla=="LotesExpedienteEvidencias"));
                Assert.Equal("expediente-lote",consulta.Adjuntos);Assert.DoesNotContain("ResponsableUsuarioId",consulta.Columnas);Assert.Contains("t.EmpresaId=@empresa",consulta.Sql);
            }
            Assert.Equal(beforeA,await Snap(a));Assert.Equal(beforeB,await Snap(b));
        }
        finally{await using var cleanup=new AppDbContext(opt);await cleanup.Database.EnsureDeletedAsync();}
    }
    private static HttpContextAccessor Http(int empresa)
    {var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};h.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;return h;}
    private static Mock<ICurrentUserService> Current(int user)
    {var m=new Mock<ICurrentUserService>();m.SetupGet(x=>x.UsuarioId).Returns(user);m.SetupGet(x=>x.EstaAutenticado).Returns(true);m.SetupGet(x=>x.NombreUsuario).Returns("fixture");return m;}
}
