using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaTiposCambioPhysicalContract
{
    public const string MigrationId="20261226070500_QaTiposCambio";
    public const string Estado="(PublicadaUtc IS NULL OR (PublicadaUtc >= FechaRegistroUtc AND PublicadaUtc < HastaUtc)) AND (RetiradaUtc IS NULL OR (PublicadaUtc IS NOT NULL AND RetiradaUtc >= PublicadaUtc)) AND ((PublicadaUtc IS NOT NULL AND RetiradaUtc IS NULL AND ClavePublicada IS NOT NULL AND ClavePublicada=1) OR ((PublicadaUtc IS NULL OR RetiradaUtc IS NOT NULL) AND ClavePublicada IS NULL))";
    public static readonly (string Nombre,string Sql)[] Triggers=[
        ("TR_ParTipoCambio_Inmutable_BU","""
        CREATE TRIGGER TR_ParTipoCambio_Inmutable_BU BEFORE UPDATE ON ParesTipoCambio FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.OrigenEspecificacionId<>OLD.OrigenEspecificacionId OR NEW.DestinoEspecificacionId<>OLD.DestinoEspecificacionId OR NEW.Revision<>OLD.Revision+1
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Direccion monetaria inmutable'; END IF;
        END
        """),
        ("TR_ParTipoCambio_Valido_BI","""
        CREATE TRIGGER TR_ParTipoCambio_Valido_BI BEFORE INSERT ON ParesTipoCambio FOR EACH ROW
        BEGIN
          IF NEW.Revision<>1 OR NOT EXISTS(SELECT 1 FROM MonedaEspecificaciones o JOIN MonedaEspecificaciones d
                ON o.MonedaId<>d.MonedaId JOIN Monedas mo ON mo.Id=o.MonedaId JOIN Monedas md ON md.Id=d.MonedaId
                WHERE o.Id=NEW.OrigenEspecificacionId AND d.Id=NEW.DestinoEspecificacionId
                AND o.Activa=1 AND d.Activa=1 AND mo.Activa=1 AND md.Activa=1 AND o.Decimales<=2 AND d.Decimales<=2)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Direccion monetaria debe ser distinta y vigente'; END IF;
        END
        """),
        ("TR_TipoCambio_Nueva_BI","""
        CREATE TRIGGER TR_TipoCambio_Nueva_BI BEFORE INSERT ON TiposCambioReferencia FOR EACH ROW
        BEGIN
          IF NEW.Revision<>1 OR NEW.PublicadaUtc IS NOT NULL OR NEW.RetiradaUtc IS NOT NULL OR NEW.ClavePublicada IS NOT NULL
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cotizacion nueva inicia sin publicar'; END IF;
        END
        """),
        ("TR_TipoCambio_Inmutable_BU","""
        CREATE TRIGGER TR_TipoCambio_Inmutable_BU BEFORE UPDATE ON TiposCambioReferencia FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.ParTipoCambioId<>OLD.ParTipoCambioId OR NEW.FuenteId<>OLD.FuenteId OR NEW.Version<>OLD.Version
             OR NEW.DestinoPorOrigen<>OLD.DestinoPorOrigen OR NEW.DesdeUtc<>OLD.DesdeUtc OR NEW.HastaUtc<>OLD.HastaUtc
             OR NEW.FechaRegistroUtc<>OLD.FechaRegistroUtc OR NEW.Revision<>OLD.Revision+1 OR OLD.RetiradaUtc IS NOT NULL
             OR NOT ((OLD.PublicadaUtc IS NULL AND NEW.PublicadaUtc IS NOT NULL AND NEW.RetiradaUtc IS NULL)
                 OR (OLD.PublicadaUtc IS NOT NULL AND NEW.PublicadaUtc<=>OLD.PublicadaUtc AND OLD.RetiradaUtc IS NULL AND NEW.RetiradaUtc IS NOT NULL))
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version de cotizacion inmutable'; END IF;
          IF OLD.PublicadaUtc IS NULL AND NEW.PublicadaUtc IS NOT NULL AND NOT EXISTS(
            SELECT 1 FROM ParesTipoCambio p JOIN MonedaEspecificaciones o ON o.Id=p.OrigenEspecificacionId
            JOIN MonedaEspecificaciones d ON d.Id=p.DestinoEspecificacionId
            JOIN Monedas mo ON mo.Id=o.MonedaId JOIN Monedas md ON md.Id=d.MonedaId
            WHERE p.Id=NEW.ParTipoCambioId AND o.Activa=1 AND d.Activa=1 AND mo.Activa=1 AND md.Activa=1 AND o.Decimales<=2 AND d.Decimales<=2)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cotizacion requiere unidades vigentes'; END IF;
        END
        """),
        ("TR_TipoCambio_Inmutable_BD","""
        CREATE TRIGGER TR_TipoCambio_Inmutable_BD BEFORE DELETE ON TiposCambioReferencia FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Version de cotizacion historica protegida'
        """)
    ];

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tablas=await db.Database.SqlQueryRaw<string>("SELECT TABLE_NAME AS Value FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ParesTipoCambio','TiposCambioReferencia')").ToListAsync(ct);
        if(!tablas.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{"ParesTipoCambio","TiposCambioReferencia"}))throw new InvalidOperationException("GEO-06: tablas incompletas.");
        var claves=await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value
          FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0
          AND TABLE_NAME IN ('ParesTipoCambio','TiposCambioReferencia') AND INDEX_NAME<>'PRIMARY'
          GROUP BY TABLE_NAME,INDEX_NAME
          """).ToListAsync(ct);
        if(!claves.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{
            "ParesTipoCambio:UX_ParTipoCambio_Direccion:OrigenEspecificacionId,DestinoEspecificacionId",
            "TiposCambioReferencia:UX_TipoCambioReferencia_Version:ParTipoCambioId,Version",
            "TiposCambioReferencia:UX_TipoCambioReferencia_Publicada:ParTipoCambioId,ClavePublicada",
            "TiposCambioReferencia:UX_TipoCambioReferencia_Identidad:ParTipoCambioId,FuenteId,DestinoPorOrigen,DesdeUtc,HastaUtc"}))
            throw new InvalidOperationException("GEO-06: claves únicas incorrectas.");
        var fk=await db.Database.SqlQueryRaw<string>("""
          SELECT CONCAT(k.CONSTRAINT_NAME,':',k.TABLE_NAME,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME) AS Value
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
          ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
          WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.TABLE_NAME IN ('ParesTipoCambio','TiposCambioReferencia') AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
          """).ToListAsync(ct);
        if(!fk.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{
           "FK_ParTipoCambio_Origen:ParesTipoCambio:OrigenEspecificacionId:MonedaEspecificaciones:Id",
           "FK_ParTipoCambio_Destino:ParesTipoCambio:DestinoEspecificacionId:MonedaEspecificaciones:Id",
           "FK_TipoCambioReferencia_Par:TiposCambioReferencia:ParTipoCambioId:ParesTipoCambio:Id",
           "FK_TipoCambioReferencia_Fuente:TiposCambioReferencia:FuenteId:FuentesCatalogoGeografico:Id"}))
            throw new InvalidOperationException("GEO-06: referencias incorrectas.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ParesTipoCambio','TiposCambioReferencia') AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{"CK_ParTipoCambio_Unidades","CK_TipoCambioReferencia_Valor","CK_TipoCambioReferencia_Vigencia","CK_TipoCambioReferencia_Estado"}))throw new InvalidOperationException("GEO-06: restricciones incompletas.");
        var precision=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(NUMERIC_PRECISION,':',NUMERIC_SCALE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiposCambioReferencia' AND COLUMN_NAME='DestinoPorOrigen' AND DATA_TYPE='decimal'").SingleAsync(ct);
        if(precision!="20:10")throw new InvalidOperationException("GEO-06: precisión de tasa incorrecta.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('ParesTipoCambio','TiposCambioReferencia')").ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers.Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-06: disparadores incompletos.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM ParesTipoCambio)+(SELECT COUNT(*) FROM TiposCambioReferencia)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta GEO-06 sobre datos o marcador previo.");
        foreach(var t in Triggers)await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
