using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence.Configurations;

/// <summary>GEO-05.</summary>
public sealed class MonedaEspecificacionConfiguration:IEntityTypeConfiguration<MonedaEspecificacion>
{
    public void Configure(EntityTypeBuilder<MonedaEspecificacion> b)
    {
        b.ToTable("MonedaEspecificaciones",t=>{
            t.HasCheckConstraint("CK_MonedaEspecificacion_Version","Version > 0 AND Revision > 0");
            t.HasCheckConstraint("CK_MonedaEspecificacion_Decimales","Decimales BETWEEN 0 AND 4");
            t.HasCheckConstraint("CK_MonedaEspecificacion_Estado","(Activa=1 AND ClaveActiva IS NOT NULL AND ClaveActiva=1) OR (Activa=0 AND ClaveActiva IS NULL)");
        });
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.MonedaId,x.Id}).HasName("AK_MonedaEspecificacion_MonedaId");
        b.Property(x=>x.Simbolo).HasMaxLength(12).IsRequired();
        b.Property(x=>x.Revision).IsConcurrencyToken();
        b.HasIndex(x=>new{x.MonedaId,x.Version}).IsUnique().HasDatabaseName("UX_MonedaEspecificacion_Version");
        b.HasIndex(x=>new{x.MonedaId,x.ClaveActiva}).IsUnique().HasDatabaseName("UX_MonedaEspecificacion_Activa");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_MonedaEspecificacion_Fuente");
        b.HasOne<Moneda>().WithMany().HasForeignKey(x=>x.MonedaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_MonedaEspecificacion_Moneda");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_MonedaEspecificacion_Fuente");
    }
}
