using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaTemaCalendarioPhysicalContract.MigrationId)]
public sealed class QaTemaCalendario : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
CREATE TABLE TemaCalendarios (
 Id int NOT NULL,
 EmpresaId int NULL,
 Version bigint NOT NULL,
 ProgramacionesJson longtext NOT NULL,
 HistorialJson longtext NOT NULL,
 ActualizadaUtc datetime(6) NOT NULL,
 PRIMARY KEY(Id),
 INDEX IX_TemaCalendarios_EmpresaId(EmpresaId),
 CONSTRAINT FK_TemaCalendarios_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
 CONSTRAINT CK_TemaCalendarios_Dueno CHECK((Id=0 AND EmpresaId IS NULL) OR (Id>0 AND EmpresaId IS NOT NULL AND Id=EmpresaId)),
 CONSTRAINT CK_TemaCalendarios_Version CHECK(Version>0)
) ENGINE=InnoDB CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
""",suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("El calendario contiene historial. Revertir la aplicación y conservar la tabla; recuperar mediante respaldo verificado, nunca DROP automático.");
}
