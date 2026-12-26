using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
 private static void QaPoliticasIntentos(ModelBuilder m)
 {
  m.Entity("Solqaryn.Domain.Security.PoliticaIntentosGlobal",b=>{
   b.Property<int>("Proposito").HasColumnType("int").ValueGeneratedNever();
   b.Property<int>("Umbral").HasColumnType("int");
   b.Property<int>("VentanaSegundos").HasColumnType("int");
   b.Property<int>("BloqueoBaseSegundos").HasColumnType("int");
   b.Property<int>("BloqueoMaximoSegundos").HasColumnType("int");
   b.Property<long>("Revision").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ActualizadaUtc").HasColumnType("datetime(6)");
   b.HasKey("Proposito");
   b.ToTable("PoliticasIntentosGlobales",t=>{
    t.HasCheckConstraint("CK_PoliticasIntentosGlobales_Valores","Proposito BETWEEN 1 AND 4 AND Umbral IN (3,5,10) AND VentanaSegundos BETWEEN 60 AND 86400 AND BloqueoBaseSegundos>=30 AND BloqueoMaximoSegundos>=BloqueoBaseSegundos AND BloqueoMaximoSegundos<=86400 AND Revision>0");
   });
  });
  m.Entity("Solqaryn.Domain.Security.PoliticaIntentosEmpresa",b=>{
   b.Property<int>("EmpresaId").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int").ValueGeneratedNever();
   b.Property<int>("Umbral").HasColumnType("int");
   b.Property<int>("VentanaSegundos").HasColumnType("int");
   b.Property<int>("BloqueoBaseSegundos").HasColumnType("int");
   b.Property<int>("BloqueoMaximoSegundos").HasColumnType("int");
   b.Property<long>("Revision").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<DateTime>("ActualizadaUtc").HasColumnType("datetime(6)");
   b.Property<long>("RevisionGlobal").HasColumnType("bigint");
   b.HasKey("EmpresaId","Proposito");
   b.HasIndex("Proposito").HasDatabaseName("IX_PolIntentos_Proposito");
   b.ToTable("PoliticasIntentosEmpresa",t=>{
    t.HasCheckConstraint("CK_PoliticasIntentosEmpresa_Valores","Proposito BETWEEN 1 AND 4 AND Umbral IN (3,5,10) AND VentanaSegundos BETWEEN 60 AND 86400 AND BloqueoBaseSegundos>=30 AND BloqueoMaximoSegundos>=BloqueoBaseSegundos AND BloqueoMaximoSegundos<=86400 AND Revision>0 AND RevisionGlobal>0");
   });
  });
  m.Entity("Solqaryn.Domain.Security.UsuarioEstadoIntentos",b=>{
   b.Property<int>("UsuarioId").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int").ValueGeneratedNever();
   b.Property<int>("Fallos").HasColumnType("int");
   b.Property<DateTime?>("InicioVentanaUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("BloqueadoHastaUtc").HasColumnType("datetime(6)");
   b.Property<int>("Ciclos").HasColumnType("int");
   b.Property<long>("RevisionGlobal").HasColumnType("bigint");
   b.Property<long>("Revision").HasColumnType("bigint").IsConcurrencyToken();
   b.HasKey("UsuarioId","Proposito");
   b.HasIndex("Proposito").HasDatabaseName("IX_UIntentos_Proposito");
   b.ToTable("UsuarioEstadoIntentos",t=>{
    t.HasCheckConstraint("CK_UsuarioEstadoIntentos_Valores","Proposito BETWEEN 1 AND 4 AND Fallos BETWEEN 0 AND 10 AND Ciclos BETWEEN 0 AND 10 AND RevisionGlobal>0 AND Revision>0");
    t.HasCheckConstraint("CK_UsuarioEstadoIntentos_Ventana","(Fallos=0 AND InicioVentanaUtc IS NULL AND BloqueadoHastaUtc IS NULL AND Ciclos=0) OR (Fallos>0 AND InicioVentanaUtc IS NOT NULL AND (BloqueadoHastaUtc IS NULL OR BloqueadoHastaUtc>=InicioVentanaUtc))");
   });
  });
  m.Entity("Solqaryn.Domain.Security.CuentaClienteEstadoIntentos",b=>{
   b.Property<int>("EmpresaId").HasColumnType("int");
   b.Property<int>("CuentaClienteId").HasColumnType("int");
   b.Property<int>("Proposito").HasColumnType("int").ValueGeneratedNever();
   b.Property<int>("Fallos").HasColumnType("int");
   b.Property<DateTime?>("InicioVentanaUtc").HasColumnType("datetime(6)");
   b.Property<DateTime?>("BloqueadoHastaUtc").HasColumnType("datetime(6)");
   b.Property<int>("Ciclos").HasColumnType("int");
   b.Property<long>("RevisionGlobal").HasColumnType("bigint");
   b.Property<long>("Revision").HasColumnType("bigint").IsConcurrencyToken();
   b.Property<long?>("RevisionEmpresa").HasColumnType("bigint");
   b.HasKey("EmpresaId","CuentaClienteId","Proposito");
   b.HasIndex("Proposito").HasDatabaseName("IX_CIntentos_Proposito");
   b.ToTable("CuentaClienteEstadoIntentos",t=>{
    t.HasCheckConstraint("CK_CuentaClienteEstadoIntentos_Valores","Proposito BETWEEN 1 AND 4 AND Fallos BETWEEN 0 AND 10 AND Ciclos BETWEEN 0 AND 10 AND RevisionGlobal>0 AND Revision>0 AND (RevisionEmpresa IS NULL OR RevisionEmpresa>0)");
    t.HasCheckConstraint("CK_CuentaClienteEstadoIntentos_Ventana","(Fallos=0 AND InicioVentanaUtc IS NULL AND BloqueadoHastaUtc IS NULL AND Ciclos=0) OR (Fallos>0 AND InicioVentanaUtc IS NOT NULL AND (BloqueadoHastaUtc IS NULL OR BloqueadoHastaUtc>=InicioVentanaUtc))");
   });
  });
  m.Entity("Solqaryn.Domain.Security.PoliticaIntentosEmpresa",b=>{
   b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany().HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_PolIntentos_Empresa");
   b.HasOne("Solqaryn.Domain.Security.PoliticaIntentosGlobal",null).WithMany().HasForeignKey("Proposito").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_PolIntentos_PoliticaGlobal");
  });
  m.Entity("Solqaryn.Domain.Security.UsuarioEstadoIntentos",b=>{
   b.HasOne("Solqaryn.Domain.Entities.Usuario",null).WithMany().HasForeignKey("UsuarioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_UIntentos_Usuario");
   b.HasOne("Solqaryn.Domain.Security.PoliticaIntentosGlobal",null).WithMany().HasForeignKey("Proposito").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_UIntentos_Proposito");
  });
  m.Entity("Solqaryn.Domain.Security.CuentaClienteEstadoIntentos",b=>{
   b.HasOne("Solqaryn.Domain.Entities.TiendaCuentaCliente",null).WithMany().HasForeignKey("EmpresaId","CuentaClienteId").HasPrincipalKey("EmpresaId","Id").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_CIntentos_EmpresaCuenta");
   b.HasOne("Solqaryn.Domain.Security.PoliticaIntentosGlobal",null).WithMany().HasForeignKey("Proposito").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_CIntentos_Proposito");
  });
 }
}
