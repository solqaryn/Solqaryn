using Microsoft.AspNetCore.Http;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.Data.MySqlClient;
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

public sealed class Phy06FactAttribute:FactAttribute
{
    public Phy06FactAttribute(){if(Environment.GetEnvironmentVariable("QA_PHY06_MYSQL")!="true")Skip="PHY06 requiere MySQL CI descartable.";}
}
public sealed class QaPhy06ActivoCicloMySqlTests
{
    private sealed record Fixture(int Empresa,int Usuario,int Sucursal,int Almacen,int Ubicacion);
    // Independent synthetic requests, never two ambient HttpContextAccessor instances
    // sharing the same AsyncLocal slot in this test execution.
    private static IHttpContextAccessor Http(int empresa)
    {
        var context=new DefaultHttpContext();context.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;
        var h=new Mock<IHttpContextAccessor>();h.SetupGet(x=>x.HttpContext).Returns(context);return h.Object;
    }
    private static Task Auth(CancellationToken ct){ct.ThrowIfCancellationRequested();return Task.CompletedTask;}
    [Phy06Fact,Trait("Category","Integration")]
    public async Task Ciclo_A_B_Transiciones_Idempotencia_Concurrencia_Historico_SinEfectosComerciales()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy06_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try{
            await using(var boot=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(boot);
            async Task<Fixture> FixtureCrear(string k)
            {
                await using var db=new AppDbContext(opt);
                var empresa=new Empresa("PHY06 "+k);db.Add(empresa);await db.SaveChangesAsync();
                var rol=new Rol{Nombre="PHY06 "+k,NombreNormalizado="PHY05-"+k,Activo=true};db.Add(rol);await db.SaveChangesAsync();
                var u=new Usuario{NombreUsuario="phy06"+k,NombreCompleto="Custodio "+k,PasswordHash="synthetic-disabled",RolId=rol.Id};db.Add(u);await db.SaveChangesAsync();
                db.Add(new UsuarioEmpresa(u.Id,empresa.Id,rol.Id));await db.SaveChangesAsync();
                await using var tx=await db.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(db,empresa.Id);
                var conf=await db.Set<ConfigEmpresa>().SingleOrDefaultAsync(x=>x.EmpresaId==empresa.Id);
                if(conf is null){conf=new ConfigEmpresa(empresa.Id);db.Add(conf);}conf.Moneda=k=="A"?"HNL":"USD";conf.ZonaHoraria="America/Tegucigalpa";
                var s=new Sucursal{EmpresaId=empresa.Id,Codigo="S5"+k,Nombre="Sucursal "+k};
                var a=new Almacen{Sucursal=s,Codigo="A5"+k,Nombre="Almacen "+k,Tipo=TipoAlmacen.Bodega};
                db.AddRange(s,a);await db.SaveChangesAsync();
                var l=new UbicacionAlmacen{AlmacenId=a.Id,Codigo="L5"+k,Nombre="Ubicacion "+k,Tipo=(TipoUbicacionAlmacen)1};
                db.Add(l);await db.SaveChangesAsync();await tx.CommitAsync();
                return new(empresa.Id,u.Id,s.Id,a.Id,l.Id);
            }
            var a=await FixtureCrear("A");var b=await FixtureCrear("B");
            await using var adb=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa));
            await using var bdb=new AppDbContext(opt,httpContextAccessor:Http(b.Empresa));
            Assert.Equal(a.Empresa,adb.AuthorizedEmpresaId);Assert.Equal(b.Empresa,bdb.AuthorizedEmpresaId);
            // Cualquier acceso a permisos o configuración interactiva falla en este entorno.
            // La resolución patrimonial debe usar exclusivamente la referencia del tenant autorizado.
            static IMonedaBaseService Dinero(AppDbContext db)=>new MonedaBaseService(db,
                new Mock<ICurrentUserService>(MockBehavior.Strict).Object,
                new Mock<IUsuarioScopeService>(MockBehavior.Strict).Object,
                new Mock<IPermisoService>(MockBehavior.Strict).Object);
            var ar=new ActivoFijoRepository(adb,Dinero(adb),TimeProvider.System);
            var br=new ActivoFijoRepository(bdb,Dinero(bdb),TimeProvider.System);
            int audit=0;Task AT(TipoActivoFijoDto? _,TipoActivoFijoDto n){Assert.True(n.Id>0);audit++;return Task.CompletedTask;}
            Task AA(ActivoFijoDto? _,ActivoFijoDto n){Assert.True(n.Id>0);audit++;return Task.CompletedTask;}
            var ct=CancellationToken.None;
            Assert.Equal("HNL",(await ar.OpcionesAsync(a.Empresa,ct)).Moneda);
            Assert.Equal("USD",(await br.OpcionesAsync(b.Empresa,ct)).Moneda);
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>ar.OpcionesAsync(b.Empresa,ct));
            await QaActivoFijoPhysicalContract.VerificarAsync(adb);
            var ta=await ar.GuardarTipoAsync(a.Empresa,null,new("VEH","Flota propia",1,true,true,0),Auth,AT,ct);
            var tb=await br.GuardarTipoAsync(b.Empresa,null,new("VEH","Flota propia",1,true,true,0),Auth,AT,ct);
            var fecha=DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-2));
            GuardarActivoFijoDto D(Fixture f,int tipo)=>new(tipo,"AF-01","Vehículo de operación","SERIE-001","PLACA-001",fecha,200,2,f.Sucursal,f.Almacen,f.Ubicacion,f.Usuario,fecha.AddYears(1),null,"DOC-AB",null,0);
            var entrada=D(a,ta.Id);var ra=await ar.GuardarAsync(a.Empresa,null,entrada,Auth,AA,ct);
            var rb=await br.GuardarAsync(b.Empresa,null,D(b,tb.Id),Auth,AA,ct);
            var taScope=StorageTenantContext.Desde(new UsuarioTenantScopeActual(a.Usuario,a.Empresa,1,"Test",true));
            var tbScope=StorageTenantContext.Desde(new UsuarioTenantScopeActual(b.Usuario,b.Empresa,1,"Test",true));
            var da=new ActivoDocumentoRepository(adb,new Mock<IAuditoriaService>().Object,TimeProvider.System);
            var drb=new ActivoDocumentoRepository(bdb,new Mock<IAuditoriaService>().Object,TimeProvider.System);
            using var bytes=new MemoryStream("synthetic image bytes"u8.ToArray());
            using var preparada=new EvidenciaLotePreparada(new MemoryStream(bytes.ToArray()),"image/png",Convert.ToHexString(SHA256.HashData(bytes.ToArray())).ToLowerInvariant());
            var upload=new ActivoDocumentoUpload{Id=Guid.NewGuid().ToString("N"),Nombre="Anexo QA",Tipo=1,RetencionDias=0,
                Archivo=new FormFile(bytes,0,bytes.Length,"Archivo","qa.png"){Headers=new HeaderDictionary(),ContentType="image/png"}};
            var reserva=await da.ReservarAsync(taScope,ra.Id,upload,preparada,Auth,ct);Assert.Equal(0,reserva.Estado);
            int subidas=0;Task Subir(ActivoDocumento doc,CancellationToken token){token.ThrowIfCancellationRequested();Assert.Equal(a.Empresa,doc.EmpresaId);subidas++;return Task.CompletedTask;}
            var doc=await da.ConfirmarAsync(taScope,reserva,Subir,Auth,ct);Assert.Equal(1,doc.Estado);
            Assert.Equal(1,(await da.ConfirmarAsync(taScope,reserva,Subir,Auth,ct)).Estado);Assert.Equal(1,subidas);
            Assert.Null(await drb.ObtenerAsync(tbScope,rb.Id,doc.Id,ct));
            await QaActivoCicloPhysicalContract.VerificarAsync(adb);
            int nuevoCustodio=0;
            await using(var boot=new AppDbContext(opt)){
                var u=await boot.Set<Usuario>().SingleAsync(x=>x.Id==a.Usuario);
                var otro=new Usuario{NombreUsuario="phy06custodio",NombreCompleto="Nuevo custodio QA",PasswordHash="synthetic-disabled",RolId=u.RolId};
                boot.Add(otro);await boot.SaveChangesAsync();boot.Add(new UsuarioEmpresa(otro.Id,a.Empresa,u.RolId));await boot.SaveChangesAsync();
                nuevoCustodio=otro.Id;
            }
            var hoy=DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-6));
            RegistrarActivoEventoDto E(int tipo,long v)=>new(Guid.NewGuid().ToString("N"),v,tipo,hoy,"Evento QA",null,null,null,null,null,null,null,null,null,null,null,null,null);
            int auditCiclo=0;Task Audit(ActivoEventoDto n){Assert.Equal(a.Empresa,n.EmpresaId);auditCiclo++;return Task.CompletedTask;}
            await using(var directo=new AppDbContext(opt)){
                await Assert.ThrowsAnyAsync<Exception>(()=>directo.Database.ExecuteSqlRawAsync("UPDATE ActivosFijos SET CustodioUsuarioId={0},Version=Version+1 WHERE Id={1} AND EmpresaId={2}",nuevoCustodio,ra.Id,a.Empresa));
                Assert.Equal(0,await directo.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ActivosFijosEventos").SingleAsync());
            }
            var asignacion=E(1,ra.Version) with{CustodioUsuarioId=nuevoCustodio};
            var asignado=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,asignacion,Auth,Audit,ct);
            Assert.Equal(nuevoCustodio,asignado.FichaNueva.CustodioUsuarioId);
            var replay=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,asignacion,Auth,Audit,ct);
            Assert.Equal(asignado.Id,replay.Id);Assert.Equal(1,auditCiclo);
            await Assert.ThrowsAsync<ConflictException>(()=>ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,asignacion with{Motivo="cambio"},Auth,Audit,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(1,asignado.VersionResultado) with{CustodioUsuarioId=b.Usuario},Auth,Audit,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(2,asignado.VersionResultado) with{SucursalId=b.Sucursal,AlmacenId=b.Almacen,UbicacionAlmacenId=b.Ubicacion},Auth,Audit,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>br.RegistrarEventoAsync(b.Empresa,rb.Id,b.Usuario,E(3,rb.Version) with{Condicion=2,DocumentoId=doc.Id},Auth,_=>Task.CompletedTask,ct));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>ar.RegistrarEventoAsync(b.Empresa,rb.Id,a.Usuario,E(5,rb.Version),Auth,Audit,ct));
            var traslado=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(2,asignado.VersionResultado) with{SucursalId=a.Sucursal},Auth,Audit,ct);
            Assert.Null(traslado.FichaNueva.AlmacenId);Assert.Equal(a.Almacen,traslado.FichaAnterior.AlmacenId);
            var garantia=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(4,traslado.VersionResultado) with{GarantiaHasta=hoy.AddYears(1),DocumentoId=doc.Id},Auth,Audit,ct);
            Assert.Equal(hoy.AddYears(1),garantia.FichaNueva.GarantiaHasta);
            var agenda=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(7,garantia.VersionResultado) with{Kilometros=10,ProximosKilometros=20},Auth,Audit,ct);
            Assert.False((await ar.EstadoCicloAsync(a.Empresa,ra.Id,ct))!.MantenimientoVencido);
            await using var concurrentDb=new AppDbContext(opt,httpContextAccessor:Http(a.Empresa));
            var otroRepo=new ActivoFijoRepository(concurrentDb,Dinero(concurrentDb),TimeProvider.System);
            var d1=E(3,agenda.VersionResultado) with{Kilometros=20,Condicion=2,DocumentoId=doc.Id};
            var d2=E(3,agenda.VersionResultado) with{Kilometros=21,Condicion=2,DocumentoId=doc.Id};
            async Task<ActivoEventoDto?> Intentar(ActivoFijoRepository r,RegistrarActivoEventoDto d){try{return await r.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,d,Auth,_=>Task.CompletedTask,ct);}catch(ConflictException){return null;}}
            var ambos=await Task.WhenAll(Intentar(ar,d1),Intentar(otroRepo,d2));var inspeccion=Assert.Single(ambos.OfType<ActivoEventoDto>());
            Assert.True((await ar.EstadoCicloAsync(a.Empresa,ra.Id,ct))!.MantenimientoVencido);
            var inicio=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(5,inspeccion.VersionResultado),Auth,Audit,ct);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(10,inicio.VersionResultado) with{DocumentoId=doc.Id},Auth,Audit,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.EstadoAsync(a.Empresa,ra.Id,false,inicio.VersionResultado,Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.GuardarAsync(a.Empresa,ra.Id,entrada with{Version=inicio.VersionResultado},Auth,AA,ct));
            var cerrado=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(6,inicio.VersionResultado) with{DocumentoId=doc.Id,Costo=12.34m,Condicion=1},Auth,Audit,ct);
            Assert.Equal(12.34m,cerrado.Costo);Assert.Equal("HNL",cerrado.Moneda);
            var mantenimiento=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(8,cerrado.VersionResultado),Auth,Audit,ct);
            var fin=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(9,mantenimiento.VersionResultado) with{DocumentoId=doc.Id,ProximaFecha=hoy.AddMonths(1)},Auth,Audit,ct);
            Assert.False((await ar.EstadoCicloAsync(a.Empresa,ra.Id,ct))!.MantenimientoVencido);
            var baja=await ar.RegistrarEventoAsync(a.Empresa,ra.Id,a.Usuario,E(10,fin.VersionResultado) with{DocumentoId=doc.Id},Auth,Audit,ct);
            Assert.Equal(4,baja.ProyeccionNueva.Estado);Assert.False(baja.FichaNueva.Activo);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.EstadoAsync(a.Empresa,ra.Id,true,baja.VersionResultado,Auth,AA,ct));
            var hist=await ar.HistorialAsync(a.Empresa,ra.Id,1,20,ct);Assert.Equal(10,hist.TotalCount);Assert.Equal(10,hist.Items[0].Tipo);
            Assert.Empty((await br.HistorialAsync(b.Empresa,rb.Id,1,20,ct)).Items);
            var historia=new HistorialComercialRepository(adb);
            Assert.True(await historia.ExisteAsync(a.Empresa,"activos-fijos",ra.Id,ct));Assert.False(await historia.ExisteAsync(a.Empresa,"activos-fijos",rb.Id,ct));
            var todos=await historia.ConsultarAsync(a.Empresa,"activos-fijos",ra.Id,"eventos-activo",1,20,null,null,ct);
            Assert.Equal(10,todos.Items.Count);Assert.Equal(baja.Id.ToString(),todos.Items[0].ClaveFila);
            Assert.All(todos.Items,x=>Assert.True(x.FechaSoloDia));
            Assert.Equal(10,todos.Items.Select(x=>x.ClaveFila).Distinct().Count());
            var mantenimientoHist=await historia.ConsultarAsync(a.Empresa,"activos-fijos",ra.Id,"mantenimiento-activo",1,20,null,null,ct);
            Assert.Equal(5,mantenimientoHist.Items.Count);Assert.Equal(12.34m,Assert.Single(mantenimientoHist.Items.Where(x=>x.Estado=="Cierre de reparación")).Importe);
            Assert.Equal(doc.Id,Assert.Single(todos.Items.Where(x=>x.ClaveFila==baja.Id.ToString())).ClaveDocumento);
            var evidencia=Assert.Single((await historia.ConsultarAsync(a.Empresa,"activos-fijos",ra.Id,"evidencias-activo",1,20,null,null,ct)).Items);
            Assert.Equal(doc.Id,evidencia.ClaveDocumento);Assert.Equal("Disponible",evidencia.Estado);
            Assert.True((await historia.ConsultarAsync(a.Empresa,"activos-fijos",ra.Id,"eventos-activo",1,1,null,null,ct)).HayMas);
            Assert.Empty((await historia.ConsultarAsync(a.Empresa,"activos-fijos",ra.Id,"eventos-activo",1,20,hoy.AddDays(1),null,ct)).Items);
            foreach(var f in HistorialComercialCatalogo.Fuentes("activos-fijos"))
            {
                Assert.Empty((await historia.ConsultarAsync(a.Empresa,"activos-fijos",rb.Id,f.Codigo,1,20,null,null,ct)).Items);
                Assert.Empty((await new HistorialComercialRepository(bdb).ConsultarAsync(b.Empresa,"activos-fijos",rb.Id,f.Codigo,1,20,null,null,ct)).Items);
            }
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>historia.ExisteAsync(b.Empresa,"activos-fijos",rb.Id,ct));
            // Registro histórico sintético, exclusivamente en la base descartable: no ejecutar compra ni pagos.
            var proveedor=new Proveedor{Nombre="QA origen patrimonio"};adb.Add(proveedor);await adb.SaveChangesAsync(ct);
            var compra=new Compra{NumeroCompra="PHY10-ORIGEN",ProveedorId=proveedor.Id,ProveedorNombre=proveedor.Nombre,Fecha=fecha.ToDateTime(TimeOnly.MinValue),Estado=EstadoDocumento.Confirmada,ConfirmadoPorUsuarioId=a.Usuario,ConfirmadoPorNombreUsuario="QA",FechaConfirmacion=DateTime.UtcNow};
            adb.Add(compra);await adb.SaveChangesAsync(ct);
            var vinculado=await ar.GuardarAsync(a.Empresa,null,entrada with{Codigo="AF-QA-ORIGEN",Serie="SERIE-QA-ORIGEN",Placa="PLACA-QA",CompraId=compra.Id,ReferenciaOrigen=null},Auth,AA,ct);
            var origenCompra=Assert.Single((await historia.ConsultarAsync(a.Empresa,"activos-fijos",vinculado.Id,"compra-activo",1,20,null,null,ct)).Items);
            Assert.Equal(compra.Id,origenCompra.DocumentoId);Assert.Equal("PHY10-ORIGEN",origenCompra.Referencia);Assert.Null(origenCompra.Importe);
            await using var verificar=new AppDbContext(opt);
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosInventario").SingleAsync());
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM AsientosContables").SingleAsync());
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM RolPermisos rp JOIN Permisos p ON p.Id=rp.PermisoId WHERE p.Modulo=38").SingleAsync());
            await Assert.ThrowsAnyAsync<Exception>(()=>verificar.Database.ExecuteSqlRawAsync("UPDATE ActivosFijosEventos SET Motivo='alterado' WHERE EmpresaId={0}",a.Empresa));
            await Assert.ThrowsAnyAsync<Exception>(()=>verificar.Database.ExecuteSqlRawAsync("DELETE FROM ActivosFijosEventos WHERE EmpresaId={0}",a.Empresa));
            await Assert.ThrowsAnyAsync<Exception>(()=>verificar.Database.ExecuteSqlRawAsync("UPDATE ActivosFijosCiclos SET Estado=1,Version=Version+1 WHERE EmpresaId={0}",a.Empresa));
        }finally{await using var clean=new AppDbContext(opt);await clean.Database.EnsureDeletedAsync();}
    }
}
