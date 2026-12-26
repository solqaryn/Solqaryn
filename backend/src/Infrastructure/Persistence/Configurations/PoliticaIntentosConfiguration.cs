using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

internal static class ContratoIntentos
{
    public static void Politica<T>(EntityTypeBuilder<T> b,string tabla) where T:class
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Valores","Proposito BETWEEN 1 AND 4 AND Umbral IN (3,5,10) AND VentanaSegundos BETWEEN 60 AND 86400 AND BloqueoBaseSegundos>=30 AND BloqueoMaximoSegundos>=BloqueoBaseSegundos AND BloqueoMaximoSegundos<=86400 AND Revision>0"+(tabla=="PoliticasIntentosEmpresa"?" AND RevisionGlobal>0":""));
        });
        b.Property<long>("Revision").IsConcurrencyToken();
        b.Property<PropositoIntento>("Proposito").HasConversion<int>().ValueGeneratedNever();
        b.Property<DateTime>("ActualizadaUtc").HasColumnType("datetime(6)");
    }
    public static void Contador<T>(EntityTypeBuilder<T> b,string tabla,bool cliente) where T:class
    {
        b.ToTable(tabla,t=>{
            t.HasCheckConstraint("CK_"+tabla+"_Valores","Proposito BETWEEN 1 AND 4 AND Fallos BETWEEN 0 AND 10 AND Ciclos BETWEEN 0 AND 10 AND RevisionGlobal>0 AND Revision>0"+(cliente?" AND (RevisionEmpresa IS NULL OR RevisionEmpresa>0)":""));
            t.HasCheckConstraint("CK_"+tabla+"_Ventana","(Fallos=0 AND InicioVentanaUtc IS NULL AND BloqueadoHastaUtc IS NULL AND Ciclos=0) OR (Fallos>0 AND InicioVentanaUtc IS NOT NULL AND (BloqueadoHastaUtc IS NULL OR BloqueadoHastaUtc>=InicioVentanaUtc))");
        });
        b.Property<long>("Revision").IsConcurrencyToken();
        b.Property<PropositoIntento>("Proposito").HasConversion<int>().ValueGeneratedNever();
        b.Property<DateTime?>("InicioVentanaUtc").HasColumnType("datetime(6)");
        b.Property<DateTime?>("BloqueadoHastaUtc").HasColumnType("datetime(6)");
    }
}
public sealed class PoliticaIntentosGlobalConfiguration : IEntityTypeConfiguration<PoliticaIntentosGlobal>
{
    public void Configure(EntityTypeBuilder<PoliticaIntentosGlobal> b)
    {
        ContratoIntentos.Politica(b,"PoliticasIntentosGlobales");
        b.HasKey(x=>x.Proposito);
    }
}
public sealed class PoliticaIntentosEmpresaConfiguration : IEntityTypeConfiguration<PoliticaIntentosEmpresa>
{
    public void Configure(EntityTypeBuilder<PoliticaIntentosEmpresa> b)
    {
        ContratoIntentos.Politica(b,"PoliticasIntentosEmpresa");
        b.HasKey(x=>new{x.EmpresaId,x.Proposito});
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_PolIntentos_Empresa");
        b.HasOne<PoliticaIntentosGlobal>().WithMany().HasForeignKey(x=>x.Proposito).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_PolIntentos_PoliticaGlobal");
        b.HasIndex(x=>x.Proposito).HasDatabaseName("IX_PolIntentos_Proposito");
    }
}
public sealed class UsuarioEstadoIntentosConfiguration : IEntityTypeConfiguration<UsuarioEstadoIntentos>
{
    public void Configure(EntityTypeBuilder<UsuarioEstadoIntentos> b)
    {
        ContratoIntentos.Contador(b,"UsuarioEstadoIntentos",false);
        b.HasKey(x=>new{x.UsuarioId,x.Proposito});
        b.HasOne<Usuario>().WithMany().HasForeignKey(x=>x.UsuarioId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_UIntentos_Usuario");
        b.HasOne<PoliticaIntentosGlobal>().WithMany().HasForeignKey(x=>x.Proposito).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_UIntentos_Proposito");
        b.HasIndex(x=>x.Proposito).HasDatabaseName("IX_UIntentos_Proposito");
    }
}
public sealed class CuentaClienteEstadoIntentosConfiguration : IEntityTypeConfiguration<CuentaClienteEstadoIntentos>
{
    public void Configure(EntityTypeBuilder<CuentaClienteEstadoIntentos> b)
    {
        ContratoIntentos.Contador(b,"CuentaClienteEstadoIntentos",true);
        b.HasKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Proposito});
        b.HasOne<TiendaCuentaCliente>().WithMany().HasForeignKey(x=>new{x.EmpresaId,x.CuentaClienteId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.Id}).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CIntentos_EmpresaCuenta");
        b.HasOne<PoliticaIntentosGlobal>().WithMany().HasForeignKey(x=>x.Proposito).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CIntentos_Proposito");
        b.HasIndex(x=>x.Proposito).HasDatabaseName("IX_CIntentos_Proposito");
    }
}
