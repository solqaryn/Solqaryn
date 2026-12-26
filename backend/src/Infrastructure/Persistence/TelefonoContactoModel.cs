using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence;

public static class TelefonoContactoModel
{
    private static void Par<TEntity>(EntityTypeBuilder<TEntity> b,string tabla,string campo) where TEntity:class
    {
        var numero=campo+"E164";
        var regla=campo+"ReglaId";
        b.Property<string?>(numero).HasMaxLength(16);
        b.Property<int?>(regla);
        b.HasIndex(regla).HasDatabaseName($"IX_{tabla}_{regla}");
        b.HasOne<ReglaTelefonicaPais>().WithMany().HasForeignKey(regla).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName($"FK_{tabla}_{regla}");
        b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_{campo}_Pareado",
            $"({numero} IS NULL AND {regla} IS NULL) OR ({numero} IS NOT NULL AND {regla} IS NOT NULL)"));
    }
    public static void Configure(ModelBuilder model)
    {
        Par(model.Entity<Cliente>(),"Clientes","Telefono");
        Par(model.Entity<Proveedor>(),"Proveedores","Telefono");
        Par(model.Entity<Sucursal>(),"Sucursales","Telefono");
        Par(model.Entity<Usuario>(),"Usuarios","Telefono");
        Par(model.Entity<Empresa>(),"Empresas","Telefono");
        Par(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones","Telefono");
        Par(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones","WhatsApp");
        Par(model.Entity<ConfigEmpresa>(),"ConfigEmpresas","WhatsApp");
        Par(model.Entity<TiendaDireccionCliente>(),"TiendaDireccionesCliente","Telefono");
        model.Entity<Empresa>().Property(x=>x.TelefonoPublico).HasDefaultValue(false);
        model.Entity<Empresa>().ToTable("Empresas",t=>t.HasCheckConstraint("CK_Empresas_Telefono_Publico","TelefonoPublico = 0 OR TelefonoE164 IS NOT NULL"));
        var wa=model.Entity<ConfiguracionWhatsAppEmpresa>();
        wa.HasIndex(x=>x.TelefonoReglaId).HasDatabaseName("IX_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId");
        wa.HasOne<ReglaTelefonicaPais>().WithMany().HasForeignKey(x=>x.TelefonoReglaId).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId");
    }
}
