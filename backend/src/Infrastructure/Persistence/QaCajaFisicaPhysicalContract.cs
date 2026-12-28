using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaCajaFisicaPhysicalContract
{
    public const string MigrationId = "20261228234000_QaCajaFisica";
    public const string CheckCaja =
        "((Codigo IS NULL AND SucursalId IS NULL AND AlmacenId IS NULL AND UbicacionAlmacenId IS NULL AND ResponsableUsuarioId IS NULL) OR (EmpresaId IS NOT NULL AND EmpresaId>0 AND Codigo IS NOT NULL AND TRIM(Codigo)<>'' AND SucursalId IS NOT NULL AND SucursalId>0 AND AlmacenId IS NOT NULL AND AlmacenId>0 AND UbicacionAlmacenId IS NOT NULL AND UbicacionAlmacenId>0 AND ResponsableUsuarioId IS NOT NULL AND ResponsableUsuarioId>0))";
    public const string CheckSesion =
        "((CodigoCajaApertura IS NULL AND SucursalAperturaId IS NULL AND AlmacenAperturaId IS NULL AND UbicacionAperturaId IS NULL AND ResponsableAperturaUsuarioId IS NULL) OR (CodigoCajaApertura IS NOT NULL AND TRIM(CodigoCajaApertura)<>'' AND SucursalAperturaId IS NOT NULL AND SucursalAperturaId>0 AND AlmacenAperturaId IS NOT NULL AND AlmacenAperturaId>0 AND UbicacionAperturaId IS NOT NULL AND UbicacionAperturaId>0 AND ResponsableAperturaUsuarioId IS NOT NULL AND ResponsableAperturaUsuarioId>0))";

    public static readonly string[] ForeignKeys =
    [
        "ALTER TABLE Cajas ADD CONSTRAINT FK_Cajas_Fisica_EmpresaSucursal FOREIGN KEY (EmpresaId,SucursalId) REFERENCES Sucursales(EmpresaId,Id);",
        "ALTER TABLE Cajas ADD CONSTRAINT FK_Cajas_Fisica_SucursalAlmacen FOREIGN KEY (SucursalId,AlmacenId) REFERENCES Almacenes(SucursalId,Id);",
        "ALTER TABLE Cajas ADD CONSTRAINT FK_Cajas_Fisica_AlmacenUbicacion FOREIGN KEY (AlmacenId,UbicacionAlmacenId) REFERENCES UbicacionesAlmacen(AlmacenId,Id);",
        "ALTER TABLE Cajas ADD CONSTRAINT FK_Cajas_Fisica_ResponsableEmpresa FOREIGN KEY (ResponsableUsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId);"
    ];

    public static async Task VerificarAsync(AppDbContext db, CancellationToken ct=default)
    {
        var columns=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='Cajas' AND COLUMN_NAME IN ('Codigo','SucursalId','AlmacenId','UbicacionAlmacenId','ResponsableUsuarioId')) OR (TABLE_NAME='CajaSesiones' AND COLUMN_NAME IN ('CodigoCajaApertura','SucursalAperturaId','AlmacenAperturaId','UbicacionAperturaId','ResponsableAperturaUsuarioId')))").ToListAsync(ct);
        if(!columns.ToHashSet(StringComparer.Ordinal).SetEquals([
            "Cajas:Codigo:varchar(40):YES","Cajas:SucursalId:int:YES","Cajas:AlmacenId:int:YES","Cajas:UbicacionAlmacenId:int:YES","Cajas:ResponsableUsuarioId:int:YES",
            "CajaSesiones:CodigoCajaApertura:varchar(40):YES","CajaSesiones:SucursalAperturaId:int:YES","CajaSesiones:AlmacenAperturaId:int:YES","CajaSesiones:UbicacionAperturaId:int:YES","CajaSesiones:ResponsableAperturaUsuarioId:int:YES"]))
            throw new InvalidOperationException("PHY01: columnas físicas/históricas incompatibles.");
        var indexes=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='Cajas' AND INDEX_NAME IN ('UX_Cajas_Empresa_CodigoFisico','IX_Cajas_Empresa_Sucursal','IX_Cajas_Sucursal_Almacen','IX_Cajas_Almacen_Ubicacion','IX_Cajas_Responsable_Empresa')) OR (TABLE_NAME='Almacenes' AND INDEX_NAME='UX_Almacenes_SucursalId_Id')) GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        if(!indexes.ToHashSet(StringComparer.Ordinal).SetEquals([
            "Cajas:UX_Cajas_Empresa_CodigoFisico:EmpresaId,Codigo:0","Cajas:IX_Cajas_Empresa_Sucursal:EmpresaId,SucursalId:1",
            "Cajas:IX_Cajas_Sucursal_Almacen:SucursalId,AlmacenId:1","Cajas:IX_Cajas_Almacen_Ubicacion:AlmacenId,UbicacionAlmacenId:1",
            "Cajas:IX_Cajas_Responsable_Empresa:ResponsableUsuarioId,EmpresaId:1","Almacenes:UX_Almacenes_SucursalId_Id:SucursalId,Id:0"]))
            throw new InvalidOperationException("PHY01: índices de identidad física incompatibles.");
        var keys=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Cajas' AND CONSTRAINT_NAME LIKE 'FK_Cajas_Fisica_%' GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!keys.ToHashSet(StringComparer.Ordinal).SetEquals([
            "FK_Cajas_Fisica_EmpresaSucursal:Sucursales:EmpresaId,SucursalId:EmpresaId,Id",
            "FK_Cajas_Fisica_SucursalAlmacen:Almacenes:SucursalId,AlmacenId:SucursalId,Id",
            "FK_Cajas_Fisica_AlmacenUbicacion:UbicacionesAlmacen:AlmacenId,UbicacionAlmacenId:AlmacenId,Id",
            "FK_Cajas_Fisica_ResponsableEmpresa:UsuarioEmpresas:ResponsableUsuarioId,EmpresaId:UsuarioId,EmpresaId"]))
            throw new InvalidOperationException("PHY01: llaves físicas incompatibles.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ((TABLE_NAME='Cajas' AND CONSTRAINT_NAME='CK_Cajas_IdentidadFisica') OR (TABLE_NAME='CajaSesiones' AND CONSTRAINT_NAME='CK_CajaSesiones_IdentidadApertura'))").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(["CK_Cajas_IdentidadFisica","CK_CajaSesiones_IdentidadApertura"]))
            throw new InvalidOperationException("PHY01: faltan restricciones all-or-none.");
    }

    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var count=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Cajas)+(SELECT COUNT(*) FROM CajaSesiones)+(SELECT COUNT(*) FROM CajaMovimientos)+(SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct);
        if(count!=0 || (await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("PHY01: adopción sólo sobre base nueva y vacía.");
        foreach(var fk in ForeignKeys) await db.Database.ExecuteSqlRawAsync(fk,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
