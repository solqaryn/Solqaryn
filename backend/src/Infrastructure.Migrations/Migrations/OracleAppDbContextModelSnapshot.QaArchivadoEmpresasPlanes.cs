using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaArchivadoEmpresasPlanes(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Empresa", b =>
        {
            b.Property<bool>("Eliminado").IsConcurrencyToken().ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.ToTable("Empresas", t => t.HasCheckConstraint("CK_Empresas_Eliminado_Inactivo","NOT (`Eliminado` = 1 AND `Activa` = 1)"));
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Plan", b =>
        {
            b.Property<bool>("Eliminado").IsConcurrencyToken().ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.ToTable("Planes", t => t.HasCheckConstraint("CK_Planes_Eliminado_Inactivo","NOT (`Eliminado` = 1 AND `Activo` = 1)"));
        });
    }
}
