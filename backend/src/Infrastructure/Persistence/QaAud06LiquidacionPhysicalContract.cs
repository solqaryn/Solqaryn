using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>AUD-06: autoridad física de snapshots de tesorería. No modifica históricos.</summary>
public static class QaAud06LiquidacionPhysicalContract
{
    public const string MigrationId="20261230053000_QaLiquidacionMonetaria";
    public const string Forma="""
        (Finalidad=1 AND CuentaOrigenId IS NOT NULL AND CuentaDestinoId IS NOT NULL AND CuentaOrigenId<>CuentaDestinoId AND FacturaPagoId IS NULL AND PagoProveedorAplicacionId IS NULL)
        OR (Finalidad=2 AND CuentaOrigenId IS NULL AND CuentaDestinoId IS NOT NULL AND FacturaPagoId IS NOT NULL AND PagoProveedorAplicacionId IS NULL)
        OR (Finalidad=3 AND CuentaOrigenId IS NOT NULL AND CuentaDestinoId IS NULL AND FacturaPagoId IS NULL AND PagoProveedorAplicacionId IS NOT NULL)
        """;
    public const string Importe="OrigenEspecificacionId<>DestinoEspecificacionId AND Tasa>0 AND TasaRevision>0 AND ImporteOrigen>0 AND ImporteDestino>0 AND DecimalesOrigen BETWEEN 0 AND 2 AND DecimalesDestino BETWEEN 0 AND 2 AND ImporteOrigen=ROUND(ImporteOrigen,DecimalesOrigen) AND ImporteDestino=ROUND(ImporteOrigen*Tasa,DecimalesDestino) AND ((OrigenEspecificacionId=BaseEspecificacionId AND ImporteBase=ImporteOrigen) OR (Finalidad=1 AND DestinoEspecificacionId=BaseEspecificacionId AND ImporteBase=ImporteDestino))";
    public const string Pata="(LiquidacionMonetariaId IS NULL AND MontoCuenta IS NULL) OR (LiquidacionMonetariaId IS NOT NULL AND MontoCuenta IS NOT NULL AND MontoCuenta>0 AND ModuloOrigen='Bancos' AND ReferenciaId IS NOT NULL)";

    public static readonly (string Columna,string Tabla)[] Vinculos=[
        ("EmpresaId","Empresas"),("ActorId","Usuarios"),("TasaId","TiposCambioReferencia"),
        ("FuenteId","FuentesCatalogoGeografico"),("BaseEspecificacionId","MonedaEspecificaciones"),
        ("OrigenEspecificacionId","MonedaEspecificaciones"),("DestinoEspecificacionId","MonedaEspecificaciones"),
        ("CuentaOrigenId","CuentasBancarias"),("CuentaDestinoId","CuentasBancarias"),("FacturaPagoId","FacturaPagos"),
        ("PagoProveedorAplicacionId","AplicacionesCuentaPorPagar")
    ];
    public static string NombreFk(string columna)=>"FK_Liquidacion_"+columna;

    public static IEnumerable<string> Sentencias()
    {
        yield return """
            CREATE TABLE LiquidacionesMonetarias (
              Id int NOT NULL AUTO_INCREMENT PRIMARY KEY,
              EmpresaId int NOT NULL, ActorId int NOT NULL, Finalidad int NOT NULL,
              TasaId int NOT NULL,TasaRevision bigint NOT NULL,FuenteId int NOT NULL,
              BaseEspecificacionId int NOT NULL,OrigenEspecificacionId int NOT NULL,DestinoEspecificacionId int NOT NULL,
              Tasa decimal(20,10) NOT NULL,FechaOperacionUtc datetime(6) NOT NULL,
              ImporteOrigen decimal(18,2) NOT NULL,ImporteDestino decimal(18,2) NOT NULL,ImporteBase decimal(18,2) NOT NULL,
              DecimalesOrigen int NOT NULL,DecimalesDestino int NOT NULL,
              CuentaOrigenId int NULL,CuentaDestinoId int NULL,FacturaPagoId int NULL,PagoProveedorAplicacionId int NULL,
              ClaveIdempotenciaHash varchar(64) NOT NULL,HuellaSolicitud varchar(64) NOT NULL,
              UNIQUE INDEX UX_Liquidacion_Empresa_Actor_Clave (EmpresaId,ActorId,ClaveIdempotenciaHash),
              UNIQUE INDEX UX_Liquidacion_FacturaPago (FacturaPagoId),
              UNIQUE INDEX UX_Liquidacion_PagoProveedor (PagoProveedorAplicacionId),
            """+string.Join(",\n",Vinculos.Where(v=>v.Columna is not ("EmpresaId" or "FacturaPagoId" or "PagoProveedorAplicacionId")).Select(v=>$"INDEX IX_Liquidacion_{v.Columna} ({v.Columna})"))+",\n"+
            string.Join(",\n",Vinculos.Select(v=>$"CONSTRAINT {NombreFk(v.Columna)} FOREIGN KEY ({v.Columna}) REFERENCES {v.Tabla}(Id) ON DELETE RESTRICT"))+
            ",\nCONSTRAINT CK_Liquidacion_Fin_Enlaces CHECK ("+Forma+"), CONSTRAINT CK_Liquidacion_Unidad_Importe CHECK ("+Importe+")) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4";
        yield return "ALTER TABLE MovimientosFinancieros ADD COLUMN LiquidacionMonetariaId int NULL, ADD COLUMN MontoCuenta decimal(18,2) NULL, ADD CONSTRAINT FK_MovFin_Liquidacion FOREIGN KEY (LiquidacionMonetariaId) REFERENCES LiquidacionesMonetarias(Id) ON DELETE RESTRICT, ADD UNIQUE INDEX UX_MovFin_Liquidacion_Tipo (LiquidacionMonetariaId,Tipo), ADD CONSTRAINT CK_MovFin_Liquidacion_Importe CHECK ("+Pata+")";
        foreach(var trigger in Triggers)yield return trigger.Sql;
    }

    public static readonly (string Nombre,string Sql)[] Triggers=[
        ("TR_Liquidacion_Valida_BI","""
        CREATE TRIGGER TR_Liquidacion_Valida_BI BEFORE INSERT ON LiquidacionesMonetarias FOR EACH ROW
        BEGIN
          IF NOT EXISTS(SELECT 1 FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Roles r ON r.Id=ue.RolId
            WHERE ue.UsuarioId=NEW.ActorId AND ue.EmpresaId=NEW.EmpresaId AND ue.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0
              AND r.Ambito=1 AND r.Activo=1 AND r.Eliminado=0 AND (r.EmpresaId=ue.EmpresaId OR (r.EmpresaId IS NULL AND r.EsSistema=1)))
             OR NOT EXISTS(SELECT 1 FROM ConfigEmpresas c WHERE c.EmpresaId=NEW.EmpresaId AND c.MonedaEspecificacionId=NEW.BaseEspecificacionId)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Liquidacion sin empresa, actor o base acreditada'; END IF;
          IF NOT EXISTS(SELECT 1 FROM TiposCambioReferencia t JOIN ParesTipoCambio p ON p.Id=t.ParTipoCambioId
            JOIN MonedaEspecificaciones o ON o.Id=p.OrigenEspecificacionId JOIN Monedas mo ON mo.Id=o.MonedaId
            JOIN MonedaEspecificaciones d ON d.Id=p.DestinoEspecificacionId JOIN Monedas md ON md.Id=d.MonedaId
            WHERE t.Id=NEW.TasaId AND t.Revision=NEW.TasaRevision AND t.FuenteId=NEW.FuenteId
              AND t.DestinoPorOrigen=NEW.Tasa AND p.OrigenEspecificacionId=NEW.OrigenEspecificacionId AND p.DestinoEspecificacionId=NEW.DestinoEspecificacionId
              AND o.Decimales=NEW.DecimalesOrigen AND d.Decimales=NEW.DecimalesDestino
              AND o.Activa=1 AND d.Activa=1 AND mo.Activa=1 AND md.Activa=1 AND o.MonedaId<>d.MonedaId
              AND t.PublicadaUtc IS NOT NULL AND t.PublicadaUtc<=NEW.FechaOperacionUtc AND t.RetiradaUtc IS NULL
              AND t.DesdeUtc<=NEW.FechaOperacionUtc AND NEW.FechaOperacionUtc<t.HastaUtc
              AND t.DesdeUtc<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<t.HastaUtc
              AND NEW.FechaOperacionUtc<=UTC_TIMESTAMP(6))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Liquidacion sin tasa vigente exacta'; END IF;
          IF NEW.CuentaOrigenId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM CuentasBancarias c
             WHERE c.Id=NEW.CuentaOrigenId AND c.EmpresaId=NEW.EmpresaId AND c.Estado=1
             AND c.MonedaEspecificacionId=IF(NEW.Finalidad=3,NEW.DestinoEspecificacionId,NEW.OrigenEspecificacionId))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta de origen fuera de autoridad'; END IF;
          IF NEW.CuentaDestinoId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM CuentasBancarias c
             WHERE c.Id=NEW.CuentaDestinoId AND c.EmpresaId=NEW.EmpresaId AND c.Estado=1
             AND c.MonedaEspecificacionId=NEW.DestinoEspecificacionId)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta de destino fuera de autoridad'; END IF;
          IF NEW.Finalidad=2 AND NOT EXISTS(SELECT 1 FROM FacturaPagos fp JOIN Facturas f ON f.Id=fp.FacturaId
             JOIN ConfigEmpresas c ON c.EmpresaId=NEW.EmpresaId JOIN CuentasBancarias b ON b.Id=NEW.CuentaDestinoId
             WHERE fp.Id=NEW.FacturaPagoId AND fp.EmpresaId=NEW.EmpresaId AND f.EmpresaId=NEW.EmpresaId
             AND fp.Anulado=0 AND fp.Monto=NEW.ImporteBase AND fp.MontoRecibido=fp.Monto AND fp.Cambio=0 AND fp.BancoId=b.BancoId
             AND BINARY f.Moneda=BINARY c.Moneda AND fp.CreadoPorUsuarioId=NEW.ActorId AND fp.FechaPago=NEW.FechaOperacionUtc)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cobro no corresponde a factura y cuenta'; END IF;
          IF NEW.Finalidad=3 AND NOT EXISTS(SELECT 1 FROM AplicacionesCuentaPorPagar ap JOIN CuentasPorPagar cp ON cp.Id=ap.CuentaPorPagarId
             JOIN FacturasProveedor f ON f.Id=cp.FacturaProveedorId AND f.ProveedorId=cp.ProveedorId
             JOIN OrdenesCompra o ON o.Id=f.OrdenCompraId AND o.ProveedorId=f.ProveedorId
             JOIN ConfigEmpresas c ON c.EmpresaId=NEW.EmpresaId
             WHERE ap.Id=NEW.PagoProveedorAplicacionId AND o.EmpresaId=NEW.EmpresaId
             AND ap.Monto=NEW.ImporteBase AND ap.Tipo=1 AND ap.Revertida=0 AND BINARY cp.Moneda=BINARY c.Moneda
             AND ap.CreadoPorUsuarioId=NEW.ActorId AND ap.FechaAplicacionUtc=NEW.FechaOperacionUtc)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pago no corresponde a obligacion y cuenta'; END IF;
        END
        """),
        ("TR_Liquidacion_Inmutable_BU","""
        CREATE TRIGGER TR_Liquidacion_Inmutable_BU BEFORE UPDATE ON LiquidacionesMonetarias FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Liquidacion historica inmutable'
        """),
        ("TR_Liquidacion_Inmutable_BD","""
        CREATE TRIGGER TR_Liquidacion_Inmutable_BD BEFORE DELETE ON LiquidacionesMonetarias FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Liquidacion historica protegida'
        """),
        ("TR_MovFin_Liquidacion_BI","""
        CREATE TRIGGER TR_MovFin_Liquidacion_BI BEFORE INSERT ON MovimientosFinancieros FOR EACH ROW
        BEGIN
          IF NEW.LiquidacionMonetariaId IS NULL THEN
            IF NEW.ModuloOrigen='Bancos' AND EXISTS(SELECT 1 FROM CuentasBancarias c
                WHERE c.Id=NEW.ReferenciaId AND c.EmpresaId=NEW.EmpresaId AND c.MonedaBaseAltaEspecificacionId IS NOT NULL)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cuenta secundaria requiere importe nativo acreditado'; END IF;
          ELSEIF NOT EXISTS(SELECT 1 FROM LiquidacionesMonetarias l
            WHERE l.Id=NEW.LiquidacionMonetariaId AND l.EmpresaId=NEW.EmpresaId AND l.ActorId=NEW.CreadoPorUsuarioId
              AND NEW.ModuloOrigen='Bancos' AND NEW.Monto=l.ImporteBase AND NEW.Fecha=l.FechaOperacionUtc AND NEW.Estado='Pagado'
              AND ((l.Finalidad=1 AND NEW.EsAutomatico=0 AND NEW.Categoria='Otro' AND NEW.CobroFacturaPagoId IS NULL AND NEW.PagoProveedorAplicacionId IS NULL AND
                ((NEW.Tipo='Egreso' AND NEW.ReferenciaId=l.CuentaOrigenId AND NEW.MontoCuenta=l.ImporteOrigen) OR
                 (NEW.Tipo='Ingreso' AND NEW.ReferenciaId=l.CuentaDestinoId AND NEW.MontoCuenta=l.ImporteDestino)))
               OR (l.Finalidad=2 AND NEW.EsAutomatico=1 AND NEW.Tipo='Ingreso' AND NEW.Categoria='Venta' AND NEW.ReferenciaId=l.CuentaDestinoId
                   AND NEW.MontoCuenta=l.ImporteDestino AND NEW.CobroFacturaPagoId=l.FacturaPagoId AND NEW.PagoProveedorAplicacionId IS NULL)
               OR (l.Finalidad=3 AND NEW.EsAutomatico=1 AND NEW.Tipo='Egreso' AND NEW.Categoria='Compra' AND NEW.ReferenciaId=l.CuentaOrigenId
                   AND NEW.MontoCuenta=l.ImporteDestino AND NEW.PagoProveedorAplicacionId=l.PagoProveedorAplicacionId AND NEW.CobroFacturaPagoId IS NULL)))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pata monetaria no corresponde a snapshot acreditado'; END IF;
        END
        """),
        ("TR_MovFin_Liquidacion_BU","""
        CREATE TRIGGER TR_MovFin_Liquidacion_BU BEFORE UPDATE ON MovimientosFinancieros FOR EACH ROW
        BEGIN
          IF NOT(NEW.LiquidacionMonetariaId<=>OLD.LiquidacionMonetariaId) OR NOT(NEW.MontoCuenta<=>OLD.MontoCuenta)
             OR (OLD.LiquidacionMonetariaId IS NOT NULL AND (
                 NOT(NEW.EmpresaId<=>OLD.EmpresaId) OR NEW.Monto<>OLD.Monto OR NEW.Tipo<>OLD.Tipo OR NEW.Categoria<>OLD.Categoria
                 OR NEW.ModuloOrigen<>OLD.ModuloOrigen OR NOT(NEW.ReferenciaId<=>OLD.ReferenciaId) OR NEW.Fecha<>OLD.Fecha
                 OR NOT(NEW.CreadoPorUsuarioId<=>OLD.CreadoPorUsuarioId) OR NEW.EsAutomatico<>OLD.EsAutomatico
                 OR NOT(NEW.CobroFacturaPagoId<=>OLD.CobroFacturaPagoId) OR NOT(NEW.PagoProveedorAplicacionId<=>OLD.PagoProveedorAplicacionId)
                 OR NOT(NEW.FacturaId<=>OLD.FacturaId) OR NOT(NEW.VentaId<=>OLD.VentaId) OR NOT(NEW.CompraId<=>OLD.CompraId)
                 OR NOT(NEW.MetodoPagoId<=>OLD.MetodoPagoId) OR NOT(NEW.MetodoPago<=>OLD.MetodoPago)
                 OR NOT(NEW.Concepto<=>OLD.Concepto) OR NOT(NEW.Descripcion<=>OLD.Descripcion)
                 OR NOT(NEW.Estado=OLD.Estado OR (OLD.Estado='Pagado' AND NEW.Estado='Anulado'))))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pata monetaria historica inmutable'; END IF;
          IF OLD.LiquidacionMonetariaId IS NOT NULL AND OLD.Estado='Pagado' AND NEW.Estado='Anulado'
             AND EXISTS(SELECT 1 FROM MatchesConciliacion mc JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
                 JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
                 WHERE mc.MovimientoFinancieroId=OLD.Id AND cb.EmpresaId=OLD.EmpresaId AND cb.Estado<>4)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pata monetaria conciliada no admite anulacion'; END IF;
        END
        """),
        ("TR_MovFin_Liquidacion_BD","""
        CREATE TRIGGER TR_MovFin_Liquidacion_BD BEFORE DELETE ON MovimientosFinancieros FOR EACH ROW
        BEGIN
          IF OLD.LiquidacionMonetariaId IS NOT NULL
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pata monetaria historica protegida'; END IF;
        END
        """),
        ("TR_Match_Liquidacion_BI", """
        CREATE TRIGGER TR_Match_Liquidacion_BI BEFORE INSERT ON MatchesConciliacion FOR EACH ROW
        BEGIN
          IF EXISTS(SELECT 1 FROM MovimientosEstadoCuenta me JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
               JOIN CuentasBancarias c ON c.Id=cb.CuentaBancariaId JOIN MovimientosFinancieros m ON m.Id=NEW.MovimientoFinancieroId
               WHERE me.Id=NEW.MovimientoEstadoCuentaId AND (c.MonedaBaseAltaEspecificacionId IS NOT NULL OR m.LiquidacionMonetariaId IS NOT NULL))
             AND NOT EXISTS(SELECT 1 FROM MovimientosEstadoCuenta me JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
               JOIN CuentasBancarias c ON c.Id=cb.CuentaBancariaId JOIN MovimientosFinancieros m ON m.Id=NEW.MovimientoFinancieroId
               WHERE me.Id=NEW.MovimientoEstadoCuentaId AND m.EmpresaId=NEW.EmpresaId AND cb.EmpresaId=NEW.EmpresaId
                 AND c.EmpresaId=NEW.EmpresaId AND me.EmpresaId=NEW.EmpresaId AND m.ModuloOrigen='Bancos'
                 AND m.ReferenciaId=c.Id AND m.Estado='Pagado' AND m.LiquidacionMonetariaId IS NOT NULL
                 AND m.MontoCuenta=NEW.MontoAplicado AND NEW.MontoAplicado<=me.Monto
                 AND ((me.Tipo=2 AND m.Tipo='Ingreso') OR (me.Tipo=1 AND m.Tipo='Egreso')))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Match requiere la pata nativa exacta de su cuenta'; END IF;
        END
        """),
        ("TR_Match_Liquidacion_BU", """
        CREATE TRIGGER TR_Match_Liquidacion_BU BEFORE UPDATE ON MatchesConciliacion FOR EACH ROW
        BEGIN
          IF (NOT(NEW.MovimientoEstadoCuentaId<=>OLD.MovimientoEstadoCuentaId) OR NOT(NEW.MovimientoFinancieroId<=>OLD.MovimientoFinancieroId)
                 OR NOT(NEW.MontoAplicado<=>OLD.MontoAplicado) OR NOT(NEW.EmpresaId<=>OLD.EmpresaId))
             AND (EXISTS(SELECT 1 FROM MovimientosFinancieros m WHERE m.Id IN (OLD.MovimientoFinancieroId,NEW.MovimientoFinancieroId) AND m.LiquidacionMonetariaId IS NOT NULL)
               OR EXISTS(SELECT 1 FROM MovimientosEstadoCuenta me JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
                 JOIN CuentasBancarias c ON c.Id=cb.CuentaBancariaId
                 WHERE me.Id IN (OLD.MovimientoEstadoCuentaId,NEW.MovimientoEstadoCuentaId) AND c.MonedaBaseAltaEspecificacionId IS NOT NULL))
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Match monetario historico inmutable'; END IF;
        END
        """)
    ];

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tablas=await db.Database.SqlQueryRaw<string>("SELECT TABLE_NAME AS Value FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='LiquidacionesMonetarias'").ToListAsync(ct);
        if(tablas.Count!=1)throw new InvalidOperationException("AUD06: registro físico ausente.");
        var claves=await db.Database.SqlQueryRaw<string>("""
           SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value
           FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0
           AND (TABLE_NAME='LiquidacionesMonetarias' AND INDEX_NAME<>'PRIMARY' OR TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_Liquidacion_Tipo')
           GROUP BY TABLE_NAME,INDEX_NAME
           """).ToListAsync(ct);
        if(!claves.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{
            "LiquidacionesMonetarias:UX_Liquidacion_Empresa_Actor_Clave:EmpresaId,ActorId,ClaveIdempotenciaHash",
            "LiquidacionesMonetarias:UX_Liquidacion_FacturaPago:FacturaPagoId",
            "LiquidacionesMonetarias:UX_Liquidacion_PagoProveedor:PagoProveedorAplicacionId",
            "MovimientosFinancieros:UX_MovFin_Liquidacion_Tipo:LiquidacionMonetariaId,Tipo"}))
            throw new InvalidOperationException("AUD06: índices de liquidación incorrectos.");
        var fks=await db.Database.SqlQueryRaw<string>("""
           SELECT CONCAT(k.CONSTRAINT_NAME,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME) AS Value
           FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
           WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND (k.TABLE_NAME='LiquidacionesMonetarias' OR k.TABLE_NAME='MovimientosFinancieros' AND k.CONSTRAINT_NAME='FK_MovFin_Liquidacion')
           AND r.DELETE_RULE IN ('RESTRICT','NO ACTION')
           """).ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(Vinculos.Select(v=>$"{NombreFk(v.Columna)}:{v.Columna}:{v.Tabla}:Id").Append("FK_MovFin_Liquidacion:LiquidacionMonetariaId:LiquidacionesMonetarias:Id")))
            throw new InvalidOperationException("AUD06: referencias restrictivas incorrectas.");
        var checks=await db.Database.SqlQueryRaw<string>("""
            SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()
            AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES' AND (TABLE_NAME='LiquidacionesMonetarias' OR TABLE_NAME='MovimientosFinancieros' AND CONSTRAINT_NAME='CK_MovFin_Liquidacion_Importe')
            """).ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{"CK_Liquidacion_Fin_Enlaces","CK_Liquidacion_Unidad_Importe","CK_MovFin_Liquidacion_Importe"}))
            throw new InvalidOperationException("AUD06: comprobaciones físicas incompletas.");
        var columnas=await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',DATA_TYPE,':',IS_NULLABLE,':',COALESCE(NUMERIC_PRECISION,0),':',COALESCE(NUMERIC_SCALE,0)) AS Value
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND
            (TABLE_NAME='LiquidacionesMonetarias' AND COLUMN_NAME IN ('Tasa','ImporteOrigen','ImporteDestino','ImporteBase') OR
            TABLE_NAME='MovimientosFinancieros' AND COLUMN_NAME IN ('LiquidacionMonetariaId','MontoCuenta'))
            """).ToListAsync(ct);
        if(!columnas.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{
            "LiquidacionesMonetarias:Tasa:decimal:NO:20:10","LiquidacionesMonetarias:ImporteOrigen:decimal:NO:18:2",
            "LiquidacionesMonetarias:ImporteDestino:decimal:NO:18:2","LiquidacionesMonetarias:ImporteBase:decimal:NO:18:2",
            "MovimientosFinancieros:LiquidacionMonetariaId:int:YES:10:0","MovimientosFinancieros:MontoCuenta:decimal:YES:18:2"}))
            throw new InvalidOperationException("AUD06: columnas de liquidación incorrectas.");
        var triggers=await db.Database.SqlQueryRaw<string>("""
            SELECT TRIGGER_NAME AS Value FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
            AND (EVENT_OBJECT_TABLE='LiquidacionesMonetarias' OR EVENT_OBJECT_TABLE='MovimientosFinancieros' AND TRIGGER_NAME LIKE 'TR_MovFin_Liquidacion_%' OR EVENT_OBJECT_TABLE='MatchesConciliacion' AND TRIGGER_NAME LIKE 'TR_Match_Liquidacion_%')
            """).ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(Triggers.Select(t=>t.Nombre)))
            throw new InvalidOperationException("AUD06: disparadores de liquidación incompletos.");
    }

    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM LiquidacionesMonetarias)+(SELECT COUNT(*) FROM MovimientosFinancieros)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("No se adopta liquidación AUD06 sobre datos o marcador previo.");
        foreach(var trigger in Triggers)await db.Database.ExecuteSqlRawAsync(trigger.Sql,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
