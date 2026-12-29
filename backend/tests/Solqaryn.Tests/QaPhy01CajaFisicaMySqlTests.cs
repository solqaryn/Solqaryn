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

public sealed class Phy01FactAttribute : FactAttribute
{
    public Phy01FactAttribute() { if(Environment.GetEnvironmentVariable("QA_PHY01_MYSQL")!="true") Skip="PHY01 requiere MySQL descartable de CI."; }
}

public sealed class QaPhy01CajaFisicaMySqlTests
{
    [Phy01Fact,Trait("Category","Integration")]
    public async Task A_B_IntegridadFisica_Permisos_Y_HistorialMonetario()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",c.Server);Assert.Equal("solqaryn_qa_route_audit",c.Database);Assert.Equal("root",c.UserID);
        c.Database="test_qa_phy01_"+Guid.NewGuid().ToString("N");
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
            var op=await Run(a,ua,s=>s.ListarOpcionesFisicasAsync());
            Assert.Equal(new[]{sa,s2}.Order(),op.Sucursales.Select(x=>x.Id).Order());Assert.DoesNotContain(op.Ubicaciones,x=>x.Id==lb);Assert.Equal(ua,Assert.Single(op.Responsables).Id);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.CrearCajaAsync(Create(sa,l2,ua))));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.CrearCajaAsync(Create(sb,lb,ua))));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ub))));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ua)),true));
            var ca=await Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ua)));
            var cb=await Run(b,ub,s=>s.CrearCajaAsync(Create(sb,lb,ub)));
            Assert.Equal("CAJA-1",ca.Codigo);Assert.Equal(ca.Codigo,cb.Codigo);Assert.NotEqual(ca.Id,cb.Id);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.CrearCajaAsync(Create(sa,la,ua," CAJA-1 "))));
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Run(a,ua,s=>s.GetCajaByIdAsync(cb.Id)));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.AbrirSesionAsync(legacyId,new(){FondoInicial=10m})));
            await Run(a,ua,s=>s.ActivarCajaAsync(ca.Id));
            var sesion=await Run(a,ua,s=>s.AbrirSesionAsync(ca.Id,new(){FondoInicial=25m}));
            Assert.Equal(sa,sesion.SucursalAperturaId);Assert.Equal(la,sesion.UbicacionAperturaId);Assert.Equal(ua,sesion.ResponsableAperturaUsuarioId);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Run(a,ua,s=>s.ActualizarIdentidadFisicaAsync(ca.Id,Create(s2,l2,ua))));
            await Run(a,ua,s=>s.IniciarOperacionesAsync(sesion.Id));
            var dto=new RegistrarMovimientoCajaDto{Tipo=TipoMovimientoCaja.Ingreso,Monto=5m,Referencia="fixture",ClaveIdempotencia=Guid.NewGuid().ToString("D")};
            await Run(a,ua,s=>s.RegistrarMovimientoAsync(sesion.Id,dto));var retry=await Run(a,ua,s=>s.RegistrarMovimientoAsync(sesion.Id,dto));
            Assert.Single(retry.Movimientos);Assert.Equal(5m,retry.TotalIngresos);
            await Run(a,ua,s=>s.IniciarArqueoAsync(sesion.Id));var closed=await Run(a,ua,s=>s.CerrarSesionAsync(sesion.Id,new(){SaldoContado=30m}));
            Assert.Equal(30m,closed.SaldoContado);Assert.Equal(0m,closed.Diferencia);
            await Run(a,ua,s=>s.ActualizarIdentidadFisicaAsync(ca.Id,Create(s2,l2,ua)));
            var past=await Run(a,ua,s=>s.GetSesionByIdAsync(sesion.Id));Assert.Equal(sa,past.SucursalAperturaId);Assert.Equal(30m,past.SaldoContado);
            await Run(a,ua,s=>s.ActualizarIdentidadFisicaAsync(legacyId,Create(sa,la,ua,"historica")));
            var oldPast=await Run(a,ua,s=>s.GetSesionByIdAsync(legacySession));
            Assert.Null(oldPast.SucursalAperturaId);Assert.Null(oldPast.CodigoCajaApertura);Assert.Equal(30m,oldPast.SaldoContado);Assert.Single(oldPast.Movimientos);
            await Assert.ThrowsAsync<ResourceNotFoundException>(()=>Run(b,ub,s=>s.GetSesionByIdAsync(sesion.Id)));
            Assert.Equal(cb.Id,Assert.Single(await Run(b,ub,s=>s.ListarAsync())).Id);
            var contexto=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            contexto.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=a;
            await using(var lectura=new AppDbContext(options,httpContextAccessor:contexto))
            {
                var historia=new HistorialComercialRepository(lectura);
                Assert.True(await historia.ExisteAsync(a,"cajas",ca.Id,default));
                Assert.False(await historia.ExisteAsync(a,"cajas",cb.Id,default));
                var turnos=await historia.ConsultarAsync(a,"cajas",ca.Id,"sesiones-caja",1,1,null,null,default);
                var turno=Assert.Single(turnos.Items);Assert.Equal(sesion.Id,turno.Id);Assert.Equal("Cerrada",turno.Estado);
                Assert.Equal(sa,turno.SucursalId);Assert.Equal(la,turno.UbicacionId);Assert.Equal(25m,turno.Importe);Assert.Null(turno.Moneda);
                var movimientos=await historia.ConsultarAsync(a,"cajas",ca.Id,"movimientos-caja",1,1,null,null,default);
                var movimiento=Assert.Single(movimientos.Items);Assert.Equal(sesion.Id,movimiento.DocumentoId);Assert.Equal(5m,movimiento.Importe);
                Assert.Null(movimiento.Referencia);Assert.False(movimientos.HayMas);
                Assert.Empty((await historia.ConsultarAsync(a,"cajas",cb.Id,"movimientos-caja",1,20,null,null,default)).Items);
                var historico=Assert.Single((await historia.ConsultarAsync(a,"cajas",legacyId,"sesiones-caja",1,20,null,null,default)).Items);
                Assert.Equal(legacySession,historico.Id);Assert.Null(historico.SucursalId);Assert.Null(historico.IdentidadOrigen);
                Assert.Empty((await historia.ConsultarAsync(a,"cajas",ca.Id,"sesiones-caja",2,1,null,null,default)).Items);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>historia.ExisteAsync(b,"cajas",cb.Id,default));
                Assert.Empty(lectura.ChangeTracker.Entries());
            }
            await using var verify=new AppDbContext(options);
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE Cajas SET SucursalId={sb} WHERE Id={ca.Id}"));
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE Cajas SET ResponsableUsuarioId={ub} WHERE Id={ca.Id}"));
            await Assert.ThrowsAsync<MySqlException>(()=>verify.Database.ExecuteSqlInterpolatedAsync($"UPDATE Cajas SET Codigo=NULL WHERE Id={ca.Id}"));
        }
        finally { await using var cleanup=new AppDbContext(options);await cleanup.Database.EnsureDeletedAsync(); }
    }
}
