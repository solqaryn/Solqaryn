using System.Security.Cryptography;
using System.Text;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Solqaryn.API.Security;
using Solqaryn.Application.Common;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>
/// Una sesión pública de la tienda A no autentica en B ni al revés.
/// Las empresas, cuentas y tokens existen solo en MySQL efímero de CI.
/// </summary>
[Trait("Category", "Integration")]
public sealed class PublicStoreAccountSessionMySqlIsolationIntegrationTests
{
    [Fact]
    public async Task TokenDeCuentaA_NuncaAutenticaEnTiendaB_NiSeCruzanPerfiles()
    {
        var root = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Se requiere MySQL efímero de CI.");
        var cs = new MySqlConnectionStringBuilder(root)
        {
            Database = "p4_store_session_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(cs, mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            int aId, bId;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var a = new Empresa("Tienda sesión A");
                var b = new Empresa("Tienda sesión B");
                setup.Set<Empresa>().AddRange(a, b);
                await setup.SaveChangesAsync();
                aId = a.Id;
                bId = b.Id;
            }

            const string tokenA = "session-test-a-token-abcdefghijklmnopqrstuvwxyz-123456789";
            const string tokenB = "session-test-b-token-abcdefghijklmnopqrstuvwxyz-123456789";

            async Task CrearCuentaSesionAsync(int empresa, string correo, string token)
            {
                var http = new DefaultHttpContext();
                http.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = empresa;
                await using var db = new AppDbContext(options,
                    tenantHttpContextAccessor: new HttpContextAccessor { HttpContext = http });
                var tipo = new TipoCliente
                {
                    Codigo = "CUENTA_P4_" + empresa,
                    Nombre = "Cuenta P4 " + empresa,
                    NombreNormalizado = "CUENTA_P4_" + empresa
                };
                db.TipoClientes.Add(tipo);
                await db.SaveChangesAsync();
                var cliente = new Cliente { Nombre = "Cuenta P4 " + empresa, TipoClienteId = tipo.Id };
                db.Clientes.Add(cliente);
                await db.SaveChangesAsync();
                var cuenta = new TiendaCuentaCliente
                {
                    ClienteId = cliente.Id,
                    Nombre = "Cuenta P4 " + empresa,
                    Correo = correo,
                    CorreoNormalizado = correo.ToLowerInvariant(),
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("ClaveCI-SoloPrueba123!", workFactor: 4),
                    Activa = true
                };
                db.TiendaCuentasCliente.Add(cuenta);
                await db.SaveChangesAsync();
                db.TiendaSesionesCliente.Add(new TiendaSesionCliente
                {
                    CuentaClienteId = cuenta.Id,
                    TokenHash = Convert.ToHexString(
                        SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant(),
                    ExpiraUtc = DateTime.UtcNow.AddHours(1)
                });
                await db.SaveChangesAsync();
            }

            await CrearCuentaSesionAsync(aId, "a@example.test", tokenA);
            await CrearCuentaSesionAsync(bId, "b@example.test", tokenB);

            var config = new ConfigurationBuilder().AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["PublicStore:EnableMultiEmpresaBinding"] = "true",
                    ["PublicStore:HostBindings:0:Host"] = "a.example.test",
                    ["PublicStore:HostBindings:0:EmpresaId"] = aId.ToString(),
                    ["PublicStore:HostBindings:1:Host"] = "b.example.test",
                    ["PublicStore:HostBindings:1:EmpresaId"] = bId.ToString()
                }).Build();
            var resolver = new ConfiguredPublicStoreHostTenantResolver(config);
            var accessor = new HttpContextAccessor();
            await using var scopedDb = new AppDbContext(options,
                tenantHttpContextAccessor: accessor);
            var status = -1;
            var middleware = new UnscopedCommercialTenantGuardMiddleware(async ctx =>
            {
                var controller = new TiendaCuentaController(
                    scopedDb, Mock.Of<ITipoClientePredeterminadoResolver>())
                {
                    ControllerContext = new ControllerContext { HttpContext = ctx }
                };
                var action = HttpMethods.IsPost(ctx.Request.Method)
                    ? await controller.Login(new TiendaCuentaLoginDto
                    {
                        Correo = ctx.Request.Host.Host == "a.example.test" ? "a@example.test" : "b@example.test",
                        Clave = "ClaveCI-SoloPrueba123!"
                    })
                    : await controller.Perfil();
                status = action switch
                {
                    OkObjectResult => 200,
                    UnauthorizedObjectResult => 401,
                    _ => throw new InvalidOperationException("Unexpected profile response.")
                };
            });

            async Task<int> PerfilDesdeHostAsync(string host, string token, bool login = false)
            {
                status = -1;
                scopedDb.ChangeTracker.Clear();
                var http = new DefaultHttpContext();
                http.Request.Method = login ? "POST" : "GET";
                http.Request.Path = login ? "/tienda/cuenta/login" : "/tienda/cuenta";
                http.Request.Host = new HostString(host);
                http.Request.Headers["X-Storefront-Session"] = token;
                http.Request.Headers["X-Empresa-Id"] = bId.ToString();
                http.Request.Headers["X-Forwarded-Host"] = "b.example.test";
                http.Response.Body = new MemoryStream();
                accessor.HttpContext = http;
                await middleware.InvokeAsync(http, scopedDb, resolver);
                return status >= 0 ? status : http.Response.StatusCode;
            }

            Assert.Equal(200, await PerfilDesdeHostAsync("a.example.test", tokenA));
            Assert.Equal(401, await PerfilDesdeHostAsync("b.example.test", tokenA));
            Assert.Equal(200, await PerfilDesdeHostAsync("b.example.test", tokenB));
            Assert.Equal(401, await PerfilDesdeHostAsync("a.example.test", tokenB));
            Assert.Equal(503, await PerfilDesdeHostAsync("host-desconocido.example.test", tokenA));

            // HTTP real sobre las rutas MVC, guard de host y MySQL efimero.
            var rootKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            const string issuer = "ci-issuer";
            const string audience = "ci-erp";
            var jwt = new CustomerPortalJwt(issuer, audience, rootKey);
            using var server = new TestServer(new WebHostBuilder()
                .ConfigureServices(services =>
                {
                    services.AddControllers().AddApplicationPart(typeof(TiendaCuentaController).Assembly);
                    services.AddHttpContextAccessor();
                    services.AddScoped(sp => new AppDbContext(options,
                        tenantHttpContextAccessor: sp.GetRequiredService<IHttpContextAccessor>()));
                    services.AddSingleton(Mock.Of<ITipoClientePredeterminadoResolver>());
                    services.AddSingleton(jwt);
                    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
                    {
                        o.TokenValidationParameters = ErpParameters();
                    });
                    services.AddAuthorization();
                    services.AddRateLimiter(o => o.AddFixedWindowLimiter("AuthLogin", limiter =>
                    {
                        limiter.PermitLimit = 100;
                        limiter.Window = TimeSpan.FromMinutes(1);
                    }));
                })
                .Configure(app =>
                {
                    app.UseRouting();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseRateLimiter();
                    app.Use(next => async context =>
                        await new UnscopedCommercialTenantGuardMiddleware(next).InvokeAsync(
                            context, context.RequestServices.GetRequiredService<AppDbContext>(), resolver));
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                }));
            using var jwtHttp = server.CreateClient();

            TokenValidationParameters ErpParameters() => new()
            {
                ValidateIssuer = true, ValidIssuer = issuer,
                ValidateAudience = true, ValidAudience = audience,
                ValidateLifetime = true, ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(rootKey)),
                ClockSkew = TimeSpan.Zero
            };

            async Task<HttpResponseMessage> SendAsync(string host, string path,
                HttpMethod method, string? opaque = null, string? bearer = null)
            {
                using var request = new HttpRequestMessage(method, path);
                request.Headers.Host = host;
                request.Headers.Add("X-Empresa-Id", bId.ToString());
                if (opaque is not null) request.Headers.Add("X-Storefront-Session", opaque);
                if (bearer is not null)
                    request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", bearer);
                return await jwtHttp.SendAsync(request);
            }

            async Task<string> ExchangeAsync(string host, string opaque)
            {
                using var response = await SendAsync(host, "/tienda/cuenta/jwt", HttpMethod.Post, opaque);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                var envelope = await response.Content.ReadFromJsonAsync<ApiResponse<TiendaCuentaSesionDto>>();
                Assert.True(envelope?.Success == true);
                Assert.NotNull(envelope!.Data);
                Assert.True(envelope.Data!.ExpiraUtc <= DateTime.UtcNow.AddMinutes(5));
                return envelope.Data.Token;
            }

            async Task CheckProfileAsync(string host, string bearer, HttpStatusCode expected,
                string? opaque = null)
            {
                using var response = await SendAsync(host, "/tienda/cuenta/jwt/perfil",
                    HttpMethod.Get, opaque, bearer);
                Assert.Equal(expected, response.StatusCode);
                if (expected == HttpStatusCode.OK)
                {
                    var envelope = await response.Content.ReadFromJsonAsync<ApiResponse<TiendaCuentaPerfilDto>>();
                    Assert.True(envelope?.Success == true);
                    Assert.Equal(host == "a.example.test" ? "a@example.test" : "b@example.test",
                        envelope!.Data!.Correo);
                    Assert.Contains("no-store", response.Headers.CacheControl!.ToString());
                }
            }

            var jwtA = await ExchangeAsync("a.example.test", tokenA);
            var jwtB = await ExchangeAsync("b.example.test", tokenB);
            using (var cross = await SendAsync("b.example.test", "/tienda/cuenta/jwt", HttpMethod.Post, tokenA))
                Assert.Equal(HttpStatusCode.Unauthorized, cross.StatusCode);
            await CheckProfileAsync("a.example.test", jwtA, HttpStatusCode.OK);
            await CheckProfileAsync("b.example.test", jwtB, HttpStatusCode.OK);
            await CheckProfileAsync("b.example.test", jwtA, HttpStatusCode.Unauthorized);
            await CheckProfileAsync("a.example.test", jwtB, HttpStatusCode.Unauthorized);
            await CheckProfileAsync("a.example.test", jwtA, HttpStatusCode.Unauthorized, tokenA);
            var segments = jwtA.Split('.');
            segments[2] = (segments[2][0] == 'A' ? "B" : "A") + segments[2][1..];
            await CheckProfileAsync("a.example.test", string.Join('.', segments), HttpStatusCode.Unauthorized);
            Assert.ThrowsAny<SecurityTokenException>(() =>
                new JwtSecurityTokenHandler().ValidateToken(jwtA, ErpParameters(), out _));
            var erp = new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
                issuer, audience, new[] { new Claim("sub", "1") }, DateTime.UtcNow,
                DateTime.UtcNow.AddMinutes(5), new SigningCredentials(
                    new SymmetricSecurityKey(Encoding.UTF8.GetBytes(rootKey)), SecurityAlgorithms.HmacSha256)));
            await CheckProfileAsync("a.example.test", erp, HttpStatusCode.Unauthorized);

            // El estado del cliente propietario cambia mientras su cuenta y
            // sesion siguen activas. La autoridad se debe releer desde MySQL.
            Assert.Equal(200, await PerfilDesdeHostAsync("a.example.test", string.Empty, login: true));
            var adminA = new DefaultHttpContext();
            adminA.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = aId;
            accessor.HttpContext = adminA;
            int sesionesAntes;
            await using (var cambio = new AppDbContext(options, tenantHttpContextAccessor: accessor))
            {
                var cuentaA = await cambio.TiendaCuentasCliente.SingleAsync(x => x.CorreoNormalizado == "a@example.test");
                var clienteA = await cambio.Clientes.SingleAsync(x => x.Id == cuentaA.ClienteId);
                Assert.True(cuentaA.Activa);
                Assert.True(clienteA.Activo);
                sesionesAntes = await cambio.TiendaSesionesCliente.CountAsync(x => x.CuentaClienteId == cuentaA.Id);
                clienteA.Activo = false;
                await cambio.SaveChangesAsync();
            }
            Assert.Equal(401, await PerfilDesdeHostAsync("a.example.test", tokenA));
            await CheckProfileAsync("a.example.test", jwtA, HttpStatusCode.Unauthorized);
            await CheckProfileAsync("b.example.test", jwtB, HttpStatusCode.OK);
            Assert.Equal(401, await PerfilDesdeHostAsync("a.example.test", string.Empty, login: true));
            Assert.Equal(200, await PerfilDesdeHostAsync("b.example.test", tokenB));
            Assert.Equal(200, await PerfilDesdeHostAsync("b.example.test", string.Empty, login: true));
            accessor.HttpContext = adminA;
            await using (var verificacion = new AppDbContext(options, tenantHttpContextAccessor: accessor))
            {
                var cuentaA = await verificacion.TiendaCuentasCliente.AsNoTracking().SingleAsync(x => x.CorreoNormalizado == "a@example.test");
                Assert.True(cuentaA.Activa);
                Assert.False(await verificacion.Clientes.Where(x => x.Id == cuentaA.ClienteId).Select(x => x.Activo).SingleAsync());
                Assert.Equal(sesionesAntes, await verificacion.TiendaSesionesCliente.CountAsync(x => x.CuentaClienteId == cuentaA.Id));
            }
            using (var logout = await SendAsync("b.example.test", "/tienda/cuenta/logout", HttpMethod.Post, tokenB))
                Assert.Equal(HttpStatusCode.OK, logout.StatusCode);
            await CheckProfileAsync("b.example.test", jwtB, HttpStatusCode.Unauthorized);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
