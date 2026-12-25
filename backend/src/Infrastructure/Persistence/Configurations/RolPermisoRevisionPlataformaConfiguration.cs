using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class RolPermisoRevisionPlataformaConfiguration : IEntityTypeConfiguration<RolPermisoRevisionPlataforma>
{
    public void Configure(EntityTypeBuilder<RolPermisoRevisionPlataforma> b)
    {
        b.ToTable("RolPermisosRevisionPlataforma", t =>
            t.HasCheckConstraint("CK_RolRevisionPermiso_Ambito", "`AmbitoRol` = 2 AND `AmbitoPermiso` = 1"));
        b.HasKey(x=>new{x.RolPlataformaId,x.PermisoEmpresaId});
        b.Property(x=>x.AmbitoRol).HasConversion<int>().IsRequired().HasDefaultValue(AmbitoAutorizacion.Plataforma);
        b.Property(x=>x.AmbitoPermiso).HasConversion<int>().IsRequired().HasDefaultValue(AmbitoAutorizacion.Empresa);
        b.HasIndex(x=>new{x.RolPlataformaId,x.AmbitoRol}).HasDatabaseName("IX_RolRevisionPermiso_Rol_Ambito");
        b.HasIndex(x=>new{x.PermisoEmpresaId,x.AmbitoPermiso}).HasDatabaseName("IX_RolRevisionPermiso_Permiso_Ambito");
        b.HasOne(x=>x.RolPlataforma).WithMany()
            .HasForeignKey(x=>new{x.RolPlataformaId,x.AmbitoRol}).HasPrincipalKey(x=>new{x.Id,x.Ambito})
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_RolRevisionPermiso_Roles_Ambito");
        b.HasOne(x=>x.PermisoEmpresa).WithMany()
            .HasForeignKey(x=>new{x.PermisoEmpresaId,x.AmbitoPermiso}).HasPrincipalKey(x=>new{x.Id,x.Ambito})
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_RolRevisionPermiso_Permisos_Ambito");
    }
}
