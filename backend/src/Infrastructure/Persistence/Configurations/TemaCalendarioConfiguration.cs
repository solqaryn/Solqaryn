using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class TemaCalendarioConfiguration : IEntityTypeConfiguration<TemaCalendario>
{
    public void Configure(EntityTypeBuilder<TemaCalendario> b)
    {
        b.ToTable("TemaCalendarios", t =>
        {
            t.HasCheckConstraint("CK_TemaCalendarios_Dueno","(Id=0 AND EmpresaId IS NULL) OR (Id>0 AND EmpresaId IS NOT NULL AND Id=EmpresaId)");
            t.HasCheckConstraint("CK_TemaCalendarios_Version","Version>0");
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Id).ValueGeneratedNever();
        b.Property(x=>x.Version).IsConcurrencyToken();
        b.Property(x=>x.ProgramacionesJson).HasColumnType("longtext").IsRequired();
        b.Property(x=>x.HistorialJson).HasColumnType("longtext").IsRequired();
        b.Property(x=>x.ActualizadaUtc).HasColumnType("datetime(6)");
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_TemaCalendarios_Empresa");
        b.HasIndex(x=>x.EmpresaId).HasDatabaseName("IX_TemaCalendarios_EmpresaId");
    }
}
