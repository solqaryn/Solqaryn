using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

#nullable disable
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCampanasVitrinaPhysicalContract.MigrationId)]
public sealed class QaCampanasVitrina : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
CREATE TABLE CampanasVitrina (
 Id int NOT NULL AUTO_INCREMENT, EmpresaId int NOT NULL,
 Tipo int NOT NULL, Estado int NOT NULL, Modo int NOT NULL,
 Titulo varchar(80) NOT NULL, Prioridad int NOT NULL, Limite int NOT NULL,
 InicioUtc datetime(6) NULL, FinUtc datetime(6) NULL,
 Version bigint NOT NULL, ActualizadaUtc datetime(6) NOT NULL,
 PRIMARY KEY(Id), CONSTRAINT AK_CampanasVitrina_EmpresaId_Id UNIQUE(EmpresaId,Id),
 INDEX IX_CampanasVitrina_EstadoOrden(EmpresaId,Estado,Prioridad,Id),
 CONSTRAINT FK_CampanasVitrina_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
 CONSTRAINT CK_CampanaVitrina_Tipo CHECK(Tipo BETWEEN 1 AND 6),
 CONSTRAINT CK_CampanaVitrina_Estado CHECK(Estado BETWEEN 1 AND 3),
 CONSTRAINT CK_CampanaVitrina_Modo CHECK(Modo BETWEEN 1 AND 2),
 CONSTRAINT CK_CampanaVitrina_Limites CHECK(Prioridad BETWEEN 1 AND 100 AND Limite BETWEEN 1 AND 50 AND Version>0),
 CONSTRAINT CK_CampanaVitrina_Vigencia CHECK(InicioUtc IS NULL OR FinUtc IS NULL OR InicioUtc<FinUtc)
) ENGINE=InnoDB CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
""",suppressTransaction:true);
        m.Sql("""
CREATE TABLE CampanaVitrinaProductos (
 EmpresaId int NOT NULL, CampanaId int NOT NULL, ProductoId int NOT NULL,
 PRIMARY KEY(EmpresaId,CampanaId,ProductoId),
 INDEX IX_CampanaVitrinaProductos_Producto(EmpresaId,ProductoId),
 CONSTRAINT FK_CampanaVitrinaProductos_Campana FOREIGN KEY(EmpresaId,CampanaId) REFERENCES CampanasVitrina(EmpresaId,Id) ON DELETE RESTRICT
) ENGINE=InnoDB CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
""",suppressTransaction:true);
        m.Sql("""
CREATE TABLE CampanaVitrinaCategorias (
 EmpresaId int NOT NULL, CampanaId int NOT NULL, CategoriaId int NOT NULL,
 PRIMARY KEY(EmpresaId,CampanaId,CategoriaId),
 INDEX IX_CampanaVitrinaCategorias_Categoria(EmpresaId,CategoriaId),
 CONSTRAINT FK_CampanaVitrinaCategorias_Campana FOREIGN KEY(EmpresaId,CampanaId) REFERENCES CampanasVitrina(EmpresaId,Id) ON DELETE RESTRICT
) ENGINE=InnoDB CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
""",suppressTransaction:true);
        m.Sql(QaCampanasVitrinaPhysicalContract.FkProductoSql+";",suppressTransaction:true);
        m.Sql(QaCampanasVitrinaPhysicalContract.FkCategoriaSql+";",suppressTransaction:true);
        m.Sql(QaCampanasVitrinaPhysicalContract.SemillaPermisosSql+";");
    }
    protected override void Down(MigrationBuilder m)
        => throw new NotSupportedException("COM01: reversión por despliegue anterior y respaldo verificado, nunca eliminación automática de campañas.");
}
