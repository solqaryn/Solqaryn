namespace Solqaryn.Infrastructure.Persistence;

/// <summary>DDL aditivo de preparación; no se integra al bootstrap ni migraciones activas.</summary>
public static class QaPagoExternoPhysicalContract
{
    public static IReadOnlyList<string> Sentencias()=>[
        """
        CREATE TABLE CuentasPasarelaSandbox (
          EmpresaId int NOT NULL, Id char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          ProveedorCodigo varchar(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, PaisId int NOT NULL,
          ReferenciaSecreto varchar(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          MerchantUidSha256 binary(32) NULL, CertificadoSha256 binary(32) NULL, Habilitada tinyint(1) NOT NULL DEFAULT 0,
          Version bigint NOT NULL DEFAULT 1, CreadoUtc datetime(6) NOT NULL,
          PRIMARY KEY(EmpresaId,Id), UNIQUE KEY UX_PasarelaCuentaPais(EmpresaId,Id,PaisId),
          UNIQUE KEY UX_PasarelaCuentaProveedor(EmpresaId,ProveedorCodigo,PaisId),
          UNIQUE KEY UX_PasarelaSecreto(ReferenciaSecreto), UNIQUE KEY UX_PasarelaMerchant(MerchantUidSha256),
          CONSTRAINT FK_PasarelaCuentaEmpresa FOREIGN KEY(EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
          CONSTRAINT FK_PasarelaCuentaPais FOREIGN KEY(PaisId) REFERENCES Paises(Id) ON DELETE RESTRICT,
          CONSTRAINT CK_PasarelaCuenta CHECK(ProveedorCodigo='PAGADITO' AND Habilitada IN(0,1)
            AND (Habilitada=0 OR (CertificadoSha256 IS NOT NULL AND MerchantUidSha256 IS NOT NULL)) AND Version>0
            AND CHAR_LENGTH(ReferenciaSecreto)>0 AND CHAR_LENGTH(Id)=32)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE CapacidadesPasarelaSandbox (
          EmpresaId int NOT NULL, CuentaId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, PaisId int NOT NULL,
          MonedaId int NOT NULL, MonedaEspecificacionId int NOT NULL,
          Habilitada tinyint(1) NOT NULL DEFAULT 0, AcreditadaUtc datetime(6) NULL,
          PRIMARY KEY(EmpresaId,CuentaId,MonedaId,MonedaEspecificacionId),
          CONSTRAINT FK_PasarelaCapCuenta FOREIGN KEY(EmpresaId,CuentaId,PaisId) REFERENCES CuentasPasarelaSandbox(EmpresaId,Id,PaisId) ON DELETE RESTRICT,
          CONSTRAINT FK_PasarelaCapPaisMoneda FOREIGN KEY(PaisId,MonedaId) REFERENCES PaisMonedas(PaisId,MonedaId) ON DELETE RESTRICT,
          CONSTRAINT FK_PasarelaCapMoneda FOREIGN KEY(MonedaId,MonedaEspecificacionId) REFERENCES MonedaEspecificaciones(MonedaId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_PasarelaCap CHECK(Habilitada IN(0,1) AND (Habilitada=0 OR AcreditadaUtc IS NOT NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IntencionesPagoSandbox (
          EmpresaId int NOT NULL, Id char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          CuentaId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, PedidoId int NOT NULL, ClienteId int NOT NULL,
          Intento int NOT NULL, Ern varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          HuellaIdempotencia binary(32) NOT NULL, HuellaPedido binary(32) NOT NULL,
          MonedaId int NOT NULL, MonedaEspecificacionId int NOT NULL, Moneda char(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          ImportePedido decimal(18,2) NOT NULL, ImporteCobro decimal(18,2) NOT NULL,
          EstadoRegistro int NOT NULL DEFAULT 0, Estado int NOT NULL DEFAULT 0, Version bigint NOT NULL DEFAULT 1,
          TokenSha256 binary(32) NULL, TokenCifrado varbinary(1024) NULL, TokenClaveId varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
          ReferenciaSha256 binary(32) NULL, CreadoUtc datetime(6) NOT NULL, ExpiraUtc datetime(6) NOT NULL,
          PedidoBloqueadoId int GENERATED ALWAYS AS (CASE WHEN Estado IN (0,1,2,6) OR EstadoRegistro<>2 THEN PedidoId ELSE NULL END) STORED,
          PRIMARY KEY(EmpresaId,Id), UNIQUE KEY UX_PasarelaIntencionScope(EmpresaId,CuentaId,Id),
          UNIQUE KEY UX_PasarelaIntencionErn(EmpresaId,CuentaId,Ern),
          UNIQUE KEY UX_PasarelaIntencionToken(EmpresaId,CuentaId,TokenSha256),
          UNIQUE KEY UX_PasarelaIntencionReferencia(EmpresaId,CuentaId,ReferenciaSha256),
          UNIQUE KEY UX_PasarelaIntencionIdempotencia(EmpresaId,HuellaIdempotencia),
          UNIQUE KEY UX_PasarelaIntentoPedido(EmpresaId,PedidoId,Intento),
          UNIQUE KEY UX_PasarelaPedidoBloqueado(EmpresaId,PedidoBloqueadoId),
          CONSTRAINT FK_PasarelaIntencionCap FOREIGN KEY(EmpresaId,CuentaId,MonedaId,MonedaEspecificacionId) REFERENCES CapacidadesPasarelaSandbox(EmpresaId,CuentaId,MonedaId,MonedaEspecificacionId) ON DELETE RESTRICT,
          CONSTRAINT FK_PasarelaIntencionPedido FOREIGN KEY(EmpresaId,PedidoId) REFERENCES PedidosVenta(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT FK_PasarelaIntencionCliente FOREIGN KEY(EmpresaId,ClienteId) REFERENCES Clientes(EmpresaId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_PasarelaIntencion CHECK(Intento>0 AND Version>0 AND EstadoRegistro BETWEEN 0 AND 2 AND Estado BETWEEN 0 AND 6
            AND Moneda='USD' AND ImportePedido>0 AND ImportePedido=ImporteCobro AND ExpiraUtc>CreadoUtc
            AND ((EstadoRegistro=2 AND TokenSha256 IS NOT NULL AND TokenCifrado IS NOT NULL AND LENGTH(TokenCifrado)>16 AND TokenClaveId IS NOT NULL AND CHAR_LENGTH(TokenClaveId)>0)
              OR (EstadoRegistro<>2 AND Estado=0 AND TokenSha256 IS NULL AND TokenCifrado IS NULL AND TokenClaveId IS NULL))
            AND ((Estado IN(2,6) AND ReferenciaSha256 IS NOT NULL) OR Estado NOT IN(2,6)))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE EventosPagoSandbox (
          EmpresaId int NOT NULL, CuentaId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          IntencionId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          EventoSha256 binary(32) NOT NULL, NotificacionSha256 binary(32) NOT NULL, CuerpoSha256 binary(32) NOT NULL,
          TokenSha256 binary(32) NOT NULL, ReferenciaSha256 binary(32) NULL,
          Importe decimal(18,2) NOT NULL, Moneda char(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
          EstadoNotificacion int NOT NULL, EstadoConsulta int NOT NULL, EstadoOrigen int NOT NULL, EstadoResultado int NOT NULL,
          VersionOrigen bigint NOT NULL, VersionResultado bigint NOT NULL,
          Accion int NOT NULL, RecibidoUtc datetime(6) NOT NULL,
          MutacionVersion bigint GENERATED ALWAYS AS(CASE WHEN VersionResultado=VersionOrigen+1 THEN VersionResultado ELSE NULL END) STORED,
          PRIMARY KEY(EmpresaId,CuentaId,EventoSha256),
          UNIQUE KEY UX_PasarelaEventoNotificacion(EmpresaId,CuentaId,NotificacionSha256),
          UNIQUE KEY UX_PasarelaEventoVersion(EmpresaId,IntencionId,MutacionVersion),
          CONSTRAINT FK_PasarelaEventoIntencion FOREIGN KEY(EmpresaId,CuentaId,IntencionId) REFERENCES IntencionesPagoSandbox(EmpresaId,CuentaId,Id) ON DELETE RESTRICT,
          CONSTRAINT CK_PasarelaEvento CHECK(Importe>0 AND Moneda='USD' AND EstadoNotificacion BETWEEN 0 AND 6
            AND EstadoConsulta=EstadoNotificacion AND EstadoOrigen BETWEEN 0 AND 6 AND EstadoResultado BETWEEN 0 AND 6
            AND VersionOrigen>0 AND Accion IN(0,1,2)
            AND ((Accion=0 AND EstadoResultado=EstadoOrigen AND VersionResultado=VersionOrigen) OR
              (Accion=1 AND EstadoResultado<>EstadoOrigen AND EstadoResultado=EstadoNotificacion AND VersionResultado=VersionOrigen+1) OR
              (Accion=2 AND ((EstadoResultado=EstadoOrigen AND VersionResultado=VersionOrigen) OR
                (EstadoResultado=6 AND EstadoNotificacion=6 AND VersionResultado=VersionOrigen+1))))
            AND (EstadoNotificacion NOT IN(2,6) OR ReferenciaSha256 IS NOT NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TRIGGER TR_PasarelaCuenta_BU BEFORE UPDATE ON CuentasPasarelaSandbox FOR EACH ROW
        BEGIN
          IF NOT(NEW.EmpresaId<=>OLD.EmpresaId) OR NOT(NEW.Id<=>OLD.Id) OR NOT(NEW.PaisId<=>OLD.PaisId)
            OR NOT(NEW.ProveedorCodigo<=>OLD.ProveedorCodigo) OR NOT(NEW.CreadoUtc<=>OLD.CreadoUtc)
            OR NEW.Version<>OLD.Version+1
            OR (OLD.MerchantUidSha256 IS NOT NULL AND NOT(NEW.MerchantUidSha256<=>OLD.MerchantUidSha256))
            OR (OLD.Habilitada=1 AND (NOT(NEW.ReferenciaSecreto<=>OLD.ReferenciaSecreto) OR NOT(NEW.CertificadoSha256<=>OLD.CertificadoSha256))) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad de cuenta sandbox inmutable';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_PasarelaIntencion_BI BEFORE INSERT ON IntencionesPagoSandbox FOR EACH ROW
        BEGIN
          DECLARE clienteActual INT DEFAULT NULL; DECLARE estadoActual INT DEFAULT NULL;
          DECLARE monedaActual VARCHAR(3) DEFAULT NULL; DECLARE huellaActual BINARY(32) DEFAULT NULL;
          DECLARE importeActual DECIMAL(18,2) DEFAULT NULL; DECLARE fiscalVersion INT DEFAULT NULL;
          DECLARE especificacion INT DEFAULT NULL; DECLARE acreditadas INT DEFAULT 0;
          SELECT p.ClienteId,p.Estado,p.MonedaCheckout,UNHEX(SHA2(p.EntregaCheckoutJson,256)),
            CAST(JSON_UNQUOTE(JSON_EXTRACT(p.EntregaCheckoutJson,'$.Fiscal.Subtotal')) AS DECIMAL(18,2))+
            CAST(JSON_UNQUOTE(JSON_EXTRACT(p.EntregaCheckoutJson,'$.Fiscal.ImpuestoAdicional')) AS DECIMAL(18,2))+p.CostoEnvio,
            CAST(JSON_UNQUOTE(JSON_EXTRACT(p.EntregaCheckoutJson,'$.Fiscal.Version')) AS UNSIGNED),
            CAST(JSON_UNQUOTE(JSON_EXTRACT(p.EntregaCheckoutJson,'$.Fiscal.EspecificacionMonedaId')) AS UNSIGNED)
          INTO clienteActual,estadoActual,monedaActual,huellaActual,importeActual,fiscalVersion,especificacion
          FROM PedidosVenta p WHERE p.EmpresaId=NEW.EmpresaId AND p.Id=NEW.PedidoId FOR UPDATE;
          SELECT COUNT(*) INTO acreditadas FROM CapacidadesPasarelaSandbox c
          JOIN CuentasPasarelaSandbox a ON a.EmpresaId=c.EmpresaId AND a.Id=c.CuentaId
          JOIN Monedas m ON m.Id=c.MonedaId
          JOIN Paises country ON country.Id=c.PaisId
          JOIN MonedaEspecificaciones spec ON spec.MonedaId=c.MonedaId AND spec.Id=c.MonedaEspecificacionId
          WHERE c.EmpresaId=NEW.EmpresaId AND c.CuentaId=NEW.CuentaId AND c.MonedaId=NEW.MonedaId
            AND c.MonedaEspecificacionId=NEW.MonedaEspecificacionId AND c.Habilitada=1 AND a.Habilitada=1 AND m.Codigo=NEW.Moneda
            AND m.Activa=1 AND country.Activo=1 AND spec.Activa=1 AND spec.Decimales=2;
          IF NOT(clienteActual<=>NEW.ClienteId) OR estadoActual IS NULL OR estadoActual NOT IN(1,2)
            OR NOT(monedaActual<=>NEW.Moneda) OR NOT(huellaActual<=>NEW.HuellaPedido)
            OR NOT(importeActual<=>NEW.ImportePedido) OR NOT(fiscalVersion<=>2)
            OR NOT(especificacion<=>NEW.MonedaEspecificacionId) OR acreditadas<>1 OR NEW.EstadoRegistro<>0
            OR NEW.Estado<>0 OR NEW.Version<>1 OR NEW.ReferenciaSha256 IS NOT NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Intencion sandbox sin autoridad vigente';
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_PasarelaIntencion_BU BEFORE UPDATE ON IntencionesPagoSandbox FOR EACH ROW
        BEGIN
          DECLARE prueba INT DEFAULT 0;
          IF NOT(NEW.EmpresaId<=>OLD.EmpresaId) OR NOT(NEW.Id<=>OLD.Id) OR NOT(NEW.CuentaId<=>OLD.CuentaId)
            OR NOT(NEW.PedidoId<=>OLD.PedidoId) OR NOT(NEW.ClienteId<=>OLD.ClienteId) OR NOT(NEW.Intento<=>OLD.Intento)
            OR NOT(NEW.Ern<=>OLD.Ern) OR NOT(NEW.HuellaIdempotencia<=>OLD.HuellaIdempotencia)
            OR NOT(NEW.HuellaPedido<=>OLD.HuellaPedido) OR NOT(NEW.MonedaId<=>OLD.MonedaId)
            OR NOT(NEW.MonedaEspecificacionId<=>OLD.MonedaEspecificacionId) OR NOT(NEW.Moneda<=>OLD.Moneda)
            OR NOT(NEW.ImportePedido<=>OLD.ImportePedido) OR NOT(NEW.ImporteCobro<=>OLD.ImporteCobro)
            OR NOT(NEW.CreadoUtc<=>OLD.CreadoUtc) OR NOT(NEW.ExpiraUtc<=>OLD.ExpiraUtc)
            OR NEW.Version<>OLD.Version+1 OR NEW.EstadoRegistro<OLD.EstadoRegistro OR NEW.EstadoRegistro>OLD.EstadoRegistro+1
            OR (OLD.EstadoRegistro=2 AND (NOT(NEW.TokenSha256<=>OLD.TokenSha256) OR NOT(NEW.TokenCifrado<=>OLD.TokenCifrado) OR NOT(NEW.TokenClaveId<=>OLD.TokenClaveId)))
            OR (OLD.ReferenciaSha256 IS NOT NULL AND NOT(NEW.ReferenciaSha256<=>OLD.ReferenciaSha256)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Identidad o version de intencion inmutable';
          END IF;
          IF NEW.Estado<>OLD.Estado OR NOT(NEW.ReferenciaSha256<=>OLD.ReferenciaSha256) THEN
            SELECT COUNT(*) INTO prueba FROM EventosPagoSandbox e
              WHERE e.EmpresaId=OLD.EmpresaId AND e.CuentaId=OLD.CuentaId AND e.IntencionId=OLD.Id
              AND e.VersionOrigen=OLD.Version AND e.VersionResultado=NEW.Version AND e.EstadoOrigen=OLD.Estado
              AND e.EstadoResultado=NEW.Estado AND (NEW.ReferenciaSha256 IS NULL OR e.ReferenciaSha256=NEW.ReferenciaSha256);
            IF prueba<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Transicion sin evento coincidente'; END IF;
          END IF;
        END
        """,
        """
        CREATE TRIGGER TR_PasarelaEvento_BI BEFORE INSERT ON EventosPagoSandbox FOR EACH ROW
        BEGIN
          DECLARE versionActual BIGINT DEFAULT NULL; DECLARE estadoActual INT DEFAULT NULL;
          DECLARE importeActual DECIMAL(18,2) DEFAULT NULL; DECLARE monedaActual CHAR(3) DEFAULT NULL;
          DECLARE tokenActual BINARY(32) DEFAULT NULL; DECLARE referenciaActual BINARY(32) DEFAULT NULL;
          SELECT Version,Estado,ImporteCobro,Moneda,TokenSha256,ReferenciaSha256
          INTO versionActual,estadoActual,importeActual,monedaActual,tokenActual,referenciaActual
          FROM IntencionesPagoSandbox WHERE EmpresaId=NEW.EmpresaId AND CuentaId=NEW.CuentaId
            AND Id=NEW.IntencionId AND EstadoRegistro=2 FOR UPDATE;
          IF NOT(versionActual<=>NEW.VersionOrigen) OR NOT(estadoActual<=>NEW.EstadoOrigen)
            OR NOT(importeActual<=>NEW.Importe) OR NOT(monedaActual<=>NEW.Moneda) OR NOT(tokenActual<=>NEW.TokenSha256)
            OR (referenciaActual IS NOT NULL AND NEW.EstadoNotificacion IN(2,6) AND NOT(referenciaActual<=>NEW.ReferenciaSha256))
            OR (NEW.EstadoResultado<>estadoActual AND NOT(
              (estadoActual=0 AND NEW.EstadoResultado IN(1,2,3,4,5,6)) OR
              (estadoActual=1 AND NEW.EstadoResultado IN(2,3,4,5,6)) OR
              (estadoActual=2 AND NEW.EstadoResultado=6))) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento sandbox sin origen compatible';
          END IF;
        END
        """,
        "CREATE TRIGGER TR_PasarelaEvento_BU BEFORE UPDATE ON EventosPagoSandbox FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento sandbox inmutable'",
        "CREATE TRIGGER TR_PasarelaEvento_BD BEFORE DELETE ON EventosPagoSandbox FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento sandbox inmutable'",
        "CREATE TRIGGER TR_PasarelaIntencion_BD BEFORE DELETE ON IntencionesPagoSandbox FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Intencion sandbox historica'"
    ];
}
