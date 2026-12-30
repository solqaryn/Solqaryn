using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>AUD-06: ampliación explícita de instrumento, preserva el contrato GEO-05 para todo histórico y alta base.</summary>
public static class QaAud06CuentaMonedaPhysicalContract
{
    public const string MigrationId="20261230052000_QaCuentaMonedaSecundaria";
    public const string Check="MonedaBaseAltaEspecificacionId IS NULL OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL AND MonedaEspecificacionId<>MonedaBaseAltaEspecificacionId AND SaldoInicial=0)";
    public const string Insert="""
        CREATE TRIGGER TR_CuentaBancaria_Moneda_BI BEFORE INSERT ON CuentasBancarias FOR EACH ROW
        BEGIN
          IF NEW.MonedaBaseAltaEspecificacionId IS NULL THEN
            IF EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId AND c.MonedaEspecificacionId IS NOT NULL)
               AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId
                 AND c.MonedaCatalogoId=NEW.MonedaCatalogoId AND c.MonedaEspecificacionId=NEW.MonedaEspecificacionId
                 AND BINARY c.Moneda=BINARY NEW.Moneda)
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta bancaria requiere unidad base autorizada'; END IF;
            IF NEW.MonedaEspecificacionId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId
                 AND c.MonedaCatalogoId=NEW.MonedaCatalogoId AND c.MonedaEspecificacionId=NEW.MonedaEspecificacionId
                 AND BINARY c.Moneda=BINARY NEW.Moneda)
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Referencia de cuenta bancaria fuera de empresa'; END IF;
          ELSE
            IF NEW.SaldoInicial<>0 OR NOT EXISTS(SELECT 1 FROM ConfigEmpresas c
               JOIN MonedaEspecificaciones b0 ON b0.Id=c.MonedaEspecificacionId AND b0.MonedaId=c.MonedaCatalogoId
               JOIN MonedaEspecificaciones sec ON sec.Id=NEW.MonedaEspecificacionId AND sec.MonedaId=NEW.MonedaCatalogoId
               JOIN Monedas m ON m.Id=sec.MonedaId
               WHERE c.EmpresaId=NEW.EmpresaId AND c.MonedaEspecificacionId=NEW.MonedaBaseAltaEspecificacionId
                 AND c.MonedaCatalogoId<>sec.MonedaId AND b0.Activa=1 AND sec.Activa=1 AND m.Activa=1
                 AND sec.Decimales BETWEEN 0 AND 2 AND BINARY NEW.Moneda=BINARY m.Codigo)
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta secundaria requiere base y unidad acreditadas y saldo cero'; END IF;
          END IF;
        END
        """;
    public const string Update="""
        CREATE TRIGGER TR_CuentaBancaria_Moneda_BU BEFORE UPDATE ON CuentasBancarias FOR EACH ROW
        BEGIN
          IF BINARY NEW.Moneda<>BINARY OLD.Moneda OR NOT(NEW.MonedaCatalogoId <=> OLD.MonedaCatalogoId)
             OR NOT(NEW.MonedaEspecificacionId <=> OLD.MonedaEspecificacionId)
             OR NOT(NEW.MonedaBaseAltaEspecificacionId <=> OLD.MonedaBaseAltaEspecificacionId)
             OR (OLD.MonedaBaseAltaEspecificacionId IS NOT NULL AND NEW.SaldoInicial<>OLD.SaldoInicial)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda de cuenta bancaria inmutable'; END IF;
        END
        """;
    public static IEnumerable<string> Sentencias()
    {
        yield return "ALTER TABLE CuentasBancarias ADD COLUMN MonedaBaseAltaEspecificacionId int NULL, ADD INDEX IX_CuentasBancarias_MonedaBaseAlta (MonedaBaseAltaEspecificacionId), ADD CONSTRAINT FK_CuentasBancarias_MonedaBaseAlta FOREIGN KEY (MonedaBaseAltaEspecificacionId) REFERENCES MonedaEspecificaciones(Id) ON DELETE RESTRICT, ADD CONSTRAINT CK_CuentaBancaria_MonedaSecundaria CHECK ("+Check+")";
        yield return "DROP TRIGGER TR_CuentaBancaria_Moneda_BI";
        yield return "DROP TRIGGER TR_CuentaBancaria_Moneda_BU";
        yield return Insert;
        yield return Update;
    }
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("""
            SELECT COLUMN_NAME AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CuentasBancarias'
             AND COLUMN_NAME='MonedaBaseAltaEspecificacionId' AND DATA_TYPE='int' AND IS_NULLABLE='YES'
            """).ToListAsync(ct);
        if(campos.Count!=1)throw new InvalidOperationException("AUD-06: unidad base al alta ausente.");
        var fk=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME) AS Value
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
            WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.TABLE_NAME='CuentasBancarias' AND k.CONSTRAINT_NAME='FK_CuentasBancarias_MonedaBaseAlta'
               AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
            """).ToListAsync(ct);
        if(!fk.SequenceEqual(new[]{"MonedaBaseAltaEspecificacionId:MonedaEspecificaciones:Id"}))throw new InvalidOperationException("AUD-06: vínculo base de alta incorrecto.");
        var checks=await db.Database.SqlQueryRaw<string>("""
            SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME='CuentasBancarias' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES' AND CONSTRAINT_NAME='CK_CuentaBancaria_MonedaSecundaria'
            """).ToListAsync(ct);
        if(checks.Count!=1)throw new InvalidOperationException("AUD-06: restricción secundaria ausente.");
        var triggers=await db.Database.SqlQueryRaw<string>("""
            SELECT ACTION_STATEMENT AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
              AND EVENT_OBJECT_TABLE='CuentasBancarias' AND TRIGGER_NAME IN ('TR_CuentaBancaria_Moneda_BI','TR_CuentaBancaria_Moneda_BU') ORDER BY TRIGGER_NAME
            """).ToListAsync(ct);
        if(triggers.Count!=2||triggers.Any(x=>!x.Contains("MonedaBaseAltaEspecificacionId",StringComparison.Ordinal))||
           !triggers[0].Contains("Cuenta secundaria requiere base y unidad acreditadas y saldo cero",StringComparison.Ordinal)||
           !triggers[1].Contains("Moneda de cuenta bancaria inmutable",StringComparison.Ordinal))
            throw new InvalidOperationException("AUD-06: disparadores no acreditados.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM CuentasBancarias)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta AUD-06 sobre datos o marcador previo.");
        // EnsureCreated ya contiene columna, índice y FK; los disparadores GEO-05 se instalan antes de este contrato.
        await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_CuentaBancaria_Moneda_BI",ct);
        await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_CuentaBancaria_Moneda_BU",ct);
        await db.Database.ExecuteSqlRawAsync(Insert,ct);await db.Database.ExecuteSqlRawAsync(Update,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
