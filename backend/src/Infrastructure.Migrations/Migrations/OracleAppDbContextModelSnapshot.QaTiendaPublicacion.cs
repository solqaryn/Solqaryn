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
            b.Property<bool>("SubdominioHabilitado").HasColumnType("tinyint(1)");
            b.Property<string>("DominioPropio").HasMaxLength(253).HasColumnType("varchar(253)");
            b.Property<string>("DesafioDns").HasMaxLength(64).HasColumnType("varchar(64)");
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
        QaStorefrontCuentaTenant(modelBuilder);
    }
}
