using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaActivoCicloPhysicalContract
{
    public const string MigrationId="20261229123000_QaActivoCiclo";
    public const string SemillaPermisosSql="""
INSERT INTO Permisos (Accion,Activo,Ambito,Codigo,Descripcion,Eliminado,EsSistema,FechaCreacion,Modulo,Nombre)
SELECT s.Accion,1,1,CONCAT('ACTIVOSFIJOS.',UPPER(s.NombreAccion)),
       CONCAT('Permite ',s.NombreAccion,' en ActivosFijos.'),0,1,UTC_TIMESTAMP(6),38,
       CONCAT('ActivosFijos - ',s.NombreAccion)
FROM (SELECT 5 AS Accion,'Confirmar' AS NombreAccion UNION ALL SELECT 19,'CambiarEstado' UNION ALL SELECT 20,'ConsultarHistorial') s
WHERE NOT EXISTS (SELECT 1 FROM Permisos p WHERE p.Modulo=38 AND p.Accion=s.Accion)
""";
    public static IReadOnlyList<string> Sentencias()=>
    [
        """
        CREATE TABLE ActivosFijosEventos (
          Id bigint NOT NULL AUTO_INCREMENT, EmpresaId int NOT NULL, ActivoFijoId int NOT NULL,
          Tipo int NOT NULL, Fecha date NOT NULL, Motivo varchar(1000) NOT NULL,
          UsuarioId int NOT NULL, Responsable varchar(256) NOT NULL,
          OperacionId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, PayloadSha256 char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          VersionOrigen bigint NOT NULL, VersionResultado bigint NOT NULL,
          DocumentoId char(32) NULL, DocumentoNombre varchar(180) NULL, DocumentoSha256 char(64) NULL,
          Costo decimal(16,2) NULL, Moneda char(3) NOT NULL, FechaRegistroUtc datetime(6) NOT NULL,
          SucursalNuevaId int NOT NULL, AlmacenNuevoId int NULL, UbicacionNuevaId int NULL, CustodioNuevoId int NOT NULL,
          CondicionNueva int NOT NULL, GarantiaNuevaHasta date NULL, ActivoNuevo tinyint(1) NOT NULL,
          EstadoNuevo int NOT NULL, KilometrosNuevos decimal(14,2) NULL, HorasNuevas decimal(14,2) NULL,
          ProximaFechaNueva date NULL, ProximosKilometrosNuevos decimal(14,2) NULL, ProximasHorasNuevas decimal(14,2) NULL,
          CicloAnterior json NOT NULL,CicloNuevo json NOT NULL,FichaAnterior json NOT NULL,FichaNueva json NOT NULL,
          PRIMARY KEY(Id),
          UNIQUE KEY UX_ActivoEvento_Owner_Id(EmpresaId,ActivoFijoId,Id),
          UNIQUE KEY UX_ActivoEvento_Operacion(EmpresaId,ActivoFijoId,OperacionId),
          UNIQUE KEY UX_ActivoEvento_Version(EmpresaId,ActivoFijoId,VersionResultado),
          CONSTRAINT FK_ActivoEvento_Owner FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Actor FOREIGN KEY(UsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Documento FOREIGN KEY(DocumentoId) REFERENCES ActivosFijosDocumentos(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Sucursal FOREIGN KEY(EmpresaId,SucursalNuevaId) REFERENCES Sucursales(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Almacen FOREIGN KEY(SucursalNuevaId,AlmacenNuevoId) REFERENCES Almacenes(SucursalId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Ubicacion FOREIGN KEY(AlmacenNuevoId,UbicacionNuevaId) REFERENCES UbicacionesAlmacen(AlmacenId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoEvento_Custodio FOREIGN KEY(CustodioNuevoId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
          CONSTRAINT CK_ActivoEvento_Basico CHECK(Tipo BETWEEN 1 AND 10 AND VersionOrigen>0 AND VersionResultado=VersionOrigen+1 AND TRIM(Motivo)<>'' AND TRIM(Responsable)<>'' AND (Costo IS NULL OR Costo>=0)),
          CONSTRAINT CK_ActivoEvento_Proyeccion CHECK(CondicionNueva BETWEEN 1 AND 5 AND EstadoNuevo BETWEEN 1 AND 4 AND ((AlmacenNuevoId IS NULL AND UbicacionNuevaId IS NULL) OR (AlmacenNuevoId IS NOT NULL AND UbicacionNuevaId IS NOT NULL)) AND ((EstadoNuevo=4 AND ActivoNuevo=0) OR (EstadoNuevo<>4 AND ActivoNuevo=1)) AND (KilometrosNuevos IS NULL OR KilometrosNuevos>=0) AND (HorasNuevas IS NULL OR HorasNuevas>=0) AND (ProximosKilometrosNuevos IS NULL OR ProximosKilometrosNuevos>=0) AND (ProximasHorasNuevas IS NULL OR ProximasHorasNuevas>=0)),
          CONSTRAINT CK_ActivoEvento_Evidencia CHECK((DocumentoId IS NULL AND DocumentoNombre IS NULL AND DocumentoSha256 IS NULL AND Tipo NOT IN(3,4,6,9,10)) OR (DocumentoId IS NOT NULL AND DocumentoNombre IS NOT NULL AND DocumentoSha256 IS NOT NULL)),
          CONSTRAINT CK_ActivoEvento_Snapshots CHECK(JSON_TYPE(CicloAnterior)='OBJECT' AND JSON_TYPE(CicloNuevo)='OBJECT' AND JSON_TYPE(FichaAnterior)='OBJECT' AND JSON_TYPE(FichaNueva)='OBJECT')
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TABLE ActivosFijosCiclos (
          EmpresaId int NOT NULL, ActivoFijoId int NOT NULL, Estado int NOT NULL,
          Kilometros decimal(14,2) NULL, Horas decimal(14,2) NULL,
          ProximaFecha date NULL, ProximosKilometros decimal(14,2) NULL, ProximasHoras decimal(14,2) NULL,
          UltimaFecha date NOT NULL, UltimoEventoId bigint NOT NULL, Version bigint NOT NULL,
          PRIMARY KEY(EmpresaId,ActivoFijoId),
          CONSTRAINT FK_ActivoCiclo_Owner FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoCiclo_Evento FOREIGN KEY(EmpresaId,ActivoFijoId,UltimoEventoId) REFERENCES ActivosFijosEventos(EmpresaId,ActivoFijoId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_ActivoCiclo_Estado CHECK(Estado BETWEEN 1 AND 4 AND Version>0 AND (Kilometros IS NULL OR Kilometros>=0) AND (Horas IS NULL OR Horas>=0) AND (ProximosKilometros IS NULL OR ProximosKilometros>=0) AND (ProximasHoras IS NULL OR ProximasHoras>=0) AND (Estado<>4 OR (ProximaFecha IS NULL AND ProximosKilometros IS NULL AND ProximasHoras IS NULL)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_ActivoEvento_Owner_BI BEFORE INSERT ON ActivosFijosEventos FOR EACH ROW
        BEGIN
          DECLARE versionActual BIGINT DEFAULT NULL;
          DECLARE activoActual INT DEFAULT NULL;
          DECLARE monedaActual CHAR(3) DEFAULT NULL;
          DECLARE activoDoc INT DEFAULT NULL;
          DECLARE estadoPrevio INT DEFAULT 1; DECLARE fechaPrevia DATE DEFAULT NULL; DECLARE estadoNuevo INT DEFAULT NULL; DECLARE actorVigente INT DEFAULT 0;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET versionActual=NULL;
          SELECT a.Version,a.Activo,a.Moneda INTO versionActual,activoActual,monedaActual
            FROM ActivosFijos a WHERE a.EmpresaId=NEW.EmpresaId AND a.Id=NEW.ActivoFijoId FOR UPDATE;
          IF versionActual IS NULL OR activoActual<>1 OR versionActual<>NEW.VersionOrigen OR monedaActual<>NEW.Moneda THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento activo: origen no vigente';
          END IF;
          SELECT COALESCE(MAX(c.Estado),1),MAX(c.UltimaFecha) INTO estadoPrevio,fechaPrevia FROM ActivosFijosCiclos c WHERE c.EmpresaId=NEW.EmpresaId AND c.ActivoFijoId=NEW.ActivoFijoId;
          SELECT COUNT(*) INTO actorVigente FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE m.EmpresaId=NEW.EmpresaId AND m.UsuarioId=NEW.UsuarioId AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0;
          SET estadoNuevo=NEW.EstadoNuevo;
          IF actorVigente<>1 OR estadoPrevio=4 OR (fechaPrevia IS NOT NULL AND NEW.Fecha<fechaPrevia) OR estadoNuevo IS NULL OR
             NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.CicloAnterior,'$.Estado')) AS UNSIGNED)<=>estadoPrevio) OR NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.CicloNuevo,'$.Estado')) AS UNSIGNED)<=>estadoNuevo) OR
             NOT((NEW.Tipo IN(1,2,7) AND estadoPrevio=1 AND estadoNuevo=1) OR (NEW.Tipo IN(3,4) AND estadoNuevo=estadoPrevio) OR
                (NEW.Tipo=5 AND estadoPrevio=1 AND estadoNuevo=2) OR (NEW.Tipo=6 AND estadoPrevio=2 AND estadoNuevo=1) OR
                (NEW.Tipo=8 AND estadoPrevio=1 AND estadoNuevo=3) OR (NEW.Tipo=9 AND estadoPrevio=3 AND estadoNuevo=1) OR
                (NEW.Tipo=10 AND estadoPrevio=1 AND estadoNuevo=4)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento activo: transición o actor no vigente';
          END IF;
          IF NEW.DocumentoId IS NOT NULL THEN
            SELECT d.Estado INTO activoDoc FROM ActivosFijosDocumentos d WHERE d.EmpresaId=NEW.EmpresaId AND d.ActivoFijoId=NEW.ActivoFijoId AND d.Id=NEW.DocumentoId
                AND d.Nombre=NEW.DocumentoNombre AND d.Sha256=NEW.DocumentoSha256 FOR UPDATE;
            IF activoDoc IS NULL OR activoDoc<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento activo: evidencia ajena o no disponible'; END IF;
          END IF;
          IF NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.FichaAnterior,'$.EmpresaId')) AS UNSIGNED)<=>NEW.EmpresaId) OR
             NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.FichaNueva,'$.EmpresaId')) AS UNSIGNED)<=>NEW.EmpresaId) OR
             NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.FichaAnterior,'$.Id')) AS UNSIGNED)<=>NEW.ActivoFijoId) OR
             NOT(CAST(JSON_UNQUOTE(JSON_EXTRACT(NEW.FichaNueva,'$.Id')) AS UNSIGNED)<=>NEW.ActivoFijoId) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento activo: snapshot ajeno';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivoEvento_Inmutable_BU BEFORE UPDATE ON ActivosFijosEventos FOR EACH ROW
           SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento patrimonial inmutable'
        """,
        """
        CREATE TRIGGER TR_ActivoEvento_Inmutable_BD BEFORE DELETE ON ActivosFijosEventos FOR EACH ROW
           SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento patrimonial no se elimina'
        """,
        """
        CREATE TRIGGER TR_ActivoCiclo_Owner_BI BEFORE INSERT ON ActivosFijosCiclos FOR EACH ROW
        BEGIN
          IF NEW.Version<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ciclo activo: alta inválida'; END IF;
          IF NOT EXISTS (SELECT 1 FROM ActivosFijosEventos ev JOIN ActivosFijos a ON a.EmpresaId=ev.EmpresaId AND a.Id=ev.ActivoFijoId
               WHERE ev.EmpresaId=NEW.EmpresaId AND ev.ActivoFijoId=NEW.ActivoFijoId AND ev.Id=NEW.UltimoEventoId
                 AND ev.VersionResultado=a.Version AND ev.Fecha=NEW.UltimaFecha
                 AND ev.EstadoNuevo=NEW.Estado
                 AND (ev.KilometrosNuevos<=>NEW.Kilometros)
                 AND (ev.HorasNuevas<=>NEW.Horas)
                 AND (ev.ProximaFechaNueva<=>NEW.ProximaFecha)
                 AND (ev.ProximosKilometrosNuevos<=>NEW.ProximosKilometros)
                 AND (ev.ProximasHorasNuevas<=>NEW.ProximasHoras)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ciclo activo: proyección no coincide con evento';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivoCiclo_Owner_BU BEFORE UPDATE ON ActivosFijosCiclos FOR EACH ROW
        BEGIN
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.ActivoFijoId<>OLD.ActivoFijoId OR NEW.Version<>OLD.Version+1 OR NEW.UltimoEventoId<=OLD.UltimoEventoId OR NEW.UltimaFecha<OLD.UltimaFecha OR OLD.Estado=4 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ciclo activo: versión o transición incompatible';
          END IF;
          IF NOT EXISTS (SELECT 1 FROM ActivosFijosEventos ev JOIN ActivosFijos a ON a.EmpresaId=ev.EmpresaId AND a.Id=ev.ActivoFijoId
               WHERE ev.EmpresaId=NEW.EmpresaId AND ev.ActivoFijoId=NEW.ActivoFijoId AND ev.Id=NEW.UltimoEventoId
                 AND ev.VersionResultado=a.Version AND ev.Fecha=NEW.UltimaFecha
                 AND ev.EstadoNuevo=NEW.Estado
                 AND (ev.KilometrosNuevos<=>NEW.Kilometros)
                 AND (ev.HorasNuevas<=>NEW.Horas)
                 AND (ev.ProximaFechaNueva<=>NEW.ProximaFecha)
                 AND (ev.ProximosKilometrosNuevos<=>NEW.ProximosKilometros)
                 AND (ev.ProximasHorasNuevas<=>NEW.ProximasHoras)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ciclo activo: proyección no coincide con evento';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivoCiclo_Inmutable_BD BEFORE DELETE ON ActivosFijosCiclos FOR EACH ROW
           SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ciclo patrimonial no se elimina'
        """,
        """
        CREATE TRIGGER TR_ActivosFijos_Ciclo_BU BEFORE UPDATE ON ActivosFijos FOR EACH ROW
        BEGIN
          DECLARE estadoActual INT DEFAULT 1;
          DECLARE eventos INT DEFAULT 0;
          SELECT COALESCE(MAX(c.Estado),1) INTO estadoActual FROM ActivosFijosCiclos c WHERE c.EmpresaId=OLD.EmpresaId AND c.ActivoFijoId=OLD.Id;
          IF estadoActual=4 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo dispuesto: histórico inmutable'; END IF;
          IF estadoActual IN (2,3) AND NEW.Activo=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: intervención abierta'; END IF;
          IF (NEW.SucursalId<>OLD.SucursalId OR NOT(NEW.AlmacenId<=>OLD.AlmacenId) OR NOT(NEW.UbicacionAlmacenId<=>OLD.UbicacionAlmacenId) OR NEW.CustodioUsuarioId<>OLD.CustodioUsuarioId OR NEW.Condicion<>OLD.Condicion OR NOT(NEW.GarantiaHasta<=>OLD.GarantiaHasta)) THEN
             SELECT COUNT(*) INTO eventos FROM ActivosFijosEventos ev WHERE ev.EmpresaId=OLD.EmpresaId AND ev.ActivoFijoId=OLD.Id AND ev.VersionOrigen=OLD.Version AND ev.VersionResultado=NEW.Version
               AND ev.SucursalNuevaId=NEW.SucursalId AND (ev.AlmacenNuevoId<=>NEW.AlmacenId)
               AND (ev.UbicacionNuevaId<=>NEW.UbicacionAlmacenId) AND ev.CustodioNuevoId=NEW.CustodioUsuarioId
               AND ev.CondicionNueva=NEW.Condicion AND (ev.GarantiaNuevaHasta<=>NEW.GarantiaHasta) AND ev.ActivoNuevo=NEW.Activo;
             IF eventos<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: cambio físico exige evento propietario'; END IF;
          END IF;
          IF EXISTS (SELECT 1 FROM ActivosFijosCiclos c WHERE c.EmpresaId=OLD.EmpresaId AND c.ActivoFijoId=OLD.Id)
             AND (NEW.TipoId<>OLD.TipoId OR NEW.Codigo<>OLD.Codigo OR NOT(NEW.Serie<=>OLD.Serie) OR NOT(NEW.Placa<=>OLD.Placa) OR NEW.FechaAdquisicion<>OLD.FechaAdquisicion OR NEW.ValorAdquisicion<>OLD.ValorAdquisicion OR NOT(NEW.CompraId<=>OLD.CompraId) OR NOT(NEW.ReferenciaOrigen<=>OLD.ReferenciaOrigen)) THEN
             SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: identidad histórica inmutable';
          END IF;
        END
        """,
        SemillaPermisosSql
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tables=await db.Database.SqlQueryRaw<string>("SELECT TABLE_NAME AS Value FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ActivosFijosCiclos','ActivosFijosEventos')").ToListAsync(ct);
        if(!tables.ToHashSet(StringComparer.Ordinal).SetEquals(["ActivosFijosCiclos","ActivosFijosEventos"]))throw new InvalidOperationException("PHY06: tablas incompletas.");
        var keys=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND TABLE_NAME IN ('ActivosFijosCiclos','ActivosFijosEventos') GROUP BY TABLE_NAME,INDEX_NAME").ToListAsync(ct);
        if(!keys.ToHashSet(StringComparer.Ordinal).SetEquals(["ActivosFijosCiclos:PRIMARY:EmpresaId,ActivoFijoId","ActivosFijosEventos:PRIMARY:Id","ActivosFijosEventos:UX_ActivoEvento_Owner_Id:EmpresaId,ActivoFijoId,Id","ActivosFijosEventos:UX_ActivoEvento_Operacion:EmpresaId,ActivoFijoId,OperacionId","ActivosFijosEventos:UX_ActivoEvento_Version:EmpresaId,ActivoFijoId,VersionResultado"]))throw new InvalidOperationException("PHY06: identidad incompatible.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('ActivosFijosCiclos','ActivosFijosEventos')").ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(["TR_ActivoEvento_Owner_BI","TR_ActivoEvento_Inmutable_BU","TR_ActivoEvento_Inmutable_BD","TR_ActivoCiclo_Owner_BI","TR_ActivoCiclo_Owner_BU","TR_ActivoCiclo_Inmutable_BD"]))throw new InvalidOperationException("PHY06: triggers incompletos.");
        var fks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM information_schema.referential_constraints WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME IN ('ActivosFijosCiclos','ActivosFijosEventos')").ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(["FK_ActivoEvento_Owner","FK_ActivoEvento_Actor","FK_ActivoEvento_Documento","FK_ActivoEvento_Sucursal","FK_ActivoEvento_Almacen","FK_ActivoEvento_Ubicacion","FK_ActivoEvento_Custodio","FK_ActivoCiclo_Owner","FK_ActivoCiclo_Evento"]))throw new InvalidOperationException("PHY06: propiedad física incompatible.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM information_schema.table_constraints WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ActivosFijosCiclos','ActivosFijosEventos') AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(["CK_ActivoEvento_Basico","CK_ActivoEvento_Proyeccion","CK_ActivoEvento_Evidencia","CK_ActivoEvento_Snapshots","CK_ActivoCiclo_Estado"]))throw new InvalidOperationException("PHY06: checks incompatibles.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId)||await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY06: adopción sólo en base nueva y vacía.");
        foreach(var ddl in Sentencias())await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
