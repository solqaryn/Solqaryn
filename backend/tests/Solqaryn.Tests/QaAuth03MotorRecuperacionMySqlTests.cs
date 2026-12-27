using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;

[Trait("Category","Integration")]
public sealed class QaAuth03MotorRecuperacionMySqlTests
{
    private const string Email="qa-auth03-correo@example.invalid";
    private const string Personal="qa-auth03-personal";
    private const string Password="QA-motor-sintetico-2026!";
    private sealed class Reloj:TimeProvider
    {
        public DateTimeOffset Ahora=DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow()=>Ahora;
    }
    private sealed class CanalSintetico:ICanalMotorRecuperacion
    {
        public bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool personal)=>true;
    }
    [Fact]
    public async Task AUTH03_motor_A_B_global_privado_concurrencia_expiracion_replay_y_rollback()
    {
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_auth03_{Guid.NewGuid():N};User=root;Password=root;",
            x=>x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(opts);
        var reloj=new Reloj();var ct=CancellationToken.None;
        var claves=new ContactoRecuperacionClaves(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["RecuperacionContacto:VersionClave"]="1",
            ["RecuperacionContacto:Claves:1:Cifrado"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
            ["RecuperacionContacto:Claves:1:Comprobante"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
        }).Build());
        var sintetico=new CanalSintetico();
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            await QaMotorRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            Assert.False(setup.Database.HasPendingModelChanges());
            Assert.Equal(QaMotorRecuperacionPhysicalContract.MigrationId,(await setup.Database.GetAppliedMigrationsAsync(ct)).Last());
            Assert.Equal(192L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            Assert.StartsWith("test_qa_auth03_",setup.Database.GetDbConnection().Database);
            await QaAuth03ReconstruccionDesechable.RetirarAsync(setup,ct);
            Assert.Equal(186L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            Assert.Equal(new[]{QaMotorRecuperacionPhysicalContract.MigrationId},(await setup.Database.GetPendingMigrationsAsync(ct)).ToArray());
            await setup.Database.MigrateAsync(ct);await QaMotorRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            var a=new Empresa("QA AUTH03 A");var b=new Empresa("QA AUTH03 B");setup.AddRange(a,b);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {foreach(var t in new[]{a,b})await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,t.Id);await tx.CommitAsync();}
            var ra=new Rol{Nombre="QA AUTH03 A",NombreNormalizado="QA AUTH03 A",Ambito=AmbitoAutorizacion.Empresa,EmpresaId=a.Id,Activo=true,EsAdministrador=true};
            var rb=new Rol{Nombre="QA AUTH03 B",NombreNormalizado="QA AUTH03 B",Ambito=AmbitoAutorizacion.Empresa,EmpresaId=b.Id,Activo=true};
            var rg=new Rol{Nombre="QA AUTH03 GLOBAL",NombreNormalizado="QA AUTH03 GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            setup.AddRange(ra,rb,rg);await setup.SaveChangesAsync();
            var hash=BCrypt.Net.BCrypt.HashPassword(Password,workFactor:4);
            var staff=new Usuario{NombreUsuario=Personal,NombreCompleto="QA personal",PasswordHash=hash,RolId=rg.Id,Activo=true};
            setup.Add(staff);await setup.SaveChangesAsync();
            setup.AddRange(new UsuarioEmpresa(staff.Id,a.Id,ra.Id),new UsuarioEmpresa(staff.Id,b.Id,rb.Id));setup.Add(new UsuarioRolPlataforma(staff.Id,rg.Id));
            var grant=await setup.Permisos.SingleOrDefaultAsync(x=>x.Modulo==ModuloSistema.ConfiguracionPlataforma&&x.Accion==AccionPermiso.Ver&&x.Ambito==AmbitoAutorizacion.Plataforma);
            if(grant is null){grant=new Permiso{Codigo="QA_AUTH03_GLOBAL.VER",Modulo=ModuloSistema.ConfiguracionPlataforma,Accion=AccionPermiso.Ver,Ambito=AmbitoAutorizacion.Plataforma};setup.Add(grant);await setup.SaveChangesAsync();}
            setup.Add(new RolPermiso{RolId=rg.Id,PermisoId=grant.Id});
            foreach(var (t,slug,domain) in new[]{(a,"auth03-a","auth03-a.example.com"),(b,"auth03-b","auth03-b.example.com")})
                setup.Set<TiendaPublicacion>().Add(new(){EmpresaId=t.Id,Slug=slug,Publicada=true,SlugAutorizado=true,SubdominioAutorizado=true,DominioPropioAutorizado=true,SlugHabilitado=true,SubdominioHabilitado=true,DominioPropioHabilitado=true,SlugPrivadoHabilitado=true,SubdominioPrivadoHabilitado=true,DominioPropioPrivadoHabilitado=true,DominioPropio=domain,DominioProveedorVerificado="vercel-qa",DominioVerificadoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-1),DominioValidoHastaUtc=reloj.Ahora.UtcDateTime.AddDays(1),Version=Guid.NewGuid().ToString("N")});
            await setup.SaveChangesAsync();
            async Task<TiendaCuentaCliente> Cuenta(int empresa)
            {
                var tipo=await setup.TipoClientes.IgnoreQueryFilters().FirstAsync(x=>EF.Property<int?>(x,"EmpresaId")==empresa&&x.Activo);
                var cli=new Cliente{Nombre="QA cliente",Correo=Email,Activo=true,TipoClienteId=tipo.Id,Telefono="55550000"};
                setup.Add(cli);setup.Entry(cli).Property("EmpresaId").CurrentValue=empresa;await setup.SaveChangesAsync();
                var cuenta=new TiendaCuentaCliente{EmpresaId=empresa,ClienteId=cli.Id,Nombre="QA cliente",Correo=Email,CorreoNormalizado=Email,PasswordHash=hash,Activa=true};
                setup.Add(cuenta);await setup.SaveChangesAsync();return cuenta;
            }
            var ca=await Cuenta(a.Id);var cb=await Cuenta(b.Id);
            // Fixture exclusivo del esquema desechable: reutiliza cifrado AUTH01.
            IContactoRecuperacion Contacto(int? empresa,int dueño,CanalContactoRecuperacion canal)
            {
                IContactoRecuperacion c=empresa.HasValue?new CuentaClienteContactoRecuperacion{EmpresaId=empresa.Value,CuentaClienteId=dueño}:new UsuarioContactoRecuperacion{UsuarioId=dueño};
                using var k=claves.Obtener(1);var protegido=ContactoRecuperacionCrypto.Cifrar("qa-auth03-destino@example.invalid",new(empresa??0,dueño,canal,PropositoContactoRecuperacion.RecuperarContrasena),1,k.Cifrado);
                c.Canal=canal;c.Proposito=PropositoContactoRecuperacion.RecuperarContrasena;c.ConsentimientoVersion="fixture-qa";c.ConsentimientoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-2);c.VerificadoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-1);
                c.ClaveVersion=protegido.Version;c.DestinoNonce=protegido.Nonce;c.DestinoCifrado=protegido.TextoCifrado;c.DestinoTag=protegido.Tag;
                return c;
            }
            setup.Add(Contacto(a.Id,ca.Id,CanalContactoRecuperacion.Correo));setup.Add(Contacto(b.Id,cb.Id,CanalContactoRecuperacion.Correo));
            setup.Add(Contacto(null,staff.Id,CanalContactoRecuperacion.Correo));await setup.SaveChangesAsync();
            var politica=await setup.Set<PoliticaIntentosGlobal>().SingleAsync(x=>x.Proposito==PropositoIntento.ComprobanteRecuperacion);
            setup.Add(new PoliticaIntentosEmpresa(a.Id,PropositoIntento.ComprobanteRecuperacion,politica.Obtener() with{Umbral=3},politica.Obtener(),reloj.Ahora.UtcDateTime));await setup.SaveChangesAsync();

            MotorRecuperacionService Motor(AppDbContext db,HttpContextAccessor h,ICanalMotorRecuperacion canal)
            {
                var ruta=new ResolverRutaRecuperacion(new TiendaDireccionResolver(new TiendaDireccionLectura(db),reloj));
                var locks=new RecuperacionBloqueos(db);
                return new(db,reloj,h,ruta,new ResolverPropietarioRecuperacion(db,ruta),locks,new RecuperacionContadores(db,locks),claves,canal);
            }
            async Task<IActionResult> Publica(int empresa,ModalidadDireccionTienda modo,string direccion,bool confirmar,
                Func<TiendaCuentaController,IMotorRecuperacion,Task<IActionResult>> accion,ICanalMotorRecuperacion? canal=null,string? operacion=null)
            {
                var h=new DefaultHttpContext();h.Request.Method="POST";h.Request.Path="/tienda/cuenta/recuperacion/"+(operacion??(confirmar?"confirmar":"solicitar"));
                h.Request.Headers[PublicStoreAddressBinding.ModeHeader]=modo.ToString().ToLowerInvariant();h.Request.Headers[PublicStoreAddressBinding.AddressHeader]=direccion;
                h.Request.Headers[PublicStoreAddressBinding.ScopeHeader]=new DireccionTiendaResuelta(empresa,"unused",modo).Ambito;
                var accessor=new HttpContextAccessor{HttpContext=h};await using var db=new AppDbContext(opts,httpContextAccessor:accessor);
                var res=await PublicStoreAddressBinding.ResolveAsync(h,new TiendaDireccionResolver(new TiendaDireccionLectura(db),reloj),ct);
                Assert.NotNull(res);Assert.Equal(empresa,res!.EmpresaId);
                h.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=empresa;h.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;
                var controller=new TiendaCuentaController(db,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new(){HttpContext=h}};
                return await accion(controller,Motor(db,accessor,canal??sintetico));
            }
            async Task<IActionResult> Auth(bool confirmar,bool global,Func<AuthRecuperacionController,Task<IActionResult>> accion,string? operacion=null)
            {
                var h=new DefaultHttpContext();h.Request.Method="POST";h.Request.Path="/auth/"+(global?"":"entrada-privada/")+"recuperacion/"+(operacion??(confirmar?"confirmar":"solicitar"));
                var ac=new HttpContextAccessor{HttpContext=h};await using var db=new AppDbContext(opts,httpContextAccessor:ac);
                var ctl=new AuthRecuperacionController(Motor(db,ac,sintetico)){ControllerContext=new(){HttpContext=h}};
                return await accion(ctl);
            }
            static SolicitudRecuperacionRespuesta Solicitud(IActionResult r)=>Assert.IsType<ApiResponse<SolicitudRecuperacionRespuesta>>(Assert.IsType<AcceptedResult>(r).Value).Data!;
            static ComprobanteRecuperacionRespuesta Comprobante(IActionResult r)=>Assert.IsType<ApiResponse<ComprobanteRecuperacionRespuesta>>(Assert.IsType<OkObjectResult>(r).Value).Data!;
            var nonce=Guid.NewGuid();
            Task<IActionResult> S(int emp,string slug,Guid n,string mail=Email,ICanalMotorRecuperacion? canal=null,ModalidadDireccionTienda modo=ModalidadDireccionTienda.Slug)=>
                Publica(emp,modo,slug,false,(ctl,m)=>ctl.SolicitarRecuperacion(m,new(mail,CanalContactoRecuperacion.Correo,n),ct),canal);
            Task<IActionResult> C(int emp,string slug,Guid id,string prueba,ModalidadDireccionTienda modo=ModalidadDireccionTienda.Slug)=>
                Publica(emp,modo,slug,true,(ctl,m)=>ctl.ConfirmarRecuperacion(m,new(id,prueba),ct));
            async Task<string> Prueba(Guid id,bool personal=false)
            {
                await using var d=new AppDbContext(opts);IRecuperacionDesafio desafio;IRecuperacionOutbox outbox;int empresa,dueño;
                if(personal){var x=await d.Set<UsuarioRecuperacionDesafio>().SingleAsync(x=>x.Id==id,ct);desafio=x;outbox=await d.Set<UsuarioRecuperacionOutbox>().SingleAsync(o=>o.DesafioId==id,ct);empresa=0;dueño=x.UsuarioId;}
                else{var x=await d.Set<CuentaClienteRecuperacionDesafio>().SingleAsync(x=>x.Id==id,ct);desafio=x;outbox=await d.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(o=>o.DesafioId==id,ct);empresa=x.EmpresaId;dueño=x.CuentaClienteId;}
                var c=new ContextoPruebaRecuperacion(empresa,dueño,desafio.ContactoId,desafio.EmpresaEntradaId,desafio.RevisionContacto,desafio.RevisionCredencial,desafio.Canal,id,desafio.TipoPrueba,desafio.OrigenCanonicoHash);
                using var k=claves.Obtener(outbox.ClaveVersion!.Value);
                return RecuperacionPruebaCrypto.AbrirEntrega(new(outbox.ClaveVersion.Value,outbox.Nonce!,outbox.Cifrado!,outbox.Tag!),c,k.Cifrado);
            }
            var solicitudes=await Task.WhenAll(Enumerable.Range(0,23).Select(_=>S(a.Id,"auth03-a",nonce)));
            var ids=solicitudes.Select(Solicitud).Select(x=>x.Referencia).Distinct().ToArray();Assert.Single(ids);var idA=ids[0];
            var desconocido=Solicitud(await S(a.Id,"auth03-a",nonce,"nadie@example.invalid"));
            Assert.Equal(Solicitud(solicitudes[0]).Mensaje,desconocido.Mensaje);
            var ds=JsonSerializer.SerializeToElement(desconocido);Assert.Equal(2,ds.EnumerateObject().Count());
            await using(var read=new AppDbContext(opts))
            {
                Assert.Single(await read.Set<CuentaClienteRecuperacionDesafio>().ToListAsync(ct));
                Assert.Single(await read.Set<CuentaClienteRecuperacionOutbox>().ToListAsync(ct));
                Assert.Equal(1,(await read.Set<CuentaClienteEstadoIntentos>().SingleAsync(ct)).Fallos);
            }
            var pruebaA=await Prueba(idA);
            var idB=Solicitud(await S(b.Id,"auth03-b",nonce)).Referencia;Assert.NotEqual(idA,idB);
            Assert.IsType<UnauthorizedObjectResult>(await C(b.Id,"auth03-b",idA,pruebaA));
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth03-a",idA,pruebaA,ModalidadDireccionTienda.Subdominio));
            var pruebas=await Task.WhenAll(Enumerable.Range(0,23).Select(_=>C(a.Id,"auth03-a",idA,pruebaA)));
            var ganador=Comprobante(Assert.Single(pruebas.OfType<OkObjectResult>()));
            Assert.Equal(22,pruebas.OfType<UnauthorizedObjectResult>().Count());
            Assert.DoesNotContain(pruebaA,ganador.TokenRecuperacion);Assert.Equal(2,ganador.TokenRecuperacion.Split('.').Length);
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth03-a",idA,pruebaA));
            await using(var read=new AppDbContext(opts))
            {
                var d=await read.Set<CuentaClienteRecuperacionDesafio>().SingleAsync(x=>x.Id==idA,ct);
                Assert.Equal(EstadoRecuperacion.Consumido,d.Estado);Assert.Null(d.ComprobanteHmac);
                Assert.Null((await read.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==idA,ct)).Cifrado);
                Assert.Single(await read.Set<CuentaClienteRecuperacionSesion>().ToListAsync(ct));
                Assert.Empty(await read.TiendaSesionesCliente.ToListAsync(ct));Assert.Equal(hash,(await read.TiendaCuentasCliente.SingleAsync(x=>x.Id==ca.Id,ct)).PasswordHash);
                Assert.Equal(EstadoRecuperacion.Pendiente,(await read.Set<CuentaClienteRecuperacionDesafio>().SingleAsync(x=>x.Id==idB,ct)).Estado);
                Assert.DoesNotContain(await read.Set<CuentaClienteEstadoIntentos>().ToListAsync(ct),x=>x.Proposito==PropositoIntento.Login);
                Assert.DoesNotContain(await read.RegistrosAuditoria.AsNoTracking().ToListAsync(ct),x=>x.Descripcion.Contains(Email)||x.Descripcion.Contains(pruebaA));
            }
            // No es JWT ni sesión ordinaria de tienda: el controlador real
            // no concede perfil por el token de recuperación.
            Assert.False(new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler().CanReadToken(ganador.TokenRecuperacion));
            var hPerfil=new DefaultHttpContext();hPerfil.Request.Method="GET";hPerfil.Request.Path="/tienda/cuenta";
            hPerfil.Items[AppDbContext.PublicStoreTenantItemKey]=a.Id;hPerfil.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=a.Id;
            hPerfil.Request.Headers["X-Storefront-Session"]=ganador.TokenRecuperacion;
            await using(var perfilDb=new AppDbContext(opts,httpContextAccessor:new HttpContextAccessor{HttpContext=hPerfil}))
            {
                var perfil=new TiendaCuentaController(perfilDb,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new(){HttpContext=hPerfil}};
                Assert.IsType<UnauthorizedObjectResult>(await perfil.Perfil());
            }
            // AUTH07: el reset se liga a la misma ruta y único propietario; una
            // sesión válida sigue siendo inutilizable fuera de su empresa/modalidad.
            const string Nueva="QA-restablecida-2026!";
            Task<IActionResult> Reset(int emp,string direccion,string token,ModalidadDireccionTienda modo=ModalidadDireccionTienda.Slug)=>
                Publica(emp,modo,direccion,true,(ctl,m)=>ctl.RestablecerRecuperacion(m,new(token,Nueva),ct),operacion:"restablecer");
            Assert.IsType<UnauthorizedObjectResult>(await Reset(b.Id,"auth03-b",ganador.TokenRecuperacion));
            Assert.IsType<UnauthorizedObjectResult>(await Reset(a.Id,"auth03-a",ganador.TokenRecuperacion,ModalidadDireccionTienda.Subdominio));
            async Task<string> LoginClienteReal(int empresa,string clave)
            {
                var http=new DefaultHttpContext();http.Request.Method="POST";http.Request.Path="/tienda/cuenta/login";
                http.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;http.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=empresa;
                await using var db=new AppDbContext(opts,httpContextAccessor:new HttpContextAccessor{HttpContext=http});
                var ctl=new TiendaCuentaController(db,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new(){HttpContext=http}};
                var respuesta=Assert.IsType<OkObjectResult>(await ctl.Login(new TiendaCuentaLoginDto{Correo=Email,Clave=clave},new IntentosAccesoService(db,reloj)));
                return Assert.IsType<ApiResponse<TiendaCuentaSesionDto>>(respuesta.Value).Data!.Token;
            }
            async Task<IActionResult> PerfilReal(int empresa,string token)
            {
                var http=new DefaultHttpContext();http.Request.Method="GET";http.Request.Path="/tienda/cuenta";
                http.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;http.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=empresa;
                http.Request.Headers["X-Storefront-Session"]=token;
                await using var db=new AppDbContext(opts,httpContextAccessor:new HttpContextAccessor{HttpContext=http});
                return await new TiendaCuentaController(db,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new(){HttpContext=http}}.Perfil();
            }
            var anteriorA=await LoginClienteReal(a.Id,Password);var anteriorB=await LoginClienteReal(b.Id,Password);
            Assert.IsType<OkObjectResult>(await PerfilReal(a.Id,anteriorA));Assert.IsType<OkObjectResult>(await PerfilReal(b.Id,anteriorB));
            Assert.IsType<UnauthorizedObjectResult>(await PerfilReal(b.Id,anteriorA));
            // Una excepción MySQL en la sesión restringida no debe cambiar la clave ni revocar sesiones.
            await setup.Database.ExecuteSqlRawAsync("CREATE TRIGGER QA_AUTH07_FAIL_RESET BEFORE UPDATE ON CuentaClienteRecuperacionSesiones FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='QA rollback'",ct);
            try{Assert.IsType<UnauthorizedObjectResult>(await Reset(a.Id,"auth03-a",ganador.TokenRecuperacion));}
            finally{await setup.Database.ExecuteSqlRawAsync("DROP TRIGGER QA_AUTH07_FAIL_RESET",ct);}
            await using(var read=new AppDbContext(opts))
            {
                Assert.Equal(hash,(await read.TiendaCuentasCliente.SingleAsync(x=>x.Id==ca.Id,ct)).PasswordHash);
                Assert.All(await read.TiendaSesionesCliente.ToListAsync(ct),x=>Assert.Null(x.RevocadaUtc));
                Assert.Equal(EstadoSesionRecuperacion.Pendiente,(await read.Set<CuentaClienteRecuperacionSesion>().SingleAsync(ct)).Estado);
            }
            var resets=await Task.WhenAll(Enumerable.Range(0,6).Select(_=>Reset(a.Id,"auth03-a",ganador.TokenRecuperacion)));
            Assert.Single(resets.OfType<OkObjectResult>());Assert.Equal(5,resets.OfType<UnauthorizedObjectResult>().Count());
            Assert.IsType<UnauthorizedObjectResult>(await Reset(a.Id,"auth03-a",ganador.TokenRecuperacion));
            await using(var read=new AppDbContext(opts))
            {
                var actual=await read.TiendaCuentasCliente.SingleAsync(x=>x.Id==ca.Id,ct);
                Assert.True(BCrypt.Net.BCrypt.Verify(Nueva,actual.PasswordHash));Assert.False(BCrypt.Net.BCrypt.Verify(Password,actual.PasswordHash));Assert.Equal(2L,actual.VersionCredencial);
                Assert.Equal(hash,(await read.TiendaCuentasCliente.SingleAsync(x=>x.Id==cb.Id,ct)).PasswordHash);
                Assert.NotNull((await read.TiendaSesionesCliente.SingleAsync(x=>x.CuentaClienteId==ca.Id,ct)).RevocadaUtc);
                Assert.Null((await read.TiendaSesionesCliente.SingleAsync(x=>x.CuentaClienteId==cb.Id,ct)).RevocadaUtc);
                var gastada=await read.Set<CuentaClienteRecuperacionSesion>().SingleAsync(ct);Assert.Equal(EstadoSesionRecuperacion.Consumida,gastada.Estado);Assert.Null(gastada.TokenHmac);Assert.Null(gastada.ClaveVersion);
            }
            // AUTH08: evidencia de uso real del token anterior, no sólo su fecha de revocación.
            Assert.IsType<UnauthorizedObjectResult>(await PerfilReal(a.Id,anteriorA));
            Assert.IsType<OkObjectResult>(await PerfilReal(b.Id,anteriorB));
            Assert.IsType<OkObjectResult>(await PerfilReal(a.Id,await LoginClienteReal(a.Id,Nueva)));
            // Preservar las aserciones históricas sobre ausencia de sesiones de cliente.
            reloj.Ahora=reloj.Ahora.AddMinutes(11);
            Assert.IsType<UnauthorizedObjectResult>(await C(b.Id,"auth03-b",idB,await Prueba(idB)));
            var idBloqueo=Solicitud(await S(a.Id,"auth03-a",Guid.NewGuid())).Referencia;var correcta=await Prueba(idBloqueo);
            var incorrecta=(correcta[0]=='a'?"b":"a")+correcta[1..];
            foreach(var _ in Enumerable.Range(0,3))Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth03-a",idBloqueo,incorrecta));
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth03-a",idBloqueo,correcta));
            await using(var read=new AppDbContext(opts))
            {
                Assert.Equal(EstadoRecuperacion.Agotado,(await read.Set<CuentaClienteRecuperacionDesafio>().SingleAsync(x=>x.Id==idBloqueo,ct)).Estado);
                Assert.Equal(3,(await read.Set<CuentaClienteEstadoIntentos>().SingleAsync(x=>x.CuentaClienteId==ca.Id&&x.Proposito==PropositoIntento.ComprobanteRecuperacion,ct)).Fallos);
            }
            var dto=new SolicitarRecuperacionDto(Personal,CanalContactoRecuperacion.Correo,Guid.NewGuid());
            var secretoJwt=Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
            var jwt=new JwtService(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
                ["Jwt:Secret"]=secretoJwt,["Jwt:Issuer"]="qa-auth08",["Jwt:Audience"]="qa-auth08"
            }).Build());
            string TokenGlobal(Usuario u)=>jwt.GenerarTokenPlataforma(u,new UsuarioScopeActual(u.Id,rg.Id,rg.Nombre,false)).Token;
            async Task<bool> VincularJwtReal(string token)
            {
                var handler=new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                var principal=handler.ValidateToken(token,new Microsoft.IdentityModel.Tokens.TokenValidationParameters{
                    ValidateIssuerSigningKey=true,IssuerSigningKey=new Microsoft.IdentityModel.Tokens.SymmetricSecurityKey(System.Text.Encoding.UTF8.GetBytes(secretoJwt)),
                    ValidateIssuer=true,ValidIssuer="qa-auth08",ValidateAudience=true,ValidAudience="qa-auth08",ValidateLifetime=true
                },out _);
                var http=new DefaultHttpContext{User=principal};
                http.SetEndpoint(new Endpoint(_=>Task.CompletedTask,new EndpointMetadataCollection(new PermiteSesionPlataformaAttribute()),"qa-auth08"));
                var h=new HttpContextAccessor{HttpContext=http};await using var db=new AppDbContext(opts,httpContextAccessor:h);
                return await EntradaEmpresaBinding.AplicarAsync(http,new UsuarioScopeService(db,new CurrentUserService(h)));
            }
            var jwtAntes=TokenGlobal(staff);
            Assert.True(await VincularJwtReal(jwtAntes));
            var idGlobal=Solicitud(await Auth(false,true,c=>c.Solicitar(dto,ct))).Referencia;
            var globalPrueba=await Prueba(idGlobal,true);
            Assert.IsType<UnauthorizedObjectResult>(await Auth(true,false,c=>c.ConfirmarPrivada(new("slug","auth03-a",new(idGlobal,globalPrueba)),ct)));
            var sg=Comprobante(await Auth(true,true,c=>c.Confirmar(new(idGlobal,globalPrueba),ct)));
            Assert.IsType<UnauthorizedObjectResult>(await Auth(true,false,c=>c.RestablecerPrivada(new("slug","auth03-a",new(sg.TokenRecuperacion,Nueva)),ct),"restablecer"));
            Assert.IsType<OkObjectResult>(await Auth(true,true,c=>c.Restablecer(new(sg.TokenRecuperacion,Nueva),ct),"restablecer"));
            Assert.False(await VincularJwtReal(jwtAntes));
            await using(var read=new AppDbContext(opts))
            {
                var identidad=await read.Usuarios.SingleAsync(x=>x.Id==staff.Id,ct);
                Assert.Equal(2,identidad.VersionSesion);
                Assert.True(await VincularJwtReal(TokenGlobal(identidad)));
            }
            reloj.Ahora=reloj.Ahora.AddMinutes(11);
            var idPriv=Solicitud(await Auth(false,false,c=>c.SolicitarPrivada(new("dominio","auth03-a.example.com",dto with{Nonce=Guid.NewGuid()}),ct))).Referencia;
            var privPrueba=await Prueba(idPriv,true);
            Assert.IsType<UnauthorizedObjectResult>(await Auth(true,false,c=>c.ConfirmarPrivada(new("slug","auth03-b",new(idPriv,privPrueba)),ct)));
            var sp=Comprobante(await Auth(true,false,c=>c.ConfirmarPrivada(new("dominio","auth03-a.example.com",new(idPriv,privPrueba)),ct)));
            const string NuevaPrivada="QA-privada-restablecida-2026!";
            Assert.IsType<UnauthorizedObjectResult>(await Auth(true,true,c=>c.Restablecer(new(sp.TokenRecuperacion,NuevaPrivada),ct),"restablecer"));
            Assert.IsType<OkObjectResult>(await Auth(true,false,c=>c.RestablecerPrivada(new("dominio","auth03-a.example.com",new(sp.TokenRecuperacion,NuevaPrivada)),ct),"restablecer"));
            await using(var read=new AppDbContext(opts))
            {
                var u=await read.Usuarios.SingleAsync(x=>x.Id==staff.Id,ct);Assert.Equal(3,u.VersionSesion);Assert.True(BCrypt.Net.BCrypt.Verify(NuevaPrivada,u.PasswordHash));
            }
            // Disabled transport preserves neutral shape and creates no challenge.
            var off=Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid(),canal:new CanalRecuperacionDeshabilitado()));
            await using(var read=new AppDbContext(opts))Assert.False(await read.Set<CuentaClienteRecuperacionDesafio>().AnyAsync(x=>x.Id==off.Referencia,ct));
            // Inject transaction failure only in disposable MySQL; no live access.
            await setup.Database.ExecuteSqlRawAsync("CREATE TRIGGER QA_AUTH03_FAIL_OUTBOX BEFORE INSERT ON CuentaClienteRecuperacionOutbox FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='QA rollback'",ct);
            try{Assert.Equal(desconocido.Mensaje,Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid())).Mensaje);}
            finally{await setup.Database.ExecuteSqlRawAsync("DROP TRIGGER QA_AUTH03_FAIL_OUTBOX",ct);}
            await using(var read=new AppDbContext(opts))
            {
                Assert.Equal(1,await read.Set<CuentaClienteRecuperacionDesafio>().CountAsync(x=>x.CuentaClienteId==cb.Id,ct));
                Assert.Equal(1,(await read.Set<CuentaClienteEstadoIntentos>().SingleAsync(x=>x.CuentaClienteId==cb.Id&&x.Proposito==PropositoIntento.SolicitudRecuperacion,ct)).Fallos);
                Assert.Equal(2,await read.Set<UsuarioRecuperacionSesion>().CountAsync(ct));
            }
            // Reemisión invalida y limpia el comprobante anterior sin extender cooldown.
            var viejo=Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid())).Referencia;var viejoPrueba=await Prueba(viejo);
            var prematuro=Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid())).Referencia;Assert.NotEqual(viejo,prematuro);
            await using(var read=new AppDbContext(opts))Assert.False(await read.Set<CuentaClienteRecuperacionDesafio>().AnyAsync(x=>x.Id==prematuro,ct));
            reloj.Ahora=reloj.Ahora.AddMinutes(3);
            var renovado=Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid())).Referencia;var renovadaPrueba=await Prueba(renovado);
            Assert.IsType<UnauthorizedObjectResult>(await C(b.Id,"auth03-b",viejo,viejoPrueba));
            await using(var read=new AppDbContext(opts))
            {
                var viejoFila=await read.Set<CuentaClienteRecuperacionDesafio>().SingleAsync(x=>x.Id==viejo,ct);
                Assert.Equal(EstadoRecuperacion.Invalidado,viejoFila.Estado);Assert.Null(viejoFila.ComprobanteHmac);
                Assert.Null((await read.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==viejo,ct)).Cifrado);
                var contacto=await read.Set<CuentaClienteContactoRecuperacion>().SingleAsync(x=>x.CuentaClienteId==cb.Id,ct);
                contacto.Version++;await read.SaveChangesAsync(ct); // fixture descartable simula revisión verificada posterior.
            }
            Assert.IsType<UnauthorizedObjectResult>(await C(b.Id,"auth03-b",renovado,renovadaPrueba));
            reloj.Ahora=reloj.Ahora.AddMinutes(11);
            await using(var read=new AppDbContext(opts))
            {
                var contacto=await read.Set<CuentaClienteContactoRecuperacion>().SingleAsync(x=>x.CuentaClienteId==cb.Id,ct);
                contacto.RevocadoUtc=reloj.Ahora.UtcDateTime;contacto.Version++;contacto.ClaveVersion=null;contacto.DestinoCifrado=null;contacto.DestinoNonce=null;contacto.DestinoTag=null;
                await read.SaveChangesAsync(ct);
            }
            var revocado=Solicitud(await S(b.Id,"auth03-b",Guid.NewGuid())).Referencia;
            await using(var read=new AppDbContext(opts))Assert.False(await read.Set<CuentaClienteRecuperacionDesafio>().AnyAsync(x=>x.Id==revocado,ct));
            var no=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using(var denegado=new AppDbContext(opts,httpContextAccessor:no))
            {
                Assert.Empty(await denegado.Set<CuentaClienteRecuperacionDesafio>().ToListAsync(ct));
                Assert.Empty(await denegado.Set<UsuarioRecuperacionSesion>().ToListAsync(ct));
                denegado.Add(new CuentaClienteRecuperacionSesion{EmpresaId=a.Id,CuentaClienteId=ca.Id,Id=Guid.NewGuid(),DesafioId=idA});
                await Assert.ThrowsAsync<Solqaryn.Application.Exceptions.ForbiddenAccessException>(()=>denegado.SaveChangesAsync(ct));
            }
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }
}
