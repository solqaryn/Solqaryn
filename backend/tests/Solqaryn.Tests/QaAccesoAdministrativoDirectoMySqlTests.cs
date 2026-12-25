using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Filters;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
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
}
