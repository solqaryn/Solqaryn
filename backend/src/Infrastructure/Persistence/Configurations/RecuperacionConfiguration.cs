// AUTH-03: candidato local, pendiente de validación causal en QA.
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
namespace Solqaryn.Infrastructure.Persistence.Configurations;

internal static class RecuperacionMap
{
    internal static void Desafio<T>(EntityTypeBuilder<T> b,string tabla,bool cliente) where T:class,IRecuperacionDesafio
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Datos","ContactoId>0 AND Canal BETWEEN 1 AND 3 AND TipoPrueba IN (1,2) AND EmpresaEntradaId>=0 AND Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND Fallos BETWEEN 0 AND 10 AND ExpiraUtc>EmitidoUtc"+(cliente?" AND EmpresaEntradaId=EmpresaId":""));
            t.HasCheckConstraint("CK_"+tabla+"_Estado","(Estado=1 AND SlotActivo IS NOT NULL AND SlotActivo=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND ComprobanteHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 5 AND SlotActivo IS NULL AND CerradoUtc IS NOT NULL AND CerradoUtc>=EmitidoUtc AND ClaveVersion IS NULL AND ComprobanteHmac IS NULL)");
        });
        b.Property<Guid>("Id").ValueGeneratedNever();
        b.Property<CanalContactoRecuperacion>("Canal").HasConversion<int>();
        b.Property<TipoPruebaRecuperacion>("TipoPrueba").HasConversion<int>();
        b.Property<EstadoRecuperacion>("Estado").HasConversion<int>();
        b.Property<long>("Revision").IsConcurrencyToken();
        b.Property<byte[]>("OrigenCanonicoHash").HasColumnType("binary(32)").IsRequired();
        b.Property<byte[]?>("ComprobanteHmac").HasColumnType("binary(32)").IsRequired(false);
        b.Property<DateTime>("EmitidoUtc").HasColumnType("datetime(6)");
        b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
        b.Property<DateTime?>("CerradoUtc").HasColumnType("datetime(6)");
    }
    internal static void Outbox<T>(EntityTypeBuilder<T> b,string tabla) where T:class,IRecuperacionOutbox
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Datos","Revision>0 AND Intentos BETWEEN 0 AND 10 AND NoAntesUtc<=ExpiraUtc");
            t.HasCheckConstraint("CK_"+tabla+"_Estado","(Estado IN (1,2) AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND Nonce IS NOT NULL AND Cifrado IS NOT NULL AND LENGTH(Cifrado) IN (6,64) AND Tag IS NOT NULL AND ((Estado=1 AND LeaseId IS NULL AND LeaseHastaUtc IS NULL) OR (Estado=2 AND LeaseId IS NOT NULL AND LeaseHastaUtc IS NOT NULL))) OR (Estado BETWEEN 3 AND 5 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND Nonce IS NULL AND Cifrado IS NULL AND Tag IS NULL AND LeaseId IS NULL AND LeaseHastaUtc IS NULL)");
        });
        b.Property<Guid>("DesafioId").ValueGeneratedNever();
        b.Property<long>("Revision").IsConcurrencyToken();
        b.Property<EstadoEntregaRecuperacion>("Estado").HasConversion<int>();
        b.Property<byte[]?>("Nonce").HasColumnType("binary(12)").IsRequired(false);
        b.Property<byte[]?>("Cifrado").HasColumnType("varbinary(64)").IsRequired(false);
        b.Property<byte[]?>("Tag").HasColumnType("binary(16)").IsRequired(false);
        b.Property<DateTime>("NoAntesUtc").HasColumnType("datetime(6)");
        b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
        b.Property<DateTime?>("LeaseHastaUtc").HasColumnType("datetime(6)");
        b.Property<DateTime?>("CerradoUtc").HasColumnType("datetime(6)");
    }
    internal static void Sesion<T>(EntityTypeBuilder<T> b,string tabla) where T:class,IRecuperacionSesion
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Datos","Revision>0 AND RevisionContacto>0 AND RevisionCredencial>0 AND ExpiraUtc>EmitidaUtc");
            t.HasCheckConstraint("CK_"+tabla+"_Estado","(Estado=1 AND CerradaUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND TokenHmac IS NOT NULL) OR (Estado BETWEEN 2 AND 4 AND CerradaUtc IS NOT NULL AND CerradaUtc>=EmitidaUtc AND ClaveVersion IS NULL AND TokenHmac IS NULL)");
        });
        b.Property<Guid>("Id").ValueGeneratedNever();
        b.Property<EstadoSesionRecuperacion>("Estado").HasConversion<int>();
        b.Property<long>("Revision").IsConcurrencyToken();
        b.Property<byte[]?>("TokenHmac").HasColumnType("binary(32)").IsRequired(false);
        b.Property(x=>x.EmitidaUtc).HasColumnType("datetime(6)");
        b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
        b.Property<DateTime?>("CerradaUtc").HasColumnType("datetime(6)");
    }
}
public sealed class UsuarioRecuperacionDesafioConfiguration : IEntityTypeConfiguration<UsuarioRecuperacionDesafio>
{
    public void Configure(EntityTypeBuilder<UsuarioRecuperacionDesafio> b)
    {
        RecuperacionMap.Desafio(b,"UsuarioRecuperacionDesafios",false);
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.UsuarioId,x.Id}).HasName("AK_URDesafio_Usuario");
        b.HasIndex(x=>new{x.UsuarioId,x.SlotActivo}).IsUnique().HasDatabaseName("UX_URDesafio_Activo");
        b.HasIndex(x=>new{x.UsuarioId,x.ContactoId}).HasDatabaseName("IX_URDesafio_Contacto");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_URDesafio_Expira");
        b.HasOne<UsuarioContactoRecuperacion>().WithMany().HasForeignKey(x=>new{x.UsuarioId,x.ContactoId})
            .HasPrincipalKey(x=>new{x.UsuarioId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_URDesafio_Contacto");
    }
}
public sealed class CuentaClienteRecuperacionDesafioConfiguration : IEntityTypeConfiguration<CuentaClienteRecuperacionDesafio>
{
    public void Configure(EntityTypeBuilder<CuentaClienteRecuperacionDesafio> b)
    {
        RecuperacionMap.Desafio(b,"CuentaClienteRecuperacionDesafios",true);
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).HasName("AK_CRDesafio_Cuenta");
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.SlotActivo}).IsUnique().HasDatabaseName("UX_CRDesafio_Activo");
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.ContactoId}).HasDatabaseName("IX_CRDesafio_Contacto");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_CRDesafio_Expira");
        b.HasOne<CuentaClienteContactoRecuperacion>().WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.ContactoId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CRDesafio_Contacto");
    }
}
public sealed class UsuarioRecuperacionOutboxConfiguration : IEntityTypeConfiguration<UsuarioRecuperacionOutbox>
{
    public void Configure(EntityTypeBuilder<UsuarioRecuperacionOutbox> b)
    {
        RecuperacionMap.Outbox(b,"UsuarioRecuperacionOutbox");
        b.HasKey(x=>x.DesafioId);
        b.HasIndex(x=>new{x.UsuarioId,x.DesafioId}).HasDatabaseName("IX_UROutbox_Dueno");
        b.HasIndex(x=>new{x.Estado,x.NoAntesUtc,x.ExpiraUtc}).HasDatabaseName("IX_UROutbox_Elegible");
        b.HasOne<UsuarioRecuperacionDesafio>().WithMany().HasForeignKey(x=>new{x.UsuarioId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.UsuarioId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_UROutbox_Desafio");
    }
}
public sealed class CuentaClienteRecuperacionOutboxConfiguration : IEntityTypeConfiguration<CuentaClienteRecuperacionOutbox>
{
    public void Configure(EntityTypeBuilder<CuentaClienteRecuperacionOutbox> b)
    {
        RecuperacionMap.Outbox(b,"CuentaClienteRecuperacionOutbox");
        b.HasKey(x=>x.DesafioId);
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId}).HasDatabaseName("IX_CROutbox_Dueno");
        b.HasIndex(x=>new{x.Estado,x.NoAntesUtc,x.ExpiraUtc}).HasDatabaseName("IX_CROutbox_Elegible");
        b.HasOne<CuentaClienteRecuperacionDesafio>().WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CROutbox_Desafio");
    }
}
public sealed class UsuarioRecuperacionSesionConfiguration : IEntityTypeConfiguration<UsuarioRecuperacionSesion>
{
    public void Configure(EntityTypeBuilder<UsuarioRecuperacionSesion> b)
    {
        RecuperacionMap.Sesion(b,"UsuarioRecuperacionSesiones");
        b.HasKey(x=>x.Id);
        b.HasIndex(x=>x.DesafioId).IsUnique().HasDatabaseName("UX_URSesion_Desafio");
        b.HasIndex(x=>new{x.UsuarioId,x.DesafioId}).HasDatabaseName("IX_URSesion_Dueno");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_URSesion_Expira");
        b.HasOne<UsuarioRecuperacionDesafio>().WithMany().HasForeignKey(x=>new{x.UsuarioId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.UsuarioId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_URSesion_Desafio");
    }
}
public sealed class CuentaClienteRecuperacionSesionConfiguration : IEntityTypeConfiguration<CuentaClienteRecuperacionSesion>
{
    public void Configure(EntityTypeBuilder<CuentaClienteRecuperacionSesion> b)
    {
        RecuperacionMap.Sesion(b,"CuentaClienteRecuperacionSesiones");
        b.HasKey(x=>x.Id);
        b.HasIndex(x=>x.DesafioId).IsUnique().HasDatabaseName("UX_CRSesion_Desafio");
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId}).HasDatabaseName("IX_CRSesion_Dueno");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_CRSesion_Expira");
        b.HasOne<CuentaClienteRecuperacionDesafio>().WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.DesafioId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CRSesion_Desafio");
    }
}
