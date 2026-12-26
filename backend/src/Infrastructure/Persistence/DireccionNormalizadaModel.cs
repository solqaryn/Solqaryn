using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence;

// Reutilizar las entidades de propietario existentes, sin una tabla de direcciones
// que permitiera equivocarse de dueño. La implementación debe verificar nombres
// físicos y límites de cada entidad antes de configurar.
internal static class DireccionNormalizadaModel
{
    public static void Configure(ModelBuilder model)
    {
        ConfigurarLocalidad(model);
        Configurar(model.Entity<Empresa>(),"Empresas");
        Configurar(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones");
        Configurar(model.Entity<Cliente>(),"Clientes");
        Configurar(model.Entity<Proveedor>(),"Proveedores");
        Configurar(model.Entity<Sucursal>(),"Sucursales");
        Configurar(model.Entity<TiendaDireccionCliente>(),"TiendaDireccionesCliente");
        var c=model.Entity<CostoEnvio>();
        c.HasOne<Pais>().WithMany().HasForeignKey("PaisCoberturaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CostoEnvio_CoberturaPais");
        c.HasOne<DivisionAdministrativa>().WithMany().HasForeignKey("PaisCoberturaId","DivisionCoberturaId").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CostoEnvio_CoberturaDivision");
        c.HasOne<LocalidadGeografica>().WithMany().HasForeignKey("PaisCoberturaId","DivisionCoberturaId","LocalidadCoberturaId").HasPrincipalKey("PaisId","DivisionId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CostoEnvio_CoberturaLocalidad");
        c.HasIndex("PaisCoberturaId","DivisionCoberturaId","LocalidadCoberturaId").HasDatabaseName("IX_CostoEnvio_CoberturaLocalidad");
        c.ToTable("CostosEnvio",t=>t.HasCheckConstraint("CK_CostoEnvio_CoberturaForma","(PaisCoberturaId IS NULL AND DivisionCoberturaId IS NULL AND LocalidadCoberturaId IS NULL) OR (PaisCoberturaId IS NOT NULL AND EsPredeterminado=0 AND (LocalidadCoberturaId IS NULL OR DivisionCoberturaId IS NOT NULL))"));
    }
    public const string Forma="(PaisDireccionId IS NULL AND DivisionDireccionId IS NULL AND LocalidadDireccionId IS NULL AND ZonaDireccion IS NULL AND CodigoPostalDireccion IS NULL) OR (PaisDireccionId IS NOT NULL AND (LocalidadDireccionId IS NULL OR DivisionDireccionId IS NOT NULL))";
    public static void Configurar<T>(EntityTypeBuilder<T> b,string tabla) where T:class
    {
        b.Property<int?>("PaisDireccionId");b.Property<int?>("DivisionDireccionId");b.Property<int?>("LocalidadDireccionId");
        b.Property<string>("ZonaDireccion").HasMaxLength(150);
        b.Property<string>("CodigoPostalDireccion").HasMaxLength(32);
        b.HasOne<Pais>().WithMany().HasForeignKey("PaisDireccionId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_DirPais");
        b.HasOne<DivisionAdministrativa>().WithMany().HasForeignKey("PaisDireccionId","DivisionDireccionId").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_DirDivision");
        b.HasOne<LocalidadGeografica>().WithMany().HasForeignKey("PaisDireccionId","DivisionDireccionId","LocalidadDireccionId").HasPrincipalKey("PaisId","DivisionId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_DirLocalidad");
        b.HasIndex("PaisDireccionId","DivisionDireccionId","LocalidadDireccionId").HasDatabaseName($"IX_{tabla}_DirLocalidad");
        b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_DirForma",Forma));
    }
    // Añadir la clave en la configuración de GEO02 y en el snapshot exacto.
    public static void ConfigurarLocalidad(ModelBuilder model)=>
        model.Entity<LocalidadGeografica>().HasAlternateKey(x=>new{x.PaisId,x.DivisionId,x.Id}).HasName("AK_Localidad_PaisDivisionId");
}
