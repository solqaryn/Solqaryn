using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Bancos;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using System.Data;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task AUD06_HTTP_Chromium_Fixture_Exclusivamente_MySQL_Desechable()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("CI"));
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        Assert.Equal("Server=127.0.0.1;Port=3306;Database=qa_aud06_design_only;User=root;Password=root;",Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        var name=Environment.GetEnvironmentVariable("AUD06_LOCAL_DB_NAME")??"";
        Assert.Matches("^test_qa_aud06_fx_[a-f0-9]{32}$",name);
        var pwd=Environment.GetEnvironmentVariable("AUD06_LOCAL_PW")??"";
        Assert.True(pwd.Length>=28&&pwd.Length<=70);
        var output=Environment.GetEnvironmentVariable("AUD06_LOCAL_META")??"";
        Assert.True(Path.IsPathFullyQualified(output)&&!File.Exists(output));
        var opts=Opciones(name);
        var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        Assert.False(await seed.Database.CanConnectAsync(ct));
        try{
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaAud06LiquidacionPhysicalContract.VerificarAsync(seed,ct);
            await new SeedPermisoService(seed).SeedDefaultsAsync();
            var a=new Empresa("AUD06 LOCAL QA EMPRESA A");var b=new Empresa("AUD06 LOCAL QA EMPRESA B");
            var plan=new Plan("AUD06-LOCAL","Plan QA desechable");
            seed.AddRange(a,b,plan);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id),new PlanModulo(plan.Id,plan.Codigo,"FINANZAS"),new PlanModulo(plan.Id,plan.Codigo,"DASHBOARD"),new Suscripcion(a.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)),new Suscripcion(b.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)));
            var banco=new Solqaryn.Domain.Entities.Catalogos.Banco{Codigo="AUD06-LOCAL",Nombre="BANCO SINTETICO SIN RED"};
            seed.Add(banco);await seed.SaveChangesAsync(ct);
            async Task<int> Operador(Empresa empresa,string key)
            {
                var rol=new Rol{Nombre="AUD06 LOCAL "+key,NombreNormalizado="AUD06 LOCAL "+key.ToUpperInvariant(),EmpresaId=empresa.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
                seed.Add(rol);await seed.SaveChangesAsync(ct);
                foreach(var (modulo,accion) in new[]{(ModuloSistema.Finanzas,AccionPermiso.Ver),(ModuloSistema.Finanzas,AccionPermiso.Crear),(ModuloSistema.Finanzas,AccionPermiso.Anular),(ModuloSistema.Dashboard,AccionPermiso.Ver)}){
                    var permiso=await seed.Permisos.SingleAsync(x=>x.Modulo==modulo&&x.Accion==accion&&x.Ambito==AmbitoAutorizacion.Empresa,ct);
                    seed.Add(new RolPermiso{RolId=rol.Id,PermisoId=permiso.Id});
                }
                var u=new Usuario{NombreUsuario="qa.aud06.local."+key,NombreCompleto="Operador sintético QA",PasswordHash=BCrypt.Net.BCrypt.HashPassword(pwd,workFactor:12),RolId=rol.Id};
                seed.Add(u);await seed.SaveChangesAsync(ct);seed.Add(new UsuarioEmpresa(u.Id,empresa.Id,rol.Id));await seed.SaveChangesAsync(ct);return u.Id;
            }
            var actorA=await Operador(a,"companyA");var actorB=await Operador(b,"companyB");
            int Actor(int empresa)=>empresa==a.Id?actorA:actorB;
            int paisA,paisB;MonedaEspecificacionPlataformaDto hnl,gtq,usd;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                var fuente=(await s.RegistrarFuenteAsync(new("QA AUD06 NO NORMATIVO","1","aud06","prueba interna",new string('a',64)),ct)).Id;
                var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","QA",fuente,null),ct)).Id;
                var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
                var idioma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","QA",fuente,null),ct)).Id;
                var zona=(await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,fuente,null),ct)).Id;
                async Task<MonedaEspecificacionPlataformaDto> Especificar(string codigo,string simbolo)
                {
                    var id=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new(codigo,"QA "+codigo,fuente,null),ct)).Id;
                    var e=await s.RegistrarEspecificacionAsync(new(id,simbolo,2,fuente),ct);
                    return await s.CambiarEstadoEspecificacionAsync(e.Regla.Id,true,e.Regla.Revision,ct);
                }
                hnl=await Especificar("HNL","L");gtq=await Especificar("GTQ","Q");usd=await Especificar("USD","$");
                GeoPaisGuardarDto Pais(string i2,string i3,int m)=>new(i2,i3,"País QA "+i2,region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(m,fuente)],[new(zona,fuente)]);
                paisA=(await s.GuardarPaisAsync(null,Pais("XX","XXX",hnl.Regla.MonedaId),ct)).Pais.Id;
                paisB=(await s.GuardarPaisAsync(null,Pais("YY","YYY",gtq.Regla.MonedaId),ct)).Pais.Id;
                var ahora=DateTime.UtcNow;ahora=new DateTime(ahora.Ticks/10*10,DateTimeKind.Utc);
                foreach(var (origen,destino,tasa) in new[]{(hnl.Regla.Id,usd.Regla.Id,"0.04"),(usd.Regla.Id,hnl.Regla.Id,"25"),
                    (gtq.Regla.Id,usd.Regla.Id,"0.125"),(usd.Regla.Id,gtq.Regla.Id,"8")})
                {
                    var t=await s.RegistrarTipoCambioAsync(new(origen,destino,fuente,tasa,ahora.AddMinutes(-3),ahora.AddHours(1)),ct);
                    await s.CambiarEstadoTipoCambioAsync(t.Id,true,t.Revision,ct);
                }
            }
            (MonedaBaseService Base,MonedaCuentaBancariaService Cuenta) Servicios(AppDbContext db,int empresa,bool crear=true)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(c=>c.EstaAutenticado).Returns(true);current.SetupGet(c=>c.EmpresaEntradaId).Returns(empresa);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(c=>c.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(Actor(empresa),empresa,2,"QA",false));
                var permiso=new Mock<IPermisoService>();permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
                permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,AccionPermiso.Ver)).Returns(Task.CompletedTask);
                permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,AccionPermiso.Crear)).Returns(crear?Task.CompletedTask:Task.FromException(new ForbiddenAccessException("Sin permiso")));
                var unidad=new MonedaBaseService(db,current.Object,scope.Object,permiso.Object);
                return (unidad,new MonedaCuentaBancariaService(db,current.Object,scope.Object,permiso.Object,unidad));
            }
            async Task Elegir(int empresa,int pais,MonedaEspecificacionPlataformaDto e)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var config=await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==empresa,ct);
                await Servicios(db,empresa).Base.AplicarEmpresaAsync(config,new(pais,e.Regla.Id,e.Regla.Revision),ct);
                config.Version++;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
            }
            await Elegir(a.Id,paisA,hnl);await Elegir(b.Id,paisB,gtq);
            var runtime=await CrearRuntimeAud06Async(seed,ct);
            await using var secured=new AppDbContext(runtime.Options);
            var connection=secured.Database.GetConnectionString()??throw new InvalidOperationException("QA LOCAL CONN");
            // Runner-only temp file. Never publish this file or log credentials.
            var meta=new { A=new{empresa=a.Id,usuario=actorA,banco=banco.Id,baseCode=hnl.Regla.Codigo,baseSpec=hnl.Regla.Id,usdSpec=usd.Regla.Id,usdRevision=usd.Regla.Revision},B=new{empresa=b.Id,usuario=actorB,banco=banco.Id,baseCode=gtq.Regla.Codigo,baseSpec=gtq.Regla.Id,usdSpec=usd.Regla.Id,usdRevision=usd.Regla.Revision},runtimeUser=runtime.User,connection };
            await File.WriteAllTextAsync(output,System.Text.Json.JsonSerializer.Serialize(meta),ct);
            if(OperatingSystem.IsLinux())File.SetUnixFileMode(output,UnixFileMode.UserRead|UnixFileMode.UserWrite);else throw new InvalidOperationException("Runner QA Linux requerido");
            // MySQL is a single-use GitHub service destroyed at job termination.
            Console.WriteLine("AUD06_LOCAL_FIXTURE=PASS");
        }catch{await seed.Database.EnsureDeletedAsync(ct);throw;}
    }
}
