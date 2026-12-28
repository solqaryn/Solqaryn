using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

#nullable disable
namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaCajaFisicaPhysicalContract.MigrationId)]
public sealed class QaCajaFisica : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        // Sólo DDL aditivo. Nunca asignar sucursal/ubicación/usuario a historia preexistente.
        m.Sql("CREATE UNIQUE INDEX UX_Almacenes_SucursalId_Id ON Almacenes(SucursalId,Id);",suppressTransaction:true);
        m.Sql("ALTER TABLE Cajas ADD COLUMN Codigo varchar(40) NULL, ADD COLUMN SucursalId int NULL, ADD COLUMN AlmacenId int NULL, ADD COLUMN UbicacionAlmacenId int NULL, ADD COLUMN ResponsableUsuarioId int NULL, ADD UNIQUE INDEX UX_Cajas_Empresa_CodigoFisico(EmpresaId,Codigo), ADD INDEX IX_Cajas_Empresa_Sucursal(EmpresaId,SucursalId), ADD INDEX IX_Cajas_Sucursal_Almacen(SucursalId,AlmacenId), ADD INDEX IX_Cajas_Almacen_Ubicacion(AlmacenId,UbicacionAlmacenId), ADD INDEX IX_Cajas_Responsable_Empresa(ResponsableUsuarioId,EmpresaId), ADD CONSTRAINT CK_Cajas_IdentidadFisica CHECK "+QaCajaFisicaPhysicalContract.CheckCaja+";",suppressTransaction:true);
        foreach(var fk in QaCajaFisicaPhysicalContract.ForeignKeys) m.Sql(fk,suppressTransaction:true);
        m.Sql("ALTER TABLE CajaSesiones ADD COLUMN CodigoCajaApertura varchar(40) NULL, ADD COLUMN SucursalAperturaId int NULL, ADD COLUMN AlmacenAperturaId int NULL, ADD COLUMN UbicacionAperturaId int NULL, ADD COLUMN ResponsableAperturaUsuarioId int NULL, ADD CONSTRAINT CK_CajaSesiones_IdentidadApertura CHECK "+QaCajaFisicaPhysicalContract.CheckSesion+";",suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m) => throw new NotSupportedException("PHY01: no borrar identidades físicas o snapshots registrados; usar rollback de aplicación compatible o restauración verificada.");
}
