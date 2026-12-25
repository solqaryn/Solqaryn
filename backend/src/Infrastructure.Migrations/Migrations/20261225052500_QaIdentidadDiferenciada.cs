using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261225052500_QaIdentidadDiferenciada")]
public sealed class QaIdentidadDiferenciada:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.AddColumn<int>(name:"PropietarioClave",table:"Roles",type:"int",nullable:false,computedColumnSql:"COALESCE(`EmpresaId`,0)",stored:false);
        m.CreateIndex(name:"UX_Roles_Ambito_Propietario_Nombre",table:"Roles",columns:new[]{"Ambito","PropietarioClave","NombreNormalizado"},unique:true);
        m.DropIndex(name:"IX_Roles_NombreNormalizado",table:"Roles");
        m.AddColumn<int>(name:"VersionSesion",table:"Usuarios",type:"int",nullable:false,defaultValue:1);
        m.AddCheckConstraint("CK_Usuarios_VersionSesion","Usuarios","`VersionSesion` >= 1");
        m.CreateTable("ConversionesIdentidadEmpresa",t=>new
        {
            UsuarioEmpresaId=t.Column<int>(type:"int",nullable:false),
            AutorizadoPorUsuarioId=t.Column<int>(type:"int",nullable:false),
            FechaUtc=t.Column<DateTime>(type:"datetime(6)",nullable:false),
            Motivo=t.Column<string>(type:"varchar(250)",maxLength:250,nullable:false)
        },constraints:t=>{
            t.PrimaryKey("PK_ConversionesIdentidadEmpresa",x=>x.UsuarioEmpresaId);
            t.CheckConstraint("CK_ConversionIdentidadEmpresa_Motivo","LENGTH(TRIM(`Motivo`)) > 0");
            t.ForeignKey("FK_ConversionIdentidadEmpresa_Membresia",x=>x.UsuarioEmpresaId,"UsuarioEmpresas","Id",onDelete:ReferentialAction.Restrict);
            t.ForeignKey("FK_ConversionIdentidadEmpresa_Actor",x=>x.AutorizadoPorUsuarioId,"Usuarios","Id",onDelete:ReferentialAction.Restrict);
        });
        m.CreateIndex("IX_ConversionIdentidadEmpresa_Actor","ConversionesIdentidadEmpresa","AutorizadoPorUsuarioId");
    }
    protected override void Down(MigrationBuilder m)=>throw new NotSupportedException("Restauración verificada; no perder conversiones, versiones de sesión ni nombres empresariales históricos.");
}
