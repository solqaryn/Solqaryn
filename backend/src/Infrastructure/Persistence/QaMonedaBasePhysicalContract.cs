using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaMonedaBasePhysicalContract
{
    public const string MigrationId="20261226061500_QaMonedaBase";
    public static readonly string[] Configs=["ConfigEmpresas","EmpresaConfiguraciones"];
    public const string CheckBase="(PaisMonedaBaseId IS NULL AND MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR (PaisMonedaBaseId IS NOT NULL AND MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)";
    public const string CheckCuenta="(MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)";
    public const string CheckEstado="(Activa=1 AND ClaveActiva IS NOT NULL AND ClaveActiva=1) OR (Activa=0 AND ClaveActiva IS NULL)";
    public static readonly (string Nombre,string Sql)[] Triggers=[
        ("TR_MonedaEsp_Nueva_BI","""
        CREATE TRIGGER TR_MonedaEsp_Nueva_BI BEFORE INSERT ON MonedaEspecificaciones FOR EACH ROW
        BEGIN IF NEW.Activa<>0 OR NEW.Revision<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Especificacion monetaria nueva inicia inactiva'; END IF; END
        """),
        ("TR_MonedaEsp_Inmutable_BU","""
        CREATE TRIGGER TR_MonedaEsp_Inmutable_BU BEFORE UPDATE ON MonedaEspecificaciones FOR EACH ROW
        BEGIN
          IF NEW.Id<>OLD.Id OR NEW.MonedaId<>OLD.MonedaId OR NEW.Version<>OLD.Version OR NEW.FuenteId<>OLD.FuenteId
            OR BINARY NEW.Simbolo<>BINARY OLD.Simbolo OR NEW.Decimales<>OLD.Decimales OR NEW.FechaRegistroUtc<>OLD.FechaRegistroUtc
            OR (NEW.Activa=OLD.Activa AND NEW.Revision<>OLD.Revision) OR (NEW.Activa<>OLD.Activa AND NEW.Revision<>OLD.Revision+1)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Especificacion monetaria inmutable'; END IF;
          IF OLD.Activa=0 AND NEW.Activa=1 AND NOT EXISTS(SELECT 1 FROM Monedas m WHERE m.Id=NEW.MonedaId AND m.Activa=1)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda de especificacion inactiva'; END IF;
          IF OLD.Activa=1 AND NEW.Activa=0 AND
            (EXISTS(SELECT 1 FROM ConfigEmpresas WHERE MonedaEspecificacionId=OLD.Id) OR
             EXISTS(SELECT 1 FROM EmpresaConfiguraciones WHERE MonedaEspecificacionId=OLD.Id AND Activa=1) OR
             EXISTS(SELECT 1 FROM CuentasBancarias WHERE MonedaEspecificacionId=OLD.Id))
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Especificacion monetaria en uso'; END IF;
        END
        """),
        ("TR_MonedaEsp_Inmutable_BD","""
        CREATE TRIGGER TR_MonedaEsp_Inmutable_BD BEFORE DELETE ON MonedaEspecificaciones FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Especificacion monetaria historica protegida'
        """),
        ("TR_ConfigEmpresa_Moneda_BI","""
        CREATE TRIGGER TR_ConfigEmpresa_Moneda_BI BEFORE INSERT ON ConfigEmpresas FOR EACH ROW
        BEGIN
          IF NEW.MonedaEspecificacionId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM MonedaEspecificaciones e JOIN Monedas m ON m.Id=e.MonedaId JOIN PaisMonedas v ON v.MonedaId=m.Id JOIN Paises p ON p.Id=v.PaisId
              WHERE e.Id=NEW.MonedaEspecificacionId AND e.MonedaId=NEW.MonedaCatalogoId AND BINARY m.Codigo=BINARY NEW.Moneda AND v.PaisId=NEW.PaisMonedaBaseId AND e.Activa=1 AND m.Activa=1 AND p.Activo=1 AND e.Decimales<=2)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda base requiere catalogo vigente'; END IF;
        END
        """),
        ("TR_Plataforma_Moneda_BI","""
        CREATE TRIGGER TR_Plataforma_Moneda_BI BEFORE INSERT ON EmpresaConfiguraciones FOR EACH ROW
        BEGIN
          IF NEW.MonedaEspecificacionId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM MonedaEspecificaciones e JOIN Monedas m ON m.Id=e.MonedaId JOIN PaisMonedas v ON v.MonedaId=m.Id JOIN Paises p ON p.Id=v.PaisId
              WHERE e.Id=NEW.MonedaEspecificacionId AND e.MonedaId=NEW.MonedaCatalogoId AND BINARY m.Codigo=BINARY NEW.Moneda AND v.PaisId=NEW.PaisMonedaBaseId AND e.Activa=1 AND m.Activa=1 AND p.Activo=1 AND e.Decimales<=2)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda base requiere catalogo vigente'; END IF;
        END
        """),
        ("TR_ConfigEmpresa_Moneda_BU","""
        CREATE TRIGGER TR_ConfigEmpresa_Moneda_BU BEFORE UPDATE ON ConfigEmpresas FOR EACH ROW
        BEGIN
          IF NOT(NEW.MonedaCatalogoId <=> OLD.MonedaCatalogoId) OR NOT(NEW.MonedaEspecificacionId <=> OLD.MonedaEspecificacionId)
           OR NOT(NEW.PaisMonedaBaseId <=> OLD.PaisMonedaBaseId) OR BINARY NEW.Moneda<>BINARY OLD.Moneda THEN
            IF NEW.MonedaEspecificacionId IS NULL OR NOT EXISTS(SELECT 1 FROM MonedaEspecificaciones e JOIN Monedas m ON m.Id=e.MonedaId JOIN PaisMonedas v ON v.MonedaId=m.Id JOIN Paises p ON p.Id=v.PaisId
              WHERE e.Id=NEW.MonedaEspecificacionId AND e.MonedaId=NEW.MonedaCatalogoId AND BINARY m.Codigo=BINARY NEW.Moneda AND v.PaisId=NEW.PaisMonedaBaseId AND e.Activa=1 AND m.Activa=1 AND p.Activo=1 AND e.Decimales<=2)
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda base requiere catalogo vigente'; END IF;
            IF (BINARY NEW.Moneda<>BINARY OLD.Moneda OR
              (SELECT Decimales FROM MonedaEspecificaciones WHERE Id=NEW.MonedaEspecificacionId)<>COALESCE((SELECT Decimales FROM MonedaEspecificaciones WHERE Id=OLD.MonedaEspecificacionId),2)) AND
              (EXISTS(SELECT 1 FROM Productos WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM ProductoVariantes WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM Compras WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM Ventas WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM Facturas WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM PedidosVenta WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM Cotizaciones WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM OrdenesCompra WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM MovimientosInventario WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM CuentasBancarias WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM MovimientosFinancieros WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM AsientosContables WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM CostosEnvio WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM Descuentos WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM Cajas WHERE EmpresaId=OLD.EmpresaId)

               OR EXISTS(SELECT 1 FROM CreditosCliente c JOIN Clientes cli ON cli.Id=c.ClienteId WHERE cli.EmpresaId=OLD.EmpresaId)


               OR EXISTS(SELECT 1 FROM PagosOnline WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM ConciliacionesBancarias WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM MovimientosEstadoCuenta WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM ConteosInventario WHERE EmpresaId=OLD.EmpresaId)

               OR EXISTS(SELECT 1 FROM ExistenciasVariante WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM ConsumosInsumos WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM AjustesInventario WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM TransferenciasInventario WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM SolicitudesCompra WHERE EmpresaId=OLD.EmpresaId) OR EXISTS(SELECT 1 FROM RecepcionesCompra WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM AsientoDetalles WHERE EmpresaId=OLD.EmpresaId)
               OR EXISTS(SELECT 1 FROM Impuestos WHERE EmpresaId=OLD.EmpresaId AND MontoFijo>0))
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda base con dependencias historicas'; END IF;
          END IF;
        END
        """),
        ("TR_Plataforma_Moneda_BU","""
        CREATE TRIGGER TR_Plataforma_Moneda_BU BEFORE UPDATE ON EmpresaConfiguraciones FOR EACH ROW
        BEGIN
          IF NOT(NEW.MonedaCatalogoId <=> OLD.MonedaCatalogoId) OR NOT(NEW.MonedaEspecificacionId <=> OLD.MonedaEspecificacionId)
           OR NOT(NEW.PaisMonedaBaseId <=> OLD.PaisMonedaBaseId) OR BINARY NEW.Moneda<>BINARY OLD.Moneda THEN
            IF NEW.MonedaEspecificacionId IS NULL OR NOT EXISTS(SELECT 1 FROM MonedaEspecificaciones e JOIN Monedas m ON m.Id=e.MonedaId JOIN PaisMonedas v ON v.MonedaId=m.Id JOIN Paises p ON p.Id=v.PaisId
              WHERE e.Id=NEW.MonedaEspecificacionId AND e.MonedaId=NEW.MonedaCatalogoId AND BINARY m.Codigo=BINARY NEW.Moneda AND v.PaisId=NEW.PaisMonedaBaseId AND e.Activa=1 AND m.Activa=1 AND p.Activo=1 AND e.Decimales<=2)
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda global requiere catalogo vigente'; END IF;
            IF (BINARY NEW.Moneda<>BINARY OLD.Moneda OR
              (SELECT Decimales FROM MonedaEspecificaciones WHERE Id=NEW.MonedaEspecificacionId)<>COALESCE((SELECT Decimales FROM MonedaEspecificaciones WHERE Id=OLD.MonedaEspecificacionId),2)) AND
              (EXISTS(SELECT 1 FROM Planes) OR EXISTS(SELECT 1 FROM Suscripciones))
              THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda global con dependencias historicas'; END IF;
          END IF;
        END
        """),
        ("TR_CuentaBancaria_Moneda_BI","""
        CREATE TRIGGER TR_CuentaBancaria_Moneda_BI BEFORE INSERT ON CuentasBancarias FOR EACH ROW
        BEGIN
          IF EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId AND c.MonedaEspecificacionId IS NOT NULL)
             AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId
               AND c.MonedaCatalogoId=NEW.MonedaCatalogoId AND c.MonedaEspecificacionId=NEW.MonedaEspecificacionId
               AND BINARY c.Moneda=BINARY NEW.Moneda)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta bancaria requiere unidad base autorizada'; END IF;
          IF NEW.MonedaEspecificacionId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId
               AND c.MonedaCatalogoId=NEW.MonedaCatalogoId AND c.MonedaEspecificacionId=NEW.MonedaEspecificacionId
               AND BINARY c.Moneda=BINARY NEW.Moneda)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Referencia de cuenta bancaria fuera de empresa'; END IF;
        END
        """),
        ("TR_CuentaBancaria_Moneda_BU","""
        CREATE TRIGGER TR_CuentaBancaria_Moneda_BU BEFORE UPDATE ON CuentasBancarias FOR EACH ROW
        BEGIN
          IF BINARY NEW.Moneda<>BINARY OLD.Moneda OR NOT(NEW.MonedaCatalogoId <=> OLD.MonedaCatalogoId) OR NOT(NEW.MonedaEspecificacionId <=> OLD.MonedaEspecificacionId)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Moneda de cuenta bancaria inmutable'; END IF;
        END
        """)
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var campos=await db.Database.SqlQueryRaw<string>("""
        SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME) AS Value FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ConfigEmpresas','EmpresaConfiguraciones','CuentasBancarias')
        AND COLUMN_NAME IN ('PaisMonedaBaseId','MonedaCatalogoId','MonedaEspecificacionId') AND IS_NULLABLE='YES' AND DATA_TYPE='int'
        """).ToListAsync(ct);
        var esperado=Configs.SelectMany(t=>new[]{"PaisMonedaBaseId","MonedaCatalogoId","MonedaEspecificacionId"}.Select(c=>$"{t}:{c}"))
            .Concat(["CuentasBancarias:MonedaCatalogoId","CuentasBancarias:MonedaEspecificacionId"]);
        if(!campos.ToHashSet(StringComparer.Ordinal).SetEquals(esperado))throw new InvalidOperationException("GEO-05: columnas monetarias incompletas.");
        var checks=await db.Database.SqlQueryRaw<string>("""
        SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
        AND (TABLE_NAME='MonedaEspecificaciones' OR CONSTRAINT_NAME IN ('CK_ConfigEmpresas_MonedaBaseSeleccion','CK_EmpresaConfiguraciones_MonedaBaseSeleccion','CK_CuentaBancaria_Moneda_Seleccion'))
        """).ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{"CK_ConfigEmpresas_MonedaBaseSeleccion","CK_EmpresaConfiguraciones_MonedaBaseSeleccion","CK_CuentaBancaria_Moneda_Seleccion","CK_MonedaEspecificacion_Version","CK_MonedaEspecificacion_Decimales","CK_MonedaEspecificacion_Estado"}))
            throw new InvalidOperationException("GEO-05: restricciones incompletas.");
        var triggers=await db.Database.SqlQueryRaw<string>("""
        SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
        AND (TRIGGER_NAME LIKE 'TR_MonedaEsp_%' OR TRIGGER_NAME IN ('TR_ConfigEmpresa_Moneda_BI','TR_Plataforma_Moneda_BI','TR_ConfigEmpresa_Moneda_BU','TR_Plataforma_Moneda_BU','TR_CuentaBancaria_Moneda_BI','TR_CuentaBancaria_Moneda_BU'))
        """).ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers.Select(x=>x.Nombre)))throw new InvalidOperationException("GEO-05: disparadores monetarios incompletos.");
        var fks=await db.Database.SqlQueryRaw<string>("""
        SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND DELETE_RULE IN ('RESTRICT','NO ACTION')
        AND (TABLE_NAME='MonedaEspecificaciones' OR CONSTRAINT_NAME IN ('FK_ConfigEmpresas_PaisMonedaBase','FK_ConfigEmpresas_MonedaCodigo','FK_ConfigEmpresas_MonedaEspecificacion','FK_EmpresaConfiguraciones_PaisMonedaBase','FK_EmpresaConfiguraciones_MonedaCodigo','FK_EmpresaConfiguraciones_MonedaEspecificacion','FK_CuentasBancarias_MonedaCodigo','FK_CuentasBancarias_MonedaEspecificacion'))
        """).ToListAsync(ct);
        var fk=Configs.SelectMany(t=>new[]{"PaisMonedaBase","MonedaCodigo","MonedaEspecificacion"}.Select(x=>$"FK_{t}_{x}")).Concat(["FK_MonedaEspecificacion_Moneda","FK_MonedaEspecificacion_Fuente","FK_CuentasBancarias_MonedaCodigo","FK_CuentasBancarias_MonedaEspecificacion"]);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(fk))throw new InvalidOperationException("GEO-05: vínculos monetarios incompletos.");
        // Verificación física de columnas y orden exacto (no sólo nombres).
        var formas=await db.Database.SqlQueryRaw<string>("""
        SELECT CONCAT(CONSTRAINT_NAME,':',TABLE_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),':',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
          AND (CONSTRAINT_NAME LIKE 'FK_MonedaEspecificacion_%' OR CONSTRAINT_NAME IN ('FK_ConfigEmpresas_PaisMonedaBase','FK_ConfigEmpresas_MonedaCodigo','FK_ConfigEmpresas_MonedaEspecificacion','FK_EmpresaConfiguraciones_PaisMonedaBase','FK_EmpresaConfiguraciones_MonedaCodigo','FK_EmpresaConfiguraciones_MonedaEspecificacion','FK_CuentasBancarias_MonedaCodigo','FK_CuentasBancarias_MonedaEspecificacion'))
        GROUP BY CONSTRAINT_NAME,TABLE_NAME,REFERENCED_TABLE_NAME
        """).ToListAsync(ct);
        var formasEsperadas=Configs.SelectMany(t=>new[]{
            $"FK_{t}_PaisMonedaBase:{t}:PaisMonedaBaseId,MonedaCatalogoId:PaisMonedas:PaisId,MonedaId",
            $"FK_{t}_MonedaCodigo:{t}:MonedaCatalogoId,Moneda:Monedas:Id,Codigo",
            $"FK_{t}_MonedaEspecificacion:{t}:MonedaCatalogoId,MonedaEspecificacionId:MonedaEspecificaciones:MonedaId,Id"}).Concat([
            "FK_CuentasBancarias_MonedaCodigo:CuentasBancarias:MonedaCatalogoId,Moneda:Monedas:Id,Codigo",
            "FK_CuentasBancarias_MonedaEspecificacion:CuentasBancarias:MonedaCatalogoId,MonedaEspecificacionId:MonedaEspecificaciones:MonedaId,Id",
            "FK_MonedaEspecificacion_Moneda:MonedaEspecificaciones:MonedaId:Monedas:Id",
            "FK_MonedaEspecificacion_Fuente:MonedaEspecificaciones:FuenteId:FuentesCatalogoGeografico:Id"]);
        if(!formas.ToHashSet(StringComparer.Ordinal).SetEquals(formasEsperadas))throw new InvalidOperationException("GEO-05: forma física de vínculo incorrecta.");
        var indices=await db.Database.SqlQueryRaw<string>("""
        SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value
        FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0
           AND INDEX_NAME IN ('AK_Moneda_IdCodigo','AK_MonedaEspecificacion_MonedaId','UX_MonedaEspecificacion_Version','UX_MonedaEspecificacion_Activa')
        GROUP BY TABLE_NAME,INDEX_NAME
        """).ToListAsync(ct);
        if(!indices.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{
            "Monedas:AK_Moneda_IdCodigo:Id,Codigo","MonedaEspecificaciones:AK_MonedaEspecificacion_MonedaId:MonedaId,Id",
            "MonedaEspecificaciones:UX_MonedaEspecificacion_Version:MonedaId,Version","MonedaEspecificaciones:UX_MonedaEspecificacion_Activa:MonedaId,ClaveActiva"}))
            throw new InvalidOperationException("GEO-05: índices monetarios incorrectos.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM MonedaEspecificaciones)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("No se adopta GEO-05 sobre datos o marcador previo.");
        foreach(var t in Triggers)await db.Database.ExecuteSqlRawAsync(t.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
