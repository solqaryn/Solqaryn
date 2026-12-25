using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaIdentidadDiferenciada(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Usuario",b=>{
            b.Property<int>("VersionSesion").IsConcurrencyToken().ValueGeneratedOnAdd().HasColumnType("int").HasDefaultValue(1);
            b.ToTable("Usuarios",t=>t.HasCheckConstraint("CK_Usuarios_VersionSesion","`VersionSesion` >= 1"));
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.ConversionIdentidadEmpresa",b=>{
            b.Property<int>("UsuarioEmpresaId").HasColumnType("int");
            b.Property<int>("AutorizadoPorUsuarioId").HasColumnType("int");
            b.Property<DateTime>("FechaUtc").HasColumnType("datetime(6)");
            b.Property<string>("Motivo").IsRequired().HasMaxLength(250).HasColumnType("varchar(250)");
            b.HasKey("UsuarioEmpresaId");
            b.HasIndex("AutorizadoPorUsuarioId").HasDatabaseName("IX_ConversionIdentidadEmpresa_Actor");
            b.ToTable("ConversionesIdentidadEmpresa",t=>t.HasCheckConstraint("CK_ConversionIdentidadEmpresa_Motivo","LENGTH(TRIM(`Motivo`)) > 0"));
            b.HasOne("Solqaryn.Domain.Entities.UsuarioEmpresa",null).WithMany().HasForeignKey("UsuarioEmpresaId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ConversionIdentidadEmpresa_Membresia");
            b.HasOne("Solqaryn.Domain.Entities.Usuario",null).WithMany().HasForeignKey("AutorizadoPorUsuarioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ConversionIdentidadEmpresa_Actor");
        });
    }
}
