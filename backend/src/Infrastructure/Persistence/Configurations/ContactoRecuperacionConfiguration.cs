using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

internal static class ContactoRecuperacionMap
{
    internal static void Cifrado<T>(EntityTypeBuilder<T> b) where T:class
    {
        b.Property<byte[]?>("DestinoNonce").HasColumnType("binary(12)").IsRequired(false);
        b.Property<byte[]?>("DestinoTag").HasColumnType("binary(16)").IsRequired(false);
        b.Property<byte[]?>("DestinoCifrado").HasColumnType("varbinary(320)").IsRequired(false);
        b.Property<int?>("ClaveVersion").IsRequired(false);
        b.Property<long>("Version").IsConcurrencyToken().IsRequired();
        b.Property<string>("ConsentimientoVersion").HasMaxLength(40).IsRequired();
    }
    internal static void EstadoContacto<T>(EntityTypeBuilder<T> b,string tabla) where T:class
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND ConsentimientoUtc<=VerificadoUtc");
            t.HasCheckConstraint("CK_"+tabla+"_Cifrado","(RevocadoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0) OR (RevocadoUtc IS NOT NULL AND RevocadoUtc>=VerificadoUtc AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL)");
        });
    }
    internal static void EstadoDesafio<T>(EntityTypeBuilder<T> b,string tabla) where T:class
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 5 AND ExpiraUtc>ConsentimientoUtc AND (CerradoUtc IS NULL OR CerradoUtc>=ConsentimientoUtc)");
            t.HasCheckConstraint("CK_"+tabla+"_Cifrado","(Estado=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0 AND ComprobanteHmac IS NOT NULL) OR (Estado<>1 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL AND ComprobanteHmac IS NULL)");
        });
    }
    internal static void Desafio<T>(EntityTypeBuilder<T> b) where T:class
    {
        Cifrado(b);
        b.Property<byte[]?>("ComprobanteHmac").HasColumnType("binary(32)").IsRequired(false);
        b.Property<Guid>("Id").ValueGeneratedNever();
    }
}

public sealed class UsuarioContactoRecuperacionConfiguration : IEntityTypeConfiguration<UsuarioContactoRecuperacion>
{
    public void Configure(EntityTypeBuilder<UsuarioContactoRecuperacion> b)
    {
        b.ToTable("UsuarioContactosRecuperacion");
        b.HasKey(x=>x.Id);
        b.HasOne(x=>x.Usuario).WithMany().HasForeignKey(x=>x.UsuarioId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_UContacto_Usuario");
        b.HasIndex(x=>new {x.UsuarioId,x.Canal,x.Proposito}).IsUnique().HasDatabaseName("UX_UContacto_PropietarioCanal");
        ContactoRecuperacionMap.Cifrado(b);
        ContactoRecuperacionMap.EstadoContacto(b,"UsuarioContactosRecuperacion");
    }
}
public sealed class CuentaClienteContactoRecuperacionConfiguration : IEntityTypeConfiguration<CuentaClienteContactoRecuperacion>
{
    public void Configure(EntityTypeBuilder<CuentaClienteContactoRecuperacion> b)
    {
        b.ToTable("CuentaClienteContactosRecuperacion");
        b.HasKey(x=>x.Id);
        b.HasOne(x=>x.CuentaCliente).WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CContacto_CuentaEmpresa");
        b.HasIndex(x=>new {x.EmpresaId,x.CuentaClienteId,x.Canal,x.Proposito}).IsUnique().HasDatabaseName("UX_CContacto_PropietarioCanal");
        ContactoRecuperacionMap.Cifrado(b);
        ContactoRecuperacionMap.EstadoContacto(b,"CuentaClienteContactosRecuperacion");
    }
}
public sealed class UsuarioDesafioContactoConfiguration : IEntityTypeConfiguration<UsuarioDesafioContacto>
{
    public void Configure(EntityTypeBuilder<UsuarioDesafioContacto> b)
    {
        b.ToTable("UsuarioDesafiosContacto");
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.UsuarioId,x.Id}).HasName("AK_UDesafioContacto_Dueno");
        b.HasOne(x=>x.Usuario).WithMany().HasForeignKey(x=>x.UsuarioId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_UDesafio_Usuario");
        b.HasIndex(x=>new{x.UsuarioId,x.Canal,x.Proposito,x.Estado,x.ExpiraUtc}).HasDatabaseName("IX_UDesafio_Contexto");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_UDesafio_Expira");
        ContactoRecuperacionMap.Desafio(b);
        ContactoRecuperacionMap.EstadoDesafio(b,"UsuarioDesafiosContacto");
        b.ToTable("UsuarioDesafiosContacto",t=>t.HasCheckConstraint("CK_UDesafio_VersionSesion","VersionSesion>0"));
    }
}
public sealed class CuentaClienteDesafioContactoConfiguration : IEntityTypeConfiguration<CuentaClienteDesafioContacto>
{
    public void Configure(EntityTypeBuilder<CuentaClienteDesafioContacto> b)
    {
        b.ToTable("CuentaClienteDesafiosContacto");
        b.HasKey(x=>x.Id);
        b.HasAlternateKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).HasName("AK_CDesafioContacto_Dueno");
        b.HasOne(x=>x.CuentaCliente).WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CDesafio_CuentaEmpresa");
        // Este FK impide incluso una sesión existente de otra cuenta.
        // La purga de sesiones expiradas elimina desafíos efímeros dependientes; el evento de auditoría permanece.
        b.HasOne<TiendaSesionCliente>().WithMany().HasForeignKey(x=>new{x.CuentaClienteId,x.SesionClienteId})
            .HasPrincipalKey(x=>new{x.CuentaClienteId,x.Id}).OnDelete(DeleteBehavior.Cascade).HasConstraintName("FK_CDesafio_SesionCuenta");
        b.HasIndex(x=>new{x.EmpresaId,x.CuentaClienteId,x.Canal,x.Proposito,x.Estado,x.ExpiraUtc}).HasDatabaseName("IX_CDesafio_Contexto");
        b.HasIndex(x=>new{x.CuentaClienteId,x.SesionClienteId}).HasDatabaseName("IX_CDesafio_Sesion");
        b.HasIndex(x=>x.ExpiraUtc).HasDatabaseName("IX_CDesafio_Expira");
        ContactoRecuperacionMap.Desafio(b);
        ContactoRecuperacionMap.EstadoDesafio(b,"CuentaClienteDesafiosContacto");
    }
}
