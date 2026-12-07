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
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""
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
            """);

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // MySQL DDL commits implicitly. Refuse a destructive downgrade of a populated store.
        migrationBuilder.Sql("CREATE TEMPORARY TABLE C0301PreferenceEmptyGuard (N BIGINT NOT NULL CHECK (N=0));");
        migrationBuilder.Sql("INSERT INTO C0301PreferenceEmptyGuard (N) SELECT COUNT(*) FROM PreferenciasEmpresaUsuario;");
        migrationBuilder.Sql("DROP TABLE PreferenciasEmpresaUsuario;");
        migrationBuilder.Sql("DROP TEMPORARY TABLE C0301PreferenceEmptyGuard;");
    }
}
