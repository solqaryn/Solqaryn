using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>PHY02: extensión física independiente de V9, sin retroactividad ni metadata pública.</summary>
public static class QaCajaGaleriaPhysicalContract
{
    public const string MigrationId="20261229004000_QaCajaGaleria";
    public static IReadOnlyList<string> Sentencias() =>
    [
        "CREATE UNIQUE INDEX UX_Cajas_EmpresaId_Id ON Cajas(EmpresaId,Id);",
        $"""
        CREATE TABLE CajasGalerias (
          EmpresaId int NOT NULL, CajaId int NOT NULL,
          Version varchar(32) NOT NULL, ImagenesJson longtext NOT NULL,
          PendientesRetiroJson longtext NOT NULL,
          PRIMARY KEY(EmpresaId,CajaId),
          UNIQUE KEY UX_CajasGalerias_Registro(CajaId),
          CONSTRAINT FK_CajasGalerias_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id),
          CONSTRAINT FK_CajasGalerias_Owner FOREIGN KEY(EmpresaId,CajaId) REFERENCES Cajas(EmpresaId,Id),
          CONSTRAINT CK_CajasGalerias_Estado CHECK ({QaSucursalGaleriaSchema.EstadoCheck})
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_CajasGalerias_Owner_BI BEFORE INSERT ON CajasGalerias
        FOR EACH ROW
        BEGIN
          DECLARE estado INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET estado=NULL;
          SELECT c.Estado INTO estado FROM Cajas c WHERE c.Id=NEW.CajaId AND c.EmpresaId=NEW.EmpresaId
          AND c.Codigo IS NOT NULL AND c.SucursalId IS NOT NULL AND c.AlmacenId IS NOT NULL
          AND c.UbicacionAlmacenId IS NOT NULL AND c.ResponsableUsuarioId IS NOT NULL FOR UPDATE;
          IF estado IS NULL OR estado<>2 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria Caja: identidad activa requerida';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_CajasGalerias_Owner_BU BEFORE UPDATE ON CajasGalerias
        FOR EACH ROW
        BEGIN
          DECLARE estado INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET estado=NULL;
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.CajaId<>OLD.CajaId THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria Caja: identidad inmutable';
          END IF;
          IF NOT (NEW.Version <=> OLD.Version) OR NOT (NEW.ImagenesJson <=> OLD.ImagenesJson) THEN
            SELECT c.Estado INTO estado FROM Cajas c WHERE c.Id=NEW.CajaId AND c.EmpresaId=NEW.EmpresaId
            AND c.Codigo IS NOT NULL AND c.SucursalId IS NOT NULL AND c.AlmacenId IS NOT NULL
            AND c.UbicacionAlmacenId IS NOT NULL AND c.ResponsableUsuarioId IS NOT NULL FOR UPDATE;
            IF estado IS NULL OR estado<>2 THEN
              SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria Caja: identidad activa requerida';
            END IF;
          END IF;
        END
        """
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajasGalerias'").ToListAsync(ct);
        if(!campos.ToHashSet(StringComparer.Ordinal).SetEquals(["EmpresaId:int:NO","CajaId:int:NO","Version:varchar(32):NO","ImagenesJson:longtext:NO","PendientesRetiroJson:longtext:NO"]))
            throw new InvalidOperationException("PHY02: contrato de columnas de galería.");
        var ix=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='Cajas' AND INDEX_NAME='UX_Cajas_EmpresaId_Id') OR (TABLE_NAME='CajasGalerias' AND INDEX_NAME IN ('PRIMARY','UX_CajasGalerias_Registro'))) GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        if(!ix.ToHashSet(StringComparer.Ordinal).SetEquals(["Cajas:UX_Cajas_EmpresaId_Id:EmpresaId,Id:0","CajasGalerias:PRIMARY:EmpresaId,CajaId:0","CajasGalerias:UX_CajasGalerias_Registro:CajaId:0"]))
            throw new InvalidOperationException("PHY02: índice de identidad propietario.");
        var fk=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajasGalerias' AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!fk.ToHashSet(StringComparer.Ordinal).SetEquals(["FK_CajasGalerias_Empresa:Empresas:EmpresaId:Id","FK_CajasGalerias_Owner:Cajas:EmpresaId,CajaId:EmpresaId,Id"]))
            throw new InvalidOperationException("PHY02: llaves físicas de propietario.");
        var checks=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.table_constraints WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajasGalerias' AND CONSTRAINT_NAME='CK_CajasGalerias_Estado' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").SingleAsync(ct);
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TRIGGER_NAME,':',ACTION_TIMING,':',EVENT_MANIPULATION) AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='CajasGalerias'").ToListAsync(ct);
        if(checks!=1||!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(["TR_CajasGalerias_Owner_BI:BEFORE:INSERT","TR_CajasGalerias_Owner_BU:BEFORE:UPDATE"]))
            throw new InvalidOperationException("PHY02: restricciones de identidad de galería.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId) ||
            await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Cajas)+(SELECT COUNT(*) FROM Empresas)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY02: sólo bootstrap descartable vacío.");
        foreach(var ddl in Sentencias())await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
