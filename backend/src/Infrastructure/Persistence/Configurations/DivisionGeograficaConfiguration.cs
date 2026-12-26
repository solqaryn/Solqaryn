using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class DivisionGeograficaConfiguration :
    IEntityTypeConfiguration<NivelDivisionAdministrativa>,
    IEntityTypeConfiguration<DivisionAdministrativa>,
    IEntityTypeConfiguration<LocalidadGeografica>
{
    public void Configure(EntityTypeBuilder<NivelDivisionAdministrativa> b)
    {
        b.ToTable("NivelesDivisionAdministrativa", t =>
        {
            t.HasCheckConstraint("CK_NivelDivision_Orden", "`Orden` > 0");
            t.HasCheckConstraint("CK_NivelDivision_Revision", "`Revision` > 0");
        });
        b.HasKey(x => x.Id);
        b.HasAlternateKey(x => new {x.PaisId,x.Id}).HasName("AK_Nivel_PaisId_Id");
        b.Property(x => x.Codigo).HasMaxLength(40).IsRequired();
        b.Property(x => x.NombreSingular).HasMaxLength(100).IsRequired();
        b.Property(x => x.NombrePlural).HasMaxLength(100).IsRequired();
        b.Property(x => x.Revision).IsConcurrencyToken();
        b.HasIndex(x => new {x.PaisId,x.Orden}).IsUnique().HasDatabaseName("UX_Nivel_Pais_Orden");
        b.HasIndex(x => new {x.PaisId,x.Codigo}).IsUnique().HasDatabaseName("UX_Nivel_Pais_Codigo");
        b.HasIndex(x => x.FuenteId).HasDatabaseName("IX_Nivel_Fuente");
        b.HasOne<Pais>().WithMany().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Nivel_Pais");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x => x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Nivel_Fuente");
    }

    public void Configure(EntityTypeBuilder<DivisionAdministrativa> b)
    {
        b.ToTable("DivisionesAdministrativas", t =>
        {
            t.HasCheckConstraint("CK_Division_PadreClave", "`PadreClave` = COALESCE(`PadreId`,0)");
            t.HasCheckConstraint("CK_Division_Revision", "`Revision` > 0");
            t.HasCheckConstraint("CK_Division_CodigoPareado", "(`CodigoOficial` IS NULL AND `CodigoNormalizado` IS NULL) OR (`CodigoOficial` IS NOT NULL AND `CodigoNormalizado` IS NOT NULL)");
        });
        b.HasKey(x => x.Id);
        b.HasAlternateKey(x => new {x.PaisId,x.Id}).HasName("AK_Division_PaisId_Id");
        b.Property(x => x.CodigoOficial).HasMaxLength(80);
        b.Property(x => x.CodigoNormalizado).HasMaxLength(80).UseCollation("utf8mb4_0900_as_cs");
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
        b.Property(x => x.NombreNormalizado).HasMaxLength(150).UseCollation("utf8mb4_0900_as_cs").IsRequired();
        b.Property(x => x.Revision).IsConcurrencyToken();
        b.HasIndex(x => new {x.PaisId,x.NivelId,x.PadreClave,x.NombreNormalizado}).IsUnique().HasDatabaseName("UX_Division_Nombre");
        b.HasIndex(x => new {x.PaisId,x.NivelId,x.PadreClave,x.CodigoNormalizado}).IsUnique().HasDatabaseName("UX_Division_Codigo");
        b.HasIndex(x => x.FuenteId).HasDatabaseName("IX_Division_Fuente");
        b.HasIndex(x => new {x.PaisId,x.PadreId}).HasDatabaseName("IX_Division_Padre");
        b.HasOne<Pais>().WithMany().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Division_Pais");
        b.HasOne<NivelDivisionAdministrativa>().WithMany().HasForeignKey(x => new {x.PaisId,x.NivelId}).HasPrincipalKey(x => new {x.PaisId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Division_Nivel");
        b.HasOne<DivisionAdministrativa>().WithMany().HasForeignKey(x => new {x.PaisId,x.PadreId}).HasPrincipalKey(x => new {x.PaisId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Division_Padre");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x => x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Division_Fuente");
    }

    public void Configure(EntityTypeBuilder<LocalidadGeografica> b)
    {
        b.ToTable("LocalidadesGeograficas", t =>
        {
            t.HasCheckConstraint("CK_Localidad_Revision", "`Revision` > 0");
            t.HasCheckConstraint("CK_Localidad_CodigoPareado", "(`CodigoOficial` IS NULL AND `CodigoNormalizado` IS NULL) OR (`CodigoOficial` IS NOT NULL AND `CodigoNormalizado` IS NOT NULL)");
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.CodigoOficial).HasMaxLength(80);
        b.Property(x => x.CodigoNormalizado).HasMaxLength(80).UseCollation("utf8mb4_0900_as_cs");
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
        b.Property(x => x.NombreNormalizado).HasMaxLength(150).UseCollation("utf8mb4_0900_as_cs").IsRequired();
        b.Property(x => x.Revision).IsConcurrencyToken();
        b.HasIndex(x => new {x.PaisId,x.DivisionId,x.NombreNormalizado}).IsUnique().HasDatabaseName("UX_Localidad_Nombre");
        b.HasIndex(x => new {x.PaisId,x.DivisionId,x.CodigoNormalizado}).IsUnique().HasDatabaseName("UX_Localidad_Codigo");
        b.HasIndex(x => x.FuenteId).HasDatabaseName("IX_Localidad_Fuente");
        b.HasOne<Pais>().WithMany().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Localidad_Pais");
        b.HasOne<DivisionAdministrativa>().WithMany().HasForeignKey(x => new {x.PaisId,x.DivisionId}).HasPrincipalKey(x => new {x.PaisId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Localidad_Division");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x => x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_Localidad_Fuente");
    }
}
