using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Cajas;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Enums.Cajas;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Phy02FactAttribute : FactAttribute
{
    public Phy02FactAttribute() { if(Environment.GetEnvironmentVariable("QA_PHY02_MYSQL")!="true") Skip="PHY02 requiere MySQL descartable de CI."; }
}
public sealed class QaPhy02GaleriaMySqlTests
{
    [Phy02Fact,Trait("Category","Integration")]
    public async Task A_B_GaleriaPrivada_Integridad_Respaldo()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy02_"+Guid.NewGuid().ToString("N");
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        int a,b,sa,s2,sb,la,l2,lb,ua,ub,legacyId,legacySession;
        try
        {
            await using(var seed=new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
                await QaCajaFisicaPhysicalContract.VerificarAsync(seed);
                var ea=new Empresa("PHY01 A");var eb=new Empresa("PHY01 B");
                seed.AddRange(ea,eb);await seed.SaveChangesAsync();a=ea.Id;b=eb.Id;
                var role=new Rol{Nombre="PHY01 fixture",NombreNormalizado="PHY01-FIXTURE",Activo=true};
                seed.Add(role);await seed.SaveChangesAsync();
                var userA=new Usuario{NombreUsuario="phy01a",NombreCompleto="Fixture A",PasswordHash="synthetic-disabled",RolId=role.Id};
                var userB=new Usuario{NombreUsuario="phy01b",NombreCompleto="Fixture B",PasswordHash="synthetic-disabled",RolId=role.Id};
                seed.AddRange(userA,userB);await seed.SaveChangesAsync();ua=userA.Id;ub=userB.Id;
                seed.AddRange(new UsuarioEmpresa(ua,a,role.Id),new UsuarioEmpresa(ub,b,role.Id));
                var sA=new Sucursal{EmpresaId=a,Codigo="PHY-A",Nombre="A"};
                var sSibling=new Sucursal{EmpresaId=a,Codigo="PHY-A2",Nombre="A2"};
                var sB=new Sucursal{EmpresaId=b,Codigo="PHY-B",Nombre="B"};
                seed.AddRange(sA,sSibling,sB);await seed.SaveChangesAsync();sa=sA.Id;s2=sSibling.Id;sb=sB.Id;
                var wA=new Almacen{SucursalId=sa,Codigo="W-A",Nombre="A",Tipo=(TipoAlmacen)1};
                var w2=new Almacen{SucursalId=s2,Codigo="W-A2",Nombre="A2",Tipo=(TipoAlmacen)1};
                var wB=new Almacen{SucursalId=sb,Codigo="W-B",Nombre="B",Tipo=(TipoAlmacen)1};
                seed.AddRange(wA,w2,wB);await seed.SaveChangesAsync();
                var lA=new UbicacionAlmacen{AlmacenId=wA.Id,Codigo="L-A",Nombre="A",Tipo=(TipoUbicacionAlmacen)1};
                var lSibling=new UbicacionAlmacen{AlmacenId=w2.Id,Codigo="L-A2",Nombre="A2",Tipo=(TipoUbicacionAlmacen)1};
                var lB=new UbicacionAlmacen{AlmacenId=wB.Id,Codigo="L-B",Nombre="B",Tipo=(TipoUbicacionAlmacen)1};
                seed.AddRange(lA,lSibling,lB);await seed.SaveChangesAsync();la=lA.Id;l2=lSibling.Id;lb=lB.Id;
                var old=new Caja("Caja histórica");old.Activar();seed.Add(old);seed.Entry(old).Property("EmpresaId").CurrentValue=a;
                await seed.SaveChangesAsync();legacyId=old.Id;
                var oldSession=new CajaSesion(old.Id,ua,25m);seed.Add(oldSession);await seed.SaveChangesAsync();
                legacySession=oldSession.Id;oldSession.IniciarOperaciones();oldSession.RegistrarMovimiento(TipoMovimientoCaja.Ingreso,5m,"Histórico",Guid.NewGuid().ToString("D"));
                oldSession.IniciarArqueo();oldSession.Cerrar(30m);await seed.SaveChangesAsync();
            }
            async Task<T> Run<T>(int company,int user,Func<CajaService,Task<T>> action,bool deny=false)
            {
                var access=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
                access.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=company;
                await using var db=new AppDbContext(options,httpContextAccessor:access);
                var current=new Mock<ICurrentUserService>();current.SetupGet(x=>x.EstaAutenticado).Returns(true);
                current.SetupGet(x=>x.UsuarioId).Returns(user);current.SetupGet(x=>x.NombreUsuario).Returns("fixture");
                var permissions=new Mock<IPermisoService>();
                permissions.Setup(x=>x.TienePermisoAsync(ModuloSistema.Caja,It.IsAny<AccionPermiso>())).ReturnsAsync(!deny);
                if(deny)permissions.Setup(x=>x.VerificarPermisoAsync(ModuloSistema.Caja,It.IsAny<AccionPermiso>())).ThrowsAsync(new ForbiddenAccessException("fixture"));
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,access,NullLogger<AuditoriaService>.Instance);
                return await action(new CajaService(new CajaRepository(db),current.Object,new UnitOfWork(db),audit,permissions.Object));
            }
            CrearCajaDto Create(int branch,int location,int user,string code="caja-1")=>new(){Nombre="Caja fixture",Codigo=code,SucursalId=branch,UbicacionAlmacenId=location,ResponsableUsuarioId=user};

            _ = legacySession; _ = l2; _ = s2;
            var ca=await Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ua)));
            var cb=await Run(b,ub,s=>s.CrearCajaAsync(Create(sb,lb,ub)));
            var ca2=await Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ua,"CAJA-2")));
            await Run(a,ua,s=>s.ActivarCajaAsync(ca.Id));
            await Run(b,ub,s=>s.ActivarCajaAsync(cb.Id));
            await Run(a,ua,s=>s.ActivarCajaAsync(ca2.Id));
            await using var verify=new AppDbContext(options);
            await QaCajaGaleriaPhysicalContract.VerificarAsync(verify);
            var version=Guid.NewGuid().ToString("N");
            var image=Guid.NewGuid().ToString("N");
            var json=System.Text.Json.JsonSerializer.Serialize(new[]{new{Id=image,ContentType="image/png"}});
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO CajasGalerias (EmpresaId,CajaId,Version,ImagenesJson,PendientesRetiroJson) VALUES ({b},{ca.Id},{version},{json},'[]')"));
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO CajasGalerias (EmpresaId,CajaId,Version,ImagenesJson,PendientesRetiroJson) VALUES ({a},{legacyId},{version},{json},'[]')"));
            async Task<T> Gallery<T>(int empresa,int user,Func<RegistroGaleriaPropiedad,RegistroGaleriaRepository,StorageTenantContext,Task<T>> action)
            {
                var access=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
                access.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;
                await using var db=new AppDbContext(options,httpContextAccessor:access);
                var current=new Mock<ICurrentUserService>();current.SetupGet(x=>x.EstaAutenticado).Returns(true);
                current.SetupGet(x=>x.UsuarioId).Returns(user);current.SetupGet(x=>x.NombreUsuario).Returns("fixture");
                var audit=new AuditoriaService(new AuditoriaRepository(db),current.Object,access,NullLogger<AuditoriaService>.Instance);
                return await action(new RegistroGaleriaPropiedad(db),new RegistroGaleriaRepository(db,audit),StorageTenantContext.Desde(new UsuarioTenantScopeActual(user,empresa,1,"Admin",true)));
            }
            var clave=new RegistroGaleriaClave(TipoRegistroGaleria.Caja,ca.Id);
            var otra=new RegistroGaleriaClave(TipoRegistroGaleria.Caja,ca2.Id);
            Assert.True(await Gallery(a,ua,(p,r,t)=>p.PuedeEditarCajaAsync(t,clave,default)));
            Assert.False(await Gallery(b,ub,(p,r,t)=>p.PerteneceAsync(t,clave,default)));
            Assert.True(await Gallery(a,ua,(p,r,t)=>r.IntentarGuardarAsync(t,new RegistroGaleriaEstado{EmpresaId=a,Clave=clave,Version=version,ImagenesJson=json},"",0,1,default)));
            Assert.Null(await Gallery(a,ua,(p,r,t)=>r.ObtenerAsync(t,otra,default)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Gallery(b,ub,(p,r,t)=>r.ObtenerAsync(t,clave,default)));
            var result=await Gallery(a,ua,(p,r,t)=>r.ObtenerAsync(t,clave,default));Assert.NotNull(result);Assert.Equal(version,result.Version);
            await Run(a,ua,s=>s.DesactivarCajaAsync(ca.Id));
            Assert.False(await Gallery(a,ua,(p,r,t)=>p.PuedeEditarCajaAsync(t,clave,default)));
            var newVersion=Guid.NewGuid().ToString("N");
            Assert.False(await Gallery(a,ua,(p,r,t)=>r.IntentarGuardarAsync(t,new RegistroGaleriaEstado{EmpresaId=a,Clave=clave,Version=newVersion,ImagenesJson="[]"},version,1,0,default)));
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE CajasGalerias SET Version={newVersion} WHERE EmpresaId={a} AND CajaId={ca.Id}"));
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE CajasGalerias SET CajaId={ca2.Id} WHERE EmpresaId={a} AND CajaId={ca.Id}"));
            var all=await verify.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME) AS Value FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'__EFMigrationsHistory'").ToListAsync();
            var physical=all.GroupBy(x=>x.Split(':')[0],StringComparer.Ordinal).ToDictionary(g=>g.Key,g=>(IReadOnlyList<string>)g.Select(x=>x.Split(':')[1]).ToArray(),StringComparer.Ordinal);
            var contract=TenantBackupContract.Cargar();
            // La tabla de migraciones está inventariada como excluida cuando aparece en el contrato.
            if(contract.EsquemaEsperado().ContainsKey("__EFMigrationsHistory"))
            {
                var cols=await verify.Database.SqlQueryRaw<string>("SELECT COLUMN_NAME AS Value FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='__EFMigrationsHistory'").ToListAsync();
                physical.Add("__EFMigrationsHistory",cols);
            }
            var migrations=await verify.Database.GetAppliedMigrationsAsync();
            var consultas=contract.Preparar(physical,migrations.Last());
            Assert.Equal(198,contract.Tablas);
            var gal=Assert.Single(consultas.Where(q=>q.Tabla=="CajasGalerias"));
            Assert.Equal("galeria-caja",gal.Adjuntos);Assert.Equal(new[]{"CajaId","EmpresaId"},gal.Columnas);
            Assert.DoesNotContain("ImagenesJson",gal.Sql);
            Assert.Contains("@empresa",gal.Sql);
        }
        finally { await using var cleanup=new AppDbContext(options);await cleanup.Database.EnsureDeletedAsync(); }
    }
}
