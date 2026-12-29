using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

// DDL candidato, no aplicado. Identidad/relaciones por empresa; ninguna operación sobre Productos/Inventario/Contabilidad.
public static class QaActivoFijoPhysicalContract
{
    public const string MigrationId="20261229062000_QaActivoFijo";
    public const string SemillaPermisosSql="""
INSERT INTO Permisos (Accion,Activo,Ambito,Codigo,Descripcion,Eliminado,EsSistema,FechaCreacion,Modulo,Nombre)
SELECT s.Accion,1,1,CONCAT('ACTIVOSFIJOS.',UPPER(s.NombreAccion)),
       CONCAT('Permite ',s.NombreAccion,' en ActivosFijos.'),0,1,UTC_TIMESTAMP(6),38,
       CONCAT('ActivosFijos - ',s.NombreAccion)
FROM (SELECT 1 AS Accion,'Ver' AS NombreAccion UNION ALL SELECT 2,'Crear'
      UNION ALL SELECT 3,'Editar' UNION ALL SELECT 8,'Activar' UNION ALL SELECT 9,'Desactivar') s
WHERE NOT EXISTS (SELECT 1 FROM Permisos p WHERE p.Modulo=38 AND p.Accion=s.Accion)
""";
    public static IReadOnlyList<string> Sentencias() =>
    [
        """
        CREATE TABLE TiposActivosFijos (
          Id int NOT NULL AUTO_INCREMENT, EmpresaId int NOT NULL,
          Codigo varchar(40) NOT NULL, Nombre varchar(160) NOT NULL,
          Clase int NOT NULL, ExigeSerie tinyint(1) NOT NULL, ExigePlaca tinyint(1) NOT NULL,
          Activo tinyint(1) NOT NULL, Version bigint NOT NULL,
          FechaCreacion datetime(6) NOT NULL, FechaActualizacion datetime(6) NOT NULL,
          PRIMARY KEY(Id), UNIQUE KEY UX_TiposActivo_EmpresaId_Id(EmpresaId,Id),
          UNIQUE KEY UX_TiposActivo_Empresa_Codigo(EmpresaId,Codigo),
          UNIQUE KEY UX_TiposActivo_Empresa_Nombre(EmpresaId,Nombre),
          KEY IX_TiposActivo_Activo(EmpresaId,Activo,Id),
          CONSTRAINT FK_TiposActivo_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_TiposActivo_Clase CHECK(Clase BETWEEN 1 AND 5 AND (ExigePlaca=0 OR Clase=1)),
          CONSTRAINT CK_TiposActivo_Identidad CHECK(TRIM(Codigo)<>'' AND TRIM(Nombre)<>'' AND Version>0 AND Activo IN (0,1) AND ExigeSerie IN(0,1) AND ExigePlaca IN(0,1))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TABLE ActivosFijos (
          Id int NOT NULL AUTO_INCREMENT, EmpresaId int NOT NULL, TipoId int NOT NULL,
          Codigo varchar(40) NOT NULL, Nombre varchar(160) NOT NULL,
          Serie varchar(120) NULL, Placa varchar(120) NULL,
          FechaAdquisicion date NOT NULL, ValorAdquisicion decimal(18,2) NOT NULL, Moneda char(3) NOT NULL,
          Condicion int NOT NULL, SucursalId int NOT NULL, AlmacenId int NULL, UbicacionAlmacenId int NULL,
          CustodioUsuarioId int NOT NULL, GarantiaHasta date NULL, CompraId int NULL,
          ReferenciaOrigen varchar(180) NULL, Descripcion varchar(1000) NULL,
          Activo tinyint(1) NOT NULL, Version bigint NOT NULL,
          FechaCreacion datetime(6) NOT NULL, FechaActualizacion datetime(6) NOT NULL,
          PRIMARY KEY(Id), UNIQUE KEY UX_Activos_EmpresaId_Id(EmpresaId,Id),
          UNIQUE KEY UX_Activos_Empresa_Codigo(EmpresaId,Codigo),
          UNIQUE KEY UX_Activos_Empresa_Placa(EmpresaId,Placa),
          UNIQUE KEY UX_Activos_Empresa_Serie(EmpresaId,Serie),
          KEY IX_Activos_Tipo(EmpresaId,TipoId),KEY IX_Activos_Estado(EmpresaId,Activo,Id),
          KEY IX_Activos_Empresa_Sucursal(EmpresaId,SucursalId),
          KEY IX_Activos_Sucursal_Almacen(SucursalId,AlmacenId),
          KEY IX_Activos_Almacen_Ubicacion(AlmacenId,UbicacionAlmacenId),
          KEY IX_Activos_Custodio(CustodioUsuarioId,EmpresaId),
          KEY IX_Activos_Compra(EmpresaId,CompraId),
          CONSTRAINT FK_Activos_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Tipo FOREIGN KEY(EmpresaId,TipoId) REFERENCES TiposActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Sucursal FOREIGN KEY(EmpresaId,SucursalId) REFERENCES Sucursales(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Almacen FOREIGN KEY(SucursalId,AlmacenId) REFERENCES Almacenes(SucursalId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Ubicacion FOREIGN KEY(AlmacenId,UbicacionAlmacenId) REFERENCES UbicacionesAlmacen(AlmacenId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Custodio FOREIGN KEY(CustodioUsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
          CONSTRAINT FK_Activos_Compra FOREIGN KEY(EmpresaId,CompraId) REFERENCES Compras(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_Activos_Identidad CHECK(TRIM(Codigo)<>'' AND TRIM(Nombre)<>'' AND (Serie IS NULL OR TRIM(Serie)<>'') AND (Placa IS NULL OR TRIM(Placa)<>'') AND Version>0 AND Activo IN(0,1)),
          CONSTRAINT CK_Activos_Adquisicion CHECK(ValorAdquisicion>=0 AND CHAR_LENGTH(Moneda)=3 AND (GarantiaHasta IS NULL OR GarantiaHasta>=FechaAdquisicion) AND (CompraId IS NOT NULL OR (ReferenciaOrigen IS NOT NULL AND TRIM(ReferenciaOrigen)<>''))),
          CONSTRAINT CK_Activos_Lugar CHECK(Condicion BETWEEN 1 AND 5 AND ((AlmacenId IS NULL AND UbicacionAlmacenId IS NULL) OR (AlmacenId IS NOT NULL AND UbicacionAlmacenId IS NOT NULL)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        $"""
        CREATE TABLE ActivosFijosGalerias (
          EmpresaId int NOT NULL, ActivoFijoId int NOT NULL, Version varchar(32) NOT NULL,
          ImagenesJson longtext NOT NULL, PendientesRetiroJson longtext NOT NULL,
          PRIMARY KEY(EmpresaId,ActivoFijoId),
          UNIQUE KEY UX_ActivosGalerias_Registro(ActivoFijoId),
          CONSTRAINT FK_ActivosGalerias_Empresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivosGalerias_Owner FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_ActivosGalerias_Estado CHECK ({QaSucursalGaleriaSchema.EstadoCheck})
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TABLE ActivosFijosDocumentos (
          Id char(32) NOT NULL, EmpresaId int NOT NULL, ActivoFijoId int NOT NULL,
          Tipo int NOT NULL, Nombre varchar(180) NOT NULL, Mime varchar(64) NOT NULL,
          Bytes bigint NOT NULL, Sha256 char(64) NOT NULL,
          Estado int NOT NULL, FechaCreacion datetime(6) NOT NULL, RetenerHastaUtc datetime(6) NOT NULL, FechaRetiro datetime(6) NULL,
          CreadoPorUsuarioId int NOT NULL, RetiradoPorUsuarioId int NULL,
          PRIMARY KEY(Id), KEY IX_ActivoDocs_Activo(EmpresaId,ActivoFijoId,Estado,FechaCreacion),
          CONSTRAINT FK_ActivoDocs_Owner FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoDocs_Actor FOREIGN KEY(CreadoPorUsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
          CONSTRAINT FK_ActivoDocs_Retira FOREIGN KEY(RetiradoPorUsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
          CONSTRAINT CK_ActivoDocs_Contenido CHECK(Tipo BETWEEN 1 AND 5 AND Bytes>0 AND Bytes<=10485760 AND Mime IN('application/pdf','image/png','image/jpeg','image/webp')),
          CONSTRAINT CK_ActivoDocs_Estado CHECK(Estado IN(0,1,2,3) AND RetenerHastaUtc>=FechaCreacion AND ((Estado IN(0,1) AND FechaRetiro IS NULL AND RetiradoPorUsuarioId IS NULL) OR (Estado IN(2,3) AND FechaRetiro IS NOT NULL AND RetiradoPorUsuarioId IS NOT NULL)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_TiposActivosFijos_Owner_BU BEFORE UPDATE ON TiposActivosFijos
        FOR EACH ROW BEGIN
          DECLARE dependencias INT DEFAULT 0;
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.Id<>OLD.Id OR NEW.FechaCreacion<>OLD.FechaCreacion OR NEW.Version<>OLD.Version+1 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tipo activo: identidad o version invalida';
          END IF;
          IF NEW.Clase<>OLD.Clase OR NEW.ExigeSerie<>OLD.ExigeSerie OR NEW.ExigePlaca<>OLD.ExigePlaca THEN
            SELECT COUNT(*) INTO dependencias FROM ActivosFijos WHERE EmpresaId=OLD.EmpresaId AND TipoId=OLD.Id FOR UPDATE;
            IF dependencias<>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tipo activo: contrato historico'; END IF;
          END IF;
          IF OLD.Activo=1 AND NEW.Activo=0 THEN
            SELECT COUNT(*) INTO dependencias FROM ActivosFijos WHERE EmpresaId=OLD.EmpresaId AND TipoId=OLD.Id AND Activo=1 FOR UPDATE;
            IF dependencias<>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tipo activo: dependencias activas'; END IF;
          END IF;
        END
        """,
        TriggerActivo(false),TriggerActivo(true),
        """
        CREATE TRIGGER TR_ActivosFijosGalerias_Owner_BI BEFORE INSERT ON ActivosFijosGalerias
        FOR EACH ROW BEGIN
          DECLARE vigente INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET vigente=NULL;
          SELECT Activo INTO vigente FROM ActivosFijos WHERE EmpresaId=NEW.EmpresaId AND Id=NEW.ActivoFijoId FOR UPDATE;
          IF vigente IS NULL OR vigente<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria activo: propietario habilitado requerido'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivosFijosGalerias_Owner_BU BEFORE UPDATE ON ActivosFijosGalerias
        FOR EACH ROW BEGIN
          DECLARE vigente INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET vigente=NULL;
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.ActivoFijoId<>OLD.ActivoFijoId THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria activo: identidad inmutable';
          END IF;
          IF NOT(NEW.Version<=>OLD.Version) OR NOT(NEW.ImagenesJson<=>OLD.ImagenesJson) THEN
            SELECT Activo INTO vigente FROM ActivosFijos WHERE EmpresaId=NEW.EmpresaId AND Id=NEW.ActivoFijoId FOR UPDATE;
            IF vigente IS NULL OR vigente<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria activo: propietario habilitado requerido'; END IF;
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivosFijosDocumentos_Owner_BI BEFORE INSERT ON ActivosFijosDocumentos
        FOR EACH ROW BEGIN
          DECLARE vigente INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET vigente=NULL;
          SELECT Activo INTO vigente FROM ActivosFijos WHERE EmpresaId=NEW.EmpresaId AND Id=NEW.ActivoFijoId FOR UPDATE;
          IF vigente IS NULL OR vigente<>1 OR NEW.Estado<>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: reserva invalida'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_ActivosFijosDocumentos_Owner_BU BEFORE UPDATE ON ActivosFijosDocumentos
        FOR EACH ROW BEGIN
          DECLARE vigente INT DEFAULT NULL;
          DECLARE CONTINUE HANDLER FOR NOT FOUND SET vigente=NULL;
          IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.ActivoFijoId<>OLD.ActivoFijoId OR NEW.Id<>OLD.Id OR NEW.Tipo<>OLD.Tipo OR NEW.Nombre<>OLD.Nombre OR NEW.Mime<>OLD.Mime OR NEW.Bytes<>OLD.Bytes OR NEW.Sha256<>OLD.Sha256 OR NEW.FechaCreacion<>OLD.FechaCreacion OR NEW.RetenerHastaUtc<>OLD.RetenerHastaUtc OR NEW.CreadoPorUsuarioId<>OLD.CreadoPorUsuarioId THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: historial inmutable';
          END IF;
          IF NOT((OLD.Estado=0 AND NEW.Estado IN(1,2)) OR (OLD.Estado=1 AND NEW.Estado=2) OR (OLD.Estado=2 AND NEW.Estado=3)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: transicion invalida';
          END IF;
          IF NEW.Estado=1 THEN
            SELECT Activo INTO vigente FROM ActivosFijos WHERE EmpresaId=NEW.EmpresaId AND Id=NEW.ActivoFijoId FOR UPDATE;
            IF vigente IS NULL OR vigente<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: propietario inactivo'; END IF;
          END IF;
          IF OLD.Estado=1 AND NEW.Estado=2 AND UTC_TIMESTAMP(6)<OLD.RetenerHastaUtc THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: retencion vigente';
          END IF;
          IF OLD.Estado=2 AND (NOT(NEW.FechaRetiro<=>OLD.FechaRetiro) OR NOT(NEW.RetiradoPorUsuarioId<=>OLD.RetiradoPorUsuarioId)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Documento activo: retiro inmutable';
          END IF;
        END
        """,
        SemillaPermisosSql
    ];

    private static string TriggerActivo(bool update)
    {
        var evento=update?"UPDATE":"INSERT";
        var sufijo=update?"BU":"BI";
        var identidad=update?"""
            IF NEW.Id<>OLD.Id OR NEW.EmpresaId<>OLD.EmpresaId OR NEW.Moneda<>OLD.Moneda OR NEW.FechaCreacion<>OLD.FechaCreacion OR NEW.Version<>OLD.Version+1 THEN
              SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: identidad, moneda o version incompatible';
            END IF;
            """:"IF NEW.Version<>1 OR NEW.Activo<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: alta invalida'; END IF;";
        return $"""
          CREATE TRIGGER TR_ActivosFijos_Owner_{sufijo} BEFORE {evento} ON ActivosFijos
          FOR EACH ROW BEGIN
            DECLARE claseTipo INT DEFAULT NULL;
            DECLARE requiereSerie INT DEFAULT NULL;
            DECLARE requierePlaca INT DEFAULT NULL;
            DECLARE vigente INT DEFAULT NULL;
            DECLARE CONTINUE HANDLER FOR NOT FOUND SET claseTipo=NULL;
            {identidad}
            IF NEW.Activo=1 THEN
              SELECT t.Clase,t.ExigeSerie,t.ExigePlaca,t.Activo INTO claseTipo,requiereSerie,requierePlaca,vigente
              FROM TiposActivosFijos t WHERE t.EmpresaId=NEW.EmpresaId AND t.Id=NEW.TipoId FOR UPDATE;
              IF claseTipo IS NULL OR vigente<>1 OR (requiereSerie=1 AND NEW.Serie IS NULL) OR (requierePlaca=1 AND NEW.Placa IS NULL) OR (claseTipo<>1 AND NEW.Placa IS NOT NULL) THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: categoria o identificadores invalidos';
              END IF;
            END IF;
          END
          """;
    }
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tablas=await db.Database.SqlQueryRaw<string>("SELECT TABLE_NAME AS Value FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('TiposActivosFijos','ActivosFijos','ActivosFijosGalerias','ActivosFijosDocumentos')").ToListAsync(ct);
        if(!tablas.ToHashSet(StringComparer.Ordinal).SetEquals(["TiposActivosFijos","ActivosFijos","ActivosFijosGalerias","ActivosFijosDocumentos"]))throw new InvalidOperationException("PHY05: tablas patrimoniales incompletas.");
        var claves=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND TABLE_NAME IN ('TiposActivosFijos','ActivosFijos','ActivosFijosGalerias','ActivosFijosDocumentos') GROUP BY TABLE_NAME,INDEX_NAME").ToListAsync(ct);
        if(!claves.ToHashSet(StringComparer.Ordinal).SetEquals(["TiposActivosFijos:PRIMARY:Id","TiposActivosFijos:UX_TiposActivo_EmpresaId_Id:EmpresaId,Id","TiposActivosFijos:UX_TiposActivo_Empresa_Codigo:EmpresaId,Codigo","TiposActivosFijos:UX_TiposActivo_Empresa_Nombre:EmpresaId,Nombre","ActivosFijos:PRIMARY:Id","ActivosFijos:UX_Activos_EmpresaId_Id:EmpresaId,Id","ActivosFijos:UX_Activos_Empresa_Codigo:EmpresaId,Codigo","ActivosFijos:UX_Activos_Empresa_Placa:EmpresaId,Placa","ActivosFijos:UX_Activos_Empresa_Serie:EmpresaId,Serie","ActivosFijosGalerias:PRIMARY:EmpresaId,ActivoFijoId","ActivosFijosGalerias:UX_ActivosGalerias_Registro:ActivoFijoId","ActivosFijosDocumentos:PRIMARY:Id"]))throw new InvalidOperationException("PHY05: identidad física incompatible.");
        var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),'->',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('TiposActivosFijos','ActivosFijos','ActivosFijosGalerias','ActivosFijosDocumentos') AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals([
            "FK_TiposActivo_Empresa:EmpresaId->Empresas:Id","FK_Activos_Empresa:EmpresaId->Empresas:Id",
            "FK_Activos_Tipo:EmpresaId,TipoId->TiposActivosFijos:EmpresaId,Id","FK_Activos_Sucursal:EmpresaId,SucursalId->Sucursales:EmpresaId,Id",
            "FK_Activos_Almacen:SucursalId,AlmacenId->Almacenes:SucursalId,Id","FK_Activos_Ubicacion:AlmacenId,UbicacionAlmacenId->UbicacionesAlmacen:AlmacenId,Id",
            "FK_Activos_Custodio:CustodioUsuarioId,EmpresaId->UsuarioEmpresas:UsuarioId,EmpresaId","FK_Activos_Compra:EmpresaId,CompraId->Compras:EmpresaId,Id",
            "FK_ActivosGalerias_Empresa:EmpresaId->Empresas:Id","FK_ActivosGalerias_Owner:EmpresaId,ActivoFijoId->ActivosFijos:EmpresaId,Id",
            "FK_ActivoDocs_Owner:EmpresaId,ActivoFijoId->ActivosFijos:EmpresaId,Id","FK_ActivoDocs_Actor:CreadoPorUsuarioId,EmpresaId->UsuarioEmpresas:UsuarioId,EmpresaId",
            "FK_ActivoDocs_Retira:RetiradoPorUsuarioId,EmpresaId->UsuarioEmpresas:UsuarioId,EmpresaId"]))
            throw new InvalidOperationException("PHY05: llaves físicas de propiedad incompatibles.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM information_schema.table_constraints WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('TiposActivosFijos','ActivosFijos','ActivosFijosGalerias','ActivosFijosDocumentos') AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(["CK_TiposActivo_Clase","CK_TiposActivo_Identidad","CK_Activos_Identidad","CK_Activos_Adquisicion","CK_Activos_Lugar","CK_ActivosGalerias_Estado","CK_ActivoDocs_Contenido","CK_ActivoDocs_Estado"]))
            throw new InvalidOperationException("PHY05: checks patrimoniales incompletos.");
        var permisos=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(Accion,':',Codigo,':',Ambito,':',Activo+0,':',Eliminado+0,':',EsSistema+0) AS Value FROM Permisos WHERE Modulo=38 OR Codigo LIKE 'ACTIVOSFIJOS.%'").ToListAsync(ct);
        var esperados=new HashSet<string>(["1:ACTIVOSFIJOS.VER:1:1:0:1","2:ACTIVOSFIJOS.CREAR:1:1:0:1","3:ACTIVOSFIJOS.EDITAR:1:1:0:1","8:ACTIVOSFIJOS.ACTIVAR:1:1:0:1","9:ACTIVOSFIJOS.DESACTIVAR:1:1:0:1"],StringComparer.Ordinal);
        var cicloAplicado=(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(QaActivoCicloPhysicalContract.MigrationId);
        if(cicloAplicado)esperados.UnionWith(["5:ACTIVOSFIJOS.CONFIRMAR:1:1:0:1","19:ACTIVOSFIJOS.CAMBIARESTADO:1:1:0:1","20:ACTIVOSFIJOS.CONSULTARHISTORIAL:1:1:0:1"]);
        if(!permisos.ToHashSet(StringComparer.Ordinal).SetEquals(esperados))throw new InvalidOperationException("PHY05/06: catálogo RBAC incompatible.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('TiposActivosFijos','ActivosFijos','ActivosFijosGalerias','ActivosFijosDocumentos')").ToListAsync(ct);
        var triggersEsperados=new HashSet<string>(["TR_TiposActivosFijos_Owner_BU","TR_ActivosFijos_Owner_BI","TR_ActivosFijos_Owner_BU","TR_ActivosFijosGalerias_Owner_BI","TR_ActivosFijosGalerias_Owner_BU","TR_ActivosFijosDocumentos_Owner_BI","TR_ActivosFijosDocumentos_Owner_BU"],StringComparer.Ordinal);
        if(cicloAplicado)triggersEsperados.Add("TR_ActivosFijos_Ciclo_BU");
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(QaActivoContablePhysicalContract.MigrationId))triggersEsperados.Add("TR_AC_Ficha_BU");
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(triggersEsperados))throw new InvalidOperationException("PHY05/06: triggers patrimoniales incompatibles.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId)||await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY05: adopción sólo en base nueva y vacía.");
        foreach(var ddl in Sentencias())await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
