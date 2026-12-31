using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category","Integration")]
public sealed class QaAuth01ContactoRecuperacionMySqlTests
{
    private const string Email="contacto-identico@example.invalid";
    private const string Password="QA-contacto-2026!";
    private static string Hash(string token)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
    private static string Token()=>Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
    private sealed class Reloj:TimeProvider
    {
        public DateTimeOffset Ahora=DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow()=>Ahora;
    }
    // Transport exists only in test assembly and never prints proofs or destinations.
    private sealed class Transporte:IEntregaVerificacionContacto
    {
        internal Dictionary<Guid,string> Pruebas {get;}=[];
        public bool Habilitada(CanalContactoRecuperacion canal,int? empresaId)=>true;
        public Task EntregarAsync(CanalContactoRecuperacion canal,int? empresaId,string destinoCanonico,Guid desafioId,string comprobante,CancellationToken ct)
        {
            Pruebas.Add(desafioId,comprobante);return Task.CompletedTask;
        }
    }
    private static SolicitarVerificacionContactoDto Entrada(string clave=Password,string email=Email)
        =>new(CanalContactoRecuperacion.Correo,email,null,true,"recuperacion-contacto-v1",clave);

    [Fact]
    public async Task AUTH01_mismo_correo_A_B_y_personal_verificacion_explicita_revocacion_y_replay()
    {
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_auth01_{Guid.NewGuid():N};User=root;Password=root;",
            x=>x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(opts);
        var transporte=new Transporte();var clock=new Reloj();var ct=CancellationToken.None;
        var claves=new ContactoRecuperacionClaves(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["RecuperacionContacto:VersionClave"]="1",
            ["RecuperacionContacto:Claves:1:Cifrado"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
            ["RecuperacionContacto:Claves:1:Comprobante"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
        }).Build());
        var telefono=Mock.Of<IContactoTelefonicoService>();
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            await QaContactosRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            Assert.False(setup.Database.HasPendingModelChanges());
            // Reconstruct only the previous schema in this empty disposable DB.
            // No production connection or historical migration is altered.
            Assert.StartsWith("test_qa_auth01_",setup.Database.GetDbConnection().Database);
            await QaAuth10EsquemaActual.VerificarAsync(setup,ct);
            Assert.Empty(await setup.Set<UsuarioContactoRecuperacion>().ToListAsync(ct));
            Assert.Empty(await setup.Set<CuentaClienteContactoRecuperacion>().ToListAsync(ct));
            var prev=await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct);
            Assert.Equal(209L,prev);
            await QaAuth03ReconstruccionDesechable.RetirarAsync(setup,ct);
            foreach(var sql in new[]{
                "DROP TABLE CuentaClienteEstadoIntentos","DROP TABLE UsuarioEstadoIntentos","DROP TABLE PoliticasIntentosEmpresa","DROP TABLE PoliticasIntentosGlobales",
                "DROP TABLE VerificacionContactoCorreoOutbox","DROP TABLE CuentaClienteDesafiosContacto","DROP TABLE UsuarioDesafiosContacto",
                "DROP TABLE CuentaClienteContactosRecuperacion","DROP TABLE UsuarioContactosRecuperacion",
                "ALTER TABLE TiendaSesionesCliente DROP INDEX AK_TiendaSesion_Recuperacion",
                "ALTER TABLE TiendaCuentasCliente DROP INDEX AK_TiendaCuenta_Recuperacion",
                "ALTER TABLE RegistrosAuditoria DROP CHECK CK_RegistrosAuditoria_OrigenAutorizacion",
                "ALTER TABLE RegistrosAuditoria ADD CONSTRAINT CK_RegistrosAuditoria_OrigenAutorizacion CHECK(OrigenAutorizacion IS NULL OR OrigenAutorizacion IN (1,2))"
            })await setup.Database.ExecuteSqlRawAsync(sql,ct);
            await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaVerificacionContactoCorreoPhysicalContract.MigrationId}",ct);
            await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaPoliticasIntentosPhysicalContract.MigrationId}",ct);
            await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaContactosRecuperacionPhysicalContract.MigrationId}",ct);
            Assert.Equal(new[]{QaContactosRecuperacionPhysicalContract.MigrationId,QaPoliticasIntentosPhysicalContract.MigrationId,QaMotorRecuperacionPhysicalContract.MigrationId,QaVerificacionContactoCorreoPhysicalContract.MigrationId},(await setup.Database.GetPendingMigrationsAsync(ct)).ToArray());
            // El esquema actual ya contiene las migraciones posteriores. Aplicar sólo
            // las cuatro pendientes, en orden, sin migrar hacia un destino histórico
            // que revertiría catorce cambios posteriores. El replay histórico se conserva
            // acreditado en el SHA original de AUTH-01.
            Assert.Equal(194L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            await setup.Database.MigrateAsync(ct);
            await QaAuth10EsquemaActual.VerificarAsync(setup,ct);
            await QaContactosRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            await QaPoliticasIntentosPhysicalContract.VerificarAsync(setup,ct);
            await QaMotorRecuperacionPhysicalContract.VerificarAsync(setup,ct);
            Assert.Equal(209L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            var a=new Empresa("QA AUTH A");var b=new Empresa("QA AUTH B");setup.AddRange(a,b);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b.Id);await tx.CommitAsync();
            }
            var roleA=new Rol{Nombre="QA AUTH A",NombreNormalizado="QA AUTH A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            var roleB=new Rol{Nombre="QA AUTH B",NombreNormalizado="QA AUTH B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true};
            setup.AddRange(roleA,roleB);await setup.SaveChangesAsync();
            string hash=BCrypt.Net.BCrypt.HashPassword(Password,workFactor:4);
            var personal=new Usuario{NombreUsuario="qa-auth-personal",NombreCompleto="Personal QA",PasswordHash=hash,RolId=roleA.Id,Activo=true};
            setup.Add(personal);await setup.SaveChangesAsync();
            setup.AddRange(new UsuarioEmpresa(personal.Id,a.Id,roleA.Id),new UsuarioEmpresa(personal.Id,b.Id,roleB.Id));
            await setup.SaveChangesAsync();
            async Task<(AutoridadContactoCliente Autoridad,string Token)> Cuenta(int empresa)
            {
                var tipo=await setup.TipoClientes.IgnoreQueryFilters().FirstAsync(x=>EF.Property<int?>(x,"EmpresaId")==empresa&&x.Activo);
                var cli=new Cliente{Nombre="QA cliente",Correo=Email,Activo=true,TipoClienteId=tipo.Id,Telefono="55550000"};
                setup.Add(cli);setup.Entry(cli).Property("EmpresaId").CurrentValue=empresa;await setup.SaveChangesAsync();
                var cuenta=new TiendaCuentaCliente{EmpresaId=empresa,ClienteId=cli.Id,Nombre="QA cliente",Correo=Email,CorreoNormalizado=Email,PasswordHash=hash,Activa=true};
                setup.Add(cuenta);await setup.SaveChangesAsync();
                string token=Token();
                var sesion=new TiendaSesionCliente{CuentaClienteId=cuenta.Id,TokenHash=Hash(token),ExpiraUtc=clock.Ahora.UtcDateTime.AddHours(1)};
                setup.Add(sesion);await setup.SaveChangesAsync();
                return(new(empresa,cuenta.Id,sesion.Id),token);
            }
            var ca=await Cuenta(a.Id);var cb=await Cuenta(b.Id);
            var configuracionCola=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
                ["RecuperacionCorreo:VerificacionContactoHabilitada"]="true",
                ["RecuperacionCorreo:CanalHabilitado"]="true",
                ["RecuperacionCorreo:TrabajadorHabilitado"]="true"
            }).Build();
            async Task<T> Cliente<T>((AutoridadContactoCliente Autoridad,string Token) cuenta,Func<ContactoRecuperacionService,Task<T>> probar,int? tenant=null,IEntregaVerificacionContacto? e=null,bool encolar=false)
            {
                var ctx=new DefaultHttpContext();var target=tenant??cuenta.Autoridad.EmpresaId;
                ctx.Request.Path="/tienda/cuenta/contactos-recuperacion";
                ctx.Items[AppDbContext.PublicStoreTenantItemKey]=target;
                ctx.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=target;
                ctx.Request.Headers["X-Storefront-Session"]=cuenta.Token;
                var accessor=new HttpContextAccessor{HttpContext=ctx};
                await using var db=new AppDbContext(opts,httpContextAccessor:accessor);
                IEntregaVerificacionContacto elegido=encolar?new ColaCorreoVerificacionContacto(db,claves,configuracionCola,clock):e??transporte;
                return await probar(new(db,new CurrentUserService(accessor),accessor,telefono,claves,elegido,clock));
            }
            async Task<T> Personal<T>(int empresa,Func<ContactoRecuperacionService,Task<T>> probar)
            {
                var ctx=new DefaultHttpContext();ctx.Request.Path="/perfil/contactos-recuperacion";
                ctx.User=new ClaimsPrincipal(new ClaimsIdentity(new[]{new Claim("id",personal.Id.ToString()),new Claim("versionSesion",personal.VersionSesion.ToString()),new Claim("empresaEntrada",empresa.ToString())},"qa"));
                var accessor=new HttpContextAccessor{HttpContext=ctx};
                await using var db=new AppDbContext(opts,httpContextAccessor:accessor);
                return await probar(new(db,new CurrentUserService(accessor),accessor,telefono,claves,transporte,clock));
            }
            Assert.All(await Cliente(ca,s=>s.ListarPropiosAsync(ca.Autoridad,ct)),x=>Assert.False(x.Verificado||x.Disponible));
            Assert.All(await Cliente(cb,s=>s.ListarPropiosAsync(cb.Autoridad,ct)),x=>Assert.False(x.Verificado||x.Disponible));
            Assert.All(await Personal(a.Id,s=>s.ListarPropiosAsync(ct)),x=>Assert.False(x.Verificado||x.Disponible));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(ca,s=>s.SolicitarVerificacionPropiaAsync(ca.Autoridad,Entrada("incorrecta"),ct)));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(ca,s=>s.SolicitarVerificacionPropiaAsync(ca.Autoridad,Entrada(),ct),e:new EntregaVerificacionContactoDeshabilitada()));
            Assert.Empty(transporte.Pruebas);
            var d=await Cliente(ca,s=>s.SolicitarVerificacionPropiaAsync(ca.Autoridad,Entrada(),ct));
            Assert.DoesNotContain(Email,d.DestinoEnmascarado);
            // Candidato de cola todavía inactivo: comprobar la FK física en esta
            // copia descartable, sin crear envío real ni ampliar las guardas EF.
            await QaVerificacionContactoCorreoPhysicalContract.VerificarAsync(setup,ct);
            async Task<int> InsertarOutbox(int? usuario,int? empresa,int? cuenta,byte[] cifrado)
                =>await setup.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO VerificacionContactoCorreoOutbox
                    (DesafioId,UsuarioId,EmpresaId,CuentaClienteId,Estado,Intentos,Revision,NoAntesUtc,ExpiraUtc,ClaveVersion,Nonce,Cifrado,Tag)
                VALUES ({d.Referencia.ToString("D")},{usuario},{empresa},{cuenta},1,0,1,{clock.Ahora.UtcDateTime},{d.ExpiraUtc},1,{new byte[12]},{cifrado},{new byte[16]})
                """,ct);
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>InsertarOutbox(null,b.Id,ca.Autoridad.CuentaClienteId,new byte[6]));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>InsertarOutbox(personal.Id,a.Id,ca.Autoridad.CuentaClienteId,new byte[6]));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>InsertarOutbox(null,a.Id,ca.Autoridad.CuentaClienteId,new byte[5]));
            Assert.Equal(1,await InsertarOutbox(null,a.Id,ca.Autoridad.CuentaClienteId,new byte[6]));
            Assert.Equal(1L,await setup.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM VerificacionContactoCorreoOutbox").SingleAsync(ct));
            Assert.Empty(await setup.Set<VerificacionContactoCorreoOutbox>().AsNoTracking().ToListAsync(ct));
            await using(var cerrado=new AppDbContext(opts))
            {
                cerrado.Add(new VerificacionContactoCorreoOutbox{DesafioId=Guid.NewGuid()});
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>cerrado.SaveChangesAsync(ct));
            }
            Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM VerificacionContactoCorreoOutbox WHERE DesafioId={d.Referencia.ToString("D")}",ct));

            string prueba=transporte.Pruebas[d.Referencia];
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Cliente(ca,s=>s.ConfirmarPropioAsync(ca.Autoridad,new(d.Referencia,prueba),ct),tenant:b.Id));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(cb,s=>s.ConfirmarPropioAsync(cb.Autoridad,new(d.Referencia,prueba),ct)));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Personal(a.Id,s=>s.ConfirmarPropioAsync(new(d.Referencia,prueba),ct)));
            var mal=prueba=="000000"?"111111":"000000";
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(ca,s=>s.ConfirmarPropioAsync(ca.Autoridad,new(d.Referencia,mal),ct)));
            var verificado=await Cliente(ca,s=>s.ConfirmarPropioAsync(ca.Autoridad,new(d.Referencia,prueba),ct));
            Assert.True(verificado.Verificado&&verificado.Disponible);Assert.DoesNotContain(Email,verificado.DestinoEnmascarado!);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(ca,s=>s.ConfirmarPropioAsync(ca.Autoridad,new(d.Referencia,prueba),ct)));
            Assert.All(await Cliente(cb,s=>s.ListarPropiosAsync(cb.Autoridad,ct)),x=>Assert.False(x.Verificado||x.Disponible));
            Assert.All(await Personal(b.Id,s=>s.ListarPropiosAsync(ct)),x=>Assert.False(x.Verificado||x.Disponible));

            // Personal may explicitly verify the same destination; membership changes
            // do not create a second personal identity or leak it into customer records.
            var pd=await Personal(a.Id,s=>s.SolicitarVerificacionPropiaAsync(Entrada(),ct));
            await Personal(b.Id,s=>s.ConfirmarPropioAsync(new(pd.Referencia,transporte.Pruebas[pd.Referencia]),ct));
            Assert.True((await Personal(b.Id,s=>s.ListarPropiosAsync(ct))).Single(x=>x.Canal==CanalContactoRecuperacion.Correo).Verificado);
            Assert.All(await Cliente(cb,s=>s.ListarPropiosAsync(cb.Autoridad,ct)),x=>Assert.False(x.Verificado||x.Disponible));
            await Cliente(ca,async s=>{await s.RevocarPropioAsync(ca.Autoridad,new(CanalContactoRecuperacion.Correo,Password),ct);return true;});
            Assert.All(await Cliente(ca,s=>s.ListarPropiosAsync(ca.Autoridad,ct)),x=>Assert.False(x.Verificado||x.Disponible));
            Assert.True((await Personal(a.Id,s=>s.ListarPropiosAsync(ct))).Single(x=>x.Canal==CanalContactoRecuperacion.Correo).Verificado);

            setup.ChangeTracker.Clear();
            var pruebaFila=await setup.Set<CuentaClienteDesafioContacto>().AsNoTracking().SingleAsync(x=>x.Id==d.Referencia);
            Assert.Equal(1,pruebaFila.Intentos);Assert.Null(pruebaFila.ComprobanteHmac);Assert.Null(pruebaFila.DestinoCifrado);
            var contacto=await setup.Set<CuentaClienteContactoRecuperacion>().AsNoTracking().SingleAsync();
            Assert.NotNull(contacto.RevocadoUtc);Assert.Null(contacto.DestinoCifrado);
            Assert.Single(await setup.Set<UsuarioContactoRecuperacion>().AsNoTracking().ToListAsync());
            var eventos=await setup.RegistrosAuditoria.AsNoTracking().Where(x=>x.Entidad=="ContactoRecuperacion").ToListAsync();
            Assert.NotEmpty(eventos);Assert.All(eventos,x=>{Assert.Null(x.ValoresNuevos);Assert.Null(x.ValoresAnteriores);Assert.DoesNotContain(Email,x.Descripcion);Assert.Null(x.Error);});
            // Ensayo de integración de la reserva: no se conecta un proveedor.
            // El código sólo se abre dentro de esta prueba descartable; no sale de su proceso.
            int pruebasAntes=transporte.Pruebas.Count;
            var reservado=await Cliente(cb,s=>s.SolicitarVerificacionPropiaAsync(cb.Autoridad,Entrada(),ct),encolar:true);
            Assert.Equal(pruebasAntes,transporte.Pruebas.Count);
            setup.ChangeTracker.Clear();
            var envio=await setup.Set<VerificacionContactoCorreoOutbox>().IgnoreQueryFilters().AsNoTracking().SingleAsync(x=>x.DesafioId==reservado.Referencia,ct);
            Assert.Equal(EstadoEntregaRecuperacion.Pendiente,envio.Estado);
            Assert.Equal(b.Id,envio.EmpresaId);Assert.Equal(cb.Autoridad.CuentaClienteId,envio.CuentaClienteId);
            Assert.Null(envio.UsuarioId);Assert.Equal(0,envio.Intentos);Assert.Equal(6,envio.Cifrado!.Length);
            using var llaves=claves.Obtener(envio.ClaveVersion!.Value);
            var protegido=new ContactoRecuperacionCrypto.Protegido(envio.ClaveVersion.Value,envio.Nonce!,envio.Cifrado!,envio.Tag!);
            var contexto=ContactoRecuperacionCiclo.Contexto(b.Id,cb.Autoridad.CuentaClienteId,CanalContactoRecuperacion.Correo,reservado.Referencia);
            string codigoDescartable=ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(protegido,contexto,llaves.Cifrado);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(ca,s=>s.ConfirmarPropioAsync(ca.Autoridad,new(reservado.Referencia,codigoDescartable),ct),encolar:true));
            Assert.Equal(EstadoEntregaRecuperacion.Pendiente,(await setup.Set<VerificacionContactoCorreoOutbox>().IgnoreQueryFilters().AsNoTracking().SingleAsync(x=>x.DesafioId==reservado.Referencia,ct)).Estado);
            var confirmadoB=await Cliente(cb,s=>s.ConfirmarPropioAsync(cb.Autoridad,new(reservado.Referencia,codigoDescartable),ct),encolar:true);
            Assert.True(confirmadoB.Verificado);
            var cerradoB=await setup.Set<VerificacionContactoCorreoOutbox>().IgnoreQueryFilters().AsNoTracking().SingleAsync(x=>x.DesafioId==reservado.Referencia,ct);
            Assert.Equal(EstadoEntregaRecuperacion.Cancelada,cerradoB.Estado);
            Assert.Null(cerradoB.Cifrado);Assert.Null(cerradoB.Tag);Assert.Null(cerradoB.Nonce);Assert.Null(cerradoB.ClaveVersion);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cliente(cb,s=>s.ConfirmarPropioAsync(cb.Autoridad,new(reservado.Referencia,codigoDescartable),ct),encolar:true));
            Assert.Equal(pruebasAntes,transporte.Pruebas.Count);
            Assert.Empty(await setup.Set<VerificacionContactoCorreoOutbox>().AsNoTracking().ToListAsync(ct));

            var schema=TenantBackupContract.Cargar();
            Assert.Equal(209,schema.Tablas);
            Assert.DoesNotContain(schema.Preparar(schema.EsquemaEsperado(),schema.MigracionBase),x=>x.Tabla.Contains("Recuperacion")||x.Tabla.Contains("DesafiosContacto")||x.Tabla==QaVerificacionContactoCorreoPhysicalContract.Tabla);
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }
}
