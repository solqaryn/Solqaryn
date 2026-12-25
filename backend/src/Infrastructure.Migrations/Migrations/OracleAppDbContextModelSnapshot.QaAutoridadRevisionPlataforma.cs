using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaAutoridadRevisionPlataforma(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Rol", b=>b.HasAlternateKey("Id","Ambito").HasName("AK_Roles_Id_Ambito"));
        modelBuilder.Entity("Solqaryn.Domain.Entities.Permiso", b=>b.HasAlternateKey("Id","Ambito").HasName("AK_Permisos_Id_Ambito"));
        modelBuilder.Entity("Solqaryn.Domain.Entities.RolPermisoRevisionPlataforma", b=>
        {
            b.Property<int>("RolPlataformaId").HasColumnType("int");
            b.Property<int>("PermisoEmpresaId").HasColumnType("int");
            b.Property<int>("AmbitoRol").ValueGeneratedOnAdd().HasColumnType("int").HasDefaultValue(2);
            b.Property<int>("AmbitoPermiso").ValueGeneratedOnAdd().HasColumnType("int").HasDefaultValue(1);
            b.HasKey("RolPlataformaId","PermisoEmpresaId");
            b.HasIndex("RolPlataformaId","AmbitoRol").HasDatabaseName("IX_RolRevisionPermiso_Rol_Ambito");
            b.HasIndex("PermisoEmpresaId","AmbitoPermiso").HasDatabaseName("IX_RolRevisionPermiso_Permiso_Ambito");
            b.ToTable("RolPermisosRevisionPlataforma",t=>t.HasCheckConstraint("CK_RolRevisionPermiso_Ambito","`AmbitoRol` = 2 AND `AmbitoPermiso` = 1"));
            b.HasOne("Solqaryn.Domain.Entities.Rol","RolPlataforma").WithMany().HasForeignKey("RolPlataformaId","AmbitoRol")
                .HasPrincipalKey("Id","Ambito").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_RolRevisionPermiso_Roles_Ambito");
            b.HasOne("Solqaryn.Domain.Entities.Permiso","PermisoEmpresa").WithMany().HasForeignKey("PermisoEmpresaId","AmbitoPermiso")
                .HasPrincipalKey("Id","Ambito").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_RolRevisionPermiso_Permisos_Ambito");
            b.Navigation("RolPlataforma");
            b.Navigation("PermisoEmpresa");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.SesionRevisionPlataforma", b=>
        {
            b.Property<string>("Id").HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<int>("UsuarioId").HasColumnType("int");
            b.Property<int>("EmpresaObjetivoId").HasColumnType("int");
            b.Property<string>("Motivo").IsRequired().HasMaxLength(250).HasColumnType("varchar(250)");
            b.Property<DateTime>("CreadaUtc").HasColumnType("datetime(6)");
            b.Property<DateTime>("ExpiraUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("RevocadaUtc").HasColumnType("datetime(6)");
            b.HasKey("Id");
            b.HasIndex("UsuarioId","ExpiraUtc").HasDatabaseName("IX_RevisionPlataforma_Usuario_Expira");
            b.HasIndex("EmpresaObjetivoId").HasDatabaseName("IX_RevisionPlataforma_EmpresaObjetivo");
            b.ToTable("SesionesRevisionPlataforma",t=>{
                t.HasCheckConstraint("CK_RevisionPlataforma_Vigencia","`ExpiraUtc` > `CreadaUtc` AND (`RevocadaUtc` IS NULL OR `RevocadaUtc` >= `CreadaUtc`)");
                t.HasCheckConstraint("CK_RevisionPlataforma_Motivo","LENGTH(TRIM(`Motivo`)) > 0");
            });
            b.HasOne("Solqaryn.Domain.Entities.Usuario",null).WithMany().HasForeignKey("UsuarioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_RevisionPlataforma_Usuarios");
            b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany().HasForeignKey("EmpresaObjetivoId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_RevisionPlataforma_Empresas");
        });
    }
}
