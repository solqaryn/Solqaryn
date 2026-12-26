using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category","Integration")]
public sealed class QaEmpresaAccesoPublicoMySqlTests
{
    [Fact]
    public async Task EntradaUnica_TresModalidades_DosEmpresas_RolVigente_NoAmbiguedad()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_p5_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(options);
        var clock=TimeProvider.System;
        var tickets=new EntradasEmpresaPublica(clock);
        var jwt=new JwtService(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
            ["Jwt:Secret"]="synthetic-test-only-32-byte-key-123456789",["Jwt:Issuer"]="test",["Jwt:Audience"]="test" }).Build());
        const string pass="Clave-Prueba-P5-2026!", email="qa-p5-cliente@example.invalid", user="qa-p5-employee";
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var a=new Empresa("P5 Empresa A");var b=new Empresa("P5 Empresa B");var c=new Empresa("P5 Empresa C");
            setup.AddRange(a,b,c);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            { foreach(var t in new[]{a,b,c})await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,t.Id); await tx.CommitAsync(); }
            var roleA=new Rol{ Nombre="QA P5 Admin A",NombreNormalizado="QA P5 ADMIN A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa,EsAdministrador=true,Activo=true };
            var roleB=new Rol{ Nombre="QA P5 Operador B",NombreNormalizado="QA P5 OPERADOR B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa,Activo=true };
            setup.Roles.AddRange(roleA,roleB);await setup.SaveChangesAsync();
            var staff=new Usuario{NombreUsuario=user,NombreCompleto="Personal P5",PasswordHash=BCrypt.Net.BCrypt.HashPassword(pass,workFactor:4),RolId=roleA.Id,Activo=true};
            setup.Usuarios.Add(staff);await setup.SaveChangesAsync();
            setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(staff.Id,a.Id,roleA.Id),new UsuarioEmpresa(staff.Id,b.Id,roleB.Id));
            var now=DateTime.UtcNow;
            foreach(var (t,slug,domain) in new[]{(a,"p5empresa-a","p5empresa-a.example.com"),(b,"p5empresa-b","p5empresa-b.example.com"),(c,"p5empresa-c","p5empresa-c.example.com")})
                setup.Set<TiendaPublicacion>().Add(new(){EmpresaId=t.Id,Slug=slug,Publicada=true,SlugAutorizado=true,SubdominioAutorizado=true,DominioPropioAutorizado=true,SlugHabilitado=true,SubdominioHabilitado=true,DominioPropioHabilitado=true,SlugPrivadoHabilitado=true,SubdominioPrivadoHabilitado=true,DominioPropioPrivadoHabilitado=true,DominioPropio=domain,DominioProveedorVerificado="vercel-qa",DominioVerificadoUtc=now.AddMinutes(-2),DominioValidoHastaUtc=now.AddHours(3),Version=Guid.NewGuid().ToString("N")});
            await setup.SaveChangesAsync();
            AccesoEmpresaPublicaService Service(AppDbContext db)=>new(db,jwt,tickets,new TiendaDireccionResolver(new TiendaDireccionLectura(db),clock),intentos:new IntentosAccesoService(db,clock));
            async Task<IActionResult> Public(int tenant, ModalidadDireccionTienda mode, string address, Func<TiendaCuentaController,AccesoEmpresaPublicaService,IntentosAccesoService,Task<IActionResult>> action, string path="/tienda/cuenta/acceso")
            {
                var h=new DefaultHttpContext();h.Request.Method="POST";h.Request.Path=path;
                h.Request.Headers[PublicStoreAddressBinding.ModeHeader]=mode switch {ModalidadDireccionTienda.Slug=>"slug",ModalidadDireccionTienda.Subdominio=>"subdominio",_=>"dominio"};
                h.Request.Headers[PublicStoreAddressBinding.AddressHeader]=address;
                h.Request.Headers[PublicStoreAddressBinding.ScopeHeader]=new DireccionTiendaResuelta(tenant,"unused",mode).Ambito;
                var accessor=new HttpContextAccessor{HttpContext=h};
                await using var db=new AppDbContext(options,httpContextAccessor:accessor);
                var resolved=await PublicStoreAddressBinding.ResolveAsync(h,new TiendaDireccionResolver(new TiendaDireccionLectura(db),clock),default);
                Assert.NotNull(resolved);Assert.Equal(tenant,resolved!.EmpresaId);
                h.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=tenant;h.Items[AppDbContext.PublicStoreTenantItemKey]=tenant;
                var tipo=await db.TipoClientes.SingleAsync(x=>x.EsPredeterminado);
                var defaultType=new Mock<ITipoClientePredeterminadoResolver>();defaultType.Setup(x=>x.ResolverIdPredeterminadoAsync()).ReturnsAsync(tipo.Id);
                var ctl=new TiendaCuentaController(db,defaultType.Object){ControllerContext=new(){HttpContext=h}};
                return await action(ctl,Service(db),new IntentosAccesoService(db,clock));
            }
            async Task<IActionResult> Acceso(int t, ModalidadDireccionTienda mode,string address,string id,string clave)=>
                await Public(t,mode,address,(ctl,svc,i)=>ctl.Acceso(new(){Correo=id,Clave=clave},svc,default,i));
            static System.Text.Json.JsonElement Data(IActionResult r) => System.Text.Json.JsonSerializer.SerializeToElement(Assert.IsType<OkObjectResult>(r).Value,new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)).GetProperty("data");
            foreach(var (t,slug,dom,rol) in new[]{(a,"p5empresa-a","p5empresa-a.example.com",roleA),(b,"p5empresa-b","p5empresa-b.example.com",roleB)})
            {
                foreach(var (mode,address) in new[]{(ModalidadDireccionTienda.Slug,slug),(ModalidadDireccionTienda.Subdominio,slug),(ModalidadDireccionTienda.Dominio,dom)})
                {
                    var data=Data(await Acceso(t.Id,mode,address,user,pass));Assert.Equal("personal",data.GetProperty("tipo").GetString());
                    Assert.False(data.TryGetProperty("token",out _));var code=data.GetProperty("codigo").GetString();
                    var origin=AccesoEmpresaPublicaService.Origen(mode,address);
                    await using var isolated=new AppDbContext(options);var svc=Service(isolated);
                    Assert.False(svc.Preparar(code,"https://outside.example"));Assert.True(svc.Preparar(code,origin));
                    Assert.Null(await svc.CanjearAsync(code,"https://outside.example",default));
                    var session=await svc.CanjearAsync(code,origin,default);Assert.NotNull(session);Assert.Equal(t.Id,session!.EmpresaEntradaId);Assert.Equal(rol.Nombre,session.Rol);
                    Assert.Null(await svc.CanjearAsync(code,origin,default));
                    var token=new JwtSecurityTokenHandler().ReadJwtToken(session.Token);
                    Assert.Equal(t.Id.ToString(),token.Claims.Single(x=>x.Type=="empresaEntrada").Value);
                    Assert.Equal(rol.Id.ToString(),token.Claims.Single(x=>x.Type=="rolId").Value);
                    var http=new DefaultHttpContext();http.User=new ClaimsPrincipal(new ClaimsIdentity(token.Claims,"test"));
                    var current=new CurrentUserService(new HttpContextAccessor{HttpContext=http});var scope=new UsuarioScopeService(isolated,current);
                    Assert.True(await EntradaEmpresaBinding.AplicarAsync(http,scope));
                    Assert.Equal(t.Id.ToString(),http.Request.Headers["X-Empresa-Id"].ToString());
                    var other=t.Id==a.Id?b.Id:a.Id;Assert.Null(await scope.ObtenerActualAsync(other));
                    http.Request.Headers["X-Empresa-Id"]=other.ToString();Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope));
                    Assert.False(await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver));
                    var renewed=await svc.RenovarAsync(staff.Id,t.Id,default);Assert.Equal(t.Id,renewed!.EmpresaEntradaId);
                }
                // Same email in two companies remains two distinct customer sessions.
                Assert.IsType<OkObjectResult>(await Public(t.Id,ModalidadDireccionTienda.Slug,slug,(ctl,_,__)=>ctl.Registrar(new(){Nombre="Cliente P5",Correo=email,Clave=pass}),"/tienda/cuenta/registrar"));
                var cliente=Data(await Acceso(t.Id,ModalidadDireccionTienda.Slug,slug,email,pass));
                Assert.Equal("cliente",cliente.GetProperty("tipo").GetString());Assert.False(cliente.TryGetProperty("codigo",out _));
                Assert.True(cliente.GetProperty("sesion").GetProperty("token").GetString()!.Length>=32);
                Assert.IsType<UnauthorizedObjectResult>(await Acceso(t.Id,ModalidadDireccionTienda.Slug,slug,email,"incorrecta"));
            }
            Assert.IsType<UnauthorizedObjectResult>(await Acceso(c.Id,ModalidadDireccionTienda.Slug,"p5empresa-c",user,pass));
            Assert.IsType<UnauthorizedObjectResult>(await Acceso(a.Id,ModalidadDireccionTienda.Slug,"p5empresa-a",user,"incorrecta"));
            // Customer and personnel records with an identical identifier in one company: no implicit preference.
            var collision=new Usuario{NombreUsuario=email,NombreCompleto="Colisión P5",PasswordHash=BCrypt.Net.BCrypt.HashPassword(pass,workFactor:4),RolId=roleA.Id,Activo=true};
            setup.Usuarios.Add(collision);await setup.SaveChangesAsync();setup.UsuarioEmpresas.Add(new UsuarioEmpresa(collision.Id,a.Id,roleA.Id));await setup.SaveChangesAsync();
            Assert.IsType<UnauthorizedObjectResult>(await Acceso(a.Id,ModalidadDireccionTienda.Slug,"p5empresa-a",email,pass));
            Assert.IsType<UnauthorizedObjectResult>(await Public(a.Id,ModalidadDireccionTienda.Slug,"p5empresa-a",(ctl,_,i)=>ctl.Login(new(){Correo=email,Clave=pass},i),"/tienda/cuenta/login"));
            Assert.Equal("cliente",Data(await Acceso(b.Id,ModalidadDireccionTienda.Slug,"p5empresa-b",email,pass)).GetProperty("tipo").GetString());
            var revoked=Data(await Acceso(a.Id,ModalidadDireccionTienda.Slug,"p5empresa-a",user,pass)).GetProperty("codigo").GetString();
            var membership=await setup.UsuarioEmpresas.SingleAsync(x=>x.EmpresaId==a.Id&&x.UsuarioId==staff.Id);membership.Desactivar();await setup.SaveChangesAsync();
            await using(var isolated=new AppDbContext(options)) { Assert.Null(await Service(isolated).CanjearAsync(revoked,"https://solqarynqa.cloud",default)); Assert.Null(await Service(isolated).RenovarAsync(staff.Id,a.Id,default)); }
            Assert.IsType<UnauthorizedObjectResult>(await Acceso(a.Id,ModalidadDireccionTienda.Slug,"p5empresa-a",user,pass));
            Assert.Equal("personal",Data(await Acceso(b.Id,ModalidadDireccionTienda.Slug,"p5empresa-b",user,pass)).GetProperty("tipo").GetString());
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }

    [Fact]
    public async Task MiddlewareReemplazaRolObsoletoYRechazaMembresiaRevocada()
    {
        var http=new DefaultHttpContext();
        http.User=new ClaimsPrincipal(new ClaimsIdentity(new[]{new Claim("id","7"),new Claim("versionSesion","1"),new Claim("empresaEntrada","11"),new Claim("rolId","3"),new Claim("esAdministrador","True"),new Claim(ClaimTypes.Role,"Administrador")},"fixture"));
        var scope=new Mock<IUsuarioScopeService>();scope.Setup(s=>s.VersionSesionVigenteAsync(1,It.IsAny<CancellationToken>())).ReturnsAsync(true);scope.Setup(s=>s.ObtenerActualAsync(11,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(7,11,4,"Operador",false));
        Assert.True(await EntradaEmpresaBinding.AplicarAsync(http,scope.Object));
        Assert.False(http.User.IsInRole("Administrador"));Assert.True(http.User.IsInRole("Operador"));Assert.Equal("False",http.User.FindFirstValue("esAdministrador"));
        var sinVersion=new DefaultHttpContext{User=new ClaimsPrincipal(new ClaimsIdentity(new[]{new Claim("id","7"),new Claim("empresaEntrada","11")},"fixture"))};
        Assert.False(await EntradaEmpresaBinding.AplicarAsync(sinVersion,scope.Object));
        var obsoleta=new DefaultHttpContext{User=new ClaimsPrincipal(new ClaimsIdentity(new[]{new Claim("id","7"),new Claim("versionSesion","2"),new Claim("empresaEntrada","11")},"fixture"))};
        Assert.False(await EntradaEmpresaBinding.AplicarAsync(obsoleta,scope.Object));
        scope.Setup(s=>s.ObtenerActualAsync(11,It.IsAny<CancellationToken>())).ReturnsAsync((UsuarioTenantScopeActual?)null);
        Assert.False(await EntradaEmpresaBinding.AplicarAsync(http,scope.Object));
    }

    [Fact]
    public void Ticket_UnSoloUso_Expira_OrigenExacto_Concurrente()
    {
        var clock=new TestClock();var tickets=new EntradasEmpresaPublica(clock);
        var code=tickets.Emitir(1,2,ModalidadDireccionTienda.Slug,"empresa","https://solqarynqa.cloud","hash")!;
        Assert.Null(tickets.Leer(code,"https://otro.example",true));
        Assert.Single(Enumerable.Range(0,16).AsParallel().Select(_=>tickets.Leer(code,"https://solqarynqa.cloud",true)).Where(x=>x is not null));
        var expired=tickets.Emitir(1,2,ModalidadDireccionTienda.Slug,"empresa","https://solqarynqa.cloud","hash")!;
        clock.Now=clock.Now.AddMinutes(3);Assert.Null(tickets.Leer(expired,"https://solqarynqa.cloud",true));
    }
    private sealed class TestClock:TimeProvider {public DateTimeOffset Now=DateTimeOffset.UtcNow;public override DateTimeOffset GetUtcNow()=>Now;}
}
