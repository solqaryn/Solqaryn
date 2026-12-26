using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

public static class QaTelefoniaInternacionalPhysicalContract
{
    public const string MigrationId="20261226044000_QaTelefoniaInternacional";
    public static readonly (string Tabla,string Campo)[] Contactos=[
        ("Clientes","Telefono"),("Proveedores","Telefono"),("Sucursales","Telefono"),("Usuarios","Telefono"),
        ("Empresas","Telefono"),("EmpresaConfiguraciones","Telefono"),("EmpresaConfiguraciones","WhatsApp"),
        ("ConfigEmpresas","WhatsApp"),("TiendaDireccionesCliente","Telefono")];
    public static readonly (string Nombre,string Sql)[] Triggers=[
        ("TR_ReglaTelefonica_Nueva_BI","""
         CREATE TRIGGER TR_ReglaTelefonica_Nueva_BI BEFORE INSERT ON ReglasTelefonicasPais FOR EACH ROW
         BEGIN IF NEW.Sellada<>0 OR NEW.Activa<>0 OR NEW.Revision<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla nueva debe iniciar sin activar y sin sellar'; END IF; END
         """),
        ("TR_ReglaTelefonica_Inmutable_BU","""
         CREATE TRIGGER TR_ReglaTelefonica_Inmutable_BU BEFORE UPDATE ON ReglasTelefonicasPais FOR EACH ROW
         BEGIN
          IF NEW.Id<>OLD.Id OR NEW.PaisId<>OLD.PaisId OR NEW.PrefijoId<>OLD.PrefijoId OR NEW.Version<>OLD.Version OR NEW.FuenteId<>OLD.FuenteId OR NEW.FechaRegistroUtc<>OLD.FechaRegistroUtc OR (OLD.Sellada=1 AND NEW.Sellada=0)
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad y contenido de regla inmutables'; END IF;
          IF NEW.Sellada=1 AND NOT EXISTS(SELECT 1 FROM RangosTelefonicosNacionales r WHERE r.ReglaId=OLD.Id)
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='La regla requiere rangos'; END IF;
         END
         """),
        ("TR_ReglaTelefonica_NoBorrar_BD","""
         CREATE TRIGGER TR_ReglaTelefonica_NoBorrar_BD BEFORE DELETE ON ReglasTelefonicasPais FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Versiones de numeracion se conservan'
         """),
        ("TR_RangoTelefonico_Sellado_BI","""
         CREATE TRIGGER TR_RangoTelefonico_Sellado_BI BEFORE INSERT ON RangosTelefonicosNacionales FOR EACH ROW
         BEGIN IF NOT EXISTS(SELECT 1 FROM ReglasTelefonicasPais r WHERE r.Id=NEW.ReglaId AND r.Sellada=0 AND r.Activa=0)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Regla sellada no admite rangos nuevos'; END IF; END
         """),
        ("TR_RangoTelefonico_Inmutable_BU","""
         CREATE TRIGGER TR_RangoTelefonico_Inmutable_BU BEFORE UPDATE ON RangosTelefonicosNacionales FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Rango inmutable; registre nueva version'
         """),
        ("TR_RangoTelefonico_Inmutable_BD","""
         CREATE TRIGGER TR_RangoTelefonico_Inmutable_BD BEFORE DELETE ON RangosTelefonicosNacionales FOR EACH ROW
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Rango historico inmutable'
         """)
    ];

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tablas=await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY COLUMN_NAME SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ReglasTelefonicasPais','RangosTelefonicosNacionales')
          GROUP BY TABLE_NAME
          """).ToListAsync(ct);
        string Normalizar(string x)
        {
            var partes=x.Split(':',2);
            return partes[0]+":"+string.Join(",",partes[1].Split(',').Order(StringComparer.Ordinal));
        }
        string[] esperadas=[
            "ReglasTelefonicasPais:Id,PaisId,PrefijoId,Version,FuenteId,FechaRegistroUtc,Sellada,Activa,ClaveActiva,Revision",
            "RangosTelefonicosNacionales:Id,ReglaId,PrefijoNacional,LongitudMin,LongitudMax,Troncal"];
        if(!tablas.Select(Normalizar).ToHashSet(StringComparer.Ordinal).SetEquals(esperadas.Select(Normalizar)))
            throw new InvalidOperationException("GEO-03: columnas del catálogo telefónico incorrectas.");
        var privado=await db.Database.SqlQueryRaw<long>("""
          SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Empresas' AND COLUMN_NAME='TelefonoPublico'
            AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='0'
          """).SingleAsync(ct);
        if(privado!=1)throw new InvalidOperationException("GEO-03: teléfono de empresa debe ser privado por defecto.");
        var referencias=await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(k.TABLE_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ','),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
          WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
           AND (k.TABLE_NAME IN ('ReglasTelefonicasPais','RangosTelefonicosNacionales') OR k.REFERENCED_TABLE_NAME='ReglasTelefonicasPais')
          GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME
          """).ToListAsync(ct);
        var fks=Contactos.Select(x=>$"{x.Tabla}:{x.Campo}ReglaId->ReglasTelefonicasPais:Id").Concat([
          "ReglasTelefonicasPais:PaisId,PrefijoId->PaisPrefijos:PaisId,PrefijoId",
          "ReglasTelefonicasPais:FuenteId->FuentesCatalogoGeografico:Id",
          "RangosTelefonicosNacionales:ReglaId->ReglasTelefonicasPais:Id",
          "ConfiguracionesWhatsAppEmpresa:TelefonoReglaId->ReglasTelefonicasPais:Id"]);
        if(!referencias.ToHashSet(StringComparer.Ordinal).SetEquals(fks))throw new InvalidOperationException("GEO-03: referencias telefónicas incorrectas.");
        var triggers=await db.Database.SqlQueryRaw<string>("""
          SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
          AND EVENT_OBJECT_TABLE IN ('ReglasTelefonicasPais','RangosTelefonicosNacionales')
          """).ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers.Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-03: disparadores incompletos.");
        var keys=await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')) AS Value
          FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND SUB_PART IS NULL
          AND TABLE_NAME IN ('ReglasTelefonicasPais','RangosTelefonicosNacionales') GROUP BY TABLE_NAME,INDEX_NAME
          """).ToListAsync(ct);
        if(!keys.ToHashSet(StringComparer.Ordinal).SetEquals(["ReglasTelefonicasPais:Id","ReglasTelefonicasPais:PaisId,PrefijoId,Version","ReglasTelefonicasPais:PaisId,PrefijoId,ClaveActiva","RangosTelefonicosNacionales:Id","RangosTelefonicosNacionales:ReglaId,PrefijoNacional,LongitudMin,LongitudMax,Troncal"]))
            throw new InvalidOperationException("GEO-03: identidad y exclusividad de versiones incorrectas.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("""
          SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM Paises)+
          (SELECT COUNT(*) FROM ReglasTelefonicasPais)+(SELECT COUNT(*) FROM RangosTelefonicosNacionales)) AS Value
          """).SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("No se adopta GEO-03 sobre esquema con datos o marcador previo.");
        foreach(var t in Triggers)await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("""
          INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})
          """,new object[]{MigrationId,"10.0.12"},ct);
    }
}
