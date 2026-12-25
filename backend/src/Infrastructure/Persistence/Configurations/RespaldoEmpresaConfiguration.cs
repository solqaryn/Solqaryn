using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class AgendaRespaldoEmpresaConfiguration:IEntityTypeConfiguration<AgendaRespaldoEmpresa>
{
    public void Configure(EntityTypeBuilder<AgendaRespaldoEmpresa> b)
    {
        b.ToTable("AgendasRespaldoEmpresa",t=>t.HasCheckConstraint("CK_AgendasRespaldoEmpresa_Horario","`DiaUtc` BETWEEN 0 AND 6 AND `HoraUtc` BETWEEN 0 AND 23"));
        b.HasKey(x=>x.EmpresaId);
        b.Property(x=>x.EmpresaId).ValueGeneratedNever();
        b.Property(x=>x.Version).HasMaxLength(32).IsRequired().IsConcurrencyToken();
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict);
    }
}
public sealed class TrabajoRespaldoEmpresaConfiguration:IEntityTypeConfiguration<TrabajoRespaldoEmpresa>
{
    public void Configure(EntityTypeBuilder<TrabajoRespaldoEmpresa> b)
    {
        b.ToTable("TrabajosRespaldoEmpresa",t=>{
            t.HasCheckConstraint("CK_TrabajosRespaldoEmpresa_Estado","`Estado` BETWEEN 1 AND 5 AND `Intentos` BETWEEN 0 AND 3");
            t.HasCheckConstraint("CK_TrabajosRespaldoEmpresa_Lease","(`Estado`=2 AND `Lease` IS NOT NULL AND `LeaseHastaUtc` IS NOT NULL) OR (`Estado`<>2 AND `Lease` IS NULL AND `LeaseHastaUtc` IS NULL)");
        });
        b.HasKey(x=>x.Id);b.Property(x=>x.Id).HasMaxLength(32).ValueGeneratedNever();
        b.Property(x=>x.Version).HasMaxLength(32).IsRequired().IsConcurrencyToken();
        b.Property(x=>x.Lease).HasMaxLength(32);b.Property(x=>x.Sha256).HasMaxLength(64);
        b.Property(x=>x.CodigoError).HasMaxLength(40);b.Property(x=>x.ClaveVersion).HasMaxLength(40);
        b.HasIndex(x=>new{x.EmpresaId,x.PeriodoUtc}).IsUnique();
        b.HasIndex(x=>new{x.Estado,x.CreadoUtc});
        b.HasIndex(x=>new{x.EmpresaId,x.ExpiraUtc});
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict);
    }
}
