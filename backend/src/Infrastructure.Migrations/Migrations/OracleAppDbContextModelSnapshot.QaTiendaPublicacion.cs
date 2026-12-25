using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaTiendaPublicacion(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.TiendaPublicacion", b =>
        {
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<string>("Slug").IsRequired().HasMaxLength(63).HasColumnType("varchar(63)");
            b.Property<bool>("Publicada").HasColumnType("tinyint(1)");
            b.Property<bool>("SlugAutorizado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("SubdominioAutorizado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("DominioPropioAutorizado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("SlugHabilitado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("DominioPropioHabilitado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("SlugPrivadoHabilitado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("SubdominioPrivadoHabilitado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("DominioPropioPrivadoHabilitado").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.Property<bool>("SubdominioHabilitado").HasColumnType("tinyint(1)");
            b.Property<string>("DominioPropio").HasMaxLength(253).HasColumnType("varchar(253)");
            b.Property<string>("DesafioDns").HasMaxLength(64).HasColumnType("varchar(64)");
            b.Property<string>("DominioProveedorVerificado").HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<string>("DominioProveedorPreparado").HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<DateTime?>("DominioDnsAcreditadoHastaUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("DominioVerificadoUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("DominioValidoHastaUtc").HasColumnType("datetime(6)");
            b.Property<string>("Principal").IsRequired().HasMaxLength(12).HasColumnType("varchar(12)");
            b.Property<string>("Version").IsRequired().IsConcurrencyToken().HasMaxLength(32).HasColumnType("varchar(32)");
            b.HasKey("EmpresaId");
            b.HasIndex("Slug").IsUnique().HasDatabaseName("UX_TiendasPublicadas_Slug");
            b.HasIndex("DominioPropio").IsUnique().HasDatabaseName("UX_TiendasPublicadas_Dominio");
            b.ToTable("TiendasPublicadas");
            b.HasOne("Solqaryn.Domain.Entities.Empresa", null).WithOne()
                .HasForeignKey("Solqaryn.Domain.Entities.TiendaPublicacion", "EmpresaId")
                .OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Empresa", b =>
        {
            b.Property<string>("RazonSocial").HasMaxLength(250).HasColumnType("varchar(250)");
            b.Property<string>("CorreoContacto").HasMaxLength(254).HasColumnType("varchar(254)");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.ConfigEmpresa", b =>
        {
            b.Property<string>("Facebook").HasMaxLength(500).HasColumnType("varchar(500)");
            b.Property<string>("Instagram").HasMaxLength(500).HasColumnType("varchar(500)");
            b.Property<string>("WhatsApp").HasMaxLength(25).HasColumnType("varchar(25)");
            b.Property<string>("SitioWeb").HasMaxLength(500).HasColumnType("varchar(500)");
            b.Property<string>("TikTok").HasMaxLength(500).HasColumnType("varchar(500)");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.EmpresaConfiguracion", b =>
            { b.Property<string>("TikTok").HasMaxLength(500).HasColumnType("varchar(500)"); b.Property<DateTime>("FechaActualizacion").IsConcurrencyToken(); });
        QaStorefrontCuentaTenant(modelBuilder);
        QaRespaldoEmpresa(modelBuilder);
    }
}
