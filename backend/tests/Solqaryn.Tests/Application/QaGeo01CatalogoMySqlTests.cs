using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Infrastructure;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Solqaryn.API.Filters;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Repositories;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    private static DbContextOptions<AppDbContext> Opciones(string dbName) => new DbContextOptionsBuilder<AppDbContext>()
        .UseMySQL($"Server=localhost;Port=3306;Database={dbName};User=root;Password=root;",
            mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
    private static HttpContextAccessor Contexto(bool global, int? empresa = null)
    {
        var h = new DefaultHttpContext();
        if (global) h.Items["SOLQARYN_AUTHORIZED_PLATFORM"] = true;
        if (empresa.HasValue) h.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa.Value;
        return new HttpContextAccessor { HttpContext = h };
    }
    private static CatalogoGeograficoService Servicio(AppDbContext db, bool global, int? empresa = null,
        AccionPermiso? solo = null, bool revision = false, bool falloAuditoria = false)
    {
        var current = new Mock<ICurrentUserService>();
        current.SetupGet(x => x.EstaAutenticado).Returns(true);
        current.SetupGet(x => x.UsuarioId).Returns(10);
        current.SetupGet(x => x.EsSesionPlataforma).Returns(global);
        current.SetupGet(x => x.EmpresaEntradaId).Returns(empresa);
        current.SetupGet(x => x.RevisionPlataformaId).Returns(revision ? "revision-sintetica" : null);
        var scope = new Mock<IUsuarioScopeService>();
        scope.Setup(x => x.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, It.IsAny<AccionPermiso>(), It.IsAny<CancellationToken>()))
            .Returns((ModuloSistema modulo, AccionPermiso accion, CancellationToken token) => Task.FromResult(global && (!solo.HasValue || solo == accion)));
        if (empresa.HasValue) scope.Setup(x => x.ObtenerActualAsync(empresa.Value, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(10, empresa.Value, 2, "QA", false));
        var p = new Mock<IPermisoService>();
        p.Setup(x => x.VerificarPermisoAsync(It.IsAny<int>(), ModuloSistema.Configuracion, AccionPermiso.Ver)).Returns(Task.CompletedTask);
        var audit = new Mock<IAuditoriaService>();
        audit.Setup(x => x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(), It.IsAny<AccionPermiso>(), It.IsAny<string>(),
            It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(), It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
            .Returns(falloAuditoria ? Task.FromException(new InvalidOperationException("Auditoría de prueba fallida")) : Task.CompletedTask);
        return new CatalogoGeograficoService(db, current.Object, scope.Object, p.Object, audit.Object);
    }

    [Fact, Trait("Category", "Integration")]
    public async Task GEO01_permisos_reales_JWT_filtro_auditoria_y_membresias_A_B()
    {
        var opts = Opciones("test_qa_geo_auth_"+Guid.NewGuid().ToString("N"));
        var ct = CancellationToken.None;
        await using var seedDb = new AppDbContext(opts);
        var jwt = new JwtService(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
            ["Jwt:Secret"]="synthetic-geo01-test-secret-12345678901234567890", ["Jwt:Issuer"]="test", ["Jwt:Audience"]="test"
        }).Build());
        const string clave = "QA-Synthetic-Geo-2026!";
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seedDb);
            await new SeedPermisoService(seedDb).SeedDefaultsAsync();
            var a=new Empresa("QA GEO AUTH A");var b=new Empresa("QA GEO AUTH B");
            var plan=new Plan("QA-GEO-AUTH","QA catálogo");
            seedDb.AddRange(a,b,plan);await seedDb.SaveChangesAsync(ct);
            seedDb.AddRange(new PlanModulo(plan.Id,plan.Codigo,"CONFIGURACION"),
                new Suscripcion(a.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)),
                new Suscripcion(b.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)));
            var global=new Rol{Nombre="QA geo global",NombreNormalizado="QA GEO GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            var rolA=new Rol{Nombre="QA geo A",NombreNormalizado="QA GEO A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var rolB=new Rol{Nombre="QA geo B",NombreNormalizado="QA GEO B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            seedDb.AddRange(global,rolA,rolB);await seedDb.SaveChangesAsync(ct);
            var leerGlobal=await seedDb.Permisos.SingleAsync(x=>x.Modulo==ModuloSistema.ConfiguracionPlataforma && x.Accion==AccionPermiso.Ver && x.Ambito==AmbitoAutorizacion.Plataforma,ct);
            var crearGlobal=await seedDb.Permisos.SingleAsync(x=>x.Modulo==ModuloSistema.ConfiguracionPlataforma && x.Accion==AccionPermiso.Crear && x.Ambito==AmbitoAutorizacion.Plataforma,ct);
            var leerEmpresa=await seedDb.Permisos.SingleAsync(x=>x.Modulo==ModuloSistema.Configuracion && x.Accion==AccionPermiso.Ver && x.Ambito==AmbitoAutorizacion.Empresa,ct);
            seedDb.AddRange(new RolPermiso{RolId=global.Id,PermisoId=leerGlobal.Id},new RolPermiso{RolId=global.Id,PermisoId=crearGlobal.Id},
                new RolPermiso{RolId=rolA.Id,PermisoId=leerEmpresa.Id},new RolPermiso{RolId=rolB.Id,PermisoId=leerEmpresa.Id});
            Usuario Usuario(string nombre,int rol)=>new(){NombreUsuario=nombre,NombreCompleto=nombre,RolId=rol,PasswordHash=BCrypt.Net.BCrypt.HashPassword(clave,workFactor:4)};
            var u=Usuario("qa-geo-global",global.Id);var ua=Usuario("qa-geo-a",rolA.Id);var ub=Usuario("qa-geo-b",rolB.Id);
            seedDb.AddRange(u,ua,ub);await seedDb.SaveChangesAsync(ct);
            seedDb.AddRange(new UsuarioRolPlataforma(u.Id,global.Id),new UsuarioEmpresa(ua.Id,a.Id,rolA.Id),new UsuarioEmpresa(ub.Id,b.Id,rolB.Id));
            await seedDb.SaveChangesAsync(ct);
            var login=new AccesoAdministrativoDirectoService(seedDb,jwt);
            async Task<LoginResponseDto> LoginAsync(Usuario actor)=>Assert.IsType<LoginResponseDto>(
                (await login.LoginAsync(new(){NombreUsuario=actor.NombreUsuario,Password=clave,AccesoDirecto=true},ct)).Sesion);
            var provenance=new FuenteCatalogoGeografico{Proveedor="QA territorial",Version="1",Documento="sintético",Licencia="Interna",Sha256=new string('c',64),FechaRegistroUtc=DateTime.UtcNow};
            seedDb.Add(provenance);await seedDb.SaveChangesAsync(ct);
            var regionTerr=new RegionGeografica{Codigo="900",Nombre="QA",FuenteId=provenance.Id};
            seedDb.Add(regionTerr);await seedDb.SaveChangesAsync(ct);
            var paisTerr=new Pais{IsoAlfa2="XX",IsoAlfa3="XXX",Nombre="QA territorial",RegionId=regionTerr.Id,FuenteId=provenance.Id};
            seedDb.Add(paisTerr);await seedDb.SaveChangesAsync(ct);
            var sesionGlobal=await LoginAsync(u);
            var sesionA=await LoginAsync(ua);var sesionB=await LoginAsync(ub);
            Assert.True(sesionGlobal.SesionPlataforma);Assert.Equal(a.Id,sesionA.EmpresaEntradaId);Assert.Equal(b.Id,sesionB.EmpresaEntradaId);
            // Use real middleware/filter and persisted grants, not a claim interpreted as a grant.
            async Task Ejecutar(LoginResponseDto sesion,bool plataforma,int? empresa,AccionPermiso accion,
                Func<CatalogoGeograficoService,Task> operacion)
            {
                var http=new DefaultHttpContext{User=new ClaimsPrincipal(new ClaimsIdentity(new JwtSecurityTokenHandler().ReadJwtToken(sesion.Token).Claims,"fixture"))};
                if(empresa.HasValue)http.Request.Headers["X-Empresa-Id"]=empresa.Value.ToString();
                var accessor=new HttpContextAccessor{HttpContext=http};
                await using var db=new AppDbContext(opts,httpContextAccessor:accessor);
                var current=new CurrentUserService(accessor);var scope=new UsuarioScopeService(db,current);
                var audit=new AuditoriaService(new AuditoriaRepository(db),current,accessor,NullLogger<AuditoriaService>.Instance);
                var permisos=new PermisoService(new RolPermisoRepository(db),new RolRepository(db),new PermisoRepository(db),audit,current,scope);
                var filtro=new RequierePermisoAttribute(plataforma?ModuloSistema.ConfiguracionPlataforma:ModuloSistema.Configuracion,accion){Plataforma=plataforma};
                http.SetEndpoint(new Endpoint(_=>Task.CompletedTask,new EndpointMetadataCollection(filtro),"geo01"));
                if(!await EntradaEmpresaBinding.AplicarAsync(http,scope))throw new ForbiddenAccessException("Contexto incompatible.");
                using var servicios=new ServiceCollection().AddSingleton<IUsuarioScopeService>(scope).AddSingleton<IPermisoService>(permisos).BuildServiceProvider();
                http.RequestServices=servicios;
                var contexto=new ActionExecutingContext(new ActionContext(http,new RouteData(),new ActionDescriptor()),new List<IFilterMetadata>(),new Dictionary<string,object?>(),new object());
                await filtro.OnActionExecutionAsync(contexto,async()=>{
                    await operacion(new CatalogoGeograficoService(db,current,scope,permisos,audit));
                    return new ActionExecutedContext(contexto,contexto.Filters,contexto.Controller);
                });
                Assert.True(plataforma ? http.Items.TryGetValue("SOLQARYN_AUTHORIZED_PLATFORM",out var autorizado) && autorizado is true : db.AuthorizedEmpresaId==empresa);
            }
            await Ejecutar(sesionGlobal,true,null,AccionPermiso.Crear,async s=>{
                var f=await s.RegistrarFuenteAsync(new("Fixture autorización","1","archivo de prueba","Sintético",new string('b',64)),ct);
                Assert.True(f.Id>0);
                var n=await s.GuardarTerritorialAsync(GeoTipoTerritorial.Nivel,null,new(paisTerr.Id,null,null,null,1,"DEP","Departamento","Departamentos",provenance.Id,null),ct);
                Assert.True(n.Registro.Id>0);
            });
            Assert.True(await seedDb.RegistrosAuditoria.AsNoTracking().AnyAsync(r=>r.UsuarioId==u.Id && r.EmpresaId==null && r.AmbitoAutoridad==AmbitoAutorizacion.Plataforma && r.Entidad==nameof(FuenteCatalogoGeografico),ct));
            await Ejecutar(sesionGlobal,true,null,AccionPermiso.Ver,async s=>Assert.Equal(2,(await s.ListarFuentesAsync(null,1,25,ct)).Items.Count));
            foreach(var (sesion,empresa) in new[]{(sesionA,a.Id),(sesionB,b.Id)})
            {
                await Ejecutar(sesion,false,empresa,AccionPermiso.Ver,async s=>{
                    Assert.Single((await s.ListarEmpresaAsync(empresa,null,1,25,ct)).Items);
                    var territorios=await s.ListarTerritorialEmpresaAsync(empresa,GeoTipoTerritorial.Nivel,paisTerr.Id,null,null,null,null,1,25,ct);
                    Assert.Single(territorios.Items);
                    Assert.DoesNotContain("Revision",JsonSerializer.Serialize(territorios));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.ListarTerritorialPlataformaAsync(GeoTipoTerritorial.Nivel,paisTerr.Id,null,null,null,null,null,1,25,ct));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.GuardarTerritorialAsync(GeoTipoTerritorial.Nivel,null,new(paisTerr.Id,null,null,null,2,"MUN","Municipio","Municipios",provenance.Id,null),ct));
                    await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.ListarFuentesAsync(null,1,25,ct));
                });
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Ejecutar(sesion,true,null,AccionPermiso.Crear,_=>Task.CompletedTask));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Ejecutar(sesion,false,empresa==a.Id?b.Id:a.Id,AccionPermiso.Ver,_=>Task.CompletedTask));
            }
            var grant=await seedDb.RolPermisos.SingleAsync(x=>x.RolId==global.Id && x.PermisoId==crearGlobal.Id,ct);
            seedDb.RolPermisos.Remove(grant);await seedDb.SaveChangesAsync(ct);
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Ejecutar(sesionGlobal,true,null,AccionPermiso.Crear,_=>Task.CompletedTask));
            Assert.Equal(2,await seedDb.FuentesCatalogoGeografico.AsNoTracking().CountAsync(ct));
        }
        finally { await seedDb.Database.EnsureDeletedAsync(); }
    }

    [Fact, Trait("Category", "Integration")]
    public async Task Migracion_geografica_real_con_dos_paises_roles_concurrencia_y_respaldo_aislado()
    {
        var opts = Opciones("test_qa_geo01_"+Guid.NewGuid().ToString("N"));
        var ct = CancellationToken.None;
        int empresaA, empresaB, paisA;
        try
        {
            await using (var db = new AppDbContext(opts))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
                await QaCatalogoGeograficoPhysicalContract.VerificarAsync(db);
                var a = new Empresa("QA-GEO-A"); var b = new Empresa("QA-GEO-B");
                db.Set<Empresa>().AddRange(a,b); await db.SaveChangesAsync();
                empresaA=a.Id;empresaB=b.Id;
                // Only this disposable database: remove the *empty* new tables and history marker, then apply exact migration.
                // Existing company records simulate the pre-migration schema. No application database is contacted.
                await db.Database.GetService<IMigrator>().MigrateAsync(QaJerarquiaTerritorialPhysicalContract.MigrationId);
                await db.Database.ExecuteSqlRawAsync("DROP TABLE LocalidadesGeograficas, DivisionesAdministrativas, NivelesDivisionAdministrativa");
                await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaJerarquiaTerritorialPhysicalContract.MigrationId}");
                await db.Database.ExecuteSqlRawAsync("DROP TABLE PaisPrefijos, PaisIdiomas, PaisMonedas, PaisZonasHorarias");
                await db.Database.ExecuteSqlRawAsync("DROP TABLE Paises");
                await db.Database.ExecuteSqlRawAsync("DROP TABLE RegionesGeograficas, PrefijosInternacionales, Idiomas, Monedas, ZonasHorarias");
                await db.Database.ExecuteSqlRawAsync("DROP TABLE FuentesCatalogoGeografico");
                await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaCatalogoGeograficoPhysicalContract.MigrationId}");
                Assert.Contains(QaCatalogoGeograficoPhysicalContract.MigrationId, await db.Database.GetPendingMigrationsAsync());
                await db.Database.MigrateAsync();
                await QaCatalogoGeograficoPhysicalContract.VerificarAsync(db);
                Assert.Empty(await db.Database.GetPendingMigrationsAsync());
                Assert.Equal(2, await db.Set<Empresa>().CountAsync(x => x.Id==empresaA || x.Id==empresaB));
                Assert.Empty(await db.Paises.ToListAsync());
            }
            // Synthetic provenance is not a real imported catalog; these controlled fixture codes are never persisted in active QA.
            int fuente, region, prefijo, idioma, monedaA, monedaB, zonaA, zonaB;
            await using (var db = new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var s = Servicio(db,true);
                fuente = (await s.RegistrarFuenteAsync(new("Fixture sintético QA","1","geo01-fixture","Prueba interna",new string('a',64)),ct)).Id;
                region = (await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","Región de prueba",fuente,null),ct)).Id;
                prefijo = (await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
                idioma = (await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","Inglés",fuente,null),ct)).Id;
                monedaA = (await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("USD","Dólar estadounidense",fuente,null),ct)).Id;
                monedaB = (await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("CAD","Dólar canadiense",fuente,null),ct)).Id;
                zonaA = (await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,fuente,null),ct)).Id;
                zonaB = (await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/Toronto",null,fuente,null),ct)).Id;
                GeoPaisGuardarDto Dto(string iso2,string iso3,string nombre,int moneda,int zona) =>
                    new(iso2,iso3,nombre,region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(moneda,fuente)],[new(zona,fuente)]);
                var pa = await s.GuardarPaisAsync(null, Dto("us","usa","País A de prueba",monedaA,zonaA),ct);
                paisA=pa.Pais.Id;
                var pb = await s.GuardarPaisAsync(null, Dto("CA","CAN","País B de prueba",monedaB,zonaB),ct);
                Assert.Equal("US", pa.Pais.IsoAlfa2);
                Assert.NotEqual(paisA,pb.Pais.Id);
                Assert.Equal(prefijo,pa.Pais.Prefijos[0].Id);Assert.Equal(prefijo,pb.Pais.Prefijos[0].Id);
                var dto = Dto("US","USA","Nombre A corregido",monedaA,zonaA) with {Revision=pa.Revision,Monedas=[new(monedaA,fuente),new(monedaB,fuente)],ZonasHorarias=[new(zonaA,fuente),new(zonaB,fuente)]};
                var edit = await s.GuardarPaisAsync(paisA,dto,ct);
                Assert.Equal(2,edit.Pais.Monedas.Count);Assert.Equal(2,edit.Pais.ZonasHorarias.Count);
                Assert.Equal(pa.Revision+1,edit.Revision);
                await Assert.ThrowsAsync<ConflictException>(()=>s.GuardarPaisAsync(paisA,dto,ct));
                await Assert.ThrowsAsync<ConflictException>(()=>s.GuardarPaisAsync(null,Dto("us","USX","Duplicado",monedaA,zonaA),ct));
                await Assert.ThrowsAsync<ConflictException>(()=>s.GuardarPaisAsync(null,Dto("XX","usa","Duplicado",monedaA,zonaA),ct));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>s.GuardarPaisAsync(paisA,dto with {Revision=edit.Revision,IsoAlfa2="XX"},ct));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>s.GuardarPaisAsync(null,Dto("XX","XXX","Inválido",monedaA,zonaA) with {Monedas=[new(monedaA,fuente),new(monedaA,fuente)]},ct));
                await Assert.ThrowsAsync<ConflictException>(()=>s.CambiarEstadoReferenciaAsync(GeoTipoReferencia.Prefijo,prefijo,false,1,ct));
                Assert.True(edit.Activo);
                Assert.True((await s.ListarPlataformaAsync(null,true,1,25,ct)).Items.Count==2);
            }
            await using (var db = new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var limitado = Servicio(db,true,solo:AccionPermiso.Ver);
                Assert.Equal(2,(await limitado.ListarPlataformaAsync(null,null,1,25,ct)).Total);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>limitado.CambiarEstadoPaisAsync(paisA,false,2,ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio(db,true,revision:true).ListarPlataformaAsync(null,null,1,25,ct));
                await Assert.ThrowsAsync<InvalidOperationException>(()=>Servicio(db,true,falloAuditoria:true).CambiarEstadoPaisAsync(paisA,false,2,ct));
            }
            await using (var db = new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var s = Servicio(db,true);
                var vigente=Assert.Single((await s.ListarPlataformaAsync("Nombre A",true,1,25,ct)).Items);
                Assert.True(vigente.Activo);Assert.Equal(2L,vigente.Revision); // failure in audit rolled back.
                await s.CambiarEstadoPaisAsync(paisA,false,vigente.Revision,ct);
            }
            foreach(var empresa in new[]{empresaA,empresaB})
            {
                await using var db = new AppDbContext(opts,httpContextAccessor:Contexto(false,empresa));
                var s = Servicio(db,false,empresa);
                var rows=await s.ListarEmpresaAsync(empresa,null,1,25,ct);
                Assert.Single(rows.Items);Assert.All(rows.Items,x=>Assert.Equal("CA",x.IsoAlfa2));
                var json=JsonSerializer.Serialize(rows);
                Assert.DoesNotContain("FuenteId",json);Assert.DoesNotContain("Revision",json);Assert.DoesNotContain("SHA",json);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.ListarPlataformaAsync(null,null,1,25,ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.CambiarEstadoPaisAsync(paisA,true,3,ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>s.ListarEmpresaAsync(empresa==empresaA?empresaB:empresaA,null,1,25,ct));
                db.Paises.Add(new Pais { IsoAlfa2="XX",IsoAlfa3="XXX",Nombre="Intento",RegionId=region,FuenteId=fuente });
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>db.SaveChangesAsync());
            }
            await using (var db = new AppDbContext(opts))
            {
                // Physical FK must protect a retained country even if a caller bypasses the UI.
                await Assert.ThrowsAsync<DbUpdateException>(async () =>
                {
                    var pais = await db.Paises.SingleAsync(x=>x.Id==paisA);
                    db.Paises.Remove(pais);await db.SaveChangesAsync();
                });
                var respaldo=TenantBackupContract.Cargar();
                Assert.Equal(174,respaldo.Tablas);
                Assert.Equal(QaLocalizacionRegionalPhysicalContract.MigrationId,respaldo.MigracionBase);
                Assert.Contains(respaldo.MigracionBase,await db.Database.GetAppliedMigrationsAsync(ct));
                Assert.Throws<InvalidOperationException>(()=>respaldo.Preparar(respaldo.EsquemaEsperado(),QaDocumentosPaisPhysicalContract.MigrationId));
                var consultas=respaldo.Preparar(respaldo.EsquemaEsperado(),respaldo.MigracionBase);
                Assert.Equal(133,consultas.Count);
                Assert.DoesNotContain(consultas,q=>q.Tabla=="Paises"||q.Tabla=="FuentesCatalogoGeografico"||q.Tabla=="MonedaEspecificaciones"||q.Tabla=="ParesTipoCambio"||q.Tabla=="TiposCambioReferencia");
            }
        }
        finally { await using var db = new AppDbContext(opts);await db.Database.EnsureDeletedAsync(); }
    }
}
