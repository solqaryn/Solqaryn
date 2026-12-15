using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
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
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

/// <summary>
/// C02-01.M06.04: isolated MySQL 8.4 and signed JWT HTTP rehearsal of
/// reversible membership deactivation. No production data or grants changed.
/// </summary>
[Trait("Category", "Integration")]
public sealed class C0201M0604NonDestructiveMembershipTests
{
    private const string Issuer = "c0201-m0604-ci-issuer";
    private const string Audience = "c0201-m0604-ci-audience";
    private static readonly SymmetricSecurityKey Key = new(
        Encoding.UTF8.GetBytes("c0201-m0604-ephemeral-signed-token-key-2026-never-production"));

    private sealed class VerifiedHttpCurrentUser(IHttpContextAccessor access) : ICurrentUserService
    {
        public bool EstaAutenticado =>
            access.HttpContext?.User.Identity?.IsAuthenticated == true;
        public int? UsuarioId => int.TryParse(
            access.HttpContext?.User.FindFirst("id")?.Value, out var id) ? id : null;
        public string? NombreUsuario => null;
        public string? NombreCompleto => null;
        public int? RolId => null; // Never trust this JWT claim as an authority.
        public bool EsAdministrador => false;
    }

    [Fact]
    public async Task SignedJwtMembershipDeactivationAndRestorationPreserveBothTenants()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var source = new MySqlConnectionStringBuilder(raw);
        if (source.Server is not ("127.0.0.1" or "localhost") ||
            source.Port != 3306 || source.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");

        var isolated = new MySqlConnectionStringBuilder(raw)
        {
            Database = "c0201_m0604_" + Guid.NewGuid().ToString("N")
        }.ConnectionString;
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated,
                m => m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;

        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);

            var a = new Empresa("C0201 M0604 Tenant A");
            var b = new Empresa("C0201 M0604 Tenant B");
            db.Set<Empresa>().AddRange(a, b);
            await db.SaveChangesAsync();
            var roleA = new Rol
            {
                Nombre = "C0201 M0604 role A", NombreNormalizado = "M0604_A",
                EmpresaId = a.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            var roleB = new Rol
            {
                Nombre = "C0201 M0604 role B", NombreNormalizado = "M0604_B",
                EmpresaId = b.Id, Ambito = AmbitoAutorizacion.Empresa, Activo = true
            };
            db.Roles.AddRange(roleA, roleB);
            await db.SaveChangesAsync();
            var user = new Usuario
            {
                NombreUsuario = "m0604_" + Guid.NewGuid().ToString("N")[..12],
                NombreCompleto = "Isolated integration actor",
                PasswordHash = "never-a-real-password", RolId = roleA.Id,
                Activo = true
            };
            db.Usuarios.Add(user);
            await db.SaveChangesAsync();
            db.UsuarioEmpresas.AddRange(
                new UsuarioEmpresa(user.Id, a.Id, roleA.Id),
                new UsuarioEmpresa(user.Id, b.Id, roleB.Id));
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            using var host = await new HostBuilder()
                .ConfigureWebHost(web => web.UseTestServer()
                    .ConfigureServices(services =>
                    {
                        services.AddDbContext<AppDbContext>(o =>
                            o.UseMySQL(isolated, m =>
                                m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")));
                        services.AddHttpContextAccessor();
                        services.AddScoped<ICurrentUserService, VerifiedHttpCurrentUser>();
                        services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
                        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                            .AddJwtBearer(o => o.TokenValidationParameters =
                                new TokenValidationParameters
                                {
                                    ValidateIssuer = true, ValidateAudience = true,
                                    ValidateLifetime = true,
                                    ValidateIssuerSigningKey = true,
                                    ValidIssuer = Issuer, ValidAudience = Audience,
                                    IssuerSigningKey = Key, ClockSkew = TimeSpan.Zero
                                });
                        services.AddAuthorization();
                        services.AddControllers().AddApplicationPart(
                            typeof(TenantContextController).Assembly);
                    })
                    .Configure(app =>
                    {
                        app.UseRouting();
                        app.UseAuthentication();
                        app.UseAuthorization();
                        app.UseEndpoints(routes => routes.MapControllers());
                    }))
                .StartAsync();
            using var client = host.GetTestClient();

            // Verify the live HTTP authorization with the same signed JWT
            // across all three states. A must remain authorized throughout.
            using (var anonymous = await client.GetAsync("/tenant-context/" + a.Id))
                Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
            var signed = Sign(user.Id, roleA.Id);
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Bearer", signed);

            async Task AssertAllowed(int empresaId, int rolId)
            {
                using var response = await client.GetAsync("/tenant-context/" + empresaId);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                var data = json.RootElement.GetProperty("data");
                Assert.Equal(user.Id, data.GetProperty("usuarioId").GetInt32());
                Assert.Equal(empresaId, data.GetProperty("empresaId").GetInt32());
                Assert.Equal(rolId, data.GetProperty("rolId").GetInt32());
            }

            async Task AssertPhysicalState(bool activeB)
            {
                await using var fresh = new AppDbContext(options);
                var rows = await fresh.UsuarioEmpresas.AsNoTracking()
                    .Where(x => x.UsuarioId == user.Id).ToListAsync();
                Assert.Equal(2, rows.Count);
                var actualA = Assert.Single(rows.Where(x => x.EmpresaId == a.Id));
                var actualB = Assert.Single(rows.Where(x => x.EmpresaId == b.Id));
                Assert.Equal(roleA.Id, actualA.RolId);
                Assert.Equal(roleB.Id, actualB.RolId);
                Assert.True(actualA.Activa);
                Assert.Equal(activeB, actualB.Activa);
                Assert.Equal(2, await fresh.Set<Empresa>().CountAsync(x => x.Id == a.Id || x.Id == b.Id));
                Assert.True(await fresh.Usuarios.AnyAsync(x => x.Id == user.Id && x.Activo));
            }

            var originalRows = await db.UsuarioEmpresas.AsNoTracking()
                .Where(x => x.UsuarioId == user.Id).ToListAsync();
            var originalA = Assert.Single(originalRows.Where(x => x.EmpresaId == a.Id));
            var originalB = Assert.Single(originalRows.Where(x => x.EmpresaId == b.Id));
            await AssertAllowed(a.Id, roleA.Id);
            await AssertAllowed(b.Id, roleB.Id);
            await AssertPhysicalState(true);

            // Actual domain transition, persisted in MySQL. No membership DELETE.
            var memberB = await db.UsuarioEmpresas.SingleAsync(x =>
                x.UsuarioId == user.Id && x.EmpresaId == b.Id);
            memberB.Desactivar();
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            await AssertPhysicalState(false);
            await AssertAllowed(a.Id, roleA.Id);
            client.DefaultRequestHeaders.TryAddWithoutValidation("X-Empresa-Id", b.Id.ToString());
            using (var denied = await client.GetAsync("/tenant-context/" + b.Id))
            {
                Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
                Assert.DoesNotContain(b.Nombre, await denied.Content.ReadAsStringAsync(),
                    StringComparison.OrdinalIgnoreCase);
            }
            using (var list = await client.GetAsync("/tenant-context/empresas"))
            {
                Assert.Equal(HttpStatusCode.OK, list.StatusCode);
                using var json = JsonDocument.Parse(await list.Content.ReadAsStringAsync());
                var companies = json.RootElement.GetProperty("data").EnumerateArray().ToArray();
                Assert.Single(companies);
                Assert.Equal(a.Id, companies[0].GetProperty("empresaId").GetInt32());
            }
            client.DefaultRequestHeaders.Remove("X-Empresa-Id");

            // Explicit authorized fixture rollback: reactivate the SAME row,
            // not a replacement membership and not a bypass of current checks.
            memberB = await db.UsuarioEmpresas.SingleAsync(x =>
                x.UsuarioId == user.Id && x.EmpresaId == b.Id);
            memberB.Activar();
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            await AssertPhysicalState(true);
            await AssertAllowed(a.Id, roleA.Id);
            await AssertAllowed(b.Id, roleB.Id);
            await using var restored = new AppDbContext(options);
            var restoredRows = await restored.UsuarioEmpresas.AsNoTracking()
                .Where(x => x.UsuarioId == user.Id).ToListAsync();
            Assert.Equal(originalA.Id, Assert.Single(restoredRows.Where(x => x.EmpresaId == a.Id)).Id);
            Assert.Equal(originalB.Id, Assert.Single(restoredRows.Where(x => x.EmpresaId == b.Id)).Id);

            // Restoration does not grant a foreign actor or tampered JWT.
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
                "Bearer", Sign(user.Id + 100000, roleA.Id));
            using (var foreign = await client.GetAsync("/tenant-context/" + b.Id))
                Assert.Equal(HttpStatusCode.Forbidden, foreign.StatusCode);
            var parts = signed.Split('.');
            parts[2] = (parts[2][0] == 'A' ? "B" : "A") + parts[2][1..];
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
                "Bearer", string.Join(".", parts));
            using (var forged = await client.GetAsync("/tenant-context/" + b.Id))
                Assert.Equal(HttpStatusCode.Unauthorized, forged.StatusCode);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private static string Sign(int id, int baseRoleId)
    {
        var jwt = new JwtSecurityToken(
            issuer: Issuer, audience: Audience,
            claims:
            [
                new Claim("id", id.ToString()),
                new Claim("rolId", baseRoleId.ToString(System.Globalization.CultureInfo.InvariantCulture)),
                new Claim("esAdministrador", "true")
            ],
            notBefore: DateTime.UtcNow.AddMinutes(-1),
            expires: DateTime.UtcNow.AddMinutes(15),
            signingCredentials: new SigningCredentials(Key,
                SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }
}
