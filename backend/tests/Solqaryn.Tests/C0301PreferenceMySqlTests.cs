using System.Data.Common;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class C0301PreferenceMySqlTests
{
    [Fact]
    public async Task SignedHttpMySql_PersonalHint_Revocation_Concurrency_Expiry_Rollback()
    {
        var origin = new MySqlConnectionStringBuilder(
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL required."));
        if (origin.Server is not ("127.0.0.1" or "localhost") || origin.Port != 3306)
            throw new InvalidOperationException("Only isolated localhost MySQL allowed.");
        origin.Database = "v44_c0301_preference_" + Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(origin.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup = new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup, historicalRollbackFixture: true);
            await setup.Database.MigrateAsync("20261126165100_V44CaseFileOwnershipStore");
            Assert.Contains("20261207062000_C0301PreferenciaEmpresaUsuario", await setup.Database.GetPendingMigrationsAsync());
            await setup.Database.MigrateAsync();
            Assert.Empty(await setup.Database.GetPendingMigrationsAsync());

            var a = new Empresa("Preferencia A"); var b = new Empresa("Preferencia B");
            setup.Set<Empresa>().AddRange(a,b);
            await setup.SaveChangesAsync();
            var roleA = new Rol { Nombre="Preferencia A", NombreNormalizado="PREFERENCE_A",
                Ambito=AmbitoAutorizacion.Empresa, EmpresaId=a.Id, Activo=true };
            var roleB = new Rol { Nombre="Preferencia B", NombreNormalizado="PREFERENCE_B",
                Ambito=AmbitoAutorizacion.Empresa, EmpresaId=b.Id, Activo=true };
            setup.Roles.AddRange(roleA,roleB); await setup.SaveChangesAsync();
            var u1 = new Usuario { NombreUsuario="pref-u1", NombreCompleto="Fixture 1",
                PasswordHash="fixture-no-login", RolId=roleA.Id, Activo=true };
            var u2 = new Usuario { NombreUsuario="pref-u2", NombreCompleto="Fixture 2",
                PasswordHash="fixture-no-login", RolId=roleB.Id, Activo=true };
            setup.Usuarios.AddRange(u1,u2); await setup.SaveChangesAsync();
            setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(u1.Id,a.Id,roleA.Id),
                new UsuarioEmpresa(u1.Id,b.Id,roleB.Id), new UsuarioEmpresa(u2.Id,b.Id,roleB.Id));
            await setup.SaveChangesAsync();

            var key = new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(32));
            const string issuer = "c0301-preference-fixture";
            const string audience = "c0301-preference-client";
            using var host = await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddRouting();
                    services.AddControllers().AddApplicationPart(typeof(TenantPreferenceController).Assembly);
                    services.AddHttpContextAccessor();
                    services.AddDbContext<AppDbContext>(o => o.UseMySQL(origin.ConnectionString,
                        x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")));
                    services.AddScoped<ICurrentUserService, CurrentUserService>();
                    services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                    services.AddScoped<IC0301PreferenciaEmpresaService, C0301PreferenciaEmpresaService>();
                    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
                    {
                        o.MapInboundClaims = false;
                        o.TokenValidationParameters = new TokenValidationParameters
                        {
                            ValidateIssuer=true, ValidIssuer=issuer, ValidateAudience=true, ValidAudience=audience,
                            ValidateIssuerSigningKey=true, IssuerSigningKey=key, ValidateLifetime=true,
                            RequireExpirationTime=true, RequireSignedTokens=true, ClockSkew=TimeSpan.Zero
                        };
                    });
                    services.AddAuthorization();
                    // The real controller requires AuthLogin, as in API Program.cs.
                    services.AddRateLimiter(o => o.AddFixedWindowLimiter("AuthLogin", limit =>
                    {
                        limit.PermitLimit = 60;
                        limit.Window = TimeSpan.FromMinutes(1);
                        limit.QueueLimit = 0;
                        limit.AutoReplenishment = true;
                    }));
                }).Configure(app =>
                {
                    app.UseRouting(); app.UseRateLimiter(); app.UseAuthentication(); app.UseAuthorization();
                    app.UseEndpoints(endpoints => endpoints.MapControllers());
                })).StartAsync();
            using var client = host.GetTestClient();
            string Token(Usuario user, bool forged = false, bool expired = false) =>
                new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(issuer,audience,
                    new[] {new Claim("id",user.Id.ToString(System.Globalization.CultureInfo.InvariantCulture)),
                        new Claim("rolId",user.RolId.ToString(System.Globalization.CultureInfo.InvariantCulture))},
                    DateTime.UtcNow.AddMinutes(-10), DateTime.UtcNow.AddMinutes(expired ? -1 : 10),
                    new SigningCredentials(forged ? new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(32)) : key,
                        SecurityAlgorithms.HmacSha256)));
            async Task<HttpResponseMessage> Send(string route, string token, PreferenciaEmpresaSeleccion? selection = null)
            {
                using var req = new HttpRequestMessage(HttpMethod.Post,"/tenant-context/preferencia/" + route);
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer",token);
                if (selection is not null) req.Content = JsonContent.Create(selection);
                return await client.SendAsync(req);
            }
            async Task<PreferenciaEmpresaResultado> Ok(string route, Usuario user, PreferenciaEmpresaSeleccion? selection = null)
            {
                using var res = await Send(route,Token(user),selection);
                Assert.Equal(HttpStatusCode.OK,res.StatusCode);
                return Assert.IsType<PreferenciaEmpresaResultado>(await res.Content.ReadFromJsonAsync<PreferenciaEmpresaResultado>());
            }
            Assert.Equal(HttpStatusCode.Unauthorized,(await Send("resolver",Token(u1,forged:true))).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized,(await Send("resolver",Token(u1,expired:true))).StatusCode);
            Assert.Null((await Ok("resolver",u1)).EmpresaId);
            var first = new PreferenciaEmpresaSeleccion(b.Id,null,Guid.NewGuid());
            Assert.Equal(1L,(await Ok("recordar",u1,first)).Version);
            Assert.Equal(1L,(await Ok("recordar",u1,first)).Version);
            Assert.Equal(b.Id,(await Ok("resolver",u1)).EmpresaId);
            Assert.Null((await Ok("resolver",u2)).EmpresaId);
            Assert.Equal(HttpStatusCode.Forbidden,(await Send("recordar",Token(u2),
                new PreferenciaEmpresaSeleccion(a.Id,null,Guid.NewGuid()))).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict,(await Send("recordar",Token(u1),
                new PreferenciaEmpresaSeleccion(a.Id,null,Guid.NewGuid()))).StatusCode);

            // Two independent HTTP scopes compete for the same version.
            var rivals = await Task.WhenAll(
                Send("recordar",Token(u1),new PreferenciaEmpresaSeleccion(a.Id,1,Guid.NewGuid())),
                Send("recordar",Token(u1),new PreferenciaEmpresaSeleccion(b.Id,1,Guid.NewGuid())));
            Assert.Single(rivals.Where(x => x.StatusCode == HttpStatusCode.OK));
            Assert.Single(rivals.Where(x => x.StatusCode == HttpStatusCode.Conflict));
            var winner = await Ok("resolver",u1);
            Assert.Equal(2L,winner.Version);
            Assert.Equal(3L,(await Ok("recordar",u1,new PreferenciaEmpresaSeleccion(b.Id,2,Guid.NewGuid()))).Version);

            async Task ChangeMembership(bool active)
            {
                // Exercise the same repository/EF writer used by
                // UsuarioService.CambiarEstadoEmpresaAsync, not a synthetic SQL toggle.
                await using var db = new AppDbContext(options);
                var repository = new UsuarioRepository(db);
                var membership = Assert.IsType<UsuarioEmpresa>(await repository.GetEmpresaAsync(u1.Id,b.Id));
                if (active) membership.Activar(); else membership.Desactivar();
                membership.FechaActualizacion = DateTime.UtcNow;
                repository.UpdateEmpresa(membership);
                Assert.True(await repository.SaveChangesAsync());
            }

            // Database-enforced failure after attempting an update: prior version survives.
            await setup.Database.ExecuteSqlRawAsync("""
                CREATE TRIGGER C0301PreferenceFixtureFail BEFORE UPDATE ON PreferenciasEmpresaUsuario
                FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='fixture rollback'
                """);
            try
            {
                Assert.Equal(HttpStatusCode.ServiceUnavailable,(await Send("recordar",Token(u1),
                    new PreferenciaEmpresaSeleccion(a.Id,3,Guid.NewGuid()))).StatusCode);
                Assert.Equal(3L,(await Ok("resolver",u1)).Version);
                Assert.Equal(b.Id,(await Ok("resolver",u1)).EmpresaId);
                // A failed invalidation must also roll back the membership revocation.
                await Assert.ThrowsAnyAsync<DbException>(() => ChangeMembership(false));
                await using var verify = new AppDbContext(options);
                Assert.True(await verify.UsuarioEmpresas.AsNoTracking().AnyAsync(m =>
                    m.UsuarioId == u1.Id && m.EmpresaId == b.Id && m.Activa));
                Assert.Equal(3L,(await Ok("resolver",u1)).Version);
                Assert.Equal(b.Id,(await Ok("resolver",u1)).EmpresaId);
            }
            finally { await setup.Database.ExecuteSqlRawAsync("DROP TRIGGER C0301PreferenceFixtureFail"); }

            // Revocation followed by reactivation with NO intervening hint read.
            await ChangeMembership(false);
            await ChangeMembership(true);
            var revoked = await Ok("resolver",u1);
            Assert.Null(revoked.EmpresaId); Assert.Equal(4L,revoked.Version);
            Assert.Null((await Ok("resolver",u2)).EmpresaId);
            // A new explicit selection is permitted only after live authority checks.
            Assert.Equal(5L,(await Ok("recordar",u1,new PreferenciaEmpresaSeleccion(b.Id,4,Guid.NewGuid()))).Version);
            await ChangeMembership(false);
            Assert.Equal(HttpStatusCode.Forbidden,(await Send("recordar",Token(u1),
                new PreferenciaEmpresaSeleccion(b.Id,6,Guid.NewGuid()))).StatusCode);
            Assert.Equal(7L,(await Ok("recordar",u1,new PreferenciaEmpresaSeleccion(a.Id,6,Guid.NewGuid()))).Version);
            await setup.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE PreferenciasEmpresaUsuario SET ExpiraUtc=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE UsuarioId={u1.Id}");
            var expired = await Ok("resolver",u1);
            Assert.Null(expired.EmpresaId); Assert.Equal(8L,expired.Version);
            Assert.Null((await Ok("resolver",u2)).EmpresaId);
        }
        finally { await setup.Database.EnsureDeletedAsync(); }
    }
}
