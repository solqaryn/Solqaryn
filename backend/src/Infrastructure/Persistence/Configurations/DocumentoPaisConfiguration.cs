using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

/// <summary>Borrador GEO-04; el tipo estable, reglas versionadas y autoridad son globales.</summary>
public sealed class DocumentoPaisConfiguration : IEntityTypeConfiguration<TipoDocumentoPais>, IEntityTypeConfiguration<ReglaDocumentoPais>
{
    public void Configure(EntityTypeBuilder<TipoDocumentoPais> b)
    {
        b.ToTable("TiposDocumentoPais",t=>t.HasCheckConstraint("CK_TipoDocumento_Categoria","Fiscal = 1 OR Personal = 1"));
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Codigo).HasMaxLength(32).IsRequired();
        b.Property(x=>x.Nombre).HasMaxLength(150).IsRequired();
        b.HasIndex(x=>new{x.PaisId,x.Codigo}).IsUnique().HasDatabaseName("UX_TipoDocumento_PaisCodigo");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_TipoDocumento_Fuente");
        b.HasOne<Pais>().WithMany().HasForeignKey(x=>x.PaisId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_TipoDocumento_Pais");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_TipoDocumento_Fuente");
    }
    public void Configure(EntityTypeBuilder<ReglaDocumentoPais> b)
    {
        b.ToTable("ReglasDocumentoPais",t=>{
            t.HasCheckConstraint("CK_ReglaDocumento_Version","Version > 0 AND Revision > 0");
            t.HasCheckConstraint("CK_ReglaDocumento_Longitud","LongitudMin BETWEEN 1 AND 50 AND LongitudMax BETWEEN LongitudMin AND 50");
            t.HasCheckConstraint("CK_ReglaDocumento_Estado","(Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL)");
        });
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.TipoDocumentoId,x.Id}).HasName("AK_ReglaDocumento_TipoId");
        b.Property(x=>x.Revision).IsConcurrencyToken();
        b.Property(x=>x.MascaraCanonica).HasMaxLength(50).IsRequired();
        b.Property(x=>x.Separadores).HasMaxLength(3).IsRequired();
        b.Property(x=>x.AlgoritmoChecksum).HasMaxLength(40);
        b.HasIndex(x=>new{x.TipoDocumentoId,x.Version}).IsUnique().HasDatabaseName("UX_ReglaDocumento_Version");
        b.HasIndex(x=>new{x.TipoDocumentoId,x.ClaveActiva}).IsUnique().HasDatabaseName("UX_ReglaDocumento_Activa");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_ReglaDocumento_Fuente");
        b.HasOne<TipoDocumentoPais>().WithMany().HasForeignKey(x=>x.TipoDocumentoId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReglaDocumento_Tipo");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReglaDocumento_Fuente");
    }
}
