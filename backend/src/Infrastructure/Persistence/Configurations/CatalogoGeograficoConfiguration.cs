using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class CatalogoGeograficoConfiguration :
    IEntityTypeConfiguration<FuenteCatalogoGeografico>,
    IEntityTypeConfiguration<RegionGeografica>,
    IEntityTypeConfiguration<Pais>,
    IEntityTypeConfiguration<PrefijoInternacional>,
    IEntityTypeConfiguration<Idioma>,
    IEntityTypeConfiguration<Moneda>,
    IEntityTypeConfiguration<ZonaHoraria>,
    IEntityTypeConfiguration<PaisPrefijo>,
    IEntityTypeConfiguration<PaisIdioma>,
    IEntityTypeConfiguration<PaisMoneda>,
    IEntityTypeConfiguration<PaisZonaHoraria>
{
    public void Configure(EntityTypeBuilder<FuenteCatalogoGeografico> b)
    {
        b.ToTable("FuentesCatalogoGeografico");
        b.HasKey(x => x.Id);
        b.Property(x => x.Proveedor).HasMaxLength(120).IsRequired();
        b.Property(x => x.Version).HasMaxLength(80).IsRequired();
        b.Property(x => x.Documento).HasMaxLength(240).IsRequired();
        b.Property(x => x.Licencia).HasMaxLength(120).IsRequired();
        b.Property(x => x.Sha256).HasMaxLength(64).IsRequired();
        b.HasIndex(x => new { x.Proveedor, x.Version, x.Documento }).IsUnique();
    }

    public void Configure(EntityTypeBuilder<RegionGeografica> b)
    {
        Referencia(b, "RegionesGeograficas", "Codigo", 3, "Revision");
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
    }

    public void Configure(EntityTypeBuilder<Pais> b)
    {
        b.ToTable("Paises", t =>
        {
            t.HasCheckConstraint("CK_Paises_Iso2", "CHAR_LENGTH(`IsoAlfa2`)= 2 AND ASCII(SUBSTRING(`IsoAlfa2`,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa2`,2,1)) BETWEEN 65 AND 90");
            t.HasCheckConstraint("CK_Paises_Iso3", "CHAR_LENGTH(`IsoAlfa3`)= 3 AND ASCII(SUBSTRING(`IsoAlfa3`,1,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa3`,2,1)) BETWEEN 65 AND 90 AND ASCII(SUBSTRING(`IsoAlfa3`,3,1)) BETWEEN 65 AND 90");
            t.HasCheckConstraint("CK_Paises_Revision", "`Revision` > 0");
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.IsoAlfa2).HasMaxLength(2).IsRequired();
        b.Property(x => x.IsoAlfa3).HasMaxLength(3).IsRequired();
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
        b.Property(x => x.Revision).IsConcurrencyToken();
        b.HasIndex(x => x.IsoAlfa2).IsUnique();
        b.HasIndex(x => x.IsoAlfa3).IsUnique();
        b.HasOne<RegionGeografica>().WithMany().HasForeignKey(x => x.RegionId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x => x.FuenteId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.Prefijos).WithOne().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.Idiomas).WithOne().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.Monedas).WithOne().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.ZonasHorarias).WithOne().HasForeignKey(x => x.PaisId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<PrefijoInternacional> b) => Referencia(b, "PrefijosInternacionales", "Codigo", 3, "Revision");
    public void Configure(EntityTypeBuilder<Idioma> b)
    {
        Referencia(b, "Idiomas", "Codigo", 35, "Revision");
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
    }
    public void Configure(EntityTypeBuilder<Moneda> b)
    {
        Referencia(b, "Monedas", "Codigo", 3, "Revision");
        b.Property(x => x.Nombre).HasMaxLength(150).IsRequired();
    }
    public void Configure(EntityTypeBuilder<ZonaHoraria> b) => Referencia(b, "ZonasHorarias", "Codigo", 100, "Revision");

    public void Configure(EntityTypeBuilder<PaisPrefijo> b)
    {
        Vinculo(b, "PaisPrefijos", "PrefijoId");
        b.HasOne<PrefijoInternacional>().WithMany().HasForeignKey(x => x.PrefijoId).OnDelete(DeleteBehavior.Restrict);
    }
    public void Configure(EntityTypeBuilder<PaisIdioma> b)
    {
        Vinculo(b, "PaisIdiomas", "IdiomaId");
        b.HasOne<Idioma>().WithMany().HasForeignKey(x => x.IdiomaId).OnDelete(DeleteBehavior.Restrict);
    }
    public void Configure(EntityTypeBuilder<PaisMoneda> b)
    {
        Vinculo(b, "PaisMonedas", "MonedaId");
        b.HasOne<Moneda>().WithMany().HasForeignKey(x => x.MonedaId).OnDelete(DeleteBehavior.Restrict);
    }
    public void Configure(EntityTypeBuilder<PaisZonaHoraria> b)
    {
        Vinculo(b, "PaisZonasHorarias", "ZonaHorariaId");
        b.HasOne<ZonaHoraria>().WithMany().HasForeignKey(x => x.ZonaHorariaId).OnDelete(DeleteBehavior.Restrict);
    }

    private static void Referencia<T>(EntityTypeBuilder<T> b, string tabla, string codigo, int longitud, string revision) where T : class
    {
        b.ToTable(tabla, t => t.HasCheckConstraint($"CK_{tabla}_Revision", "`Revision` > 0"));
        b.HasKey("Id");
        b.Property<string>(codigo).HasMaxLength(longitud).IsRequired();
        b.Property<long>(revision).IsConcurrencyToken();
        b.HasIndex(codigo).IsUnique();
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict);
    }

    private static void Vinculo<T>(EntityTypeBuilder<T> b, string tabla, string referencia) where T : class
    {
        b.ToTable(tabla);
        b.HasKey("PaisId", referencia);
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(referencia);
    }
}
