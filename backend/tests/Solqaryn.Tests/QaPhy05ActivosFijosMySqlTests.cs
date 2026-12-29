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

public sealed class Phy05FactAttribute:FactAttribute
{
    public Phy05FactAttribute(){if(Environment.GetEnvironmentVariable("QA_PHY05_MYSQL")!="true")Skip="PHY05 requiere MySQL CI descartable.";}
}
public sealed class QaPhy05ActivosFijosMySqlTests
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
    [Phy05Fact,Trait("Category","Integration")]
    public async Task A_B_Identidad_Permisos_Referencias_StockIntacto_ContratoFisico()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy05_"+Guid.NewGuid().ToString("N");
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try{
            await using(var boot=new AppDbContext(opt))await Phase7MySqlTestDatabase.InitializeFreshAsync(boot);
            async Task<Fixture> FixtureCrear(string k)
            {
                await using var db=new AppDbContext(opt);
                var empresa=new Empresa("PHY05 "+k);db.Add(empresa);await db.SaveChangesAsync();
                var rol=new Rol{Nombre="PHY05 "+k,NombreNormalizado="PHY05-"+k,Activo=true};db.Add(rol);await db.SaveChangesAsync();
                var u=new Usuario{NombreUsuario="phy05"+k,NombreCompleto="Custodio "+k,PasswordHash="synthetic-disabled",RolId=rol.Id};db.Add(u);await db.SaveChangesAsync();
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
            var retiro=await da.IniciarRetiroAsync(taScope,doc,Auth,ct);Assert.Equal(2,retiro.Estado);
            var retirado=await da.TerminarRetiroAsync(taScope,retiro,Auth,ct);Assert.Equal(3,retirado.Estado);Assert.Single(await da.ListarAsync(taScope,ra.Id,ct));
            Assert.Equal("HNL",ra.Moneda);Assert.Equal("USD",rb.Moneda);Assert.NotEqual(ra.Id,rb.Id);
            Assert.Null(await ar.ObtenerAsync(a.Empresa,rb.Id,ct));Assert.Null(await br.ObtenerAsync(b.Empresa,ra.Id,ct));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>ar.PaginaAsync(b.Empresa,1,20,"",ct));
            Assert.Single((await ar.PaginaAsync(a.Empresa,1,20,"",ct)).Items);
            Assert.Single((await br.PaginaAsync(b.Empresa,1,20,"",ct)).Items);
            await Assert.ThrowsAsync<ConflictException>(()=>ar.GuardarAsync(a.Empresa,null,entrada with{Codigo="AF-02"},Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.GuardarAsync(a.Empresa,null,entrada with{Codigo="AF-03",Serie="OTRA",Placa="OTRA",CustodioUsuarioId=b.Usuario},Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.GuardarAsync(a.Empresa,null,entrada with{Codigo="AF-04",Serie="OTRA",Placa="OTRA",SucursalId=b.Sucursal,AlmacenId=b.Almacen,UbicacionAlmacenId=b.Ubicacion},Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.GuardarAsync(a.Empresa,null,entrada with{TipoId=tb.Id},Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.GuardarAsync(a.Empresa,null,entrada with{Codigo="AF-05",Serie=null,Placa="OTRA"},Auth,AA,ct));
            var editado=await ar.GuardarAsync(a.Empresa,ra.Id,entrada with{Nombre="Vehículo actualizado",Version=ra.Version},Auth,AA,ct);
            Assert.Equal(ra.Version+1,editado.Version);
            await Assert.ThrowsAsync<ConflictException>(()=>ar.GuardarAsync(a.Empresa,ra.Id,entrada with{Version=ra.Version},Auth,AA,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>ar.EstadoTipoAsync(a.Empresa,ta.Id,false,ta.Version,Auth,AT,ct));
            var desactivado=await ar.EstadoAsync(a.Empresa,ra.Id,false,editado.Version,Auth,AA,ct);Assert.False(desactivado.Activo);
            var again=await ar.EstadoAsync(a.Empresa,ra.Id,false,editado.Version,Auth,AA,ct);Assert.Equal(desactivado.Version,again.Version);
            Assert.False((await ar.EstadoTipoAsync(a.Empresa,ta.Id,false,ta.Version,Auth,AT,ct)).Activo);
            Assert.True((await br.ObtenerAsync(b.Empresa,rb.Id,ct))!.Activo);
            Assert.Equal(7,audit);
            await using var verificar=new AppDbContext(opt);
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosInventario").SingleAsync());
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ExistenciasVariante").SingleAsync());
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM AsientosContables").SingleAsync());
            Assert.Equal(0,await verificar.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM RolPermisos rp JOIN Permisos p ON p.Id=rp.PermisoId WHERE p.Modulo=38").SingleAsync());
            var respaldo=TenantBackupContract.Cargar();Assert.Equal(205,respaldo.Tablas);
            Assert.Contains(respaldo.Preparar(respaldo.EsquemaEsperado(),respaldo.MigracionBase),x=>x.Tabla=="ActivosFijosDocumentos"&&x.Adjuntos=="documento-activo");
        }finally{await using var clean=new AppDbContext(opt);await clean.Database.EnsureDeletedAsync();}
    }
}
