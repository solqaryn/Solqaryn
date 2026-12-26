using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using System.Collections.Concurrent;
using Solqaryn.Application.Security;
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
public sealed class QaAuth06SmsRecuperacionMySqlTests
{
    private const string Email="qa-auth06-correo@example.invalid";
    private const string Personal="qa-auth06-personal";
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
    private sealed class Captura : ITransporteSmsRecuperacion
    {
        public ConcurrentBag<(int Empresa,bool Personal,string Destino,string Otp,string Id)> Mensajes=new();
        public int InciertoEmpresa;
        public Func<AmbitoEntregaSms,Task>? Antes;
        public async Task<TransicionCorreoSeguridad> EntregarAsync(AmbitoEntregaSms ambito,string destino,string otp,string messageId,
            Func<CancellationToken,Task<bool>> revalidar,DateTime leaseHastaUtc,DateTime desafioExpiraUtc,CancellationToken ct)
        {
            if(Antes is not null)await Antes(ambito);
            if(!await revalidar(ct))return EvaluadorEnvioCorreoSeguridad.Clasificar(FaseEnvioSeguridad.Preparado,false,false);
            Assert.Equal(6,otp.Length);Assert.All(otp,c=>Assert.InRange(c,'0','9'));Assert.True(desafioExpiraUtc>=leaseHastaUtc);
            Mensajes.Add((ambito.EmpresaEntrada,ambito.Personal,destino,otp,messageId));
            return ambito.EmpresaEntrada==InciertoEmpresa?EvaluadorEnvioCorreoSeguridad.Clasificar(FaseEnvioSeguridad.Transmitiendo,true,false):
                new(ResultadoEnvioSeguridad.AceptacionSms,false,false,true);
        }
    }
    [Fact]
    public async Task AUTH06_worker_Sms_A_B_global_canal_exacto_y_rechazos()
    {
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_auth06_{Guid.NewGuid():N};User=root;Password=root;",
            x=>x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(opts);
        var reloj=new Reloj();var ct=CancellationToken.None;
        var claves=new ContactoRecuperacionClaves(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["RecuperacionContacto:VersionClave"]="1",
            ["RecuperacionContacto:Claves:1:Cifrado"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
            ["RecuperacionContacto:Claves:1:Comprobante"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
        }).Build());
        var sintetico=new CanalSintetico();
        var usuarioWorker="qa_sms_"+Guid.NewGuid().ToString("N")[..16];
        var claveWorker=Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            await QaMotorRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            Assert.False(setup.Database.HasPendingModelChanges());
            Assert.Equal(QaMotorRecuperacionPhysicalContract.MigrationId,(await setup.Database.GetAppliedMigrationsAsync(ct)).Last());
            Assert.Equal(192L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            Assert.StartsWith("test_qa_auth06_",setup.Database.GetDbConnection().Database);
            var a=new Empresa("QA AUTH06 A");var b=new Empresa("QA AUTH06 B");setup.AddRange(a,b);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {foreach(var t in new[]{a,b})await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,t.Id);await tx.CommitAsync();}
            var ra=new Rol{Nombre="QA AUTH06 A",NombreNormalizado="QA AUTH06 A",Ambito=AmbitoAutorizacion.Empresa,EmpresaId=a.Id,Activo=true,EsAdministrador=true};
            var rb=new Rol{Nombre="QA AUTH06 B",NombreNormalizado="QA AUTH06 B",Ambito=AmbitoAutorizacion.Empresa,EmpresaId=b.Id,Activo=true};
            var rg=new Rol{Nombre="QA AUTH06 GLOBAL",NombreNormalizado="QA AUTH06 GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            setup.AddRange(ra,rb,rg);await setup.SaveChangesAsync();
            var hash=BCrypt.Net.BCrypt.HashPassword(Password,workFactor:4);
            var staff=new Usuario{NombreUsuario=Personal,NombreCompleto="QA personal",PasswordHash=hash,RolId=rg.Id,Activo=true};
            setup.Add(staff);await setup.SaveChangesAsync();
            setup.AddRange(new UsuarioEmpresa(staff.Id,a.Id,ra.Id),new UsuarioEmpresa(staff.Id,b.Id,rb.Id));setup.Add(new UsuarioRolPlataforma(staff.Id,rg.Id));
            var grant=await setup.Permisos.SingleOrDefaultAsync(x=>x.Modulo==ModuloSistema.ConfiguracionPlataforma&&x.Accion==AccionPermiso.Ver&&x.Ambito==AmbitoAutorizacion.Plataforma);
            if(grant is null){grant=new Permiso{Codigo="QA_AUTH06_GLOBAL.VER",Modulo=ModuloSistema.ConfiguracionPlataforma,Accion=AccionPermiso.Ver,Ambito=AmbitoAutorizacion.Plataforma};setup.Add(grant);await setup.SaveChangesAsync();}
            setup.Add(new RolPermiso{RolId=rg.Id,PermisoId=grant.Id});
            foreach(var (t,slug,domain) in new[]{(a,"auth06-a","auth06-a.example.com"),(b,"auth06-b","auth06-b.example.com")})
                setup.Set<TiendaPublicacion>().Add(new(){EmpresaId=t.Id,Slug=slug,Publicada=true,SlugAutorizado=true,SubdominioAutorizado=true,DominioPropioAutorizado=true,SlugHabilitado=true,SubdominioHabilitado=true,DominioPropioHabilitado=true,SlugPrivadoHabilitado=true,SubdominioPrivadoHabilitado=true,DominioPropioPrivadoHabilitado=true,DominioPropio=domain,DominioProveedorVerificado="vercel-qa",DominioVerificadoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-1),DominioValidoHastaUtc=reloj.Ahora.UtcDateTime.AddDays(1),Principal="dominio",Version=Guid.NewGuid().ToString("N")});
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
                using var k=claves.Obtener(1);var protegido=ContactoRecuperacionCrypto.Cifrar(canal==CanalContactoRecuperacion.Correo?"qa-auth06-personal@example.invalid":empresa.HasValue?"+12025550101":"+12025550102",new(empresa??0,dueño,canal,PropositoContactoRecuperacion.RecuperarContrasena),1,k.Cifrado);
                c.Canal=canal;c.Proposito=PropositoContactoRecuperacion.RecuperarContrasena;c.ConsentimientoVersion="fixture-qa";c.ConsentimientoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-2);c.VerificadoUtc=reloj.Ahora.UtcDateTime.AddMinutes(-1);
                c.ClaveVersion=protegido.Version;c.DestinoNonce=protegido.Nonce;c.DestinoCifrado=protegido.TextoCifrado;c.DestinoTag=protegido.Tag;
                return c;
            }
            setup.Add(Contacto(a.Id,ca.Id,CanalContactoRecuperacion.Sms));setup.Add(Contacto(b.Id,cb.Id,CanalContactoRecuperacion.Sms));
            setup.Add(Contacto(null,staff.Id,CanalContactoRecuperacion.Correo));setup.Add(Contacto(null,staff.Id,CanalContactoRecuperacion.Sms));await setup.SaveChangesAsync();
            var politica=await setup.Set<PoliticaIntentosGlobal>().SingleAsync(x=>x.Proposito==PropositoIntento.ComprobanteRecuperacion);
            setup.Add(new PoliticaIntentosEmpresa(a.Id,PropositoIntento.ComprobanteRecuperacion,politica.Obtener() with{Umbral=3},politica.Obtener(),reloj.Ahora.UtcDateTime));await setup.SaveChangesAsync();

            MotorRecuperacionService Motor(AppDbContext db,HttpContextAccessor h,ICanalMotorRecuperacion canal)
            {
                var ruta=new ResolverRutaRecuperacion(new TiendaDireccionResolver(new TiendaDireccionLectura(db),reloj));
                var locks=new RecuperacionBloqueos(db);
                return new(db,reloj,h,ruta,new ResolverPropietarioRecuperacion(db,ruta),locks,new RecuperacionContadores(db,locks),claves,canal);
            }
            async Task<IActionResult> Publica(int empresa,ModalidadDireccionTienda modo,string direccion,bool confirmar,
                Func<TiendaCuentaController,IMotorRecuperacion,Task<IActionResult>> accion,ICanalMotorRecuperacion? canal=null)
            {
                var h=new DefaultHttpContext();h.Request.Method="POST";h.Request.Path=confirmar?"/tienda/cuenta/recuperacion/confirmar":"/tienda/cuenta/recuperacion/solicitar";
                h.Request.Headers[PublicStoreAddressBinding.ModeHeader]=modo.ToString().ToLowerInvariant();h.Request.Headers[PublicStoreAddressBinding.AddressHeader]=direccion;
                h.Request.Headers[PublicStoreAddressBinding.ScopeHeader]=new DireccionTiendaResuelta(empresa,"unused",modo).Ambito;
                var accessor=new HttpContextAccessor{HttpContext=h};await using var db=new AppDbContext(opts,httpContextAccessor:accessor);
                var res=await PublicStoreAddressBinding.ResolveAsync(h,new TiendaDireccionResolver(new TiendaDireccionLectura(db),reloj),ct);
                Assert.NotNull(res);Assert.Equal(empresa,res!.EmpresaId);
                h.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=empresa;h.Items[AppDbContext.PublicStoreTenantItemKey]=empresa;
                var controller=new TiendaCuentaController(db,Mock.Of<ITipoClientePredeterminadoResolver>()){ControllerContext=new(){HttpContext=h}};
                return await accion(controller,Motor(db,accessor,canal??sintetico));
            }
            async Task<IActionResult> Auth(bool confirmar,bool global,Func<AuthRecuperacionController,Task<IActionResult>> accion)
            {
                var h=new DefaultHttpContext();h.Request.Method="POST";h.Request.Path="/auth/"+(global?"":"entrada-privada/")+"recuperacion/"+(confirmar?"confirmar":"solicitar");
                var ac=new HttpContextAccessor{HttpContext=h};await using var db=new AppDbContext(opts,httpContextAccessor:ac);
                var ctl=new AuthRecuperacionController(Motor(db,ac,sintetico)){ControllerContext=new(){HttpContext=h}};
                return await accion(ctl);
            }
            static SolicitudRecuperacionRespuesta Solicitud(IActionResult r)=>Assert.IsType<ApiResponse<SolicitudRecuperacionRespuesta>>(Assert.IsType<AcceptedResult>(r).Value).Data!;
            static ComprobanteRecuperacionRespuesta Comprobante(IActionResult r)=>Assert.IsType<ApiResponse<ComprobanteRecuperacionRespuesta>>(Assert.IsType<OkObjectResult>(r).Value).Data!;
            Task<IActionResult> S(int emp,string slug,Guid n,string mail=Email,ICanalMotorRecuperacion? canal=null,ModalidadDireccionTienda modo=ModalidadDireccionTienda.Slug)=>
                Publica(emp,modo,slug,false,(ctl,m)=>ctl.SolicitarRecuperacion(m,new(mail,CanalContactoRecuperacion.Sms,n),ct),canal);
            Task<IActionResult> C(int emp,string slug,Guid id,string prueba,ModalidadDireccionTienda modo=ModalidadDireccionTienda.Slug)=>
                Publica(emp,modo,slug,true,(ctl,m)=>ctl.ConfirmarRecuperacion(m,new(id,prueba),ct));
            var idA=Solicitud(await S(a.Id,"auth06-a",Guid.NewGuid())).Referencia;
            var idB=Solicitud(await S(b.Id,"auth06-b",Guid.NewGuid())).Referencia;
            var idP=Solicitud(await Auth(false,true,ctl=>ctl.Solicitar(new(Personal,CanalContactoRecuperacion.Correo,Guid.NewGuid()),ct))).Referencia;
            // Clear AsyncLocal HTTP context after simulated controller calls: worker is not a request.
            new HttpContextAccessor().HttpContext=null;
            var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
                ["RecuperacionSms:TrabajadorHabilitado"]="true",
                ["RecuperacionCorreo:RaizPublica"]="solqarynqa.cloud",
                ["RecuperacionCorreo:OrigenAdministrativo"]="https://solqarynqa-nu.vercel.app/"
            }).Build();
            var schema=setup.Database.GetDbConnection().Database;
            var crearUsuario=$"CREATE USER '{usuarioWorker}'@'%' IDENTIFIED BY '{claveWorker}'";
            await setup.Database.ExecuteSqlRawAsync(crearUsuario,ct);
            foreach(var sentencia in QaSmsRecuperacionGrants.Para(schema,usuarioWorker,"%"))
                await setup.Database.ExecuteSqlRawAsync(sentencia,ct);
            var workerOpts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
                $"Server=localhost;Port=3306;Database={schema};User={usuarioWorker};Password={claveWorker};Pooling=false;",
                x=>x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
            static async Task Denegado(Func<Task> accion)
            {
                var ex=await Assert.ThrowsAsync<MySql.Data.MySqlClient.MySqlException>(accion);
                Assert.Contains(ex.Number,new[]{1142,1143});
            }
            await using(var limitada=new AppDbContext(workerOpts))
            {
                await Denegado(async()=>{await limitada.Database.SqlQueryRaw<string>("SELECT PasswordHash AS Value FROM Usuarios LIMIT 1").ToListAsync(ct);});
                await Denegado(async()=>{await limitada.Database.ExecuteSqlRawAsync("UPDATE Usuarios SET VersionSesion=VersionSesion WHERE Id=0",ct);});
                await Denegado(async()=>{await limitada.Database.SqlQueryRaw<int>("SELECT Id AS Value FROM Productos LIMIT 1").ToListAsync(ct);});
                await Denegado(async()=>{await limitada.Database.ExecuteSqlRawAsync("DELETE FROM UsuarioRecuperacionSesiones WHERE UsuarioId=0",ct);});
            }
            var services=new ServiceCollection();
            services.AddSingleton<IHttpContextAccessor,HttpContextAccessor>();
            services.AddScoped(_=>new AppDbContext(workerOpts,httpContextAccessor:_.GetRequiredService<IHttpContextAccessor>()));
            services.AddSingleton<TimeProvider>(reloj);services.AddSingleton(claves);
            services.AddSingleton<ICanalMotorRecuperacion>(sintetico);
            services.AddScoped(sp=>new ResolverRutaRecuperacion(new TiendaDireccionResolver(new TiendaDireccionLectura(sp.GetRequiredService<AppDbContext>()),reloj)));
            services.AddScoped<ResolverPropietarioRecuperacion>();services.AddScoped<RecuperacionBloqueos>();
            using var provider=services.BuildServiceProvider();
            // Physical channel lock rejects a foreign challenge, and independent
            // process authority cannot be taken over by the other channel.
            await using(var d=new AppDbContext(workerOpts,httpContextAccessor:new HttpContextAccessor()))
            {
                await using var tx=await d.Database.BeginTransactionAsync();
                var locks=new RecuperacionBloqueos(d);
                var pista=new PistaEntregaRecuperacion(new(null,a.Id,ca.Id),a.Id,idA);
                Assert.False(await locks.BloquearEntregaAsync(pista,CanalContactoRecuperacion.Correo,ct));
                Assert.False(await locks.BloquearEntregaAsync(pista,CanalContactoRecuperacion.WhatsApp,ct));
                Assert.True(await locks.BloquearEntregaAsync(pista,CanalContactoRecuperacion.Sms,ct));
                d.AutorizarEntregaSms(null,a.Id,ca.Id,a.Id,idA);
                Assert.Throws<Solqaryn.Application.Exceptions.ForbiddenAccessException>(()=>d.AutorizarEntregaCorreo(null,a.Id,ca.Id,a.Id,idA));
                await tx.RollbackAsync(ct);
            }
            var captura=new Captura{InciertoEmpresa=b.Id};
            var worker=new EntregaSmsRecuperacion(provider.GetRequiredService<IServiceScopeFactory>(),reloj,config,captura);
            await Task.WhenAll(Enumerable.Range(0,4).Select(_=>worker.ProcesarLoteAsync(ct)));
            Assert.Equal(2,captura.Mensajes.Count);
            Assert.Equal(2,captura.Mensajes.Select(m=>m.Id).Distinct().Count());
            var ma=Assert.Single(captura.Mensajes.Where(m=>m.Empresa==a.Id));
            var mb=Assert.Single(captura.Mensajes.Where(m=>m.Empresa==b.Id));
            Assert.False(ma.Personal);Assert.False(mb.Personal);Assert.Equal(ma.Destino,mb.Destino);
            await using(var d=new AppDbContext(opts))
            {
                var oa=await d.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==idA);
                var ob=await d.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==idB);
                var op=await d.Set<UsuarioRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==idP);
                Assert.Equal(EstadoEntregaRecuperacion.Entregada,oa.Estado);
                Assert.Equal(EstadoEntregaRecuperacion.FalloTerminal,ob.Estado);
                Assert.Equal(EstadoEntregaRecuperacion.Pendiente,op.Estado);
                Assert.Equal(0,op.Intentos);Assert.NotNull(op.Cifrado);
                Assert.All(new IRecuperacionOutbox[]{oa,ob},o=>{Assert.Equal(1,o.Intentos);Assert.Null(o.Cifrado);Assert.Null(o.Tag);Assert.Null(o.Nonce);Assert.Null(o.ClaveVersion);Assert.Null(o.LeaseId);});
                Assert.Empty(await d.TiendaSesionesCliente.ToListAsync());Assert.Empty(await d.Set<CuentaClienteRecuperacionSesion>().ToListAsync());
            }
            // The independent AUTH04 mail regression runs against its own
            // principal. This Sms fixture preserves the pending email.
            reloj.Ahora=reloj.Ahora.AddSeconds(45);await worker.ProcesarLoteAsync(ct);Assert.Equal(2,captura.Mensajes.Count);
            Assert.IsType<UnauthorizedObjectResult>(await C(b.Id,"auth06-b",idA,ma.Otp));
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth06-a",idA,ma.Otp,ModalidadDireccionTienda.Subdominio));
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth06-a",idA,ma.Otp=="000000"?"111111":"000000"));
            Assert.NotNull(Comprobante(await C(a.Id,"auth06-a",idA,ma.Otp)));
            Assert.IsType<UnauthorizedObjectResult>(await C(a.Id,"auth06-a",idA,ma.Otp));
            // Global staff has its own verified destination and no company authority.
            reloj.Ahora=reloj.Ahora.AddMinutes(11);
            var idW=Solicitud(await Auth(false,true,ctl=>ctl.Solicitar(new(Personal,CanalContactoRecuperacion.Sms,Guid.NewGuid()),ct))).Referencia;
            new HttpContextAccessor().HttpContext=null;
            await worker.ProcesarLoteAsync(ct);
            var mp=Assert.Single(captura.Mensajes.Where(m=>m.Personal));Assert.Equal(0,mp.Empresa);Assert.Equal("+12025550102",mp.Destino);
            Assert.NotNull(Comprobante(await Auth(true,true,ctl=>ctl.Confirmar(new(idW,mp.Otp),ct))));
            // Channel/route revalidation: revoke after lease, before transport.
            reloj.Ahora=reloj.Ahora.AddMinutes(11);
            var rev=Solicitud(await S(a.Id,"auth06-a",Guid.NewGuid())).Referencia;
            new HttpContextAccessor().HttpContext=null;
            captura.Antes=async ambito=>{
                if(ambito.EmpresaEntrada!=a.Id)return;
                await using var d=new AppDbContext(opts);
                var pub=await d.Set<TiendaPublicacion>().SingleAsync(x=>x.EmpresaId==a.Id);
                pub.SlugHabilitado=false;await d.SaveChangesAsync();
            };
            await worker.ProcesarLoteAsync(ct);Assert.Equal(3,captura.Mensajes.Count);
            await using(var d=new AppDbContext(opts))
            {
                var o=await d.Set<CuentaClienteRecuperacionOutbox>().SingleAsync(x=>x.DesafioId==rev);
                Assert.Equal(EstadoEntregaRecuperacion.Cancelada,o.Estado);Assert.Null(o.Cifrado);
            }
            // HTTP cannot assume Sms process authority.
            var h=new HttpContextAccessor{HttpContext=new DefaultHttpContext()};
            await using(var d=new AppDbContext(opts,httpContextAccessor:h))
            {
                await using var tx=await d.Database.BeginTransactionAsync();
                Assert.Throws<Solqaryn.Application.Exceptions.ForbiddenAccessException>(()=>d.AutorizarEntregaSms(null,a.Id,ca.Id,a.Id,idA));
            }
            h.HttpContext=null;
        }
        finally
        {
            new HttpContextAccessor().HttpContext=null;
            var retirarUsuario=$"DROP USER IF EXISTS '{usuarioWorker}'@'%'";
            await setup.Database.ExecuteSqlRawAsync(retirarUsuario);
            await setup.Database.EnsureDeletedAsync();
        }
    }
}
