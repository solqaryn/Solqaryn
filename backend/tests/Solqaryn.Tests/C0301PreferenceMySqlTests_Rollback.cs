using System.Data.Common;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class C0301PreferenceMySqlTests_Rollback
{
    private const string Previous = "20261126165100_V44CaseFileOwnershipStore";
    private const string Current = "20261207062000_C0301PreferenciaEmpresaUsuario";

    [Fact]
    public async Task PopulatedDownFailsTwiceOnSameSessionWithoutLosingRowsOrReceipt()
    {
        await using var fixture = await Fixture.CreateAsync();
        var db = fixture.Db;
        await fixture.InsertPreferenceAsync();
        // Reproduce the residue left by the previous implementation as well.
        await db.Database.ExecuteSqlRawAsync("CREATE TEMPORARY TABLE C0301PreferenceEmptyGuard (N BIGINT NOT NULL CHECK (N=0));");
        var connectionId = await fixture.ScalarAsync("SELECT CONNECTION_ID();");
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var error = await Assert.ThrowsAsync<MySqlException>(() => db.Database.MigrateAsync(Previous));
            Assert.Equal(3819, error.Number);
            Assert.Equal(connectionId, await fixture.ScalarAsync("SELECT CONNECTION_ID();"));
            Assert.Equal(1L, await fixture.ScalarAsync("SELECT COUNT(*) FROM PreferenciasEmpresaUsuario;"));
            Assert.Equal(7L, await fixture.ScalarAsync("SELECT Version FROM PreferenciasEmpresaUsuario;"));
            Assert.Contains(Current, await db.Database.GetAppliedMigrationsAsync());
        }
        // Only the test's isolated preference is removed, never real/business data.
        await db.Database.ExecuteSqlRawAsync("DELETE FROM PreferenciasEmpresaUsuario WHERE UsuarioId={0} AND EmpresaId={1}",
            fixture.UserId, fixture.CompanyId);
        await fixture.DownAndUpAsync();
        Assert.Equal(connectionId, await fixture.ScalarAsync("SELECT CONNECTION_ID();"));
        Assert.Equal(1L, await fixture.ScalarAsync("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='rollback-user';"));
    }

    [Fact]
    public async Task InsertFromIndependentConnectionBetweenBarrierAndDropIsRejected()
    {
        var interceptor = new RollbackInterceptor();
        await using var fixture = await Fixture.CreateAsync(interceptor);
        interceptor.BeforeDrop = async ct =>
        {
            await using var other = new MySqlConnection(fixture.ConnectionString);
            await other.OpenAsync(ct);
            await using var command = other.CreateCommand();
            command.CommandText = """
                INSERT INTO PreferenciasEmpresaUsuario
                    (UsuarioId,EmpresaId,Version,ActualizadoUtc,ExpiraUtc,RevocadaUtc,UltimaOperacion)
                VALUES (@u,@e,1,UTC_TIMESTAMP(6),NULL,NULL,@operation);
                """;
            command.Parameters.AddWithValue("@u", fixture.UserId);
            command.Parameters.AddWithValue("@e", fixture.CompanyId);
            command.Parameters.AddWithValue("@operation", Guid.NewGuid().ToString("D"));
            var error = await Assert.ThrowsAsync<MySqlException>(async () => { await command.ExecuteNonQueryAsync(ct); });
            Assert.Equal(3819, error.Number);
        };
        interceptor.Armed = true;
        await fixture.DownAndUpAsync();
        Assert.Equal(1, interceptor.DropObserved);
        Assert.Equal(0L, await fixture.ScalarAsync("SELECT COUNT(*) FROM PreferenciasEmpresaUsuario;"));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task InterruptedDdlCanResumeOnSameSessionWithoutFalseReceipt(bool afterDrop)
    {
        var interceptor = new RollbackInterceptor { InterruptAfterDrop = afterDrop };
        await using var fixture = await Fixture.CreateAsync(interceptor);
        interceptor.Armed = true;
        interceptor.InterruptOnce = true;
        var connectionId = await fixture.ScalarAsync("SELECT CONNECTION_ID();");
        await Assert.ThrowsAsync<InterruptedRollbackException>(() => fixture.Db.Database.MigrateAsync(Previous));
        Assert.True(interceptor.Interrupted);
        Assert.Contains(Current, await fixture.Db.Database.GetAppliedMigrationsAsync());
        var tables = await fixture.ScalarAsync("""
            SELECT COUNT(*) FROM information_schema.TABLES
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PreferenciasEmpresaUsuario';
            """);
        Assert.Equal(afterDrop ? 0L : 1L, tables);
        if (!afterDrop)
        {
            var error = await Assert.ThrowsAsync<MySqlException>(() => fixture.InsertPreferenceAsync());
            Assert.Equal(3819, error.Number);
        }
        interceptor.Armed = false;
        await fixture.DownAndUpAsync();
        Assert.Equal(connectionId, await fixture.ScalarAsync("SELECT CONNECTION_ID();"));
        Assert.Equal(0L, await fixture.ScalarAsync("SELECT COUNT(*) FROM PreferenciasEmpresaUsuario;"));
    }

    private sealed class InterruptedRollbackException : Exception { }

    private sealed class RollbackInterceptor : DbCommandInterceptor
    {
        public bool Armed { get; set; }
        public bool InterruptOnce { get; set; }
        public bool InterruptAfterDrop { get; set; }
        public bool Interrupted { get; private set; }
        public int DropObserved { get; private set; }
        public Func<CancellationToken, Task>? BeforeDrop { get; set; }

        public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (!Armed) return result;
            var drop = command.CommandText.Contains("DROP TABLE PreferenciasEmpresaUsuario", StringComparison.Ordinal);
            var receipt = command.CommandText.Contains("DELETE FROM", StringComparison.OrdinalIgnoreCase)
                && command.CommandText.Contains("__EFMigrationsHistory", StringComparison.Ordinal)
                && command.CommandText.Contains(Current, StringComparison.Ordinal);
            if (drop)
            {
                DropObserved++;
                if (BeforeDrop is not null) await BeforeDrop(cancellationToken);
            }
            if (InterruptOnce && (InterruptAfterDrop ? receipt : drop))
            {
                InterruptOnce = false;
                Interrupted = true;
                throw new InterruptedRollbackException();
            }
            return result;
        }
    }

    private sealed class Fixture : IAsyncDisposable
    {
        public required AppDbContext Db { get; init; }
        public required string ConnectionString { get; init; }
        public int UserId { get; private set; }
        public int CompanyId { get; private set; }

        public static async Task<Fixture> CreateAsync(RollbackInterceptor? interceptor = null)
        {
            var connection = new MySqlConnectionStringBuilder(
                Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
                ?? throw new InvalidOperationException("Ephemeral MySQL required."));
            if (connection.Server is not ("127.0.0.1" or "localhost") || connection.Port != 3306)
                throw new InvalidOperationException("Only isolated localhost MySQL allowed.");
            connection.Database = "v44_c0301_down_" + Guid.NewGuid().ToString("N");
            var builder = new DbContextOptionsBuilder<AppDbContext>()
                .UseMySQL(connection.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"));
            if (interceptor is not null) builder.AddInterceptors(interceptor);
            var fixture = new Fixture { Db = new AppDbContext(builder.Options), ConnectionString = connection.ConnectionString };
            try
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(fixture.Db, historicalRollbackFixture: true);
                await fixture.Db.Database.OpenConnectionAsync();
                var company = new Empresa("Rollback fixture");
                fixture.Db.Set<Empresa>().Add(company);
                await fixture.Db.SaveChangesAsync();
                var role = new Rol { Nombre="Rollback", NombreNormalizado="ROLLBACK_FIXTURE",
                    Ambito=AmbitoAutorizacion.Empresa, EmpresaId=company.Id, Activo=true };
                fixture.Db.Roles.Add(role);
                await fixture.Db.SaveChangesAsync();
                var user = new Usuario { NombreUsuario="rollback-user", NombreCompleto="Rollback fixture",
                    PasswordHash="fixture-no-login", RolId=role.Id, Activo=true };
                fixture.Db.Usuarios.Add(user);
                await fixture.Db.SaveChangesAsync();
                fixture.Db.UsuarioEmpresas.Add(new UsuarioEmpresa(user.Id, company.Id, role.Id));
                await fixture.Db.SaveChangesAsync();
                fixture.UserId = user.Id;
                fixture.CompanyId = company.Id;
                return fixture;
            }
            catch
            {
                await fixture.DisposeAsync();
                throw;
            }
        }

        public Task InsertPreferenceAsync() => Db.Database.ExecuteSqlRawAsync("""
            INSERT INTO PreferenciasEmpresaUsuario
                (UsuarioId,EmpresaId,Version,ActualizadoUtc,ExpiraUtc,RevocadaUtc,UltimaOperacion)
            VALUES ({0},{1},7,UTC_TIMESTAMP(6),NULL,NULL,{2});
            """, UserId, CompanyId, Guid.NewGuid().ToString("D"));

        public async Task<long> ScalarAsync(string sql)
        {
            await using var command = Db.Database.GetDbConnection().CreateCommand();
            command.CommandText = sql;
            return Convert.ToInt64(await command.ExecuteScalarAsync(), CultureInfo.InvariantCulture);
        }

        public async Task DownAndUpAsync()
        {
            await Db.Database.MigrateAsync(Previous);
            Assert.DoesNotContain(Current, await Db.Database.GetAppliedMigrationsAsync());
            Assert.Equal(0L, await ScalarAsync("""
                SELECT COUNT(*) FROM information_schema.TABLES
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PreferenciasEmpresaUsuario';
                """));
            await Db.Database.MigrateAsync();
            Assert.Contains(Current, await Db.Database.GetAppliedMigrationsAsync());
            Assert.Empty(await Db.Database.GetPendingMigrationsAsync());
        }

        public async ValueTask DisposeAsync()
        {
            try { await Db.Database.EnsureDeletedAsync(); }
            finally { await Db.DisposeAsync(); }
        }
    }
}
