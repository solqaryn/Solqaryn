using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

// Sin inferencia histórica. Las dos referencias compuestas conservan la relación
// empresa/variante/serie/partida/evento, lote histórico opcional incluso para series hermanas.
public static class QaSerieExpedientePhysicalContract
{
    public const string MigrationId="20261229035500_QaSerieExpediente";
    public static IReadOnlyList<string> Sentencias() =>
    [
        """
        ALTER TABLE TransicionesTrazabilidadComercial DROP CHECK CK_TransicionTraza_Origen,
          ADD CONSTRAINT CK_TransicionTraza_Origen CHECK
          (Cantidad > 0 AND DetalleOrigenId > 0 AND ((Etapa IN (1,4,5,6,7,8,9,10,11,12,13,14,15) AND MovimientoInventarioId IS NOT NULL)
           OR (Etapa IN (2,3) AND MovimientoInventarioId IS NULL))
           AND (Etapa NOT IN (9,10,11,12) OR (DetalleSalidaOriginalId IS NOT NULL AND DetalleReservaId IS NULL))
           AND (Etapa NOT IN (13,14,15) OR (Cantidad=1 AND DetalleReservaId IS NULL AND DetalleSalidaOriginalId IS NULL)));
        """,
        """
        ALTER TABLE LotesExpedienteEvidencias DROP CHECK CK_LoteExpediente_Datos,
          ADD CONSTRAINT CK_LoteExpediente_Datos CHECK
          (CHAR_LENGTH(Id)=32 AND UNHEX(Id) IS NOT NULL AND LOWER(HEX(UNHEX(Id)))=Id AND CHAR_LENGTH(Sha256)=64
           AND UNHEX(Sha256) IS NOT NULL AND LOWER(HEX(UNHEX(Sha256)))=Sha256 AND Tipo BETWEEN 1 AND 6
           AND Etapa BETWEEN 1 AND 15 AND DetalleOrigenId>0 AND Bytes BETWEEN 1 AND 10485760
           AND Mime IN ('image/jpeg','image/png','image/webp','application/pdf')
           AND RetencionDias BETWEEN 0 AND 3650 AND RetenerHastaUtc=DATE_ADD(FechaRegistroUtc, INTERVAL RetencionDias DAY)
           AND FechaRegistroUtc>=FechaEventoUtc
           AND ((Estado IN (0,1,2) AND RetiradoUtc IS NULL) OR (Estado=3 AND RetiradoUtc IS NOT NULL)));
        """,
        """
        CREATE TRIGGER TR_TransferenciaSerie_Origen_BI BEFORE INSERT ON TransicionesTrazabilidadComercial
        FOR EACH ROW
        BEGIN
          IF NEW.Etapa IN (13,14,15) AND NOT EXISTS (
             SELECT 1 FROM PartidasTrazabilidadComercial p
             JOIN TransferenciaInventarioDetalles d ON d.Id=NEW.DetalleOrigenId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
             JOIN TransferenciasInventario t ON t.Id=d.TransferenciaInventarioId AND t.EmpresaId=p.EmpresaId
             JOIN MovimientosInventario m ON m.Id=NEW.MovimientoInventarioId AND m.EmpresaId=p.EmpresaId
               AND m.TransferenciaInventarioId=t.Id AND m.ProductoVarianteId=d.ProductoVarianteId
             WHERE p.Id=NEW.PartidaTrazabilidadComercialId AND p.EmpresaId=NEW.EmpresaId
               AND p.SerieInventarioId IS NOT NULL AND p.CantidadInicial=1 AND NEW.Cantidad=1
               AND ((NEW.Etapa=13 AND m.Causa=8 AND m.AlmacenId=t.AlmacenOrigenId AND m.UbicacionAlmacenId <=> d.UbicacionOrigenId)
                 OR (NEW.Etapa=14 AND m.Causa=9 AND m.AlmacenId=t.AlmacenDestinoId AND m.UbicacionAlmacenId <=> d.UbicacionDestinoId)
                 OR (NEW.Etapa=15 AND m.Causa=10 AND m.AlmacenId=t.AlmacenOrigenId AND m.UbicacionAlmacenId <=> d.UbicacionOrigenId))
          ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Transferencia: origen serial individual no acreditado'; END IF;
        END
        """,
        "CREATE UNIQUE INDEX UX_PartidaTraza_Empresa_Variante_Serie_Id ON PartidasTrazabilidadComercial(EmpresaId,ProductoVarianteId,SerieInventarioId,Id);",
        "CREATE UNIQUE INDEX UX_SeriesInventario_Variante_Id ON SeriesInventario(ProductoVarianteId,Id);",
        """
        CREATE TABLE SeriesExpedienteEvidencias (
          EmpresaId int NOT NULL, Id varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          VarianteId int NOT NULL, SerieId int NOT NULL, LoteId int NULL, PartidaId int NOT NULL, EventoId int NOT NULL,
          Tipo int NOT NULL, Etapa int NOT NULL, DetalleOrigenId int NOT NULL,
          RecepcionId int NOT NULL, RecepcionDetalleId int NOT NULL, NumeroRecepcion varchar(40) NOT NULL,
          FechaEventoUtc datetime(6) NOT NULL, FechaRegistroUtc datetime(6) NOT NULL,
          ResponsableUsuarioId int NOT NULL, RetencionDias int NOT NULL, RetenerHastaUtc datetime(6) NOT NULL,
          Mime varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          Bytes bigint NOT NULL, Sha256 varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          Estado int NOT NULL, RetiradoUtc datetime(6) NULL,
          PRIMARY KEY(EmpresaId,Id),
          KEY IX_SerieExpediente_Owner(EmpresaId,VarianteId,SerieId,EventoId,FechaRegistroUtc),
          CONSTRAINT FK_SerieExpediente_Partida FOREIGN KEY(EmpresaId,VarianteId,SerieId,PartidaId)
            REFERENCES PartidasTrazabilidadComercial(EmpresaId,ProductoVarianteId,SerieInventarioId,Id),
          CONSTRAINT FK_SerieExpediente_Evento FOREIGN KEY(EmpresaId,PartidaId,EventoId)
            REFERENCES TransicionesTrazabilidadComercial(EmpresaId,PartidaTrazabilidadComercialId,Id),
          CONSTRAINT FK_SerieExpediente_Serie FOREIGN KEY(VarianteId,SerieId) REFERENCES SeriesInventario(ProductoVarianteId,Id),
          CONSTRAINT FK_SerieExpediente_Lote FOREIGN KEY(VarianteId,LoteId) REFERENCES LotesInventario(ProductoVarianteId,Id),
          CONSTRAINT FK_SerieExpediente_Recepcion FOREIGN KEY(RecepcionId) REFERENCES RecepcionesCompra(Id),
          CONSTRAINT FK_SerieExpediente_Detalle FOREIGN KEY(RecepcionDetalleId) REFERENCES RecepcionCompraDetalles(Id),
          CONSTRAINT FK_SerieExpediente_Responsable FOREIGN KEY(ResponsableUsuarioId) REFERENCES Usuarios(Id),
          CONSTRAINT CK_SerieExpediente_Datos CHECK (CHAR_LENGTH(Id)=32 AND UNHEX(Id) IS NOT NULL AND LOWER(HEX(UNHEX(Id)))=Id AND CHAR_LENGTH(Sha256)=64 AND UNHEX(Sha256) IS NOT NULL AND LOWER(HEX(UNHEX(Sha256)))=Sha256 AND Tipo BETWEEN 1 AND 6
            AND Etapa BETWEEN 1 AND 15 AND DetalleOrigenId>0 AND Bytes BETWEEN 1 AND 10485760
            AND Mime IN ('image/jpeg','image/png','image/webp','application/pdf')
            AND RetencionDias BETWEEN 0 AND 3650 AND RetenerHastaUtc=DATE_ADD(FechaRegistroUtc, INTERVAL RetencionDias DAY)
            AND FechaRegistroUtc>=FechaEventoUtc
            AND ((Estado IN (0,1,2) AND RetiradoUtc IS NULL) OR (Estado=3 AND RetiradoUtc IS NOT NULL)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_SerieExpediente_Origen_BI BEFORE INSERT ON SeriesExpedienteEvidencias
        FOR EACH ROW
        BEGIN
          IF NEW.Estado<>0 OR NOT EXISTS (
             SELECT 1 FROM PartidasTrazabilidadComercial p
             JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
             JOIN SeriesInventario s ON s.Id=p.SerieInventarioId AND s.ProductoVarianteId=p.ProductoVarianteId
             LEFT JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
             JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
             JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
             JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
             JOIN UsuarioEmpresas u ON u.EmpresaId=p.EmpresaId AND u.UsuarioId=NEW.ResponsableUsuarioId AND u.Activa=1
             WHERE p.EmpresaId=NEW.EmpresaId AND p.Id=NEW.PartidaId AND p.ProductoVarianteId=NEW.VarianteId
             AND p.SerieInventarioId=NEW.SerieId AND p.CantidadInicial=1 AND (p.LoteInventarioId <=> NEW.LoteId)
             AND (p.LoteInventarioId IS NULL OR l.Id IS NOT NULL) AND s.Estado NOT IN (5,6)
             AND e.Id=NEW.EventoId AND e.Etapa=NEW.Etapa AND e.DetalleOrigenId=NEW.DetalleOrigenId
             AND e.FechaCreacion=NEW.FechaEventoUtc AND d.Id=NEW.RecepcionDetalleId AND r.Id=NEW.RecepcionId
             AND r.NumeroRecepcion=NEW.NumeroRecepcion
          ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: origen o responsable no acreditado'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_SerieExpediente_Historial_BU BEFORE UPDATE ON SeriesExpedienteEvidencias
        FOR EACH ROW
        BEGIN
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.Id<>OLD.Id OR NEW.VarianteId<>OLD.VarianteId OR NEW.SerieId<>OLD.SerieId OR NOT (NEW.LoteId <=> OLD.LoteId)
          OR NEW.PartidaId<>OLD.PartidaId OR NEW.EventoId<>OLD.EventoId OR NEW.Tipo<>OLD.Tipo OR NEW.Etapa<>OLD.Etapa
          OR NEW.DetalleOrigenId<>OLD.DetalleOrigenId OR NEW.RecepcionId<>OLD.RecepcionId OR NEW.RecepcionDetalleId<>OLD.RecepcionDetalleId
          OR NEW.NumeroRecepcion<>OLD.NumeroRecepcion OR NEW.FechaEventoUtc<>OLD.FechaEventoUtc OR NEW.FechaRegistroUtc<>OLD.FechaRegistroUtc
          OR NEW.ResponsableUsuarioId<>OLD.ResponsableUsuarioId OR NEW.RetencionDias<>OLD.RetencionDias OR NEW.RetenerHastaUtc<>OLD.RetenerHastaUtc
          OR NEW.Mime<>OLD.Mime OR NEW.Bytes<>OLD.Bytes OR NEW.Sha256<>OLD.Sha256
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: identidad e historia son inmutables'; END IF;
          IF NOT ((OLD.Estado=0 AND NEW.Estado IN(1,2)) OR
             (OLD.Estado=1 AND NEW.Estado=2 AND UTC_TIMESTAMP(6)>=OLD.RetenerHastaUtc) OR
             (OLD.Estado=2 AND NEW.Estado=3 AND NEW.RetiradoUtc IS NOT NULL AND NEW.RetiradoUtc>=OLD.FechaRegistroUtc))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: transicion o retencion no autorizada'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_SerieExpediente_Historial_BD BEFORE DELETE ON SeriesExpedienteEvidencias
        FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: el historial no se elimina';
        """
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',IS_NULLABLE) AS Value FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SeriesExpedienteEvidencias'").ToListAsync(ct);
        string[] expected=["EmpresaId:NO","Id:NO","VarianteId:NO","SerieId:NO","LoteId:YES","PartidaId:NO","EventoId:NO","Tipo:NO","Etapa:NO","DetalleOrigenId:NO","RecepcionId:NO","RecepcionDetalleId:NO","NumeroRecepcion:NO","FechaEventoUtc:NO","FechaRegistroUtc:NO","ResponsableUsuarioId:NO","RetencionDias:NO","RetenerHastaUtc:NO","Mime:NO","Bytes:NO","Sha256:NO","Estado:NO","RetiradoUtc:YES"];
        if(!campos.ToHashSet(StringComparer.Ordinal).SetEquals(expected))throw new InvalidOperationException("PHY04: contrato de columnas.");
        var fk=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SeriesExpedienteEvidencias' AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!fk.ToHashSet(StringComparer.Ordinal).SetEquals([
          "FK_SerieExpediente_Partida:PartidasTrazabilidadComercial:EmpresaId,VarianteId,SerieId,PartidaId:EmpresaId,ProductoVarianteId,SerieInventarioId,Id",
          "FK_SerieExpediente_Evento:TransicionesTrazabilidadComercial:EmpresaId,PartidaId,EventoId:EmpresaId,PartidaTrazabilidadComercialId,Id",
          "FK_SerieExpediente_Serie:SeriesInventario:VarianteId,SerieId:ProductoVarianteId,Id",
          "FK_SerieExpediente_Lote:LotesInventario:VarianteId,LoteId:ProductoVarianteId,Id",
          "FK_SerieExpediente_Recepcion:RecepcionesCompra:RecepcionId:Id","FK_SerieExpediente_Detalle:RecepcionCompraDetalles:RecepcionDetalleId:Id",
          "FK_SerieExpediente_Responsable:Usuarios:ResponsableUsuarioId:Id"]))throw new InvalidOperationException("PHY04: FKs exactas.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TRIGGER_NAME,':',ACTION_TIMING,':',EVENT_MANIPULATION) AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='SeriesExpedienteEvidencias'").ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(["TR_SerieExpediente_Origen_BI:BEFORE:INSERT","TR_SerieExpediente_Historial_BU:BEFORE:UPDATE","TR_SerieExpediente_Historial_BD:BEFORE:DELETE"]))throw new InvalidOperationException("PHY04: historial físico.");
        var checks=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.table_constraints WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SeriesExpedienteEvidencias' AND CONSTRAINT_NAME='CK_SerieExpediente_Datos' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").SingleAsync(ct);
        if(checks!=1)throw new InvalidOperationException("PHY04: CHECK de evidencia.");
        var origenTransferencia=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='TransicionesTrazabilidadComercial' AND TRIGGER_NAME='TR_TransferenciaSerie_Origen_BI' AND ACTION_TIMING='BEFORE' AND EVENT_MANIPULATION='INSERT'").SingleAsync(ct);
        if(origenTransferencia!=1)throw new InvalidOperationException("PHY04: origen físico de transferencia.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId)||
           await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Empresas").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY04: sólo bootstrap descartable vacío.");
        foreach(var sql in Sentencias())await db.Database.ExecuteSqlRawAsync(sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
