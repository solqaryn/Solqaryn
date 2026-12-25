using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;
public sealed class ConversionIdentidadEmpresaConfiguration:IEntityTypeConfiguration<ConversionIdentidadEmpresa>
{
    public void Configure(EntityTypeBuilder<ConversionIdentidadEmpresa> b)
    {
        b.ToTable("ConversionesIdentidadEmpresa",t=>t.HasCheckConstraint("CK_ConversionIdentidadEmpresa_Motivo","LENGTH(TRIM(`Motivo`)) > 0"));
        b.HasKey(x=>x.UsuarioEmpresaId);
        b.Property(x=>x.UsuarioEmpresaId).ValueGeneratedNever();
        b.Property(x=>x.Motivo).IsRequired().HasMaxLength(250);
        b.HasIndex(x=>x.AutorizadoPorUsuarioId).HasDatabaseName("IX_ConversionIdentidadEmpresa_Actor");
        b.HasOne<UsuarioEmpresa>().WithMany().HasForeignKey(x=>x.UsuarioEmpresaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ConversionIdentidadEmpresa_Membresia");
        b.HasOne<Usuario>().WithMany().HasForeignKey(x=>x.AutorizadoPorUsuarioId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ConversionIdentidadEmpresa_Actor");
    }
}
