using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Filters;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Services;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Repositories;
using Moq;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category","Integration")]
public sealed class QaAccesoAdministrativoDirectoMySqlTests
{
    [Fact]
    public async Task PlataformaSinEmpresa_Y_DobleAcceso_Con_Revocacion_Y_Aislamiento()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_login_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db = new AppDbContext(options);
        var jwt = new JwtService(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
            ["Jwt:Secret"]="synthetic-login-test-key-12345678901234567890", ["Jwt:Issuer"]="test", ["Jwt:Audience"]="test"
        }).Build());
        const string pass="QA-Synthetic-Login-2026!";
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var a=new Empresa("QA login A");var b=new Empresa("QA login B");
            db.AddRange(a,b);await db.SaveChangesAsync();
            var rolA=new Rol{Nombre="QA login A",NombreNormalizado="QA LOGIN A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var rolB=new Rol{Nombre="QA login B",NombreNormalizado="QA LOGIN B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var global=new Rol{Nombre="QA login global",NombreNormalizado="QA LOGIN GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            db.Roles.AddRange(rolA,rolB,global);await db.SaveChangesAsync();
            var permiso=await db.Permisos.SingleOrDefaultAsync(p=>p.Modulo==ModuloSistema.ConfiguracionPlataforma && p.Accion==AccionPermiso.Ver && p.Ambito==AmbitoAutorizacion.Plataforma);
            if(permiso is null){permiso=new Permiso{Codigo="CONFIGURACIONPLATAFORMA.VER",Modulo=ModuloSistema.ConfiguracionPlataforma,Accion=AccionPermiso.Ver,Ambito=AmbitoAutorizacion.Plataforma};db.Add(permiso);await db.SaveChangesAsync();}
            db.RolPermisos.Add(new RolPermiso{RolId=global.Id,PermisoId=permiso.Id});
            var administrador=new Usuario{NombreUsuario="qa-login-global",NombreCompleto="QA global",RolId=global.Id,PasswordHash=BCrypt.Net.BCrypt.HashPassword(pass,workFactor:4)};
            var empleado=new Usuario{NombreUsuario="qa-login-empleado",NombreCompleto="QA empleado",RolId=rolA.Id,PasswordHash=BCrypt.Net.BCrypt.HashPassword(pass,workFactor:4)};
            db.Usuarios.AddRange(administrador,empleado);await db.SaveChangesAsync();
            var asignacion=new UsuarioRolPlataforma(administrador.Id,global.Id);db.UsuarioRolesPlataforma.Add(asignacion);
            var membresia=new UsuarioEmpresa(empleado.Id,a.Id,rolA.Id);db.UsuarioEmpresas.Add(membresia);await db.SaveChangesAsync();
            var servicio=new AccesoAdministrativoDirectoService(db,jwt);
            Task<(LoginResponseDto? Sesion,bool CredencialesValidas)> Login(Usuario u,string clave=pass)=>servicio.LoginAsync(new(){NombreUsuario=u.NombreUsuario,Password=clave,AccesoDirecto=true},default);
            var soloGlobal=Assert.IsType<LoginResponseDto>((await Login(administrador)).Sesion);
            Assert.True(soloGlobal.SesionPlataforma);Assert.Null(soloGlobal.EmpresaEntradaId);
            var claims=new JwtSecurityTokenHandler().ReadJwtToken(soloGlobal.Token).Claims;
            Assert.Contains(claims,c=>c.Type=="sesionPlataforma" && c.Value=="true");
            Assert.DoesNotContain(claims,c=>c.Type=="empresaEntrada");
            var http=new DefaultHttpContext{User=new ClaimsPrincipal(new ClaimsIdentity(claims,"fixture"))};
            var scope=new UsuarioScopeService(db,new CurrentUserService(new HttpContextAccessor{HttpContext=http}));
            http.SetEndpoint(new Endpoint(_=>Task.CompletedTask,new EndpointMetadataCollection(new RequierePermisoAttribute(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver){Plataforma=true}),"global"));
            Assert.True(await EntradaEmpresaBinding.AplicarAsync(http,scope));
            Assert.True(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver));
            http.Request.Headers["X-Empresa-Id"]=a.Id.ToString();Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope));http.Request.Headers.Clear();
            http.SetEndpoint(new Endpoint(_=>Task.CompletedTask,new EndpointMetadataCollection(new RequierePermisoAttribute(ModuloSistema.Configuracion,AccionPermiso.Ver)),"tenant"));
            Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope));
            // Un rol global limitado puede entrar a su módulo sin permiso de configuración.
            var limitado = await db.Permisos.SingleAsync(p=>p.Modulo==ModuloSistema.RolesPlataforma && p.Accion==AccionPermiso.Ver);
            var grantAnterior=await db.RolPermisos.SingleAsync(p=>p.RolId==global.Id && p.PermisoId==permiso.Id);
            db.RolPermisos.Remove(grantAnterior);
            db.RolPermisos.Add(new RolPermiso{RolId=global.Id,PermisoId=limitado.Id});
            await db.SaveChangesAsync();
            Assert.True((await Login(administrador)).Sesion!.SesionPlataforma);
            Assert.True(await scope.TieneAccesoPlataformaAsync());
            Assert.True(await scope.TienePermisoPlataformaAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Ver));
            Assert.False(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver));
            Assert.Equal(new[]{"RolesPlataforma:Ver"},await scope.ObtenerPermisosPlataformaAsync());
            db.UsuarioEmpresas.Add(new UsuarioEmpresa(administrador.Id,a.Id,rolA.Id));await db.SaveChangesAsync();
            Assert.True((await Login(administrador)).Sesion!.SesionPlataforma);
            Assert.Null(await scope.ObtenerActualAsync(a.Id));Assert.Null(await scope.ObtenerUnicoActualAsync());
            var accesoEmpresa=Assert.IsType<LoginResponseDto>((await Login(empleado)).Sesion);
            Assert.False(accesoEmpresa.SesionPlataforma);Assert.Equal(a.Id,accesoEmpresa.EmpresaEntradaId);Assert.Equal(rolA.Nombre,accesoEmpresa.Rol);
            db.UsuarioEmpresas.Add(new UsuarioEmpresa(empleado.Id,b.Id,rolB.Id));await db.SaveChangesAsync();
            var ambiguo=await Login(empleado);Assert.True(ambiguo.CredencialesValidas);Assert.Null(ambiguo.Sesion);
            Assert.False((await Login(empleado,"incorrecta")).CredencialesValidas);
            asignacion.Desactivar();await db.SaveChangesAsync();
            Assert.Null(await servicio.RenovarPlataformaAsync(administrador.Id,default));
            Assert.False(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver));
            Assert.Null((await Login(administrador)).Sesion);
            empleado.Bloqueado=true;await db.SaveChangesAsync();Assert.Null((await Login(empleado)).Sesion);
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }

    [Fact]
    public async Task PlataformaRevision_EmpresaExplicita_GrantsRevocables_SinMembresia()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_review_runtime_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        var jwt=new JwtService(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["Jwt:Secret"]="synthetic-review-test-key-12345678901234567890",["Jwt:Issuer"]="test",["Jwt:Audience"]="test"
        }).Build());
        const string pass="QA-Synthetic-Review-2026!";
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var seed=new SeedPermisoService(db);await seed.SeedDefaultsAsync();
            Assert.True(await seed.ProvisionarAdministradorMaestroInicialAsync(null,pass));
            var maestro=await db.Usuarios.SingleAsync();
            var a=new Empresa("QA review A");var b=new Empresa("QA review B");
            var planA=new Plan("QA-REVIEW-A","QA revisión A");var planB=new Plan("QA-REVIEW-B","QA revisión B");
            db.AddRange(a,b,planA,planB);await db.SaveChangesAsync();
            db.AddRange(new PlanModulo(planA.Id,planA.Codigo,"VENTAS"),new PlanModulo(planB.Id,planB.Codigo,"PRODUCTOS"));
            db.AddRange(new Suscripcion(a.Id,planA.Id,DateTime.UtcNow.AddMinutes(-1)),new Suscripcion(b.Id,planB.Id,DateTime.UtcNow.AddMinutes(-1)));
            await db.SaveChangesAsync();
            var acceso=new AccesoAdministrativoDirectoService(db,jwt);
            var global=Assert.IsType<LoginResponseDto>((await acceso.LoginAsync(new(){NombreUsuario="admin",Password=pass,AccesoDirecto=true},default)).Sesion);
            var http=new DefaultHttpContext();var accessor=new HttpContextAccessor{HttpContext=http};
            void Identificar(string token){http.User=new ClaimsPrincipal(new ClaimsIdentity(new JwtSecurityTokenHandler().ReadJwtToken(token).Claims,"fixture"));http.Request.Headers.Clear();http.Items.Clear();}
            Identificar(global.Token);
            var current=new CurrentUserService(accessor);var scope=new UsuarioScopeService(db,current);
            var review=new AccesoRevisionPlataformaService(db,current,scope,jwt,acceso);
            var permisos=new PermisoService(new RolPermisoRepository(db),new RolRepository(db),new PermisoRepository(db),Mock.Of<IAuditoriaService>(),current,scope);
            var primera=await review.AbrirAsync(a.Id,"QA revisión empresa A");
            Assert.NotNull(primera.RevisionPlataformaId);Assert.Equal(a.Id,primera.EmpresaEntradaId);Assert.False(primera.SesionPlataforma);
            Identificar(primera.Token);
            Assert.True(await EntradaEmpresaBinding.AplicarAsync(http,scope));
            Assert.True((await scope.ObtenerActualAsync(a.Id))!.EsRevisionPlataforma);
            Assert.Null(await scope.ObtenerActualAsync(b.Id));
            Assert.False(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver));
            Assert.True(await permisos.TienePermisoAsync(a.Id,ModuloSistema.Ventas,AccionPermiso.Ver));
            Assert.False(await permisos.TienePermisoAsync(a.Id,ModuloSistema.Productos,AccionPermiso.Ver));
            Assert.False(await permisos.TienePermisoAsync(b.Id,ModuloSistema.Productos,AccionPermiso.Ver));
            Assert.Contains("Ventas:Ver",(await permisos.GetMisPermisosAsync(a.Id)).Permisos);
            var renovada=await review.RenovarAsync();
            Assert.NotNull(renovada);Assert.Equal(primera.RevisionPlataformaId,renovada!.RevisionPlataformaId);Assert.Equal(primera.ExpiraEn,renovada.ExpiraEn);
            http.Request.Headers["X-Empresa-Id"]=b.Id.ToString();Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope));http.Request.Headers.Clear();
            var grant=await db.RolPermisosRevisionPlataforma.Include(g=>g.PermisoEmpresa)
                .SingleAsync(g=>g.RolPlataformaId==maestro.RolId && g.PermisoEmpresa.Modulo==ModuloSistema.Ventas && g.PermisoEmpresa.Accion==AccionPermiso.Ver);
            db.RolPermisosRevisionPlataforma.Remove(grant);await db.SaveChangesAsync();
            Assert.False(await permisos.TienePermisoAsync(a.Id,ModuloSistema.Ventas,AccionPermiso.Ver));
            Assert.Empty(await db.UsuarioEmpresas.ToListAsync());
            Identificar(global.Token);
            var segunda=await review.AbrirAsync(b.Id,"QA revisión empresa B");
            var rolEmpresa=await db.Roles.SingleAsync(r=>r.EsSistema && r.EsAdministrador && r.Ambito==AmbitoAutorizacion.Empresa);
            db.UsuarioEmpresas.Add(new UsuarioEmpresa(maestro.Id,a.Id,rolEmpresa.Id));await db.SaveChangesAsync();
            Identificar(primera.Token);
            Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope));
            Assert.Null(await scope.ObtenerActualAsync(a.Id)); // no regresar a membresía histórica
            Identificar(segunda.Token);
            Assert.True(await EntradaEmpresaBinding.AplicarAsync(http,scope));
            Assert.True(await permisos.TienePermisoAsync(b.Id,ModuloSistema.Productos,AccionPermiso.Ver));
            var regreso=await review.CerrarAsync();
            Assert.NotNull(regreso);Assert.True(regreso!.SesionPlataforma);Assert.Null(regreso.EmpresaEntradaId);
            Assert.Null(await scope.ObtenerActualAsync(b.Id));
            Assert.Equal(2,await db.SesionesRevisionPlataforma.CountAsync(s=>s.UsuarioId==maestro.Id && s.RevocadaUtc!=null));
            Assert.Equal(4,await db.RegistrosAuditoria.CountAsync(r=>r.UsuarioId==maestro.Id && r.Modulo==ModuloSistema.RevisionPlataforma && r.AmbitoAutoridad==AmbitoAutorizacion.Plataforma && r.EmpresaId!=null));
            Assert.Single(await db.UsuarioEmpresas.ToListAsync());
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}
