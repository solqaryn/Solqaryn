using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226040000_QaJerarquiaTerritorial")]
public sealed class QaJerarquiaTerritorial : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
        CREATE TABLE NivelesDivisionAdministrativa (
            Id int NOT NULL AUTO_INCREMENT,
            PaisId int NOT NULL, Orden int NOT NULL,
            Codigo varchar(40) NOT NULL, NombreSingular varchar(100) NOT NULL,
            NombrePlural varchar(100) NOT NULL, FuenteId int NOT NULL,
            Activo tinyint(1) NOT NULL, Revision bigint NOT NULL,
            PRIMARY KEY (Id),
            UNIQUE KEY AK_Nivel_PaisId_Id (PaisId,Id),
            UNIQUE KEY UX_Nivel_Pais_Orden (PaisId,Orden),
            UNIQUE KEY UX_Nivel_Pais_Codigo (PaisId,Codigo),
            KEY IX_Nivel_Fuente (FuenteId),
            CONSTRAINT FK_Nivel_Pais FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Nivel_Fuente FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_NivelDivision_Orden CHECK (Orden > 0),
            CONSTRAINT CK_NivelDivision_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
        """, suppressTransaction:true);
        m.Sql("""
        CREATE TABLE DivisionesAdministrativas (
            Id int NOT NULL AUTO_INCREMENT,
            PaisId int NOT NULL,NivelId int NOT NULL,PadreId int NULL,PadreClave int NOT NULL,
            CodigoOficial varchar(80) NULL,CodigoNormalizado varchar(80) COLLATE utf8mb4_0900_as_cs NULL,
            Nombre varchar(150) NOT NULL,NombreNormalizado varchar(150) COLLATE utf8mb4_0900_as_cs NOT NULL,
            FuenteId int NOT NULL,Activa tinyint(1) NOT NULL,Revision bigint NOT NULL,
            PRIMARY KEY (Id),
            UNIQUE KEY AK_Division_PaisId_Id (PaisId,Id),
            UNIQUE KEY UX_Division_Nombre (PaisId,NivelId,PadreClave,NombreNormalizado),
            UNIQUE KEY UX_Division_Codigo (PaisId,NivelId,PadreClave,CodigoNormalizado),
            KEY IX_Division_Padre (PaisId,PadreId), KEY IX_Division_Fuente (FuenteId),
            CONSTRAINT FK_Division_Pais FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Division_Nivel FOREIGN KEY (PaisId,NivelId) REFERENCES NivelesDivisionAdministrativa(PaisId,Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Division_Padre FOREIGN KEY (PaisId,PadreId) REFERENCES DivisionesAdministrativas(PaisId,Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Division_Fuente FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_Division_PadreClave CHECK (PadreClave=COALESCE(PadreId,0)),
            CONSTRAINT CK_Division_Revision CHECK (Revision > 0),
            CONSTRAINT CK_Division_CodigoPareado CHECK ((CodigoOficial IS NULL AND CodigoNormalizado IS NULL) OR (CodigoOficial IS NOT NULL AND CodigoNormalizado IS NOT NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
        """,suppressTransaction:true);
        m.Sql("""
        CREATE TABLE LocalidadesGeograficas (
            Id int NOT NULL AUTO_INCREMENT,PaisId int NOT NULL,DivisionId int NOT NULL,
            CodigoOficial varchar(80) NULL,CodigoNormalizado varchar(80) COLLATE utf8mb4_0900_as_cs NULL,
            Nombre varchar(150) NOT NULL,NombreNormalizado varchar(150) COLLATE utf8mb4_0900_as_cs NOT NULL,
            FuenteId int NOT NULL,Activa tinyint(1) NOT NULL,Revision bigint NOT NULL,
            PRIMARY KEY (Id),
            UNIQUE KEY UX_Localidad_Nombre (PaisId,DivisionId,NombreNormalizado),
            UNIQUE KEY UX_Localidad_Codigo (PaisId,DivisionId,CodigoNormalizado),
            KEY IX_Localidad_Fuente (FuenteId),
            CONSTRAINT FK_Localidad_Pais FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Localidad_Division FOREIGN KEY (PaisId,DivisionId) REFERENCES DivisionesAdministrativas(PaisId,Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Localidad_Fuente FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_Localidad_Revision CHECK (Revision > 0),
            CONSTRAINT CK_Localidad_CodigoPareado CHECK ((CodigoOficial IS NULL AND CodigoNormalizado IS NULL) OR (CodigoOficial IS NOT NULL AND CodigoNormalizado IS NOT NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
        """,suppressTransaction:true);
        foreach(var trigger in QaJerarquiaTerritorialPhysicalContract.Triggers) m.Sql(trigger.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
        => m.Sql("DROP TABLE LocalidadesGeograficas, DivisionesAdministrativas, NivelesDivisionAdministrativa;",suppressTransaction:true);
}
