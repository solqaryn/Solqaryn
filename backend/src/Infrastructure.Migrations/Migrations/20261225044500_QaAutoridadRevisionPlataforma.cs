using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261225044500_QaAutoridadRevisionPlataforma")]
public sealed class QaAutoridadRevisionPlataforma : Migration
{
    public const string MigrationId = "20261225044500_QaAutoridadRevisionPlataforma";

    protected override void Up(MigrationBuilder m)
    {
        // Claves físicas de ámbito: una revisión jamás referencia un rol empresarial
        // o un permiso global como si fuera una acción empresarial.
        m.AddUniqueConstraint("AK_Roles_Id_Ambito", "Roles", new[] {"Id","Ambito"});
        m.AddUniqueConstraint("AK_Permisos_Id_Ambito", "Permisos", new[] {"Id","Ambito"});
        m.CreateTable("RolPermisosRevisionPlataforma", t => new
        {
            RolPlataformaId=t.Column<int>(type:"int",nullable:false),
            PermisoEmpresaId=t.Column<int>(type:"int",nullable:false),
            AmbitoRol=t.Column<int>(type:"int",nullable:false,defaultValue:2),
            AmbitoPermiso=t.Column<int>(type:"int",nullable:false,defaultValue:1)
        }, constraints:t=>{
            t.PrimaryKey("PK_RolPermisosRevisionPlataforma",x=>new{x.RolPlataformaId,x.PermisoEmpresaId});
            t.CheckConstraint("CK_RolRevisionPermiso_Ambito","`AmbitoRol` = 2 AND `AmbitoPermiso` = 1");
            t.ForeignKey("FK_RolRevisionPermiso_Roles_Ambito",x=>new{x.RolPlataformaId,x.AmbitoRol},"Roles",new[]{"Id","Ambito"},onDelete:ReferentialAction.Restrict);
            t.ForeignKey("FK_RolRevisionPermiso_Permisos_Ambito",x=>new{x.PermisoEmpresaId,x.AmbitoPermiso},"Permisos",new[]{"Id","Ambito"},onDelete:ReferentialAction.Restrict);
        });
        m.CreateIndex("IX_RolRevisionPermiso_Rol_Ambito","RolPermisosRevisionPlataforma",new[]{"RolPlataformaId","AmbitoRol"});
        m.CreateIndex("IX_RolRevisionPermiso_Permiso_Ambito","RolPermisosRevisionPlataforma",new[]{"PermisoEmpresaId","AmbitoPermiso"});
        m.CreateTable("SesionesRevisionPlataforma",t=>new
        {
            Id=t.Column<string>(type:"varchar(32)",maxLength:32,nullable:false),
            UsuarioId=t.Column<int>(type:"int",nullable:false),
            EmpresaObjetivoId=t.Column<int>(type:"int",nullable:false),
            Motivo=t.Column<string>(type:"varchar(250)",maxLength:250,nullable:false),
            CreadaUtc=t.Column<DateTime>(type:"datetime(6)",nullable:false),
            ExpiraUtc=t.Column<DateTime>(type:"datetime(6)",nullable:false),
            RevocadaUtc=t.Column<DateTime>(type:"datetime(6)",nullable:true)
        },constraints:t=>{
            t.PrimaryKey("PK_SesionesRevisionPlataforma",x=>x.Id);
            t.CheckConstraint("CK_RevisionPlataforma_Vigencia","`ExpiraUtc` > `CreadaUtc` AND (`RevocadaUtc` IS NULL OR `RevocadaUtc` >= `CreadaUtc`)");
            t.CheckConstraint("CK_RevisionPlataforma_Motivo","LENGTH(TRIM(`Motivo`)) > 0");
            t.ForeignKey("FK_RevisionPlataforma_Usuarios",x=>x.UsuarioId,"Usuarios","Id",onDelete:ReferentialAction.Restrict);
            t.ForeignKey("FK_RevisionPlataforma_Empresas",x=>x.EmpresaObjetivoId,"Empresas","Id",onDelete:ReferentialAction.Restrict);
        });
        m.CreateIndex("IX_RevisionPlataforma_Usuario_Expira","SesionesRevisionPlataforma",new[]{"UsuarioId","ExpiraUtc"});
        m.CreateIndex("IX_RevisionPlataforma_EmpresaObjetivo","SesionesRevisionPlataforma","EmpresaObjetivoId");
        // Sólo definiciones normalizadas de permisos. Nunca asignar roles, usuarios
        // o grants por esta migración; el administrador autorizado lo hará aparte.
        m.Sql("""
            INSERT INTO Permisos(Codigo,Nombre,Modulo,Accion,Ambito,EsSistema,Activo,Eliminado,FechaCreacion) VALUES
            ('USUARIOSPLATAFORMA.VER','UsuariosPlataforma - Ver',33,1,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.CREAR','UsuariosPlataforma - Crear',33,2,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.EDITAR','UsuariosPlataforma - Editar',33,3,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.ACTIVAR','UsuariosPlataforma - Activar',33,8,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.DESACTIVAR','UsuariosPlataforma - Desactivar',33,9,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.ASIGNARROL','UsuariosPlataforma - AsignarRol',33,17,2,1,1,0,UTC_TIMESTAMP(6)),
            ('USUARIOSPLATAFORMA.RESTABLECERCONTRASENA','UsuariosPlataforma - RestablecerContrasena',33,18,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.VER','RolesPlataforma - Ver',34,1,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.CREAR','RolesPlataforma - Crear',34,2,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.EDITAR','RolesPlataforma - Editar',34,3,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.ACTIVAR','RolesPlataforma - Activar',34,8,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.DESACTIVAR','RolesPlataforma - Desactivar',34,9,2,1,1,0,UTC_TIMESTAMP(6)),
            ('ROLESPLATAFORMA.ADMINISTRAR','RolesPlataforma - Administrar',34,16,2,1,1,0,UTC_TIMESTAMP(6)),
            ('REVISIONPLATAFORMA.VER','RevisionPlataforma - Ver',35,1,2,1,1,0,UTC_TIMESTAMP(6)),
            ('REVISIONPLATAFORMA.CREAR','RevisionPlataforma - Crear',35,2,2,1,1,0,UTC_TIMESTAMP(6)),
            ('REVISIONPLATAFORMA.CONSULTARHISTORIAL','RevisionPlataforma - ConsultarHistorial',35,20,2,1,1,0,UTC_TIMESTAMP(6)),
            ('AUDITORIAPLATAFORMA.VER','AuditoriaPlataforma - Ver',36,1,2,1,1,0,UTC_TIMESTAMP(6)),
            ('AUDITORIAPLATAFORMA.EXPORTAR','AuditoriaPlataforma - Exportar',36,14,2,1,1,0,UTC_TIMESTAMP(6));
            """);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Rollback aplicativo compatible o restauración verificada; no descartar sesiones ni grants registrados.");
}
