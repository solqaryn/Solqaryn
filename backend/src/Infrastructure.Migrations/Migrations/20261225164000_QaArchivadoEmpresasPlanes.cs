using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261225164000_QaArchivadoEmpresasPlanes")]
public sealed class QaArchivadoEmpresasPlanes : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.AddColumn<bool>(name:"Eliminado",table:"Empresas",type:"tinyint(1)",nullable:false,defaultValue:false);
        m.AddColumn<bool>(name:"Eliminado",table:"Planes",type:"tinyint(1)",nullable:false,defaultValue:false);
        m.AddCheckConstraint("CK_Empresas_Eliminado_Inactivo","Empresas","NOT (`Eliminado` = 1 AND `Activa` = 1)");
        m.AddCheckConstraint("CK_Planes_Eliminado_Inactivo","Planes","NOT (`Eliminado` = 1 AND `Activo` = 1)");
        // La nueva capacidad fue autorizada para el propietario de plataforma.
        // No se otorga a roles delegados ni a administradores de empresa.
        m.Sql("""
            INSERT INTO Permisos(Codigo,Nombre,Modulo,Accion,Ambito,EsSistema,Activo,Eliminado,FechaCreacion)
            SELECT 'CONFIGURACIONPLATAFORMA.ELIMINARLOGICO','ConfiguracionPlataforma - EliminarLogico',32,10,2,1,1,0,UTC_TIMESTAMP(6)
            WHERE NOT EXISTS(SELECT 1 FROM Permisos WHERE Modulo=32 AND Accion=10)
            """);
        m.Sql("""
            INSERT INTO RolPermisos(RolId,PermisoId)
            SELECT r.Id,p.Id FROM Roles r CROSS JOIN Permisos p
            WHERE r.Ambito=2 AND r.EmpresaId IS NULL AND r.EsSistema=1 AND r.EsAdministrador=1
              AND r.Activo=1 AND r.Eliminado=0
              AND (SELECT COUNT(*) FROM Roles z WHERE z.Ambito=2 AND z.EmpresaId IS NULL
                   AND z.EsSistema=1 AND z.EsAdministrador=1 AND z.Activo=1 AND z.Eliminado=0)=1
              AND p.Modulo=32 AND p.Accion=10 AND p.Ambito=2 AND p.Activo=1 AND p.Eliminado=0
              AND EXISTS(SELECT 1 FROM RolPermisos rp JOIN Permisos q ON q.Id=rp.PermisoId
                         WHERE rp.RolId=r.Id AND q.Modulo=32 AND q.Accion=3 AND q.Ambito=2 AND q.Activo=1 AND q.Eliminado=0)
              AND NOT EXISTS(SELECT 1 FROM RolPermisos rp WHERE rp.RolId=r.Id AND rp.PermisoId=p.Id)
            """);
    }
    protected override void Down(MigrationBuilder m) => throw new NotSupportedException(
        "Restauración verificada requerida; eliminar columnas reactivaría archivos históricos o perdería su condición de archivado.");
}
