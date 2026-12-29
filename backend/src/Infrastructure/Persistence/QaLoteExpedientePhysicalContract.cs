using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

// Sin inferencia histórica. Las dos referencias compuestas conservan la relación
// empresa/variante/lote/partida/evento incluso si hay varios lotes de una variante.
public static class QaLoteExpedientePhysicalContract
{
    public const string MigrationId="20261229015000_QaLoteExpediente";
    public static IReadOnlyList<string> Sentencias() =>
    [
        "CREATE UNIQUE INDEX UX_PartidaTraza_Empresa_Variante_Lote_Id ON PartidasTrazabilidadComercial(EmpresaId,ProductoVarianteId,LoteInventarioId,Id);",
        "CREATE UNIQUE INDEX UX_TransicionTraza_Empresa_Partida_Id ON TransicionesTrazabilidadComercial(EmpresaId,PartidaTrazabilidadComercialId,Id);",
        """
        CREATE TABLE LotesExpedienteEvidencias (
          EmpresaId int NOT NULL, Id varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          VarianteId int NOT NULL, LoteId int NOT NULL, PartidaId int NOT NULL, EventoId int NOT NULL,
          Tipo int NOT NULL, Etapa int NOT NULL, DetalleOrigenId int NOT NULL,
          RecepcionId int NOT NULL, RecepcionDetalleId int NOT NULL, NumeroRecepcion varchar(40) NOT NULL,
          FechaEventoUtc datetime(6) NOT NULL, FechaRegistroUtc datetime(6) NOT NULL,
          ResponsableUsuarioId int NOT NULL, RetencionDias int NOT NULL, RetenerHastaUtc datetime(6) NOT NULL,
          Mime varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          Bytes bigint NOT NULL, Sha256 varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          Estado int NOT NULL, RetiradoUtc datetime(6) NULL,
          PRIMARY KEY(EmpresaId,Id),
          KEY IX_LoteExpediente_Owner(EmpresaId,VarianteId,LoteId,EventoId,FechaRegistroUtc),
          CONSTRAINT FK_LoteExpediente_Partida FOREIGN KEY(EmpresaId,VarianteId,LoteId,PartidaId)
            REFERENCES PartidasTrazabilidadComercial(EmpresaId,ProductoVarianteId,LoteInventarioId,Id),
          CONSTRAINT FK_LoteExpediente_Evento FOREIGN KEY(EmpresaId,PartidaId,EventoId)
            REFERENCES TransicionesTrazabilidadComercial(EmpresaId,PartidaTrazabilidadComercialId,Id),
          CONSTRAINT FK_LoteExpediente_Lote FOREIGN KEY(VarianteId,LoteId) REFERENCES LotesInventario(ProductoVarianteId,Id),
          CONSTRAINT FK_LoteExpediente_Recepcion FOREIGN KEY(RecepcionId) REFERENCES RecepcionesCompra(Id),
          CONSTRAINT FK_LoteExpediente_Detalle FOREIGN KEY(RecepcionDetalleId) REFERENCES RecepcionCompraDetalles(Id),
          CONSTRAINT FK_LoteExpediente_Responsable FOREIGN KEY(ResponsableUsuarioId) REFERENCES Usuarios(Id),
          CONSTRAINT CK_LoteExpediente_Datos CHECK (CHAR_LENGTH(Id)=32 AND UNHEX(Id) IS NOT NULL AND LOWER(HEX(UNHEX(Id)))=Id AND CHAR_LENGTH(Sha256)=64 AND UNHEX(Sha256) IS NOT NULL AND LOWER(HEX(UNHEX(Sha256)))=Sha256 AND Tipo BETWEEN 1 AND 6
            AND Etapa BETWEEN 1 AND 12 AND DetalleOrigenId>0 AND Bytes BETWEEN 1 AND 10485760
            AND Mime IN ('image/jpeg','image/png','image/webp','application/pdf')
            AND RetencionDias BETWEEN 0 AND 3650 AND RetenerHastaUtc=DATE_ADD(FechaRegistroUtc, INTERVAL RetencionDias DAY)
            AND FechaRegistroUtc>=FechaEventoUtc
            AND ((Estado IN (0,1,2) AND RetiradoUtc IS NULL) OR (Estado=3 AND RetiradoUtc IS NOT NULL)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_LoteExpediente_Origen_BI BEFORE INSERT ON LotesExpedienteEvidencias
        FOR EACH ROW
        BEGIN
          IF NEW.Estado<>0 OR NOT EXISTS (
             SELECT 1 FROM PartidasTrazabilidadComercial p
             JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
             JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
             JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
             JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
             JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
             JOIN UsuarioEmpresas u ON u.EmpresaId=p.EmpresaId AND u.UsuarioId=NEW.ResponsableUsuarioId AND u.Activa=1
             WHERE p.EmpresaId=NEW.EmpresaId AND p.Id=NEW.PartidaId AND p.ProductoVarianteId=NEW.VarianteId
             AND p.LoteInventarioId=NEW.LoteId AND e.Id=NEW.EventoId AND e.Etapa=NEW.Etapa AND e.DetalleOrigenId=NEW.DetalleOrigenId
             AND e.FechaCreacion=NEW.FechaEventoUtc AND d.Id=NEW.RecepcionDetalleId AND r.Id=NEW.RecepcionId
             AND r.NumeroRecepcion=NEW.NumeroRecepcion
          ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: origen o responsable no acreditado'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_LoteExpediente_Historial_BU BEFORE UPDATE ON LotesExpedienteEvidencias
        FOR EACH ROW
        BEGIN
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.Id<>OLD.Id OR NEW.VarianteId<>OLD.VarianteId OR NEW.LoteId<>OLD.LoteId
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
        CREATE TRIGGER TR_LoteExpediente_Historial_BD BEFORE DELETE ON LotesExpedienteEvidencias
        FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expediente: el historial no se elimina';
        """
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',IS_NULLABLE) AS Value FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='LotesExpedienteEvidencias'").ToListAsync(ct);
        string[] expected=["EmpresaId:NO","Id:NO","VarianteId:NO","LoteId:NO","PartidaId:NO","EventoId:NO","Tipo:NO","Etapa:NO","DetalleOrigenId:NO","RecepcionId:NO","RecepcionDetalleId:NO","NumeroRecepcion:NO","FechaEventoUtc:NO","FechaRegistroUtc:NO","ResponsableUsuarioId:NO","RetencionDias:NO","RetenerHastaUtc:NO","Mime:NO","Bytes:NO","Sha256:NO","Estado:NO","RetiradoUtc:YES"];
        if(!campos.ToHashSet(StringComparer.Ordinal).SetEquals(expected))throw new InvalidOperationException("PHY03: contrato de columnas.");
        var fk=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='LotesExpedienteEvidencias' AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!fk.ToHashSet(StringComparer.Ordinal).SetEquals([
          "FK_LoteExpediente_Partida:PartidasTrazabilidadComercial:EmpresaId,VarianteId,LoteId,PartidaId:EmpresaId,ProductoVarianteId,LoteInventarioId,Id",
          "FK_LoteExpediente_Evento:TransicionesTrazabilidadComercial:EmpresaId,PartidaId,EventoId:EmpresaId,PartidaTrazabilidadComercialId,Id",
          "FK_LoteExpediente_Lote:LotesInventario:VarianteId,LoteId:ProductoVarianteId,Id",
          "FK_LoteExpediente_Recepcion:RecepcionesCompra:RecepcionId:Id","FK_LoteExpediente_Detalle:RecepcionCompraDetalles:RecepcionDetalleId:Id",
          "FK_LoteExpediente_Responsable:Usuarios:ResponsableUsuarioId:Id"]))throw new InvalidOperationException("PHY03: FKs exactas.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TRIGGER_NAME,':',ACTION_TIMING,':',EVENT_MANIPULATION) AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='LotesExpedienteEvidencias'").ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(["TR_LoteExpediente_Origen_BI:BEFORE:INSERT","TR_LoteExpediente_Historial_BU:BEFORE:UPDATE","TR_LoteExpediente_Historial_BD:BEFORE:DELETE"]))throw new InvalidOperationException("PHY03: historial físico.");
        var checks=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.table_constraints WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='LotesExpedienteEvidencias' AND CONSTRAINT_NAME='CK_LoteExpediente_Datos' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").SingleAsync(ct);
        if(checks!=1)throw new InvalidOperationException("PHY03: CHECK de evidencia.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId)||
           await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Empresas").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY03: sólo bootstrap descartable vacío.");
        foreach(var sql in Sentencias())await db.Database.ExecuteSqlRawAsync(sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
