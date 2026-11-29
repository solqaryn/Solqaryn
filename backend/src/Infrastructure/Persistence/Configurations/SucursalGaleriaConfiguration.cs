using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class SucursalGaleriaConfiguration : IEntityTypeConfiguration<SucursalGaleria>
{
    public void Configure(EntityTypeBuilder<SucursalGaleria> builder)
    {
        builder.ToTable("SucursalesGalerias", t => t.HasCheckConstraint(
            "CK_SucursalesGalerias_Estado", QaSucursalGaleriaSchema.EstadoCheck));
        builder.HasKey(x => new { x.EmpresaId, x.SucursalId });
        builder.Property(x => x.Version).HasMaxLength(32).IsRequired().IsConcurrencyToken();
        builder.Property(x => x.ImagenesJson).HasColumnType("longtext").IsRequired();
        builder.Property(x => x.PendientesRetiroJson).HasColumnType("longtext").IsRequired();
        builder.HasIndex(x => x.SucursalId).HasDatabaseName("IX_SucursalesGalerias_SucursalId");
        builder.HasOne<Empresa>().WithMany().HasForeignKey(x => x.EmpresaId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Sucursal>().WithMany().HasForeignKey(x => x.SucursalId)
            .OnDelete(DeleteBehavior.Restrict);
        // La FK compuesta física se instala en V8. No convertir EmpresaId
        // nullable del padre histórico en una alternate key de EF.
    }
}
