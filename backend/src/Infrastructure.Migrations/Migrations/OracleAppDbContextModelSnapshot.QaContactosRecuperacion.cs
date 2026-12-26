using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
 private static void QaContactosRecuperacion(ModelBuilder m)
 {
  m.Entity("Solqaryn.Domain.Entities.TiendaCuentaCliente",b=>b.HasAlternateKey("EmpresaId","Id").HasName("AK_TiendaCuenta_Recuperacion"));
  m.Entity("Solqaryn.Domain.Entities.TiendaSesionCliente",b=>b.HasAlternateKey("CuentaClienteId","Id").HasName("AK_TiendaSesion_Recuperacion"));
  m.Entity("Solqaryn.Domain.Entities.UsuarioContactoRecuperacion",b=>{
   b.Property<int>("Id").HasColumnType("int").ValueGeneratedOnAdd();
   b.Property<int>("UsuarioId").HasColumnType("int");
   b.Property<int>("Canal").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int");
   b.Property<int?>("ClaveVersion").HasColumnType("int");
   b.Property<byte[]>("DestinoNonce").HasColumnType("binary(12)").IsRequired(false);
   b.Property<byte[]>("DestinoTag").HasColumnType("binary(16)").IsRequired(false);
   b.Property<byte[]>("DestinoCifrado").HasColumnType("varbinary(320)").IsRequired(false);
   b.Property<long>("Version").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ConsentimientoUtc").HasColumnType("datetime(6)");
   b.Property<string>("ConsentimientoVersion").HasColumnType("varchar(40)").HasMaxLength(40).IsRequired();
   b.Property<DateTime>("VerificadoUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("RevocadoUtc").HasColumnType("datetime(6)");
   b.HasKey("Id");
   b.HasIndex("UsuarioId","Canal","Proposito").HasDatabaseName("UX_UContacto_PropietarioCanal").IsUnique();
   b.ToTable("UsuarioContactosRecuperacion",t=>{
    t.HasCheckConstraint("CK_UsuarioContactosRecuperacion_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND ConsentimientoUtc<=VerificadoUtc");
    t.HasCheckConstraint("CK_UsuarioContactosRecuperacion_Cifrado","(RevocadoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0) OR (RevocadoUtc IS NOT NULL AND RevocadoUtc>=VerificadoUtc AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL)");
   });
  });
  m.Entity("Solqaryn.Domain.Entities.CuentaClienteContactoRecuperacion",b=>{
   b.Property<int>("Id").HasColumnType("int").ValueGeneratedOnAdd();
   b.Property<int>("EmpresaId").HasColumnType("int");
   b.Property<int>("CuentaClienteId").HasColumnType("int");
   b.Property<int>("Canal").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int");
   b.Property<int?>("ClaveVersion").HasColumnType("int");
   b.Property<byte[]>("DestinoNonce").HasColumnType("binary(12)").IsRequired(false);
   b.Property<byte[]>("DestinoTag").HasColumnType("binary(16)").IsRequired(false);
   b.Property<byte[]>("DestinoCifrado").HasColumnType("varbinary(320)").IsRequired(false);
   b.Property<long>("Version").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ConsentimientoUtc").HasColumnType("datetime(6)");
   b.Property<string>("ConsentimientoVersion").HasColumnType("varchar(40)").HasMaxLength(40).IsRequired();
   b.Property<DateTime>("VerificadoUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("RevocadoUtc").HasColumnType("datetime(6)");
   b.HasKey("Id");
   b.HasIndex("EmpresaId","CuentaClienteId","Canal","Proposito").HasDatabaseName("UX_CContacto_PropietarioCanal").IsUnique();
   b.ToTable("CuentaClienteContactosRecuperacion",t=>{
    t.HasCheckConstraint("CK_CuentaClienteContactosRecuperacion_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND ConsentimientoUtc<=VerificadoUtc");
    t.HasCheckConstraint("CK_CuentaClienteContactosRecuperacion_Cifrado","(RevocadoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0) OR (RevocadoUtc IS NOT NULL AND RevocadoUtc>=VerificadoUtc AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL)");
   });
  });
  m.Entity("Solqaryn.Domain.Entities.UsuarioDesafioContacto",b=>{
   b.Property<Guid>("Id").HasColumnType("char(36)");
   b.Property<int>("UsuarioId").HasColumnType("int");
   b.Property<int>("VersionSesion").HasColumnType("int");
   b.Property<int>("Canal").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int");
   b.Property<int>("Estado").HasColumnType("int");
   b.Property<int>("Intentos").HasColumnType("int");
   b.Property<int?>("ClaveVersion").HasColumnType("int");
   b.Property<byte[]>("DestinoNonce").HasColumnType("binary(12)").IsRequired(false);
   b.Property<byte[]>("DestinoTag").HasColumnType("binary(16)").IsRequired(false);
   b.Property<byte[]>("DestinoCifrado").HasColumnType("varbinary(320)").IsRequired(false);
   b.Property<long>("Version").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ConsentimientoUtc").HasColumnType("datetime(6)");
   b.Property<string>("ConsentimientoVersion").HasColumnType("varchar(40)").HasMaxLength(40).IsRequired();
   b.Property<byte[]>("ComprobanteHmac").HasColumnType("binary(32)").IsRequired(false);
   b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("CerradoUtc").HasColumnType("datetime(6)");
   b.HasKey("Id");
   b.HasIndex("UsuarioId","Canal","Proposito","Estado","ExpiraUtc").HasDatabaseName("IX_UDesafio_Contexto");
   b.HasIndex("ExpiraUtc").HasDatabaseName("IX_UDesafio_Expira");
   b.ToTable("UsuarioDesafiosContacto",t=>{
    t.HasCheckConstraint("CK_UDesafio_VersionSesion","VersionSesion>0");
    t.HasCheckConstraint("CK_UsuarioDesafiosContacto_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 5 AND ExpiraUtc>ConsentimientoUtc AND (CerradoUtc IS NULL OR CerradoUtc>=ConsentimientoUtc)");
    t.HasCheckConstraint("CK_UsuarioDesafiosContacto_Cifrado","(Estado=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0 AND ComprobanteHmac IS NOT NULL) OR (Estado<>1 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL AND ComprobanteHmac IS NULL)");
   });
  });
  m.Entity("Solqaryn.Domain.Entities.CuentaClienteDesafioContacto",b=>{
   b.Property<Guid>("Id").HasColumnType("char(36)");
   b.Property<int>("EmpresaId").HasColumnType("int");
   b.Property<int>("CuentaClienteId").HasColumnType("int");
   b.Property<int>("SesionClienteId").HasColumnType("int");
   b.Property<int>("Canal").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int");
   b.Property<int>("Estado").HasColumnType("int");
   b.Property<int>("Intentos").HasColumnType("int");
   b.Property<int?>("ClaveVersion").HasColumnType("int");
   b.Property<byte[]>("DestinoNonce").HasColumnType("binary(12)").IsRequired(false);
   b.Property<byte[]>("DestinoTag").HasColumnType("binary(16)").IsRequired(false);
   b.Property<byte[]>("DestinoCifrado").HasColumnType("varbinary(320)").IsRequired(false);
   b.Property<long>("Version").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ConsentimientoUtc").HasColumnType("datetime(6)");
   b.Property<string>("ConsentimientoVersion").HasColumnType("varchar(40)").HasMaxLength(40).IsRequired();
   b.Property<byte[]>("ComprobanteHmac").HasColumnType("binary(32)").IsRequired(false);
   b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("CerradoUtc").HasColumnType("datetime(6)");
   b.HasKey("Id");
   b.HasIndex("EmpresaId","CuentaClienteId","Canal","Proposito","Estado","ExpiraUtc").HasDatabaseName("IX_CDesafio_Contexto");
   b.HasIndex("ExpiraUtc").HasDatabaseName("IX_CDesafio_Expira");
   b.HasIndex("CuentaClienteId","SesionClienteId").HasDatabaseName("IX_CDesafio_Sesion");
   b.ToTable("CuentaClienteDesafiosContacto",t=>{
    t.HasCheckConstraint("CK_CuentaClienteDesafiosContacto_Datos","Canal BETWEEN 1 AND 3 AND Proposito=1 AND Version>0 AND Estado BETWEEN 1 AND 5 AND Intentos BETWEEN 0 AND 5 AND ExpiraUtc>ConsentimientoUtc AND (CerradoUtc IS NULL OR CerradoUtc>=ConsentimientoUtc)");
    t.HasCheckConstraint("CK_CuentaClienteDesafiosContacto_Cifrado","(Estado=1 AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND DestinoNonce IS NOT NULL AND DestinoTag IS NOT NULL AND DestinoCifrado IS NOT NULL AND LENGTH(DestinoCifrado)>0 AND ComprobanteHmac IS NOT NULL) OR (Estado<>1 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND DestinoNonce IS NULL AND DestinoTag IS NULL AND DestinoCifrado IS NULL AND ComprobanteHmac IS NULL)");
   });
  });
  m.Entity("Solqaryn.Domain.Entities.UsuarioContactoRecuperacion",b=>{
   b.HasOne("Solqaryn.Domain.Entities.Usuario","Usuario").WithMany().HasForeignKey("UsuarioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_UContacto_Usuario");
   b.Navigation("Usuario");
  });
  m.Entity("Solqaryn.Domain.Entities.CuentaClienteContactoRecuperacion",b=>{
   b.HasOne("Solqaryn.Domain.Entities.TiendaCuentaCliente","CuentaCliente").WithMany().HasForeignKey("EmpresaId","CuentaClienteId").HasPrincipalKey("EmpresaId","Id").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_CContacto_CuentaEmpresa");
   b.Navigation("CuentaCliente");
  });
  m.Entity("Solqaryn.Domain.Entities.UsuarioDesafioContacto",b=>{
   b.HasOne("Solqaryn.Domain.Entities.Usuario","Usuario").WithMany().HasForeignKey("UsuarioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_UDesafio_Usuario");
   b.Navigation("Usuario");
  });
  m.Entity("Solqaryn.Domain.Entities.CuentaClienteDesafioContacto",b=>{
   b.HasOne("Solqaryn.Domain.Entities.TiendaCuentaCliente","CuentaCliente").WithMany().HasForeignKey("EmpresaId","CuentaClienteId").HasPrincipalKey("EmpresaId","Id").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_CDesafio_CuentaEmpresa");
   b.HasOne("Solqaryn.Domain.Entities.TiendaSesionCliente",null).WithMany().HasForeignKey("CuentaClienteId","SesionClienteId").HasPrincipalKey("CuentaClienteId","Id").OnDelete(DeleteBehavior.Cascade).IsRequired().HasConstraintName("FK_CDesafio_SesionCuenta");
   b.Navigation("CuentaCliente");
  });
 }
}
