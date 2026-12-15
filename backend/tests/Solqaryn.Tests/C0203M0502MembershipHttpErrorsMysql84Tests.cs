using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.API.Security;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>
/// C02-03.M05.02: actual controller, signed JWT, live platform grant,
/// real isolated Oracle EF/MySQL and production exception middleware.
/// The 429 is produced by ASP.NET rate limiting in a test host; the
/// production AuthLogin policy is not attached to the membership route.
/// No production route, policy, grant or database is modified.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C0203M0502MembershipHttpErrorsMysql84Tests
{
    [Fact]
    public async Task ControllerDtoAndServerErrorsRemainScopedAndRecover()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") ||
            origin.Port != 3306 || origin.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        origin.Database = "c0203_m0502_" + Guid.NewGuid().ToString("N");
        var connection = origin.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(connection, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var key = new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(32));
        const string issuer = "c0203-m0502-fixture";
        const string audience = "c0203-m0502-http";
        const string globalName = "c0203-global-fixture";
        const string nameA = "c0203-member-a-fixture";
        const string nameB = "c0203-member-b-fixture";
        await using var db = new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await db.Database.OpenConnectionAsync();
            await using (var query = db.Database.GetDbConnection().CreateCommand())
            {
                query.CommandText = "SELECT VERSION()";
                Assert.StartsWith("8.4.", Convert.ToString(await query.ExecuteScalarAsync()));
            }
            await db.Database.CloseConnectionAsync();
            var a = new Empresa("C0203 M0502 A");
            var b = new Empresa("C0203 M0502 B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var globalRole = new Rol { Nombre = "C0203 global", NombreNormalizado = "C0203_GLOBAL",
                Ambito = AmbitoAutorizacion.Plataforma, EsSistema = true, EsAdministrador = true, Activo = true };
            var roleA = new Rol { Nombre = "C0203 A", NombreNormalizado = "C0203_A",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = a.Id, EsAdministrador = true, Activo = true };
            var roleB = new Rol { Nombre = "C0203 B", NombreNormalizado = "C0203_B",
                Ambito = AmbitoAutorizacion.Empresa, EmpresaId = b.Id, EsAdministrador = true, Activo = true };
            db.Roles.AddRange(globalRole, roleA, roleB);
            await db.SaveChangesAsync();
            Usuario NewUser(string name, int role) => new()
            {
                NombreUsuario = name, NombreCompleto = name, RolId = role,
                PasswordHash = "fixture-not-authenticable", Activo = true
            };
            var global = NewUser(globalName, roleA.Id);
            var memberA = NewUser(nameA, roleA.Id);
            var memberB = NewUser(nameB, roleB.Id);
            db.Usuarios.AddRange(global, memberA, memberB);
            await db.SaveChangesAsync();
            var grant = new UsuarioRolPlataforma(global.Id, globalRole.Id);
            db.Set<UsuarioRolPlataforma>().Add(grant);
            db.Set<UsuarioEmpresa>().AddRange(new UsuarioEmpresa(memberA.Id, a.Id, roleA.Id),
                new UsuarioEmpresa(memberB.Id, b.Id, roleB.Id));
            await db.SaveChangesAsync();

            string Token(Usuario user, SecurityKey? signingKey = null) =>
                new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
                    issuer, audience, new[] { new Claim("id", user.Id.ToString()),
                        new Claim("nombreUsuario", user.NombreUsuario),
                        new Claim("rolId", "999999"), new Claim("esAdministrador", "true") },
                    expires: DateTime.UtcNow.AddMinutes(10),
                    signingCredentials: new SigningCredentials(signingKey ?? key, SecurityAlgorithms.HmacSha256)));

            Task<IHost> StartAsync(bool limited = false) => new HostBuilder()
                .ConfigureWebHost(web => web.UseTestServer().ConfigureServices(services =>
                {
                    services.AddHttpContextAccessor();
                    services.AddDbContext<AppDbContext>(o => o.UseMySQL(connection,
                        x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")));
                    services.AddScoped<ICurrentUserService, CurrentUserService>();
                    services.AddScoped<IPlataformaScopeService, PlataformaScopeService>();
                    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                        .AddJwtBearer(o => o.TokenValidationParameters = new TokenValidationParameters
                        {
                            ValidateIssuer = true, ValidateAudience = true, ValidateLifetime = true,
                            ValidateIssuerSigningKey = true, ValidIssuer = issuer, ValidAudience = audience,
                            IssuerSigningKey = key, ClockSkew = TimeSpan.Zero
                        });
                    services.AddAuthorization();
                    services.AddControllers().AddApplicationPart(typeof(PlataformaGestionMvpController).Assembly);
                    if (limited)
                        services.AddRateLimiter(o =>
                        {
                            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                            o.OnRejected = async (context, ct) =>
                            {
                                context.HttpContext.Response.ContentType = "application/json";
                                await context.HttpContext.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(
                                    "Demasiados intentos de acceso. Espera un minuto e intenta nuevamente."), ct);
                            };
                            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(_ =>
                                RateLimitPartition.GetFixedWindowLimiter("isolated-contract-probe", _ =>
                                    new FixedWindowRateLimiterOptions
                                    {
                                        PermitLimit = 1, QueueLimit = 0,
                                        Window = TimeSpan.FromMinutes(1), AutoReplenishment = true
                                    }));
                        });
                }).Configure(app =>
                {
                    app.UseRouting();
                    app.UseMiddleware<ExceptionHandlingMiddleware>();
                    if (limited) app.UseRateLimiter();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseEndpoints(routes => routes.MapControllers());
                })).StartAsync();

            async Task<HttpResponseMessage> Read(HttpClient client, int empresa, string? token, int header)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get,
                    $"/plataforma/gestion/empresas/{empresa}/membresias");
                if (token is not null)
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                request.Headers.Add("X-Empresa-Id", header.ToString());
                return await client.SendAsync(request);
            }
            async Task Positive(HttpClient client, int empresa, string expected, string other, int header)
            {
                using var response = await Read(client, empresa, Token(global), header);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                Assert.True(response.Headers.CacheControl?.NoStore);
                var body = await response.Content.ReadAsStringAsync();
                using var json = JsonDocument.Parse(body);
                Assert.True(json.RootElement.GetProperty("success").GetBoolean());
                var row = Assert.Single(json.RootElement.GetProperty("data").EnumerateArray());
                Assert.Equal(expected, row.GetProperty("nombreUsuario").GetString());
                Assert.DoesNotContain(other, body, StringComparison.OrdinalIgnoreCase);
            }
            async Task Negative(HttpResponseMessage response, HttpStatusCode expected)
            {
                using (response)
                {
                    Assert.Equal(expected, response.StatusCode);
                    var body = await response.Content.ReadAsStringAsync();
                    Assert.DoesNotContain(nameA, body, StringComparison.OrdinalIgnoreCase);
                    Assert.DoesNotContain(nameB, body, StringComparison.OrdinalIgnoreCase);
                    Assert.DoesNotContain(globalName, body, StringComparison.OrdinalIgnoreCase);
                    Assert.DoesNotContain("UsuarioEmpresas", body, StringComparison.OrdinalIgnoreCase);
                    Assert.DoesNotContain(origin.Database, body, StringComparison.OrdinalIgnoreCase);
                    if (expected is HttpStatusCode.InternalServerError or HttpStatusCode.TooManyRequests)
                    {
                        using var json = JsonDocument.Parse(body);
                        Assert.False(json.RootElement.GetProperty("success").GetBoolean());
                        Assert.False(string.IsNullOrWhiteSpace(json.RootElement.GetProperty("message").GetString()));
                    }
                }
            }

            using var host = await StartAsync();
            using var client = host.GetTestClient();
            await Positive(client, a.Id, nameA, nameB, b.Id);
            await Positive(client, b.Id, nameB, nameA, a.Id);
            await Negative(await Read(client, a.Id, null, b.Id), HttpStatusCode.Unauthorized);
            await Negative(await Read(client, a.Id, Token(global, new SymmetricSecurityKey(
                RandomNumberGenerator.GetBytes(32))), b.Id), HttpStatusCode.Unauthorized);
            await Negative(await Read(client, b.Id, Token(memberA), a.Id), HttpStatusCode.Forbidden);

            // Real MySQL query failure confined to the uniquely created schema.
            // Restoring the table is mandatory even if the HTTP assertion fails.
            await db.Database.ExecuteSqlRawAsync("RENAME TABLE UsuarioEmpresas TO C0203M0502Temporary");
            try
            {
                await Negative(await Read(client, a.Id, Token(global), b.Id),
                    HttpStatusCode.InternalServerError);
            }
            finally
            {
                await db.Database.ExecuteSqlRawAsync("RENAME TABLE C0203M0502Temporary TO UsuarioEmpresas");
            }
            await Positive(client, a.Id, nameA, nameB, b.Id);
            await Positive(client, b.Id, nameB, nameA, a.Id);

            // Test-host policy only: a real middleware-generated 429, not an
            // intercepted client response or proof of a production route policy.
            using (var limited = await StartAsync(limited: true))
            using (var limitedClient = limited.GetTestClient())
            {
                await Positive(limitedClient, a.Id, nameA, nameB, b.Id);
                var audits = await db.Set<RegistroAuditoria>().IgnoreQueryFilters().CountAsync();
                await Negative(await Read(limitedClient, b.Id, Token(global), a.Id),
                    HttpStatusCode.TooManyRequests);
                Assert.Equal(audits, await db.Set<RegistroAuditoria>().IgnoreQueryFilters().CountAsync());
            }
            grant.Desactivar();
            await db.SaveChangesAsync();
            await Negative(await Read(client, a.Id, Token(global), b.Id), HttpStatusCode.Forbidden);
            await Negative(await Read(client, b.Id, Token(global), a.Id), HttpStatusCode.Forbidden);
            Assert.Equal(2, await db.Set<UsuarioEmpresa>().IgnoreQueryFilters()
                .CountAsync(m => m.EmpresaId == a.Id || m.EmpresaId == b.Id));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
