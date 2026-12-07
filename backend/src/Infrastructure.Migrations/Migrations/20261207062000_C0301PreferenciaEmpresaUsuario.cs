using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

#nullable disable

namespace Solqaryn.Infrastructure.Migrations.Oracle;

/// <summary>Personal selection only; no tenant authority, role, token, seed or backfill.</summary>
[DbContext(typeof(AppDbContext))]
[Migration("20261207062000_C0301PreferenciaEmpresaUsuario")]
public sealed class C0301PreferenciaEmpresaUsuario : Migration
{
    private const string CreateStoreSql = """
        CREATE TABLE PreferenciasEmpresaUsuario (
            UsuarioId INT NOT NULL,
            EmpresaId INT NOT NULL,
            Version BIGINT NOT NULL,
            ActualizadoUtc DATETIME(6) NOT NULL,
            ExpiraUtc DATETIME(6) NULL,
            RevocadaUtc DATETIME(6) NULL,
            UltimaOperacion CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            PRIMARY KEY (UsuarioId),
            KEY IX_PreferenciasEmpresaUsuario_Empresa (EmpresaId),
            CONSTRAINT FK_PreferenciasEmpresaUsuario_Usuario FOREIGN KEY (UsuarioId)
                REFERENCES Usuarios (Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PreferenciasEmpresaUsuario_Empresa FOREIGN KEY (EmpresaId)
                REFERENCES Empresas (Id) ON DELETE RESTRICT,
            CONSTRAINT CK_PreferenciasEmpresaUsuario_Positive CHECK (UsuarioId > 0 AND EmpresaId > 0 AND Version > 0)
        ) ENGINE=InnoDB;
        """;

    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(CreateStoreSql);

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // MySQL DDL commits implicitly. A count followed by DROP is not exclusion.
        // Recreate only an absent, EMPTY store after a crash between DROP and EF's
        // history update. IF NOT EXISTS never replaces a surviving populated store.
        migrationBuilder.Sql(CreateStoreSql.Replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ",
            StringComparison.Ordinal), suppressTransaction: true);
        migrationBuilder.Sql("SET SESSION check_constraint_checks=ON;", suppressTransaction: true);

        // ALTER atomically validates existing rows and installs a durable barrier.
        // UsuarioId is NOT NULL, so no row can satisfy this condition. A populated
        // store rejects ALTER without changing data; subsequent INSERTs are rejected
        // until DROP. An unnamed CHECK receives a unique server-generated name, so
        // retrying after a successful ALTER can add another barrier safely.
        migrationBuilder.Sql("""
            ALTER TABLE PreferenciasEmpresaUsuario
                ADD CHECK (UsuarioId < 0 AND UsuarioId >= 0) ENFORCED;
            """, suppressTransaction: true);
        migrationBuilder.Sql("DROP TABLE PreferenciasEmpresaUsuario;", suppressTransaction: true);
        // Clean up the legacy session-only guard on connections used by an old Down.
        migrationBuilder.Sql("DROP TEMPORARY TABLE IF EXISTS C0301PreferenceEmptyGuard;", suppressTransaction: true);
    }
}
