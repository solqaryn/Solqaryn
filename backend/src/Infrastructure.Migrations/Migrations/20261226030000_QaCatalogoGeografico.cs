using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261226030000_QaCatalogoGeografico")]
public sealed class QaCatalogoGeografico : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("""
        CREATE TABLE FuentesCatalogoGeografico (
            Id int NOT NULL AUTO_INCREMENT,
            Proveedor varchar(120) NOT NULL,
            Version varchar(80) NOT NULL,
            Documento varchar(240) NOT NULL,
            Licencia varchar(120) NOT NULL,
            Sha256 varchar(64) NOT NULL,
            FechaRegistroUtc datetime(6) NOT NULL,
            CONSTRAINT PK_FuentesCatalogoGeografico PRIMARY KEY (Id),
            UNIQUE KEY IX_FuentesCatalogoGeografico_Proveedor_Version_Documento (Proveedor,Version,Documento)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE RegionesGeograficas (
            Id int NOT NULL AUTO_INCREMENT,
            Codigo varchar(3) NOT NULL,
            Nombre varchar(150) NOT NULL,
            FuenteId int NOT NULL,
            Activa tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_RegionesGeograficas PRIMARY KEY (Id),
            UNIQUE KEY IX_RegionesGeograficas_Codigo (Codigo),
            KEY IX_RegionesGeograficas_FuenteId (FuenteId),
            CONSTRAINT FK_RegionesGeograficas_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_RegionesGeograficas_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE PrefijosInternacionales (
            Id int NOT NULL AUTO_INCREMENT,
            Codigo varchar(3) NOT NULL,
            FuenteId int NOT NULL,
            Activo tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_PrefijosInternacionales PRIMARY KEY (Id),
            UNIQUE KEY IX_PrefijosInternacionales_Codigo (Codigo),
            KEY IX_PrefijosInternacionales_FuenteId (FuenteId),
            CONSTRAINT FK_PrefijosInternacionales_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_PrefijosInternacionales_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE Idiomas (
            Id int NOT NULL AUTO_INCREMENT,
            Codigo varchar(35) NOT NULL,
            Nombre varchar(150) NOT NULL,
            FuenteId int NOT NULL,
            Activo tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_Idiomas PRIMARY KEY (Id),
            UNIQUE KEY IX_Idiomas_Codigo (Codigo),
            KEY IX_Idiomas_FuenteId (FuenteId),
            CONSTRAINT FK_Idiomas_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_Idiomas_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE Monedas (
            Id int NOT NULL AUTO_INCREMENT,
            Codigo varchar(3) NOT NULL,
            Nombre varchar(150) NOT NULL,
            FuenteId int NOT NULL,
            Activa tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_Monedas PRIMARY KEY (Id),
            UNIQUE KEY IX_Monedas_Codigo (Codigo),
            KEY IX_Monedas_FuenteId (FuenteId),
            CONSTRAINT FK_Monedas_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_Monedas_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE ZonasHorarias (
            Id int NOT NULL AUTO_INCREMENT,
            Codigo varchar(100) NOT NULL,
            FuenteId int NOT NULL,
            Activa tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_ZonasHorarias PRIMARY KEY (Id),
            UNIQUE KEY IX_ZonasHorarias_Codigo (Codigo),
            KEY IX_ZonasHorarias_FuenteId (FuenteId),
            CONSTRAINT FK_ZonasHorarias_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_ZonasHorarias_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE Paises (
            Id int NOT NULL AUTO_INCREMENT,
            IsoAlfa2 varchar(2) NOT NULL,
            IsoAlfa3 varchar(3) NOT NULL,
            Nombre varchar(150) NOT NULL,
            RegionId int NOT NULL,
            FuenteId int NOT NULL,
            Activo tinyint(1) NOT NULL,
            Revision bigint NOT NULL,
            CONSTRAINT PK_Paises PRIMARY KEY (Id),
            UNIQUE KEY IX_Paises_IsoAlfa2 (IsoAlfa2),
            UNIQUE KEY IX_Paises_IsoAlfa3 (IsoAlfa3),
            KEY IX_Paises_FuenteId (FuenteId),
            KEY IX_Paises_RegionId (RegionId),
            CONSTRAINT FK_Paises_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_Paises_RegionesGeograficas_RegionId FOREIGN KEY (RegionId) REFERENCES RegionesGeograficas(Id) ON DELETE RESTRICT,
            CONSTRAINT CK_Paises_Iso2 CHECK (CHAR_LENGTH(IsoAlfa2)=2 AND ASCII(SUBSTRING(IsoAlfa2,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(IsoAlfa2,2,1)) BETWEEN 65 AND 90),
            CONSTRAINT CK_Paises_Iso3 CHECK (CHAR_LENGTH(IsoAlfa3)=3 AND ASCII(SUBSTRING(IsoAlfa3,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(IsoAlfa3,2,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(IsoAlfa3,3,1)) BETWEEN 65 AND 90),
            CONSTRAINT CK_Paises_Revision CHECK (Revision > 0)
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE PaisPrefijos (
            PaisId int NOT NULL,
            PrefijoId int NOT NULL,
            FuenteId int NOT NULL,
            CONSTRAINT PK_PaisPrefijos PRIMARY KEY (PaisId,PrefijoId),
            KEY IX_PaisPrefijos_PrefijoId (PrefijoId),
            KEY IX_PaisPrefijos_FuenteId (FuenteId),
            CONSTRAINT FK_PaisPrefijos_Paises_PaisId FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisPrefijos_PrefijosInternacionales_PrefijoId FOREIGN KEY (PrefijoId) REFERENCES PrefijosInternacionales(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisPrefijos_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE PaisIdiomas (
            PaisId int NOT NULL,
            IdiomaId int NOT NULL,
            FuenteId int NOT NULL,
            CONSTRAINT PK_PaisIdiomas PRIMARY KEY (PaisId,IdiomaId),
            KEY IX_PaisIdiomas_IdiomaId (IdiomaId),
            KEY IX_PaisIdiomas_FuenteId (FuenteId),
            CONSTRAINT FK_PaisIdiomas_Paises_PaisId FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisIdiomas_Idiomas_IdiomaId FOREIGN KEY (IdiomaId) REFERENCES Idiomas(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisIdiomas_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE PaisMonedas (
            PaisId int NOT NULL,
            MonedaId int NOT NULL,
            FuenteId int NOT NULL,
            CONSTRAINT PK_PaisMonedas PRIMARY KEY (PaisId,MonedaId),
            KEY IX_PaisMonedas_MonedaId (MonedaId),
            KEY IX_PaisMonedas_FuenteId (FuenteId),
            CONSTRAINT FK_PaisMonedas_Paises_PaisId FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisMonedas_Monedas_MonedaId FOREIGN KEY (MonedaId) REFERENCES Monedas(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisMonedas_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
        m.Sql("""
        CREATE TABLE PaisZonasHorarias (
            PaisId int NOT NULL,
            ZonaHorariaId int NOT NULL,
            FuenteId int NOT NULL,
            CONSTRAINT PK_PaisZonasHorarias PRIMARY KEY (PaisId,ZonaHorariaId),
            KEY IX_PaisZonasHorarias_ZonaHorariaId (ZonaHorariaId),
            KEY IX_PaisZonasHorarias_FuenteId (FuenteId),
            CONSTRAINT FK_PaisZonasHorarias_Paises_PaisId FOREIGN KEY (PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisZonasHorarias_ZonasHorarias_ZonaHorariaId FOREIGN KEY (ZonaHorariaId) REFERENCES ZonasHorarias(Id) ON DELETE RESTRICT,
            CONSTRAINT FK_PaisZonasHorarias_FuentesCatalogoGeografico_FuenteId FOREIGN KEY (FuenteId) REFERENCES FuentesCatalogoGeografico(Id) ON DELETE RESTRICT
        ) ENGINE=InnoDB;
        """, suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) => throw new NotSupportedException(
        "El catálogo geográfico requiere una reversión ensayada y conciliación de dependencias; no se destruyen sus identidades automáticamente.");
}
