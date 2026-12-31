using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
 private static void QaVerificacionContactoCorreo(ModelBuilder m)
 {
  m.Entity("Solqaryn.Domain.Entities.UsuarioDesafioContacto",b=>b.HasAlternateKey("UsuarioId","Id").HasName("AK_UDesafioContacto_Dueno"));
  m.Entity("Solqaryn.Domain.Entities.CuentaClienteDesafioContacto",b=>b.HasAlternateKey("EmpresaId","CuentaClienteId","Id").HasName("AK_CDesafioContacto_Dueno"));
  m.Entity("Solqaryn.Domain.Entities.VerificacionContactoCorreoOutbox",b=>{
   b.Property<Guid>("DesafioId").HasColumnType("char(36)").ValueGeneratedNever();
   b.Property<int?>("UsuarioId").HasColumnType("int");
   b.Property<int?>("EmpresaId").HasColumnType("int");
   b.Property<int?>("CuentaClienteId").HasColumnType("int");
   b.Property<int>("Estado").HasColumnType("int");
   b.Property<int>("Intentos").HasColumnType("int");
   b.Property<long>("Revision").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<Guid?>("LeaseId").HasColumnType("char(36)");
   b.Property<DateTime?>("LeaseHastaUtc").HasColumnType("datetime(6)");
   b.Property<DateTime>("NoAntesUtc").HasColumnType("datetime(6)");
   b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("CerradoUtc").HasColumnType("datetime(6)");
   b.Property<int?>("ClaveVersion").HasColumnType("int");
   b.Property<byte[]>("Nonce").HasColumnType("binary(12)");
   b.Property<byte[]>("Cifrado").HasColumnType("varbinary(6)");
   b.Property<byte[]>("Tag").HasColumnType("binary(16)");
   b.HasKey("DesafioId");
   b.HasIndex("UsuarioId","DesafioId").HasDatabaseName("IX_VCCOutbox_Usuario");
   b.HasIndex("EmpresaId","CuentaClienteId","DesafioId").HasDatabaseName("IX_VCCOutbox_Cliente");
   b.HasIndex("Estado","NoAntesUtc","ExpiraUtc").HasDatabaseName("IX_VCCOutbox_Elegible");
   b.HasIndex("Estado","LeaseHastaUtc").HasDatabaseName("IX_VCCOutbox_Lease");
   b.ToTable("VerificacionContactoCorreoOutbox",t=>{
    t.HasCheckConstraint("CK_VerificacionContactoCorreoOutbox_Datos","Revision>0 AND Intentos BETWEEN 0 AND 10 AND NoAntesUtc<=ExpiraUtc");
    t.HasCheckConstraint("CK_VerificacionContactoCorreoOutbox_Estado","(Estado IN (1,2) AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND Nonce IS NOT NULL AND Cifrado IS NOT NULL AND LENGTH(Cifrado) IN (6,64) AND Tag IS NOT NULL AND ((Estado=1 AND LeaseId IS NULL AND LeaseHastaUtc IS NULL) OR (Estado=2 AND LeaseId IS NOT NULL AND LeaseHastaUtc IS NOT NULL))) OR (Estado BETWEEN 3 AND 5 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND Nonce IS NULL AND Cifrado IS NULL AND Tag IS NULL AND LeaseId IS NULL AND LeaseHastaUtc IS NULL)");
    t.HasCheckConstraint("CK_VCCOutbox_Propietario","(UsuarioId IS NOT NULL AND UsuarioId>0 AND EmpresaId IS NULL AND CuentaClienteId IS NULL) OR (UsuarioId IS NULL AND EmpresaId IS NOT NULL AND EmpresaId>0 AND CuentaClienteId IS NOT NULL AND CuentaClienteId>0)");
    t.HasCheckConstraint("CK_VCCOutbox_Codigo","Cifrado IS NULL OR LENGTH(Cifrado)=6");
   });
  });
  m.Entity("Solqaryn.Domain.Entities.VerificacionContactoCorreoOutbox",b=>{
   b.HasOne("Solqaryn.Domain.Entities.UsuarioDesafioContacto",null).WithMany().HasForeignKey("UsuarioId","DesafioId").HasPrincipalKey("UsuarioId","Id").OnDelete(DeleteBehavior.Cascade).HasConstraintName("FK_VCCOutbox_UsuarioDesafio");
   b.HasOne("Solqaryn.Domain.Entities.CuentaClienteDesafioContacto",null).WithMany().HasForeignKey("EmpresaId","CuentaClienteId","DesafioId").HasPrincipalKey("EmpresaId","CuentaClienteId","Id").OnDelete(DeleteBehavior.Cascade).HasConstraintName("FK_VCCOutbox_ClienteDesafio");
  });
 }
}
