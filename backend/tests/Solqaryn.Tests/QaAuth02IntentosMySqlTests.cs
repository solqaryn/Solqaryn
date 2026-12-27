using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Repositories;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;
[Trait("Category","Integration")]
public sealed class QaAuth02IntentosMySqlTests
{
    private const string Password="QA-intentos-solo-fixture-2026!";
    private const string Correo="identidad-auth02@example.invalid";
    private sealed class Reloj:TimeProvider
    {
        public DateTimeOffset Actual=DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow()=>Actual;
    }
    [Fact]
    public async Task AUTH02_umbral_atomico_tenant_A_B_y_personal_global_con_expiracion()
    {
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_auth02_{Guid.NewGuid():N};User=root;Password=root;",
            x=>x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(opts);var reloj=new Reloj();var ct=CancellationToken.None;
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            await QaPoliticasIntentosPhysicalContract.VerificarAsync(setup,ct);
            Assert.False(setup.Database.HasPendingModelChanges());
            Assert.Equal(QaMotorRecuperacionPhysicalContract.MigrationId,(await setup.Database.GetAppliedMigrationsAsync(ct)).Last());
            Assert.Equal(192L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            Assert.StartsWith("test_qa_auth02_",setup.Database.GetDbConnection().Database);
            await QaAuth03ReconstruccionDesechable.RetirarAsync(setup,ct);
            foreach(var sql in new[]{"DROP TABLE CuentaClienteEstadoIntentos","DROP TABLE UsuarioEstadoIntentos","DROP TABLE PoliticasIntentosEmpresa","DROP TABLE PoliticasIntentosGlobales"})
                await setup.Database.ExecuteSqlRawAsync(sql,ct);
            await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaPoliticasIntentosPhysicalContract.MigrationId}",ct);
            Assert.Equal(new[]{QaPoliticasIntentosPhysicalContract.MigrationId,QaMotorRecuperacionPhysicalContract.MigrationId},(await setup.Database.GetPendingMigrationsAsync(ct)).ToArray());
            await setup.Database.GetService<IMigrator>().MigrateAsync(QaPoliticasIntentosPhysicalContract.MigrationId,ct);
            await QaPoliticasIntentosPhysicalContract.VerificarAsync(setup,ct);
            Assert.Equal(4,await setup.Set<PoliticaIntentosGlobal>().CountAsync(ct));
            Assert.Equal(186L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            await setup.Database.MigrateAsync(ct);
            await QaMotorRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            Assert.Equal(192L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            var a=new Empresa("QA AUTH02 A");var b=new Empresa("QA AUTH02 B");setup.AddRange(a,b);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a.Id);await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b.Id);await tx.CommitAsync();}
            var roleA=new Rol{Nombre="QA AUTH02 A",NombreNormalizado="QA AUTH02 A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var roleB=new Rol{Nombre="QA AUTH02 B",NombreNormalizado="QA AUTH02 B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            setup.AddRange(roleA,roleB);await setup.SaveChangesAsync();
            var hash=BCrypt.Net.BCrypt.HashPassword(Password,workFactor:4);
            var staff=new Usuario{NombreUsuario="qa-auth02-personal",NombreCompleto="Personal QA",PasswordHash=hash,RolId=roleA.Id,Activo=true};setup.Add(staff);await setup.SaveChangesAsync();
            setup.AddRange(new UsuarioEmpresa(staff.Id,a.Id,roleA.Id),new UsuarioEmpresa(staff.Id,b.Id,roleB.Id));await setup.SaveChangesAsync();
            var global=await setup.Set<PoliticaIntentosGlobal>().SingleAsync(x=>x.Proposito==PropositoIntento.Login);
            Assert.Equal(5,global.Umbral);
            setup.Add(new PoliticaIntentosEmpresa(a.Id,PropositoIntento.Login,global.Obtener() with{Umbral=3},global.Obtener(),reloj.Actual.UtcDateTime));
            await setup.SaveChangesAsync();
            async Task<int> Cuenta(int empresa)
            {
                var tipo=await setup.TipoClientes.IgnoreQueryFilters().FirstAsync(x=>EF.Property<int?>(x,"EmpresaId")==empresa&&x.Activo);
                var cli=new Cliente{Nombre="QA cliente",Correo=Correo,Activo=true,TipoClienteId=tipo.Id};
                setup.Add(cli);setup.Entry(cli).Property("EmpresaId").CurrentValue=empresa;await setup.SaveChangesAsync();
                var cuenta=new TiendaCuentaCliente{EmpresaId=empresa,ClienteId=cli.Id,Nombre="QA cliente",Correo=Correo,CorreoNormalizado=Correo,PasswordHash=hash,Activa=true};
                setup.Add(cuenta);await setup.SaveChangesAsync();return cuenta.Id;
            }
            int ca=await Cuenta(a.Id),cb=await Cuenta(b.Id);
            async Task<string?> Cliente(int empresa,int cuenta,string clave)
            {
                var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
                h.HttpContext!.Request.Method="POST";h.HttpContext!.Request.Path="/tienda/cuenta/acceso";
                h.HttpContext!.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;
                h.HttpContext!.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=empresa;
                await using var db=new AppDbContext(opts,httpContextAccessor:h);
                var servicio=new IntentosAccesoService(db,reloj);
                return await servicio.ClienteAsync<string>(empresa,cuenta,clave,(c,_)=>Task.FromResult<string?>(c.Id==cuenta?"OK":null));
            }
            // 23 solicitudes simultáneas, mismo propietario; sólo los tres fallos iniciales mutan el estado.
            var rechazos=await Task.WhenAll(Enumerable.Range(0,23).Select(_=>Cliente(a.Id,ca,"incorrecta")));
            Assert.All(rechazos,r=>Assert.Null(r));
            await using(var lectura=new AppDbContext(opts))
            {
                var estado=await lectura.Set<CuentaClienteEstadoIntentos>().SingleAsync();
                Assert.Equal(a.Id,estado.EmpresaId);Assert.Equal(ca,estado.CuentaClienteId);Assert.Equal(3,estado.Fallos);
                Assert.NotNull(estado.BloqueadoHastaUtc);
                var hasta=estado.BloqueadoHastaUtc!.Value;
                Assert.Null(await Cliente(a.Id,ca,Password));Assert.Equal("OK",await Cliente(b.Id,cb,Password));
                // El mismo email no permite modificar la autoridad del otro tenant.
                Assert.Null(await Cliente(b.Id,ca,"incorrecta"));
                await lectura.Entry(estado).ReloadAsync();Assert.Equal(hasta,estado.BloqueadoHastaUtc);
                Assert.Equal(1,await lectura.Set<CuentaClienteEstadoIntentos>().CountAsync());
                reloj.Actual=new DateTimeOffset(DateTime.SpecifyKind(hasta,DateTimeKind.Utc));
                Assert.Equal("OK",await Cliente(a.Id,ca,Password));
                await lectura.Entry(estado).ReloadAsync();Assert.Equal(0,estado.Fallos);Assert.Null(estado.BloqueadoHastaUtc);
            }
            async Task<(string? Resultado,bool CredencialValida)> Personal(string clave,bool otorgar=true,int? empresa=null)
            {
                var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
                h.HttpContext!.Request.Method="POST";h.HttpContext!.Request.Path=empresa.HasValue?"/auth/entrada-privada/iniciar":"/auth/login";
                await using var db=new AppDbContext(opts,httpContextAccessor:h);
                return await new IntentosAccesoService(db,reloj).PersonalAsync<string>(staff.Id,empresa,clave,(u,_)=>Task.FromResult<string?>(otorgar&&u.Id==staff.Id?"OK":null));
            }
            Assert.Null((await Personal("incorrecta")).Resultado);
            Assert.True((await Personal(Password,false)).CredencialValida);
            await using(var lectura=new AppDbContext(opts))
            {
                Assert.Equal(1,(await lectura.Set<UsuarioEstadoIntentos>().SingleAsync()).Fallos);
                Assert.Null((await Personal("incorrecta",empresa:a.Id)).Resultado);
                Assert.Null((await Personal("incorrecta",empresa:b.Id)).Resultado);
                Assert.Null((await Personal("incorrecta",empresa:int.MaxValue)).Resultado);
                Assert.Null((await Personal("incorrecta")).Resultado);
                Assert.Null((await Personal("incorrecta",empresa:b.Id)).Resultado);
                Assert.False((await Personal(Password)).CredencialValida);
                var e=await lectura.Set<UsuarioEstadoIntentos>().AsNoTracking().SingleAsync();Assert.Equal(5,e.Fallos);Assert.NotNull(e.BloqueadoHastaUtc);
            }
            // Actual controller action writes a scoped client session, only after valid credentials.
            async Task<IActionResult> LoginCliente(int empresa,string correo,string clave)
            {
                var http=new DefaultHttpContext();http.Request.Method="POST";http.Request.Path="/tienda/cuenta/login";
                http.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;
                var h=new HttpContextAccessor{HttpContext=http};
                await using var db=new AppDbContext(opts,httpContextAccessor:h);
                var controller=new TiendaCuentaController(db,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new ControllerContext{HttpContext=http}};
                return await controller.Login(new TiendaCuentaLoginDto{Correo=correo,Clave=clave},new IntentosAccesoService(db,reloj));
            }
            Assert.IsType<UnauthorizedObjectResult>(await LoginCliente(b.Id,"unknown@example.invalid","incorrecta"));
            Assert.IsType<OkObjectResult>(await LoginCliente(b.Id,Correo,Password));
            await using(var lectura=new AppDbContext(opts))
            {
                Assert.Single(await lectura.TiendaSesionesCliente.Where(x=>x.CuentaClienteId==cb).ToListAsync());
                Assert.Empty(await lectura.TiendaSesionesCliente.Where(x=>x.CuentaClienteId==ca).ToListAsync());
                Assert.Single(await lectura.Set<CuentaClienteEstadoIntentos>().ToListAsync());
            }
            // Real RBAC, audit and optimistic revisions for platform and tenant policies.
            var plan=new Plan("QA-AUTH02","QA AUTH02");setup.Add(plan);await setup.SaveChangesAsync();
            var globalRole=new Rol{Nombre="QA AUTH02 plataforma",NombreNormalizado="QA AUTH02 PLATAFORMA",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            setup.Add(globalRole);await setup.SaveChangesAsync();
            var admin=new Usuario{NombreUsuario="qa-auth02-global",NombreCompleto="QA global",PasswordHash=hash,RolId=globalRole.Id,Activo=true};
            setup.Add(admin);await setup.SaveChangesAsync();setup.Add(new UsuarioRolPlataforma(admin.Id,globalRole.Id));
            var prefix="";
            foreach(var (modulo,ambito,rol) in new[]{(ModuloSistema.ConfiguracionPlataforma,AmbitoAutorizacion.Plataforma,globalRole.Id),(ModuloSistema.Configuracion,AmbitoAutorizacion.Empresa,roleA.Id)})
            foreach(var accion in new[]{AccionPermiso.Ver,AccionPermiso.Editar})
            {
                var permiso=await setup.Permisos.SingleOrDefaultAsync(p=>p.Modulo==modulo&&p.Accion==accion&&p.Ambito==ambito);
                if(permiso is null){permiso=new Permiso{Codigo=modulo.ToString().ToUpperInvariant()+"."+accion.ToString().ToUpperInvariant(),Modulo=modulo,Accion=accion,Ambito=ambito};setup.Add(permiso);await setup.SaveChangesAsync();}
                setup.Add(new RolPermiso{RolId=rol,PermisoId=permiso.Id});
                if(ambito==AmbitoAutorizacion.Empresa)prefix=permiso.Codigo.Split('.')[0];
            }
            setup.Add(new PlanModulo(plan.Id,plan.Codigo,prefix));
            setup.AddRange(new Suscripcion(a.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)),new Suscripcion(b.Id,plan.Id,DateTime.UtcNow.AddMinutes(-1)));await setup.SaveChangesAsync();
            async Task<T> Politica<T>(int? empresa,Func<PoliticaIntentosService,Task<T>> accion,int? vinculo=null,bool revisar=false)
            {
                var http=new DefaultHttpContext();
                var claims=new List<Claim>{new("id",(empresa.HasValue?staff.Id:admin.Id).ToString()),new("nombreUsuario","qa-policy")};
                if(empresa.HasValue){claims.Add(new("empresaEntrada",(vinculo??empresa.Value).ToString()));http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa.Value;}
                else{claims.Add(new("sesionPlataforma","true"));http.Items["SOLQARYN_AUTHORIZED_PLATFORM"]=true;}
                if(revisar)claims.Add(new("revisionPlataforma",Guid.NewGuid().ToString("N")));
                http.User=new ClaimsPrincipal(new ClaimsIdentity(claims,"qa"));
                var h=new HttpContextAccessor{HttpContext=http};await using var db=new AppDbContext(opts,httpContextAccessor:h);
                var cur=new CurrentUserService(h);var scope=new UsuarioScopeService(db,cur);
                var audit=new AuditoriaService(new AuditoriaRepository(db),cur,h,NullLogger<AuditoriaService>.Instance);
                var perms=new PermisoService(new RolPermisoRepository(db),new RolRepository(db),new PermisoRepository(db),audit,cur,scope);
                return await accion(new(db,cur,scope,perms,audit,reloj));
            }
            var v=(await Politica(null,s=>s.ConsultarGlobalAsync())).Single(x=>x.Proposito==nameof(PropositoIntento.SolicitudRecuperacion));
            var dto=new GuardarPoliticaIntentosDto(v.Valores with{Umbral=10},v.RevisionGlobal,null);
            var nuevo=await Politica(null,s=>s.GuardarGlobalAsync(PropositoIntento.SolicitudRecuperacion,dto));
            Assert.Equal(10,nuevo.Valores.Umbral);Assert.Equal(v.RevisionGlobal+1,nuevo.RevisionGlobal);
            await Assert.ThrowsAsync<ConflictException>(()=>Politica(null,s=>s.GuardarGlobalAsync(PropositoIntento.SolicitudRecuperacion,dto)));
            var valores=(await Politica(a.Id,s=>s.ConsultarEmpresaAsync())).Single(x=>x.Proposito==nameof(PropositoIntento.SolicitudRecuperacion));
            var overrideDto=new GuardarPoliticaIntentosDto(valores.Valores with{Umbral=3},valores.RevisionGlobal,null);
            var local=await Politica(a.Id,s=>s.GuardarEmpresaAsync(PropositoIntento.SolicitudRecuperacion,overrideDto));
            Assert.Equal(3,local.Valores.Umbral);Assert.False(local.Heredada);Assert.NotNull(local.RevisionEmpresa);
            await Assert.ThrowsAsync<ConflictException>(()=>Politica(a.Id,s=>s.GuardarEmpresaAsync(PropositoIntento.SolicitudRecuperacion,overrideDto)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Politica(b.Id,s=>s.ConsultarEmpresaAsync()));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Politica(a.Id,s=>s.ConsultarEmpresaAsync(),vinculo:b.Id));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Politica(a.Id,s=>s.ConsultarEmpresaAsync(),revisar:true));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Politica(a.Id,s=>s.ConsultarGlobalAsync()));
            var restaurada=await Politica(a.Id,s=>s.RestaurarEmpresaAsync(PropositoIntento.SolicitudRecuperacion,new(local.RevisionGlobal,local.RevisionEmpresa!.Value)));
            Assert.True(restaurada.Heredada);Assert.Equal(10,restaurada.Valores.Umbral);
            await using(var lectura=new AppDbContext(opts))
            {
                Assert.Single(await lectura.Set<PoliticaIntentosEmpresa>().ToListAsync()); // login A remains untouched.
                Assert.Equal(3,await lectura.RegistrosAuditoria.CountAsync(x=>x.Entidad=="PoliticaIntentosGlobal"||x.Entidad=="PoliticaIntentosEmpresa"));
            }
            // AUTH08: una habilitación temporal no es una reactivación de identidad.
            foreach(var (modulo,ambito,rol,accion) in new[]{
                (ModuloSistema.Usuarios,AmbitoAutorizacion.Empresa,roleA.Id,AccionPermiso.RestablecerContrasena),
                (ModuloSistema.Clientes,AmbitoAutorizacion.Empresa,roleA.Id,AccionPermiso.Ver),
                (ModuloSistema.Clientes,AmbitoAutorizacion.Empresa,roleA.Id,AccionPermiso.Editar),
                (ModuloSistema.UsuariosPlataforma,AmbitoAutorizacion.Plataforma,globalRole.Id,AccionPermiso.RestablecerContrasena)})
            {
                var permiso=await setup.Permisos.SingleOrDefaultAsync(p=>p.Modulo==modulo&&p.Accion==accion&&p.Ambito==ambito);
                if(permiso is null){permiso=new Permiso{Codigo=modulo.ToString().ToUpperInvariant()+"."+accion.ToString().ToUpperInvariant(),Modulo=modulo,Accion=accion,Ambito=ambito};setup.Add(permiso);await setup.SaveChangesAsync();}
                setup.Add(new RolPermiso{RolId=rol,PermisoId=permiso.Id});
                if(ambito==AmbitoAutorizacion.Empresa)
                {
                    var clave=permiso.Codigo.Split('.')[0];
                    if(!await setup.Set<PlanModulo>().AnyAsync(x=>x.PlanId==plan.Id&&x.ModuloClave==clave))setup.Add(new PlanModulo(plan.Id,plan.Codigo,clave));
                }
                await setup.SaveChangesAsync();
            }
            var rolExclusivo=new Rol{Nombre="QA AUTH08 exclusivo",NombreNormalizado="QA AUTH08 EXCLUSIVO",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var rolGlobal=new Rol{Nombre="QA AUTH08 global",NombreNormalizado="QA AUTH08 GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            setup.AddRange(rolExclusivo,rolGlobal);await setup.SaveChangesAsync();
            var exclusivo=new Usuario{NombreUsuario="qa-auth08-exclusivo",NombreCompleto="QA exclusivo",PasswordHash=hash,RolId=rolExclusivo.Id,Activo=true};
            var globalExclusivo=new Usuario{NombreUsuario="qa-auth08-global",NombreCompleto="QA global",PasswordHash=hash,RolId=rolGlobal.Id,Activo=true};
            var operador=new Usuario{NombreUsuario="qa-auth08-operador",NombreCompleto="QA operador",PasswordHash=hash,RolId=roleA.Id,Activo=true};
            setup.AddRange(exclusivo,globalExclusivo,operador);await setup.SaveChangesAsync();
            setup.AddRange(new UsuarioEmpresa(exclusivo.Id,a.Id,rolExclusivo.Id),new UsuarioRolPlataforma(globalExclusivo.Id,rolGlobal.Id),new UsuarioEmpresa(operador.Id,a.Id,roleA.Id));await setup.SaveChangesAsync();
            var ahora=DateTime.UtcNow;
            foreach(var u in new[]{exclusivo,globalExclusivo})
            {
                var estado=new UsuarioEstadoIntentos(u.Id,PropositoIntento.Login,global.Revision);
                estado.Aplicar(new(new(5,ahora,ahora.AddMinutes(10),1,global.Revision),false,true),global.Revision,estado.Revision);
                setup.Add(estado);
            }
            await setup.SaveChangesAsync();
            var cliA=await setup.TiendaCuentasCliente.AsNoTracking().Where(c=>c.Id==ca).Select(c=>c.ClienteId).SingleAsync();
            for(int i=0;i<3;i++)await Cliente(a.Id,ca,"incorrecta");
            async Task<bool> Desbloquear(int? empresa,int id,bool cliente=false,bool revision=false)
            {
                var http=new DefaultHttpContext();http.Request.Method="POST";
                http.Request.Path=empresa.HasValue?$"/seguridad/desbloqueo/{(cliente?"cliente":"empresa")}/{id}":$"/seguridad/desbloqueo/plataforma/{id}";
                var claims=new List<Claim>{new("id",(empresa.HasValue?operador.Id:admin.Id).ToString()),new("nombreUsuario","qa-auth08")};
                if(empresa.HasValue){claims.Add(new("empresaEntrada",empresa.Value.ToString()));http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa.Value;}
                else{claims.Add(new("sesionPlataforma","true"));http.Items["SOLQARYN_AUTHORIZED_PLATFORM"]=true;}
                if(revision)claims.Add(new("revisionPlataforma",Guid.NewGuid().ToString("N")));
                http.User=new ClaimsPrincipal(new ClaimsIdentity(claims,"qa"));
                var h=new HttpContextAccessor{HttpContext=http};await using var db=new AppDbContext(opts,httpContextAccessor:h);
                var cur=new CurrentUserService(h);var scope=new UsuarioScopeService(db,cur);
                var audit=new AuditoriaService(new AuditoriaRepository(db),cur,h,NullLogger<AuditoriaService>.Instance);
                var perms=new PermisoService(new RolPermisoRepository(db),new RolRepository(db),new PermisoRepository(db),audit,cur,scope);
                var servicio=new UsuarioAdministracionEmpresaService(db,scope,perms,cur);
                if(!empresa.HasValue)return await new AdministracionPlataformaService(db,cur,scope).DesbloquearIntentosAsync(id);
                return cliente?await servicio.DesbloquearIntentosClienteAsync(empresa.Value,id):await servicio.DesbloquearIntentosAsync(empresa.Value,id);
            }
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Desbloquear(a.Id,staff.Id)); // compartido, aunque tenga membresía A.
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Desbloquear(b.Id,exclusivo.Id));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Desbloquear(a.Id,exclusivo.Id,revision:true));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Desbloquear(null,exclusivo.Id));
            Assert.True(await Desbloquear(a.Id,exclusivo.Id));
            Assert.False(await Desbloquear(a.Id,exclusivo.Id)); // no se escribe de nuevo.
            Assert.True(await Desbloquear(null,globalExclusivo.Id));
            Assert.True(await Desbloquear(a.Id,cliA,cliente:true));
            Assert.Equal("OK",await Cliente(a.Id,ca,Password));Assert.Equal("OK",await Cliente(b.Id,cb,Password));
            await using(var lectura=new AppDbContext(opts))
            {
                foreach(var u in new[]{exclusivo,globalExclusivo})
                {
                    var identidad=await lectura.Usuarios.SingleAsync(x=>x.Id==u.Id);
                    Assert.True(identidad.Activo);Assert.False(identidad.Bloqueado);Assert.Equal(hash,identidad.PasswordHash);
                    Assert.Equal(u.VersionSesion,identidad.VersionSesion);
                    Assert.Null((await lectura.Set<UsuarioEstadoIntentos>().SingleAsync(x=>x.UsuarioId==u.Id)).BloqueadoHastaUtc);
                }
                Assert.NotNull((await lectura.Set<UsuarioEstadoIntentos>().SingleAsync(x=>x.UsuarioId==staff.Id)).BloqueadoHastaUtc);
                Assert.Equal(3,await lectura.RegistrosAuditoria.CountAsync(x=>x.Entidad==nameof(UsuarioEstadoIntentos)||x.Entidad==nameof(CuentaClienteEstadoIntentos)));
            }
            // DB write guard: anonymous unbound request cannot mutate counters or policy.
            var no=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using(var denegado=new AppDbContext(opts,httpContextAccessor:no))
            {
                Assert.Empty(await denegado.Set<UsuarioEstadoIntentos>().ToListAsync());
                denegado.Add(new UsuarioEstadoIntentos(staff.Id,PropositoIntento.ComprobanteRecuperacion,global.Revision));
                await Assert.ThrowsAsync<Solqaryn.Application.Exceptions.ForbiddenAccessException>(()=>denegado.SaveChangesAsync());
            }
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }
}
