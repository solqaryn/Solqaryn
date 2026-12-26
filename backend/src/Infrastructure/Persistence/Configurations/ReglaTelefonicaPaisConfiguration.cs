using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class ReglaTelefonicaPaisConfiguration : IEntityTypeConfiguration<ReglaTelefonicaPais>, IEntityTypeConfiguration<RangoTelefonicoNacional>
{
    public void Configure(EntityTypeBuilder<ReglaTelefonicaPais> b)
    {
        b.ToTable("ReglasTelefonicasPais",t =>
        {
            t.HasCheckConstraint("CK_ReglaTelefonica_Version","Version > 0 AND Revision > 0");
            t.HasCheckConstraint("CK_ReglaTelefonica_Sello","Activa = 0 OR Sellada = 1");
            t.HasCheckConstraint("CK_ReglaTelefonica_Estado","(Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL)");
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Revision).IsConcurrencyToken();
        b.HasIndex(x=>new{x.PaisId,x.PrefijoId,x.Version}).IsUnique().HasDatabaseName("UX_ReglaTelefonica_Version");
        b.HasIndex(x=>new{x.PaisId,x.PrefijoId,x.ClaveActiva}).IsUnique().HasDatabaseName("UX_ReglaTelefonica_Activa");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_ReglaTelefonica_Fuente");
        b.HasOne<PaisPrefijo>().WithMany().HasForeignKey(x=>new{x.PaisId,x.PrefijoId}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReglaTelefonica_PaisPrefijo");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReglaTelefonica_Fuente");
    }

    public void Configure(EntityTypeBuilder<RangoTelefonicoNacional> b)
    {
        b.ToTable("RangosTelefonicosNacionales",t =>
        {
            t.HasCheckConstraint("CK_RangoTelefonico_Longitud","LongitudMin > 0 AND LongitudMax >= LongitudMin AND LongitudMax <= 14 AND LENGTH(PrefijoNacional) <= LongitudMin");
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.PrefijoNacional).HasMaxLength(14).IsRequired();
        b.Property(x=>x.Troncal).HasMaxLength(5).IsRequired();
        b.HasIndex(x=>new{x.ReglaId,x.PrefijoNacional,x.LongitudMin,x.LongitudMax,x.Troncal}).IsUnique().HasDatabaseName("UX_RangoTelefonico_Regla");
        b.HasOne<ReglaTelefonicaPais>().WithMany().HasForeignKey(x=>x.ReglaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_RangoTelefonico_Regla");
    }
}
