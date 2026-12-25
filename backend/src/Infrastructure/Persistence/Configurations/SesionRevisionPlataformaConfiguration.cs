using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class SesionRevisionPlataformaConfiguration : IEntityTypeConfiguration<SesionRevisionPlataforma>
{
    public void Configure(EntityTypeBuilder<SesionRevisionPlataforma> b)
    {
        b.ToTable("SesionesRevisionPlataforma", t =>
        {
            t.HasCheckConstraint("CK_RevisionPlataforma_Vigencia", "`ExpiraUtc` > `CreadaUtc` AND (`RevocadaUtc` IS NULL OR `RevocadaUtc` >= `CreadaUtc`)");
            t.HasCheckConstraint("CK_RevisionPlataforma_Motivo", "LENGTH(TRIM(`Motivo`)) > 0");
        });
        b.HasKey(x=>x.Id); b.Property(x=>x.Id).HasMaxLength(32).ValueGeneratedNever();
        b.Property(x=>x.Motivo).HasMaxLength(250).IsRequired();
        b.HasIndex(x=>new{x.UsuarioId,x.ExpiraUtc}).HasDatabaseName("IX_RevisionPlataforma_Usuario_Expira");
        b.HasIndex(x=>x.EmpresaObjetivoId).HasDatabaseName("IX_RevisionPlataforma_EmpresaObjetivo");
        b.HasOne<Usuario>().WithMany().HasForeignKey(x=>x.UsuarioId).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_RevisionPlataforma_Usuarios");
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaObjetivoId).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_RevisionPlataforma_Empresas");
    }
}
