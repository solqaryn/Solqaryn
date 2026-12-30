using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;
using CatalogoPago=Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Tests;

public sealed class Aud08FactAttribute : FactAttribute
{
    public Aud08FactAttribute(){if(Environment.GetEnvironmentVariable("QA_AUD08_MYSQL")!="true")Skip="AUD08 requiere MySQL descartable de CI.";}
}

public sealed class QaAud08CompraContraasientoMySqlTests
{
    private sealed record Tenant(int Empresa,int Usuario,int Rol,int Compra,int Variante,int CuentaDebe,int CuentaHaber,decimal Total);
    private static HttpContextAccessor Http(int empresa)
    {var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};h.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;return h;}
    private static Mock<ICurrentUserService> Current(int user)
    {var m=new Mock<ICurrentUserService>();m.SetupGet(x=>x.UsuarioId).Returns(user);m.SetupGet(x=>x.EstaAutenticado).Returns(true);m.SetupGet(x=>x.NombreUsuario).Returns("qa-aud08-fixture");return m;}
    private static IUsuarioScopeService Scope(int e,int u,int r)
    {
        var s=new Mock<IUsuarioScopeService>();
        s.Setup(x=>x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(u,r,"QA",false){EmpresaId=e});
        s.Setup(x=>x.ObtenerActualAsync(e,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(u,e,r,"QA",false));
        return s.Object;
    }
    private static IUnitOfWork Unit(AppDbContext db)
    {
        var m=new Mock<IUnitOfWork>();m.Setup(x=>x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>())).Returns(async (Func<Task> action)=>{
            await using var tx=await db.Database.BeginTransactionAsync();await action();await tx.CommitAsync();});return m.Object;
    }
    private static ContabilidadTransaccional CuentaTx(AppDbContext db,int e,int u,int r,bool anular=true)
    {
        var p=new Mock<IPermisoService>();
        p.Setup(x=>x.VerificarPermisoAsync(e,ModuloSistema.Finanzas,AccionPermiso.Crear)).Returns(Task.CompletedTask);
        p.Setup(x=>x.VerificarPermisoAsync(e,ModuloSistema.Finanzas,AccionPermiso.Anular)).Returns(anular?Task.CompletedTask:Task.FromException(new ForbiddenAccessException("QA sin permiso")));
        return new(db,Unit(db),Current(u).Object,Scope(e,u,r),p.Object);
    }
    private static IAuditoriaService Audit(AppDbContext db,int u,HttpContextAccessor h)
        =>new AuditoriaService(new AuditoriaRepository(db),Current(u).Object,h,NullLogger<AuditoriaService>.Instance);
    [Aud08Fact,Trait("Category","Integration")]
    public async Task Compra_Fisica_Contabilizada_Anulacion_Y_Contraasiento_Explicito_Aislado()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_aud08_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var date=DateTime.UtcNow.Date;
        try
        {
            await using(var bootstrap=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(bootstrap);
            async Task<Tenant> Crear(string k,decimal costo)
            {
                int e,u,r,w,l;
                await using(var setup=new AppDbContext(opt))
                {
                    var empresa=new Empresa("QA AUD08 "+k);setup.Add(empresa);await setup.SaveChangesAsync();e=empresa.Id;
                    var rol=new Rol{Nombre="QA AUD08 "+k,NombreNormalizado="QA-AUD08-"+k,Activo=true};setup.Add(rol);await setup.SaveChangesAsync();r=rol.Id;
                    var actor=new Usuario{NombreUsuario="qa.aud08."+k,NombreCompleto="QA "+k,PasswordHash="synthetic-disabled",RolId=r};
                    setup.Add(actor);await setup.SaveChangesAsync();u=actor.Id;
                    setup.Add(new UsuarioEmpresa(u,e,r));await setup.SaveChangesAsync();
                    await using var tx=await setup.Database.BeginTransactionAsync();await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,e);
                    var suc=new Sucursal{EmpresaId=e,Codigo="A8"+k,Nombre="Sucursal "+k};
                    var wh=new Almacen{Sucursal=suc,Codigo="A8W"+k,Nombre="Bodega "+k,Tipo=TipoAlmacen.Bodega};
                    setup.AddRange(suc,wh);await setup.SaveChangesAsync();w=wh.Id;
                    var loc=new UbicacionAlmacen{AlmacenId=w,Codigo="LOC",Nombre="Posición",Tipo=TipoUbicacionAlmacen.Bin};
                    setup.Add(loc);await setup.SaveChangesAsync();l=loc.Id;await tx.CommitAsync();
                }
                var http=Http(e);await using var db=new AppDbContext(opt,httpContextAccessor:http);
                var cat=new Categoria{Nombre="QA AUD08 "+k};var prov=new Proveedor{Nombre="Proveedor sintético "+k};
                db.AddRange(cat,prov);await db.SaveChangesAsync();
                var prod=new Producto{Nombre="Producto "+k,CategoriaId=cat.Id,Costo=costo,Precio=costo+2};
                db.Add(prod);await db.SaveChangesAsync();
                var v=new ProductoVariante{ProductoId=prod.Id,Sku="QA-AUD08-"+k};v.ConfigurarTrazabilidad(false,false,false);
                db.Add(v);await db.SaveChangesAsync();
                var ex=new ExistenciaVariante{ProductoVarianteId=v.Id,AlmacenId=w,UbicacionAlmacenId=l};ex.EstablecerStocks(0,0,0,0,null);
                var pay=new CatalogoPago{Codigo="AUD08-"+k,Nombre="QA pendiente "+k,Tipo="Efectivo"};
                db.AddRange(ex,pay);await db.SaveChangesAsync();
                await new PoliticaCosteoInventarioRepository(db).AddAsync(PoliticaCosteoInventario.Crear(e,MetodoCosteoInventario.FIFO,DateTime.UtcNow.AddMinutes(-10),"QA AUD08"));
                await db.SaveChangesAsync();
                var compra=new Compra{NumeroCompra="QA-AUD08-"+k,ProveedorId=prov.Id,ProveedorNombre=prov.Nombre,CreadoPorUsuarioId=u,CreadoPorNombreUsuario="QA",MetodoPagoId=pay.Id,Estado=EstadoDocumento.Borrador,EstadoPago=EstadoPago.Pendiente,Subtotal=costo*2,Total=costo*2,DocumentoReferencia="QA AUD08 "+k};
                compra.Detalles.Add(new CompraDetalle{ProductoId=prod.Id,ProductoVarianteId=v.Id,AlmacenId=w,UbicacionAlmacenId=l,Cantidad=2,CostoUnitario=costo,Subtotal=costo*2,ProductoNombreSnapshot=prod.Nombre,ProductoSkuSnapshot=v.Sku});
                db.Add(compra);await db.SaveChangesAsync();
                var debe=new CuentaContable{Codigo="QA-INV",Nombre="Inventario sintético",Tipo=TipoCuentaContable.Activo};
                var haber=new CuentaContable{Codigo="QA-CXP",Nombre="Cuenta por pagar sintética",Tipo=TipoCuentaContable.Pasivo};
                await CuentaTx(db,e,u,r).EjecutarAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,async()=>{
                    var periodo=new PeriodoContable(date.AddDays(-2),date.AddDays(2));
                    db.AddRange(debe,haber,periodo);await db.SaveChangesAsync();
                    var audit=Audit(db,u,http);
                    await audit.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,"Fixture cuenta sintética",debe.Id,"CuentaContable",motivo:ContabilidadEvidencia.MotivoTitularidad);
                    await audit.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,"Fixture cuenta sintética",haber.Id,"CuentaContable",motivo:ContabilidadEvidencia.MotivoTitularidad);
                    await audit.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.Crear,"Fixture periodo sintético",periodo.Id,"PeriodoContable",motivo:ContabilidadEvidencia.MotivoTitularidad);return true;});
                return new(e,u,r,compra.Id,v.Id,debe.Id,haber.Id,costo*2);
            }
            var a=await Crear("A",10m);var b=await Crear("B",13m);
            async Task<T> CompraOp<T>(Tenant t,Func<CompraService,Task<T>> op)
            {
                var h=Http(t.Empresa);await using var db=new AppDbContext(opt,httpContextAccessor:h);
                var scope=Scope(t.Empresa,t.Usuario,t.Rol);var prod=new ProductoRepository(db);var v=new ProductoVarianteRepository(db);
                var mov=new MovimientoInventarioRepository(db,scope);
                var svc=new CompraService(new CompraRepository(db,Current(t.Usuario).Object,scope),new ProveedorRepository(db),prod,v,
                    new InventarioConcurrencyService(db,prod,v),mov,new MovimientoFinancieroRepository(db,scope),
                    new CalculoService(new DescuentoRepository(db),new ImpuestoRepository(db),new CostoEnvioRepository(db)),
                    Current(t.Usuario).Object,Unit(db),Audit(db,t.Usuario,h),new KardexMovimientoWriter(mov),
                    new ExistenciaVarianteConcurrencyService(db,new ExistenciaVarianteRepository(db)),new CosteoCompraConfirmada(db));
                return await op(svc);
            }
            async Task<T> Contab<T>(Tenant t,Func<AsientoContableWriter,Task<T>> op,bool permiso=true)
            {
                var h=Http(t.Empresa);await using var db=new AppDbContext(opt,httpContextAccessor:h);
                return await op(new AsientoContableWriter(db,Audit(db,t.Usuario,h),CuentaTx(db,t.Empresa,t.Usuario,t.Rol,permiso)));
            }
            CrearAsientoContableDto DTO(Tenant t,string numero,decimal monto,int? origen=null)=>new(){Fecha=date,Numero=numero,Concepto="QA compra explícita",TipoDocumentoOrigen="Compra",DocumentoOrigenId=origen??t.Compra,Detalles=[new(){CuentaContableId=t.CuentaDebe,Debe=monto},new(){CuentaContableId=t.CuentaHaber,Haber=monto}]};
            async Task<(int Stock,int Kardex,int Asientos,int Egresos,int Anulados,int Pagados,decimal Valor)> Estado(Tenant t)
            {
                await using var db=new AppDbContext(opt,httpContextAccessor:Http(t.Empresa));
                var ex=await db.Set<ExistenciaVariante>().SingleAsync(x=>x.ProductoVarianteId==t.Variante);
                var mov=await db.MovimientosFinancieros.Where(x=>x.CompraId==t.Compra).ToListAsync();
                return(ex.StockFisico,await db.MovimientosInventario.CountAsync(x=>x.CompraId==t.Compra),await db.AsientosContables.CountAsync(),
                    mov.Count, mov.Count(x=>x.Estado==EstadoMovimientoFinanciero.Anulado),mov.Count(x=>x.Estado==EstadoMovimientoFinanciero.Pagado),
                    await db.Set<CapaCostoInventario>().Where(x=>x.ProductoVarianteId==t.Variante).SumAsync(x=>(decimal?)(x.CantidadRestante*x.CostoUnitario))??0m);
            }
            Assert.Equal((0,0,0,0,0,0,0m),await Estado(a));
            Assert.Equal((0,0,0,0,0,0,0m),await Estado(b));
            Assert.Equal("Confirmada",(await CompraOp(a,s=>s.ConfirmarAsync(a.Compra)))!.Estado);
            Assert.Equal("Confirmada",(await CompraOp(b,s=>s.ConfirmarAsync(b.Compra)))!.Estado);
            Assert.Equal((2,1,0,1,0,0,a.Total),await Estado(a));Assert.Equal((2,1,0,1,0,0,b.Total),await Estado(b));
            await Assert.ThrowsAsync<ConflictException>(()=>Contab(a,s=>s.CreateAsync(DTO(a,"A8-WRONG",a.Total+1))));
            var oa=await Contab(a,s=>s.CreateAsync(DTO(a,"A8-ORIGINAL",a.Total)));
            var ob=await Contab(b,s=>s.CreateAsync(DTO(b,"A8-ORIGINAL",b.Total)));
            Assert.True(oa.Created);Assert.True(ob.Created);Assert.NotEqual(oa.Id,ob.Id);
            Assert.False((await Contab(a,s=>s.CreateAsync(DTO(a,"A8-ORIGINAL",a.Total)))).Created);
            await Assert.ThrowsAsync<ConflictException>(()=>Contab(a,s=>s.CreateAsync(DTO(a,"A8-DUP",a.Total))));
            Assert.Equal((2,1,1,1,0,0,a.Total),await Estado(a));
            Assert.Equal("Anulada",(await CompraOp(a,s=>s.AnularAsync(a.Compra,"QA reversión comercial")))!.Estado);
            Assert.Equal("Anulada",(await CompraOp(a,s=>s.AnularAsync(a.Compra,"QA reversión comercial")))!.Estado);
            Assert.Equal((0,2,1,1,1,0,0m),await Estado(a));
            Assert.Equal((2,1,1,1,0,0,b.Total),await Estado(b));
            var rev=new RevertirAsientoContableDto{Fecha=date,Motivo="QA reversión contable explícita"};
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Contab(a,s=>s.RevertirAsync(oa.Id,rev),false));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Contab(b,s=>s.RevertirAsync(oa.Id,rev)));
            var ra=await Contab(a,s=>s.RevertirAsync(oa.Id,rev));Assert.True(ra.Created);
            var replay=await Contab(a,s=>s.RevertirAsync(oa.Id,rev));Assert.False(replay.Created);Assert.Equal(ra.Id,replay.Id);
            Assert.Equal(oa.Id,ra.Asiento.DocumentoOrigenId);Assert.Equal("Contraasiento",ra.Asiento.TipoDocumentoOrigen);
            Assert.Equal(a.Total,ra.Asiento.TotalDebe);Assert.Equal(a.Total,ra.Asiento.TotalHaber);
            foreach(var d in oa.Asiento.Detalles){var inverse=Assert.Single(ra.Asiento.Detalles,x=>x.CuentaContableId==d.CuentaContableId);Assert.Equal(d.Debe,inverse.Haber);Assert.Equal(d.Haber,inverse.Debe);}
            await Assert.ThrowsAsync<ConflictException>(()=>Contab(a,s=>s.RevertirAsync(oa.Id,new(){Fecha=date,Motivo="QA diferente"})));
            Assert.Equal((0,2,2,1,1,0,0m),await Estado(a));Assert.Equal((2,1,1,1,0,0,b.Total),await Estado(b));
            Console.WriteLine("AUD08_COMPRA_CONTABLE=PASS; FISICO=0; FIFO=0; EGRESO_ANULADO=1; PAGOS=0; ASIENTOS_A=2; ASIENTOS_B=1; AISLAMIENTO=PASS");
        }
        finally{await using var cleanup=new AppDbContext(opt);await cleanup.Database.EnsureDeletedAsync();}
    }
}
