using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaJerarquiaTerritorial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.NivelDivisionAdministrativa", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("Orden").HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<string>("NombreSingular").IsRequired().HasMaxLength(100).HasColumnType("varchar(100)");
            b.Property<string>("NombrePlural").IsRequired().HasMaxLength(100).HasColumnType("varchar(100)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activo").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasAlternateKey("PaisId","Id").HasName("AK_Nivel_PaisId_Id");
            b.HasIndex("PaisId","Orden").IsUnique().HasDatabaseName("UX_Nivel_Pais_Orden");
            b.HasIndex("PaisId","Codigo").IsUnique().HasDatabaseName("UX_Nivel_Pais_Codigo");
            b.HasIndex("FuenteId").HasDatabaseName("IX_Nivel_Fuente");
            b.ToTable("NivelesDivisionAdministrativa",t =>
            {
                t.HasCheckConstraint("CK_NivelDivision_Orden", "`Orden` > 0");
                t.HasCheckConstraint("CK_NivelDivision_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.DivisionAdministrativa", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("NivelId").HasColumnType("int");
            b.Property<int?>("PadreId").HasColumnType("int");
            b.Property<int>("PadreClave").HasColumnType("int");
            b.Property<string>("CodigoOficial").HasMaxLength(80).HasColumnType("varchar(80)");
            b.Property<string>("CodigoNormalizado").HasMaxLength(80).UseCollation("utf8mb4_0900_as_cs").HasColumnType("varchar(80)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<string>("NombreNormalizado").IsRequired().HasMaxLength(150).UseCollation("utf8mb4_0900_as_cs").HasColumnType("varchar(150)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasAlternateKey("PaisId","Id").HasName("AK_Division_PaisId_Id");
            b.HasIndex("PaisId","NivelId","PadreClave","NombreNormalizado").IsUnique().HasDatabaseName("UX_Division_Nombre");
            b.HasIndex("PaisId","NivelId","PadreClave","CodigoNormalizado").IsUnique().HasDatabaseName("UX_Division_Codigo");
            b.HasIndex("PaisId","PadreId").HasDatabaseName("IX_Division_Padre");
            b.HasIndex("FuenteId").HasDatabaseName("IX_Division_Fuente");
            b.ToTable("DivisionesAdministrativas",t =>
            {
                t.HasCheckConstraint("CK_Division_PadreClave", "`PadreClave` = COALESCE(`PadreId`,0)");
                t.HasCheckConstraint("CK_Division_Revision", "`Revision` > 0");
                t.HasCheckConstraint("CK_Division_CodigoPareado", "(`CodigoOficial` IS NULL AND `CodigoNormalizado` IS NULL) OR (`CodigoOficial` IS NOT NULL AND `CodigoNormalizado` IS NOT NULL)");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.LocalidadGeografica", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("DivisionId").HasColumnType("int");
            b.Property<string>("CodigoOficial").HasMaxLength(80).HasColumnType("varchar(80)");
            b.Property<string>("CodigoNormalizado").HasMaxLength(80).UseCollation("utf8mb4_0900_as_cs").HasColumnType("varchar(80)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<string>("NombreNormalizado").IsRequired().HasMaxLength(150).UseCollation("utf8mb4_0900_as_cs").HasColumnType("varchar(150)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("PaisId","DivisionId","NombreNormalizado").IsUnique().HasDatabaseName("UX_Localidad_Nombre");
            b.HasIndex("PaisId","DivisionId","CodigoNormalizado").IsUnique().HasDatabaseName("UX_Localidad_Codigo");
            b.HasIndex("FuenteId").HasDatabaseName("IX_Localidad_Fuente");
            b.ToTable("LocalidadesGeograficas",t =>
            {
                t.HasCheckConstraint("CK_Localidad_Revision", "`Revision` > 0");
                t.HasCheckConstraint("CK_Localidad_CodigoPareado", "(`CodigoOficial` IS NULL AND `CodigoNormalizado` IS NULL) OR (`CodigoOficial` IS NOT NULL AND `CodigoNormalizado` IS NOT NULL)");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.NivelDivisionAdministrativa",b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais",null).WithMany().HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Nivel_Pais");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Nivel_Fuente");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.DivisionAdministrativa",b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais",null).WithMany().HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Division_Pais");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Division_Fuente");
            b.HasOne("Solqaryn.Domain.Entities.NivelDivisionAdministrativa",null).WithMany().HasForeignKey("PaisId","NivelId").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Division_Nivel");
            b.HasOne("Solqaryn.Domain.Entities.DivisionAdministrativa",null).WithMany().HasForeignKey("PaisId","PadreId").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Division_Padre");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.LocalidadGeografica",b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais",null).WithMany().HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Localidad_Pais");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Localidad_Fuente");
            b.HasOne("Solqaryn.Domain.Entities.DivisionAdministrativa",null).WithMany().HasForeignKey("PaisId","DivisionId").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_Localidad_Division");
        });
    }
}
