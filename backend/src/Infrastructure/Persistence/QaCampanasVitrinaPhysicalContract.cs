using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaCampanasVitrinaPhysicalContract
{
    public const string MigrationId="20261228130000_QaCampanasVitrina";

    public const string FkProductoSql="ALTER TABLE CampanaVitrinaProductos ADD CONSTRAINT FK_CampanaVitrinaProductos_Producto FOREIGN KEY (EmpresaId,ProductoId) REFERENCES Productos(EmpresaId,Id) ON DELETE RESTRICT";
    public const string FkCategoriaSql="ALTER TABLE CampanaVitrinaCategorias ADD CONSTRAINT FK_CampanaVitrinaCategorias_Categoria FOREIGN KEY (EmpresaId,CategoriaId) REFERENCES Categorias(EmpresaId,Id) ON DELETE RESTRICT";
    // La migración agrega definiciones, nunca asignaciones, membresías o reglas de plan.
    public const string SemillaPermisosSql="""
INSERT INTO Permisos (Accion,Activo,Ambito,Codigo,Descripcion,Eliminado,EsSistema,FechaCreacion,Modulo,Nombre)
SELECT s.Accion,1,1,CONCAT('VITRINACOMERCIAL.',UPPER(s.NombreAccion)),
       CONCAT('Permite ',s.NombreAccion,' en VitrinaComercial.'),0,1,UTC_TIMESTAMP(6),37,
       CONCAT('VitrinaComercial - ',s.NombreAccion)
FROM (
 SELECT 1 AS Accion,'Ver' AS NombreAccion UNION ALL
 SELECT 2,'Crear' UNION ALL SELECT 3,'Editar' UNION ALL
 SELECT 8,'Activar' UNION ALL SELECT 9,'Desactivar'
) s
WHERE NOT EXISTS (SELECT 1 FROM Permisos p WHERE p.Modulo=37 AND p.Accion=s.Accion)
""";

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var indices=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('CampanasVitrina','CampanaVitrinaProductos','CampanaVitrinaCategorias') GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        string[] esperados=[
            "CampanasVitrina:PRIMARY:Id:0",
            "CampanasVitrina:AK_CampanasVitrina_EmpresaId_Id:EmpresaId,Id:0",
            "CampanasVitrina:IX_CampanasVitrina_EstadoOrden:EmpresaId,Estado,Prioridad,Id:1",
            "CampanaVitrinaProductos:PRIMARY:EmpresaId,CampanaId,ProductoId:0",
            "CampanaVitrinaProductos:IX_CampanaVitrinaProductos_Producto:EmpresaId,ProductoId:1",
            "CampanaVitrinaCategorias:PRIMARY:EmpresaId,CampanaId,CategoriaId:0",
            "CampanaVitrinaCategorias:IX_CampanaVitrinaCategorias_Categoria:EmpresaId,CategoriaId:1"];
        if(!indices.ToHashSet(StringComparer.Ordinal).SetEquals(esperados))
            throw new InvalidOperationException("COM01: índices de vitrina no coinciden.");
        var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME IN ('CampanasVitrina','CampanaVitrinaProductos','CampanaVitrinaCategorias') GROUP BY k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE").ToListAsync(ct);
        string[] relaciones=[
            "FK_CampanasVitrina_Empresa:EmpresaId->Empresas:Id:RESTRICT",
            "FK_CampanaVitrinaProductos_Campana:EmpresaId,CampanaId->CampanasVitrina:EmpresaId,Id:RESTRICT",
            "FK_CampanaVitrinaCategorias_Campana:EmpresaId,CampanaId->CampanasVitrina:EmpresaId,Id:RESTRICT",
            "FK_CampanaVitrinaProductos_Producto:EmpresaId,ProductoId->Productos:EmpresaId,Id:RESTRICT",
            "FK_CampanaVitrinaCategorias_Categoria:EmpresaId,CategoriaId->Categorias:EmpresaId,Id:RESTRICT"];
        if(!fks.Select(x=>x.Replace(":NO ACTION",":RESTRICT",StringComparison.Ordinal)).ToHashSet(StringComparer.Ordinal).SetEquals(relaciones))
            throw new InvalidOperationException("COM01: integridad relacional de vitrina incompleta.");
        var permisos=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(Accion,':',Codigo,':',Ambito,':',Activo+0,':',Eliminado+0,':',EsSistema+0) AS Value FROM Permisos WHERE Modulo=37 OR Codigo LIKE 'VITRINACOMERCIAL.%'").ToListAsync(ct);
        string[] catalogo=["1:VITRINACOMERCIAL.VER:1:1:0:1","2:VITRINACOMERCIAL.CREAR:1:1:0:1","3:VITRINACOMERCIAL.EDITAR:1:1:0:1","8:VITRINACOMERCIAL.ACTIVAR:1:1:0:1","9:VITRINACOMERCIAL.DESACTIVAR:1:1:0:1"];
        if(!permisos.ToHashSet(StringComparer.Ordinal).SetEquals(catalogo))
            throw new InvalidOperationException("COM01: catálogo empresarial de vitrina incompleto o incompatible.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CampanasVitrina' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(["CK_CampanaVitrina_Tipo","CK_CampanaVitrina_Estado","CK_CampanaVitrina_Modo","CK_CampanaVitrina_Limites","CK_CampanaVitrina_Vigencia"]))
            throw new InvalidOperationException("COM01: restricciones comerciales incompletas.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM CampanasVitrina)+(SELECT COUNT(*) FROM CampanaVitrinaProductos)+(SELECT COUNT(*) FROM CampanaVitrinaCategorias)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("COM01: adopción solo en esquema nuevo y vacío.");
        await db.Database.ExecuteSqlRawAsync(FkProductoSql,ct);
        await db.Database.ExecuteSqlRawAsync(FkCategoriaSql,ct);
        await db.Database.ExecuteSqlRawAsync(SemillaPermisosSql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
