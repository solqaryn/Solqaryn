using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence;
internal static class LocalizacionRegionalModel
{
    internal const string Forma="(PaisLocalizacionId IS NULL AND IdiomaLocalizacionId IS NULL AND ZonaHorariaLocalizacionId IS NULL) OR (PaisLocalizacionId IS NOT NULL AND IdiomaLocalizacionId IS NOT NULL AND ZonaHorariaLocalizacionId IS NOT NULL)";
    public static void Configure(ModelBuilder model)
    {
        Config(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones");
        Config(model.Entity<ConfigEmpresa>(),"ConfigEmpresas");
        Config(model.Entity<Usuario>(),"Usuarios");
        Config(model.Entity<UsuarioEmpresa>(),"UsuarioEmpresas");
    }
    private static void Config<T>(EntityTypeBuilder<T> b,string tabla)where T:class
    {
        foreach(var n in new[]{"PaisLocalizacionId","IdiomaLocalizacionId","ZonaHorariaLocalizacionId"})b.Property<int?>(n);
        b.HasOne<PaisIdioma>().WithMany().HasForeignKey("PaisLocalizacionId","IdiomaLocalizacionId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_LocIdioma");
        b.HasOne<PaisZonaHoraria>().WithMany().HasForeignKey("PaisLocalizacionId","ZonaHorariaLocalizacionId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_LocZona");
        b.HasIndex("PaisLocalizacionId","IdiomaLocalizacionId").HasDatabaseName($"IX_{tabla}_LocIdioma");
        b.HasIndex("PaisLocalizacionId","ZonaHorariaLocalizacionId").HasDatabaseName($"IX_{tabla}_LocZona");
        b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_LocForma",Forma));
    }
}
