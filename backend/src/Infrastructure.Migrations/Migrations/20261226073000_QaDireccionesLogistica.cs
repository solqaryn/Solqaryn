using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226073000_QaDireccionesLogistica")]
public sealed class QaDireccionesLogistica:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("ALTER TABLE LocalidadesGeograficas ADD CONSTRAINT AK_Localidad_PaisDivisionId UNIQUE(PaisId,DivisionId,Id)",suppressTransaction:true);
        foreach(var tabla in QaDireccionesPhysicalContract.Tablas)
        {
            var s=QaDireccionesPhysicalContract.Prefijo(tabla);var c=QaDireccionesPhysicalContract.Clave(tabla);
            var detalle=s=="Direccion"?", ADD COLUMN ZonaDireccion varchar(150) NULL, ADD COLUMN CodigoPostalDireccion varchar(32) NULL":"";
            var forma=s=="Direccion"?QaDireccionesPhysicalContract.FormaDireccion:QaDireccionesPhysicalContract.FormaCobertura;
            m.Sql($"""
                ALTER TABLE `{tabla}` ADD COLUMN Pais{s}Id int NULL, ADD COLUMN Division{s}Id int NULL, ADD COLUMN Localidad{s}Id int NULL{detalle},
                ADD INDEX IX_{c}Localidad(Pais{s}Id,Division{s}Id,Localidad{s}Id),
                ADD CONSTRAINT FK_{c}Pais FOREIGN KEY(Pais{s}Id) REFERENCES Paises(Id) ON DELETE RESTRICT,
                ADD CONSTRAINT FK_{c}Division FOREIGN KEY(Pais{s}Id,Division{s}Id) REFERENCES DivisionesAdministrativas(PaisId,Id) ON DELETE RESTRICT,
                ADD CONSTRAINT FK_{c}Localidad FOREIGN KEY(Pais{s}Id,Division{s}Id,Localidad{s}Id) REFERENCES LocalidadesGeograficas(PaisId,DivisionId,Id) ON DELETE RESTRICT,
                ADD CONSTRAINT CK_{c}Forma CHECK({forma})
                """,suppressTransaction:true);
        }
        foreach(var t in QaDireccionesPhysicalContract.Triggers())m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("CREATE TEMPORARY TABLE GEO07RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
        foreach(var tabla in QaDireccionesPhysicalContract.Tablas)
            m.Sql($"INSERT INTO GEO07RollbackGuard SELECT COUNT(*) FROM `{tabla}` WHERE Pais{QaDireccionesPhysicalContract.Prefijo(tabla)}Id IS NOT NULL",suppressTransaction:true);
        m.Sql("DROP TEMPORARY TABLE GEO07RollbackGuard",suppressTransaction:true);
        foreach(var t in QaDireccionesPhysicalContract.Triggers().Reverse())m.Sql($"DROP TRIGGER `{t.Nombre}`",suppressTransaction:true);
        foreach(var tabla in QaDireccionesPhysicalContract.Tablas.Reverse())
        {
            var s=QaDireccionesPhysicalContract.Prefijo(tabla);var c=QaDireccionesPhysicalContract.Clave(tabla);
            var detalle=s=="Direccion"?", DROP COLUMN ZonaDireccion, DROP COLUMN CodigoPostalDireccion":"";
            m.Sql($"ALTER TABLE `{tabla}` DROP FOREIGN KEY FK_{c}Localidad, DROP FOREIGN KEY FK_{c}Division, DROP FOREIGN KEY FK_{c}Pais, DROP CHECK CK_{c}Forma, DROP INDEX IX_{c}Localidad, DROP COLUMN Localidad{s}Id, DROP COLUMN Division{s}Id, DROP COLUMN Pais{s}Id{detalle}",suppressTransaction:true);
        }
        m.Sql("ALTER TABLE LocalidadesGeograficas DROP INDEX AK_Localidad_PaisDivisionId",suppressTransaction:true);
    }
}
