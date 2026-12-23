using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class TiendaPublicacionConfiguration : IEntityTypeConfiguration<TiendaPublicacion>
{
    public void Configure(EntityTypeBuilder<TiendaPublicacion> b)
    {
        b.ToTable("TiendasPublicadas");
        b.HasKey(x => x.EmpresaId);
        b.Property(x => x.EmpresaId).ValueGeneratedNever();
        b.Property(x => x.Slug).HasMaxLength(63).IsRequired();
        b.HasIndex(x => x.Slug).IsUnique().HasDatabaseName("UX_TiendasPublicadas_Slug");
        b.Property(x => x.DominioPropio).HasMaxLength(253);
        b.HasIndex(x => x.DominioPropio).IsUnique().HasDatabaseName("UX_TiendasPublicadas_Dominio");
        b.Property(x => x.DesafioDns).HasMaxLength(64);
        b.Property(x => x.Principal).HasMaxLength(12).IsRequired();
        b.Property(x => x.Version).HasMaxLength(32).IsRequired().IsConcurrencyToken();
        b.HasOne<Empresa>().WithOne().HasForeignKey<TiendaPublicacion>(x => x.EmpresaId).OnDelete(DeleteBehavior.Restrict);
    }
}
