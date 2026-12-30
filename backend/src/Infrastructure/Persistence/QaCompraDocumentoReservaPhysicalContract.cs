using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Durable private R2 upload/retirement; legacy historical metadata is not inferred.</summary>
public static class QaCompraDocumentoReservaPhysicalContract
{
    public const string MigrationId="20261230025000_QaCompraDocumentoReservaR2";
    public const string CheckName="CK_CompraDocumentos_ReservaCarga";
    public const string IndexName="UX_CompraDocumentos_Empresa_OperacionCarga";
    public const string Check =
        """
        ((OperacionCarga IS NULL AND Sha256 IS NULL AND EstadoCarga=1) OR
         (OperacionCarga IS NOT NULL AND CHAR_LENGTH(OperacionCarga)=32 AND
          Sha256 IS NOT NULL AND CHAR_LENGTH(Sha256)=64 AND EmpresaId IS NOT NULL AND EmpresaId>0 AND
          CreadoPorUsuarioId IS NOT NULL AND CreadoPorUsuarioId>0 AND ResourceType='r2-private' AND
          PublicId LIKE CONCAT('qa/v1/empresas/',EmpresaId,'/privado/compras/%') AND
          Url=CONCAT('r2-private:v1:',PublicId) AND
          ((EstadoCarga IN (0,1) AND Eliminado=0) OR (EstadoCarga IN (2,3) AND Eliminado=1))))
        """;
    public static IReadOnlyList<string> Sentencias() =>
    [
        $"""
        ALTER TABLE `CompraDocumentos`
          ADD COLUMN `EstadoCarga` int NOT NULL DEFAULT 1,
          ADD COLUMN `OperacionCarga` varchar(32) NULL,
          ADD COLUMN `Sha256` varchar(64) NULL,
          ADD UNIQUE INDEX `{IndexName}` (`EmpresaId`,`OperacionCarga`),
          ADD CONSTRAINT `{CheckName}` CHECK ({Check})
        """,
        """
        CREATE TRIGGER `TR_QACDR_IMMUTABLE_BU` BEFORE UPDATE ON `CompraDocumentos` FOR EACH ROW
        BEGIN
          IF NOT (NEW.OperacionCarga <=> OLD.OperacionCarga) OR
            (OLD.OperacionCarga IS NOT NULL AND
             (NOT (NEW.EmpresaId <=> OLD.EmpresaId) OR NEW.CompraId<>OLD.CompraId OR
              NOT (NEW.Sha256 <=> OLD.Sha256) OR NOT (NEW.PublicId <=> OLD.PublicId) OR
              NOT (NEW.Url <=> OLD.Url) OR NOT (NEW.ResourceType <=> OLD.ResourceType) OR
              NOT (NEW.NombreOriginal <=> OLD.NombreOriginal) OR NOT (NEW.ContentType <=> OLD.ContentType) OR
              NEW.SizeBytes<>OLD.SizeBytes OR NOT (NEW.CreadoPorUsuarioId <=> OLD.CreadoPorUsuarioId) OR
              NOT (NEW.FechaCreacion <=> OLD.FechaCreacion) OR
              (OLD.Eliminado=1 AND (NEW.Eliminado<>1 OR NOT (NEW.FechaEliminacion <=> OLD.FechaEliminacion) OR
               NOT (NEW.EliminadoPorUsuarioId <=> OLD.EliminadoPorUsuarioId))) OR
              NOT (NEW.EstadoCarga=OLD.EstadoCarga OR (OLD.EstadoCarga=0 AND NEW.EstadoCarga IN(1,2)) OR
                (OLD.EstadoCarga=1 AND NEW.EstadoCarga=2) OR (OLD.EstadoCarga=2 AND NEW.EstadoCarga=3)))) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='CompraDocumento: evidencia durable inmutable';
          END IF;
        END
        """,
        """
        CREATE TRIGGER `TR_QACDR_PARENT_BU` BEFORE UPDATE ON `Compras` FOR EACH ROW
        BEGIN
          IF OLD.Eliminado=0 AND NEW.Eliminado=1 AND EXISTS(
              SELECT 1 FROM CompraDocumentos d WHERE d.CompraId=OLD.Id
                AND d.EmpresaId <=> OLD.EmpresaId AND (d.Eliminado=0 OR d.EstadoCarga=2) FOR SHARE
            ) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Retire los comprobantes pendientes antes de eliminar la compra';
          END IF;
        END
        """
    ];

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var columns=await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CompraDocumentos' AND ((COLUMN_NAME='EstadoCarga' AND DATA_TYPE='int' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='1') OR (COLUMN_NAME='OperacionCarga' AND DATA_TYPE='varchar' AND CHARACTER_MAXIMUM_LENGTH=32 AND IS_NULLABLE='YES') OR (COLUMN_NAME='Sha256' AND DATA_TYPE='varchar' AND CHARACTER_MAXIMUM_LENGTH=64 AND IS_NULLABLE='YES'))").SingleAsync(ct);
        var index=await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CompraDocumentos' AND INDEX_NAME='UX_CompraDocumentos_Empresa_OperacionCarga' AND NON_UNIQUE=0 AND ((COLUMN_NAME='EmpresaId' AND SEQ_IN_INDEX=1) OR (COLUMN_NAME='OperacionCarga' AND SEQ_IN_INDEX=2))").SingleAsync(ct);
        var ck=await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='CompraDocumentos' AND CONSTRAINT_NAME='CK_CompraDocumentos_ReservaCarga' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").SingleAsync(ct);
        var triggers=await db.Database.SqlQueryRaw<long>(
            "SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND ACTION_TIMING='BEFORE' AND EVENT_MANIPULATION='UPDATE' AND ((TRIGGER_NAME='TR_QACDR_IMMUTABLE_BU' AND EVENT_OBJECT_TABLE='CompraDocumentos' AND ACTION_STATEMENT LIKE '%EstadoCarga%') OR (TRIGGER_NAME='TR_QACDR_PARENT_BU' AND EVENT_OBJECT_TABLE='Compras' AND ACTION_STATEMENT LIKE '%CompraDocumentos%'))").SingleAsync(ct);
        if(columns!=3||index!=2||ck!=1||triggers!=2)
            throw new InvalidOperationException("AUD05: contrato de reserva documental incompleto.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId) ||
            await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("AUD05: adopción sólo en base nueva y vacía.");
        foreach(var ddl in Sentencias().Where(x=>x.StartsWith("CREATE TRIGGER",StringComparison.Ordinal)))
            await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",
            new object[]{MigrationId,"10.0.12"},ct);
    }
}
