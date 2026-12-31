using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class VerificacionContactoCorreoOutboxConfiguration : IEntityTypeConfiguration<VerificacionContactoCorreoOutbox>
{
    public void Configure(EntityTypeBuilder<VerificacionContactoCorreoOutbox> b)
    {
        RecuperacionMap.Outbox(b,"VerificacionContactoCorreoOutbox");
        b.HasKey(x=>x.DesafioId);
        b.Property(x=>x.Cifrado).HasColumnType("varbinary(6)").IsRequired(false);
        b.HasIndex(x=>new{x.UsuarioId,x.DesafioId}).HasDatabaseName("IX_VCCOutbox_Usuario");
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId}).HasDatabaseName("IX_VCCOutbox_Cliente");
        b.HasIndex(x=>new{x.Estado,x.NoAntesUtc,x.ExpiraUtc}).HasDatabaseName("IX_VCCOutbox_Elegible");
        b.HasIndex(x=>new{x.Estado,x.LeaseHastaUtc}).HasDatabaseName("IX_VCCOutbox_Lease");
        b.HasOne<UsuarioDesafioContacto>().WithMany().HasForeignKey(x=>new{x.UsuarioId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.UsuarioId,x.Id}).OnDelete(DeleteBehavior.Cascade).HasConstraintName("FK_VCCOutbox_UsuarioDesafio");
        b.HasOne<CuentaClienteDesafioContacto>().WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).OnDelete(DeleteBehavior.Cascade).HasConstraintName("FK_VCCOutbox_ClienteDesafio");
        b.ToTable("VerificacionContactoCorreoOutbox",t=>{
            t.HasCheckConstraint("CK_VCCOutbox_Propietario","(UsuarioId IS NOT NULL AND UsuarioId>0 AND EmpresaId IS NULL AND CuentaClienteId IS NULL) OR (UsuarioId IS NULL AND EmpresaId IS NOT NULL AND EmpresaId>0 AND CuentaClienteId IS NOT NULL AND CuentaClienteId>0)");
            t.HasCheckConstraint("CK_VCCOutbox_Codigo","Cifrado IS NULL OR LENGTH(Cifrado)=6");
        });
    }
}
