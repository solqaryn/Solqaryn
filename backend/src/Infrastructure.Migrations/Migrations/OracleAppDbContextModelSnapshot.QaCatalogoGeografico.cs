using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaCatalogoGeografico(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Proveedor").IsRequired().HasMaxLength(120).HasColumnType("varchar(120)");
            b.Property<string>("Version").IsRequired().HasMaxLength(80).HasColumnType("varchar(80)");
            b.Property<string>("Documento").IsRequired().HasMaxLength(240).HasColumnType("varchar(240)");
            b.Property<string>("Licencia").IsRequired().HasMaxLength(120).HasColumnType("varchar(120)");
            b.Property<string>("Sha256").IsRequired().HasMaxLength(64).HasColumnType("varchar(64)");
            b.Property<DateTime>("FechaRegistroUtc").HasColumnType("datetime(6)");
            b.HasKey("Id");
            b.HasIndex("Proveedor","Version","Documento").IsUnique();
            b.ToTable("FuentesCatalogoGeografico");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.RegionGeografica", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(3).HasColumnType("varchar(3)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("Codigo").IsUnique();
            b.HasIndex("FuenteId");
            b.ToTable("RegionesGeograficas", t =>
            {
                t.HasCheckConstraint("CK_RegionesGeograficas_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PrefijoInternacional", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(3).HasColumnType("varchar(3)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activo").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("Codigo").IsUnique();
            b.HasIndex("FuenteId");
            b.ToTable("PrefijosInternacionales", t =>
            {
                t.HasCheckConstraint("CK_PrefijosInternacionales_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Idioma", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(35).HasColumnType("varchar(35)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activo").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("Codigo").IsUnique();
            b.HasIndex("FuenteId");
            b.ToTable("Idiomas", t =>
            {
                t.HasCheckConstraint("CK_Idiomas_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Moneda", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(3).HasColumnType("varchar(3)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("Codigo").IsUnique();
            b.HasIndex("FuenteId");
            b.ToTable("Monedas", t =>
            {
                t.HasCheckConstraint("CK_Monedas_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.ZonaHoraria", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(100).HasColumnType("varchar(100)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("Codigo").IsUnique();
            b.HasIndex("FuenteId");
            b.ToTable("ZonasHorarias", t =>
            {
                t.HasCheckConstraint("CK_ZonasHorarias_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Pais", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<string>("IsoAlfa2").IsRequired().HasMaxLength(2).HasColumnType("varchar(2)");
            b.Property<string>("IsoAlfa3").IsRequired().HasMaxLength(3).HasColumnType("varchar(3)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<int>("RegionId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<bool>("Activo").HasColumnType("tinyint(1)");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("IsoAlfa2").IsUnique();
            b.HasIndex("IsoAlfa3").IsUnique();
            b.HasIndex("RegionId");
            b.HasIndex("FuenteId");
            b.ToTable("Paises", t =>
            {
                t.HasCheckConstraint("CK_Paises_Iso2", "CHAR_LENGTH(`IsoAlfa2`)= 2 AND ASCII(SUBSTRING(`IsoAlfa2`,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa2`,2,1)) BETWEEN 65 AND 90");
                t.HasCheckConstraint("CK_Paises_Iso3", "CHAR_LENGTH(`IsoAlfa3`)= 3 AND ASCII(SUBSTRING(`IsoAlfa3`,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa3`,2,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa3`,3,1)) BETWEEN 65 AND 90");
                t.HasCheckConstraint("CK_Paises_Revision", "`Revision` > 0");
            });
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisPrefijo", b =>
        {
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("PrefijoId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.HasKey("PaisId","PrefijoId");
            b.HasIndex("PrefijoId");
            b.HasIndex("FuenteId");
            b.ToTable("PaisPrefijos");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisIdioma", b =>
        {
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("IdiomaId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.HasKey("PaisId","IdiomaId");
            b.HasIndex("IdiomaId");
            b.HasIndex("FuenteId");
            b.ToTable("PaisIdiomas");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisMoneda", b =>
        {
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("MonedaId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.HasKey("PaisId","MonedaId");
            b.HasIndex("MonedaId");
            b.HasIndex("FuenteId");
            b.ToTable("PaisMonedas");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisZonaHoraria", b =>
        {
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("ZonaHorariaId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.HasKey("PaisId","ZonaHorariaId");
            b.HasIndex("ZonaHorariaId");
            b.HasIndex("FuenteId");
            b.ToTable("PaisZonasHorarias");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.RegionGeografica", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PrefijoInternacional", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Idioma", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Moneda", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.ZonaHoraria", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Pais", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.RegionGeografica", null).WithMany().HasForeignKey("RegionId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisPrefijo", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais", null).WithMany("Prefijos").HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.PrefijoInternacional", null).WithMany().HasForeignKey("PrefijoId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisIdioma", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais", null).WithMany("Idiomas").HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.Idioma", null).WithMany().HasForeignKey("IdiomaId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisMoneda", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais", null).WithMany("Monedas").HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.Moneda", null).WithMany().HasForeignKey("MonedaId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.PaisZonaHoraria", b =>
        {
            b.HasOne("Solqaryn.Domain.Entities.Pais", null).WithMany("ZonasHorarias").HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.ZonaHoraria", null).WithMany().HasForeignKey("ZonaHorariaId").OnDelete(DeleteBehavior.Restrict).IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico", null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
    }
}
