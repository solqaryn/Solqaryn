using Moq;
using System.Reflection;
using Solqaryn.API.Filters;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Priority3AuthorizationSurfaceTests
{
    private static readonly HashSet<string> AnonymousMethodAllowlist = new(StringComparer.Ordinal)
    {
        "Solqaryn.API.Controllers.MediaR2Controller.Visual", // Capacidad cifrada efímera, referencia vigente, QA explícito; jamás otorga una sesión.
        "Solqaryn.API.Controllers.CatalogoDireccionesController.Publica", // GEO-07: GET de referencias mínimas, sólo tienda publicada resuelta, sin domicilios ni sesión ERP.
        "Solqaryn.API.Controllers.CatalogoTelefoniaController.Vigentes", // Solo reglas globales vigentes sin contactos ni PII.
        "Solqaryn.API.Controllers.AuthController.Login",
        // AUTH07: disponibilidad por ruta, respuesta neutra, capacidad restringida y consumo atómico.
        // Sólo estos ocho POST exactos; no conceden sesión ERP ni autoridad administrativa.
        "Solqaryn.API.Controllers.AuthRecuperacionController.Solicitar",
        "Solqaryn.API.Controllers.AuthRecuperacionController.Confirmar",
        "Solqaryn.API.Controllers.AuthRecuperacionController.SolicitarPrivada",
        "Solqaryn.API.Controllers.AuthRecuperacionController.ConfirmarPrivada",
        "Solqaryn.API.Controllers.AuthRecuperacionController.Canales",
        "Solqaryn.API.Controllers.AuthRecuperacionController.CanalesPrivados",
        "Solqaryn.API.Controllers.AuthRecuperacionController.Restablecer",
        "Solqaryn.API.Controllers.AuthRecuperacionController.RestablecerPrivada",
        // P5: only opaque, expiring, origin-bound tickets; no ERP session until
        // the issuer consumes the ticket and revalidates current membership.
        // Private entry resolves an authorized route and verifies credentials and current
        // tenant membership before issuing an expiring one-use opaque ticket, never a JWT.
        "Solqaryn.API.Controllers.AuthController.IniciarPrivada",
        "Solqaryn.API.Controllers.AuthController.Preparar",
        "Solqaryn.API.Controllers.AuthController.Canjear",
        // P2: only the verified public address resolver, not its controller wholesale.
        "Solqaryn.API.Controllers.TiendaDireccionController.Resolver",
        "Solqaryn.API.Controllers.TiendaDireccionController.Directorio",
        "Solqaryn.API.Controllers.TiendaDireccionController.Direccion",
        // A private address only answers existence (204/404), with no tenant ID,
        // catalogue, credentials or authority marker in the response.
        "Solqaryn.API.Controllers.TiendaDireccionController.EntradaPrivada",
        "Solqaryn.API.Controllers.EmpresaConfiguracionController.GetPublica",
        "Solqaryn.API.Controllers.FacturasController.DescargarPdfPublico",
        "Solqaryn.API.Controllers.TemaVisualController.Get",
        "Solqaryn.Api.Controllers.InboundWebhooksController.ReceiveAsync",
        "Solqaryn.API.Controllers.WhatsAppController.Webhook",
        "Solqaryn.API.Controllers.WhatsAppController.GetPublicoAsync"
    };

    [Fact]
    public void TelefoniaPublica_SoloConsultaReferenciaVigente()
    {
        var controller=typeof(Solqaryn.API.Controllers.CatalogoTelefoniaController);
        var method=controller.GetMethod("Vigentes")!;
        Assert.True(HasAttribute<AllowAnonymousAttribute>(controller,method));
        var rutas=method.GetCustomAttributes<HttpGetAttribute>().Select(x=>x.Template).ToHashSet();
        Assert.True(rutas.SetEquals(new[]{"vigentes","/tienda/telefonia"}));
        Assert.Equal("AuthLogin",method.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>()!.PolicyName);
        Assert.DoesNotContain(method.GetParameters(),p=>p.Name=="empresaId"||p.Name=="telefono");
        Assert.All(controller.GetMethods(BindingFlags.Instance|BindingFlags.Public|BindingFlags.DeclaredOnly)
            .Where(m=>m!=method&&IsHttpEndpoint(m)),m=>Assert.False(HasAttribute<AllowAnonymousAttribute>(controller,m)));
    }

    [Fact]
    public void GEO07_DireccionesPublicas_ContratoExactoYNoCache()
    {
        var controller=typeof(Solqaryn.API.Controllers.CatalogoDireccionesController);
        var method=controller.GetMethod("Publica")!;
        Assert.True(HasAttribute<AllowAnonymousAttribute>(controller,method));
        Assert.Equal("/tienda/geografia/{tipo}",Assert.Single(method.GetCustomAttributes<HttpGetAttribute>()).Template);
        Assert.True(controller.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        Assert.Equal("AuthLogin",method.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>()!.PolicyName);
        Assert.DoesNotContain(method.GetParameters(),p=>p.Name is "empresaId" or "cuentaId" or "direccionPrivada");
        Assert.All(controller.GetMethods(BindingFlags.Instance|BindingFlags.Public|BindingFlags.DeclaredOnly)
            .Where(m=>m!=method&&IsHttpEndpoint(m)),m=>Assert.False(HasAttribute<AllowAnonymousAttribute>(controller,m)));
        foreach(var tipo in new[]{"paises","divisiones","localidades","resumen"})
        {
            Assert.True(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("GET","/tienda/geografia/"+tipo));
            Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("POST","/tienda/geografia/"+tipo));
        }
        Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("GET","/tienda/geografia/privado"));
        Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("GET","/geografia/plataforma/direcciones/paises"));
    }

    [Theory]
    [InlineData(null,null,false)]
    [InlineData(7,null,false)]
    [InlineData(null,7,false)]
    [InlineData(7,8,false)]
    [InlineData(0,0,false)]
    [InlineData(7,7,true)]
    public async Task GEO07_DireccionesPublicas_RechazaContextoNoResuelto(int? registro,int? actual,bool autenticado)
    {
        var catalogo=new Moq.Mock<Solqaryn.Application.Interfaces.IDireccionCatalogoLectura>(Moq.MockBehavior.Strict);
        var geografia=new Moq.Mock<Solqaryn.Application.Interfaces.IDireccionGeograficaService>(Moq.MockBehavior.Strict);
        var c=new Solqaryn.API.Controllers.CatalogoDireccionesController(catalogo.Object,geografia.Object);
        var http=new Microsoft.AspNetCore.Http.DefaultHttpContext();
        if(registro.HasValue)http.Items[Solqaryn.Infrastructure.Persistence.AppDbContext.PublicStoreRegistryTenantItemKey]=registro.Value;
        if(actual.HasValue)http.Items[Solqaryn.Infrastructure.Persistence.AppDbContext.PublicStoreTenantItemKey]=actual.Value;
        if(autenticado)http.User=new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(new[]{new System.Security.Claims.Claim("sub","qa")},"fixture"));
        http.Request.Headers["X-Empresa-Id"]="7"; // Una cabecera por sí sola nunca establece los marcadores.
        c.ControllerContext=new ControllerContext{HttpContext=http};
        Assert.IsType<NotFoundResult>(await c.Publica("paises",null,null,null,null,null));
        catalogo.VerifyNoOtherCalls();geografia.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task GEO07_DireccionesPublicas_ContextoResueltoSoloDevuelveReferencias()
    {
        var catalogo=new Moq.Mock<Solqaryn.Application.Interfaces.IDireccionCatalogoLectura>(Moq.MockBehavior.Strict);
        var geografia=new Moq.Mock<Solqaryn.Application.Interfaces.IDireccionGeograficaService>(Moq.MockBehavior.Strict);
        var refs=new Solqaryn.Application.DTOs.GeoPaginaDto<Solqaryn.Application.Interfaces.PaisDireccionDto>(
            new[]{new Solqaryn.Application.Interfaces.PaisDireccionDto(3,"XX","País QA")},1,1,25);
        catalogo.Setup(x=>x.PaisesAsync(null,1,25,Moq.It.IsAny<CancellationToken>())).ReturnsAsync(refs);
        var c=new Solqaryn.API.Controllers.CatalogoDireccionesController(catalogo.Object,geografia.Object);
        var http=new Microsoft.AspNetCore.Http.DefaultHttpContext();
        http.Items[Solqaryn.Infrastructure.Persistence.AppDbContext.PublicStoreRegistryTenantItemKey]=7;
        http.Items[Solqaryn.Infrastructure.Persistence.AppDbContext.PublicStoreTenantItemKey]=7;
        c.ControllerContext=new ControllerContext{HttpContext=http};
        var ok=Assert.IsType<OkObjectResult>(await c.Publica("paises",null,null,null,null,null));
        var response=Assert.IsType<Solqaryn.Application.Common.ApiResponse<Solqaryn.Application.DTOs.GeoPaginaDto<Solqaryn.Application.Interfaces.PaisDireccionDto>>>(ok.Value);
        Assert.Same(refs,response.Data);
        Assert.IsType<NotFoundResult>(await c.Publica("privado",null,null,null,null,null));
        catalogo.Verify(x=>x.PaisesAsync(null,1,25,Moq.It.IsAny<CancellationToken>()),Moq.Times.Once);
        catalogo.VerifyNoOtherCalls();geografia.VerifyNoOtherCalls();
    }

    [Fact]
    public void EveryControllerEndpointHasExplicitAuthorizationIntent()
    {
        var apiAssembly = typeof(Solqaryn.API.Controllers.AuthController).Assembly;
        var endpoints = apiAssembly.GetTypes()
            .Where(type => !type.IsAbstract && typeof(ControllerBase).IsAssignableFrom(type))
            .SelectMany(type => type.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(IsHttpEndpoint)
                .Select(method => new { Controller = type, Method = method }))
            .ToList();

        Assert.NotEmpty(endpoints);

        var violations = new List<string>();
        foreach (var endpoint in endpoints)
        {
            var controller = endpoint.Controller;
            var method = endpoint.Method;
            var endpointName = $"{controller.FullName}.{method.Name}";

            var allowAnonymous = HasAttribute<AllowAnonymousAttribute>(controller, method);
            var authenticated = HasAttribute<AuthorizeAttribute>(controller, method);
            var permissionChecked = HasAttribute<RequierePermisoAttribute>(controller, method);

            if (!(allowAnonymous || authenticated || permissionChecked))
                violations.Add($"Endpoint without explicit authorization intent: {endpointName}");

            if (!allowAnonymous)
                continue;

            // Storefront customer accounts intentionally use their own opaque
            // X-Storefront-Session boundary instead of the administrative JWT.
            // Every private action inside this controller resolves the account
            // server-side before reading customer data.
            var explicitlyAllowed = controller.FullName == "Solqaryn.API.Controllers.TiendaController"
                || controller.FullName == "Solqaryn.API.Controllers.TiendaCuentaController"
                || AnonymousMethodAllowlist.Contains(endpointName);

            if (!explicitlyAllowed)
                violations.Add($"Unexpected anonymous endpoint outside the reviewed allowlist: {endpointName}");
        }
        Assert.True(violations.Count == 0, string.Join(Environment.NewLine, violations));

        // AUTH07: revisar el alcance exacto del nuevo motor, incluidos los
        // puntos del controlador público ya cubierto por el contrato storefront.
        // Cualquier nuevo verbo, ruta, método o ausencia de límites falla.
        var motor=typeof(Solqaryn.API.Controllers.AuthRecuperacionController);
        Assert.Equal("auth",Assert.Single(motor.GetCustomAttributes<RouteAttribute>()).Template);
        Assert.True(motor.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        Assert.Equal("AuthRecuperacion",motor.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>()!.PolicyName);
        var esperados=new Dictionary<string,string>{
            ["Solicitar"]="recuperacion/solicitar",["Confirmar"]="recuperacion/confirmar",
            ["SolicitarPrivada"]="entrada-privada/recuperacion/solicitar",["ConfirmarPrivada"]="entrada-privada/recuperacion/confirmar",
            ["Canales"]="recuperacion/canales",["CanalesPrivados"]="entrada-privada/recuperacion/canales",
            ["Restablecer"]="recuperacion/restablecer",["RestablecerPrivada"]="entrada-privada/recuperacion/restablecer"};
        var metodos=motor.GetMethods(BindingFlags.Instance|BindingFlags.Public|BindingFlags.DeclaredOnly).Where(IsHttpEndpoint).ToArray();
        Assert.Equal(esperados.Count,metodos.Length);
        foreach(var m in metodos)
        {
            Assert.True(HasAttribute<AllowAnonymousAttribute>(motor,m));
            Assert.False(HasAttribute<AuthorizeAttribute>(motor,m));
            Assert.False(HasAttribute<RequierePermisoAttribute>(motor,m));
            Assert.Equal(esperados[m.Name],Assert.Single(m.GetCustomAttributes<HttpPostAttribute>()).Template);
            Assert.Single(m.GetCustomAttributes<HttpMethodAttribute>());
            Assert.NotNull(m.GetCustomAttribute<RequestSizeLimitAttribute>());
        }
        var publica=typeof(Solqaryn.API.Controllers.TiendaCuentaController);
        Assert.True(publica.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        foreach(var (nombre,ruta) in new[]{("SolicitarRecuperacion","recuperacion/solicitar"),("ConfirmarRecuperacion","recuperacion/confirmar"),("CanalesRecuperacion","recuperacion/canales"),("RestablecerRecuperacion","recuperacion/restablecer")})
        {
            var m=publica.GetMethod(nombre)!;
            Assert.Equal(ruta,Assert.Single(m.GetCustomAttributes<HttpPostAttribute>()).Template);
            Assert.Single(m.GetCustomAttributes<HttpMethodAttribute>());
            Assert.Equal("AuthRecuperacion",m.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>()!.PolicyName);
            Assert.NotNull(m.GetCustomAttribute<RequestSizeLimitAttribute>());
            Assert.True(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("POST","/tienda/cuenta/"+ruta));
            Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("GET","/tienda/cuenta/"+ruta));
            Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("DELETE","/tienda/cuenta/"+ruta));
            Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("POST","/tienda/cuenta/"+ruta+"/1"));
        }
        Assert.False(Solqaryn.API.Middleware.PublicStoreAddressBinding.Allowed("POST","/tienda/cuenta/recuperacion/admin"));
    }

    [Theory]
    [InlineData("Authorization")]
    [InlineData("X-Empresa-Id")]
    [InlineData("X-Storefront-Session")]
    public async Task AUTH07_Recuperacion_NoAdmite_Autoridad_De_Sesion_O_Empresa(string header)
    {
        var motor=new Mock<Solqaryn.Application.Interfaces.IMotorRecuperacion>(MockBehavior.Strict);
        var h=new Microsoft.AspNetCore.Http.DefaultHttpContext();h.Request.Headers[header]="fixture";
        var controller=new Solqaryn.API.Controllers.AuthRecuperacionController(motor.Object){ControllerContext=new ControllerContext{HttpContext=h}};
        var reset=new Solqaryn.Application.DTOs.RestablecerRecuperacionDto(new string('a',97),"Sintetica1!");
        Assert.IsType<UnauthorizedObjectResult>(await controller.Restablecer(reset,CancellationToken.None));
        Assert.IsType<UnauthorizedObjectResult>(await controller.RestablecerPrivada(new("slug","empresa-qa",reset),CancellationToken.None));
        Assert.IsType<OkObjectResult>(controller.Canales());
        Assert.IsType<OkObjectResult>(await controller.CanalesPrivados(new("slug","empresa-qa"),CancellationToken.None));
        motor.VerifyNoOtherCalls();
    }

    [Fact]
    public void PermissionProtectedEndpointsCannotAlsoBeAnonymous()
    {
        var apiAssembly = typeof(Solqaryn.API.Controllers.AuthController).Assembly;
        var conflicts = apiAssembly.GetTypes()
            .Where(type => !type.IsAbstract && typeof(ControllerBase).IsAssignableFrom(type))
            .SelectMany(type => type.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(IsHttpEndpoint)
                .Select(method => new { Controller = type, Method = method }))
            .Where(endpoint =>
                HasAttribute<AllowAnonymousAttribute>(endpoint.Controller, endpoint.Method) &&
                HasAttribute<RequierePermisoAttribute>(endpoint.Controller, endpoint.Method))
            .Select(endpoint => $"{endpoint.Controller.FullName}.{endpoint.Method.Name}")
            .ToList();

        Assert.True(conflicts.Count == 0,
            "Endpoints cannot be both anonymous and permission-protected: " + string.Join(", ", conflicts));
    }

    [Fact]
    public void P5Handoff_IsPostRateLimitedAndNeverCacheable()
    {
        foreach(var name in new[]{"Preparar","Canjear","IniciarPrivada"})
        {
            var method=typeof(Solqaryn.API.Controllers.AuthController).GetMethod(name)!;
            Assert.NotNull(method.GetCustomAttribute<HttpPostAttribute>());
            Assert.NotNull(method.GetCustomAttribute<AllowAnonymousAttribute>());
            Assert.Equal("AuthLogin",method.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>()!.PolicyName);
            Assert.True(method.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        }
    }

    [Fact]
    public void PublicAddressResolver_IsReadOnlyRateLimitedAndNeverCacheable()
    {
        var controller=typeof(Solqaryn.API.Controllers.TiendaDireccionController);
        foreach(var nombre in new[]{"Resolver","Directorio","Direccion","EntradaPrivada"})
        {
        var method=controller.GetMethod(nombre)!;
        Assert.NotNull(method.GetCustomAttribute<HttpGetAttribute>());
        Assert.True(HasAttribute<AllowAnonymousAttribute>(controller,method));
        Assert.NotNull(controller.GetCustomAttribute<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>());
        Assert.True(method.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        }
    }

    [Theory]
    [InlineData("X-Empresa-Id", "123")]
    [InlineData("Authorization", "Bearer forged")]
    public async Task PrivateEntryRejectsCallerSuppliedScopeOrSession(string header, string value)
    {
        var controller = new Solqaryn.API.Controllers.AuthController(null!, null!);
        controller.ControllerContext = new ControllerContext { HttpContext = new Microsoft.AspNetCore.Http.DefaultHttpContext() };
        controller.Request.Headers[header] = value;
        // A forbidden header must refuse before resolving credentials, issuing a ticket or auditing success.
        var result = await controller.IniciarPrivada(new("slug", "empresa-prueba", "usuario", "clave"), null!, default);
        Assert.IsType<UnauthorizedResult>(result);
    }

    [Theory]
    [InlineData("plataforma", "empresa-prueba")]
    [InlineData("slug", "")]
    [InlineData("", "empresa-prueba")]
    public async Task PrivateEntryRejectsInvalidModalityOrEmptyAddress(string modalidad, string direccion)
    {
        var controller = new Solqaryn.API.Controllers.AuthController(null!, null!);
        controller.ControllerContext = new ControllerContext { HttpContext = new Microsoft.AspNetCore.Http.DefaultHttpContext() };
        var result = await controller.IniciarPrivada(new(modalidad, direccion, "usuario", "clave"), null!, default);
        Assert.IsType<UnauthorizedResult>(result);
    }

    [Fact]
    public async Task PrivateEntryDoesNotIssueTicketForUncontractedRouteOrMissingMember()
    {
        var options = new Microsoft.EntityFrameworkCore.DbContextOptionsBuilder<Solqaryn.Infrastructure.Persistence.AppDbContext>();
        Microsoft.EntityFrameworkCore.InMemoryDbContextOptionsExtensions.UseInMemoryDatabase(options, Guid.NewGuid().ToString());
        await using var db = new Solqaryn.Infrastructure.Persistence.AppDbContext(options.Options);
        var company = new Solqaryn.Domain.Entities.Empresa("Empresa de prueba");
        db.Set<Solqaryn.Domain.Entities.Empresa>().Add(company);
        await db.SaveChangesAsync();
        var publication = new Solqaryn.Domain.Entities.TiendaPublicacion
        { EmpresaId = company.Id, Slug = "empresa-prueba", SlugAutorizado = true, SlugPrivadoHabilitado = true };
        db.Set<Solqaryn.Domain.Entities.TiendaPublicacion>().Add(publication);
        await db.SaveChangesAsync();
        var resolver = new Solqaryn.Application.Services.TiendaDireccionResolver(
            new Solqaryn.Infrastructure.Repositories.TiendaDireccionLectura(db), TimeProvider.System);
        var tickets = new Solqaryn.Infrastructure.Services.EntradasEmpresaPublica(TimeProvider.System);
        var jwt = new Moq.Mock<Solqaryn.Application.Interfaces.IJwtService>(Moq.MockBehavior.Strict);
        var service = new Solqaryn.Infrastructure.Services.AccesoEmpresaPublicaService(db, jwt.Object, tickets, resolver);
        var slug = Solqaryn.Application.Services.ModalidadDireccionTienda.Slug;
        Assert.Null(await service.IniciarPrivadaAsync(slug, "empresa-prueba", "sin-membresia", "clave", default));
        var director = new Solqaryn.API.Controllers.TiendaDireccionController(resolver, null!, db,
            new Solqaryn.Infrastructure.Repositories.TiendaDireccionLectura(db), TimeProvider.System);
        director.ControllerContext = new ControllerContext { HttpContext = new Microsoft.AspNetCore.Http.DefaultHttpContext() };
        director.Request.QueryString = new Microsoft.AspNetCore.Http.QueryString("?modalidad=slug&direccion=empresa-prueba");
        Assert.IsType<NoContentResult>(await director.EntradaPrivada("slug", "empresa-prueba", default));
        Assert.Empty(director.HttpContext.Items);
        director.Request.QueryString = new Microsoft.AspNetCore.Http.QueryString("?modalidad=slug&direccion=empresa-prueba&empresaId=123");
        Assert.IsType<NotFoundResult>(await director.EntradaPrivada("slug", "empresa-prueba", default));
        Assert.Empty(director.HttpContext.Items);
        director.Request.QueryString = new Microsoft.AspNetCore.Http.QueryString("?modalidad=slug&direccion=empresa-prueba");
        publication.SlugPrivadoHabilitado = false;
        await db.SaveChangesAsync();
        Assert.Null(await service.IniciarPrivadaAsync(slug, "empresa-prueba", "sin-membresia", "clave", default));
        Assert.Null(await service.IniciarPrivadaAsync(slug, "Empresa-Prueba", "sin-membresia", "clave", default));
        Assert.IsType<NotFoundResult>(await director.EntradaPrivada("slug", "empresa-prueba", default));
        jwt.VerifyNoOtherCalls();
    }

    private static bool IsHttpEndpoint(MethodInfo method) =>
        method.GetCustomAttributes(inherit: true).OfType<HttpMethodAttribute>().Any();

    private static bool HasAttribute<T>(Type controller, MethodInfo method) where T : Attribute =>
        controller.GetCustomAttributes(typeof(T), inherit: true).Any() ||
        method.GetCustomAttributes(typeof(T), inherit: true).Any();
}
