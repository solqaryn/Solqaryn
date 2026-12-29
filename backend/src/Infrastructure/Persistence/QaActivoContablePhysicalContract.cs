using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Contrato de valoración contable aditivo, sin asignaciones de permisos ni backfill.</summary>
public static class QaActivoContablePhysicalContract
{
    public const string MigrationId="20261229140000_QaActivoContable";
    public static IReadOnlyList<string> Sentencias() =>
    [
        """
        CREATE TABLE ActivosFijosContabilidad (
         EmpresaId int NOT NULL, ActivoFijoId int NOT NULL,
         CompraId int NULL, AsientoAdquisicionId int NOT NULL,
         CuentaActivoId int NOT NULL, CuentaAcumuladaId int NOT NULL, CuentaGastoId int NOT NULL, CuentaPerdidaId int NOT NULL,
         PerfilFiscalId int NOT NULL, PerfilFiscalVersion varchar(80) NOT NULL, PerfilFiscalFuenteSha256 char(64) NOT NULL,
         ReferenciaRegla varchar(250) NOT NULL,
         Metodo int NOT NULL, Inicio date NOT NULL, VidaMeses int NOT NULL,VidaUnidades decimal(14,2) NULL,
         Moneda char(3) NOT NULL, Decimales int NOT NULL, Redondeo int NOT NULL,
         Costo decimal(18,2) NOT NULL,Residual decimal(18,2) NOT NULL,
         Acumulado decimal(18,2) NOT NULL DEFAULT 0,Avance decimal(14,2) NOT NULL DEFAULT 0,Mes int NOT NULL DEFAULT 0,
         Dispuesto tinyint(1) NOT NULL DEFAULT 0,Version bigint NOT NULL DEFAULT 1,
         OperacionId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,PayloadSha256 char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
         UsuarioId int NOT NULL,Responsable varchar(256) NOT NULL,RegistroUtc datetime(6) NOT NULL,
         PRIMARY KEY(EmpresaId,ActivoFijoId),
         UNIQUE KEY UX_ActivoContable_Alta(EmpresaId,OperacionId),
         KEY IX_ActivoContable_Adquisicion(EmpresaId,AsientoAdquisicionId,CuentaActivoId),
         CONSTRAINT FK_AC_Activo FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijos(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_Compra FOREIGN KEY(EmpresaId,CompraId) REFERENCES Compras(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_Asiento FOREIGN KEY(EmpresaId,AsientoAdquisicionId) REFERENCES AsientosContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_CuentaActivo FOREIGN KEY(EmpresaId,CuentaActivoId) REFERENCES CuentasContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_CuentaAcum FOREIGN KEY(EmpresaId,CuentaAcumuladaId) REFERENCES CuentasContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_CuentaGasto FOREIGN KEY(EmpresaId,CuentaGastoId) REFERENCES CuentasContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_CuentaPerdida FOREIGN KEY(EmpresaId,CuentaPerdidaId) REFERENCES CuentasContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_Perfil FOREIGN KEY(PerfilFiscalId) REFERENCES PerfilesFiscalesRegionales(Id) ON DELETE RESTRICT,
         CONSTRAINT FK_AC_Actor FOREIGN KEY(UsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
         CONSTRAINT CK_AC_Plan CHECK(Metodo IN(1,2) AND VidaMeses BETWEEN 1 AND 1200 AND ((Metodo=1 AND VidaUnidades IS NULL) OR (Metodo=2 AND VidaUnidades IS NOT NULL AND VidaUnidades>0)) AND Decimales BETWEEN 0 AND 2 AND Redondeo=1),
         CONSTRAINT CK_AC_Importes CHECK(Costo>0 AND Residual>=0 AND Residual<Costo AND Acumulado>=0 AND Acumulado<=Costo-Residual AND Avance>=0 AND Mes>=0 AND Version>=1 AND Dispuesto IN(0,1)),
         CONSTRAINT CK_AC_Cuentas CHECK(CuentaActivoId<>CuentaAcumuladaId AND CuentaActivoId<>CuentaGastoId AND CuentaActivoId<>CuentaPerdidaId AND CuentaAcumuladaId<>CuentaGastoId AND CuentaAcumuladaId<>CuentaPerdidaId AND CuentaGastoId<>CuentaPerdidaId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TABLE ActivosFijosContabilidadEventos (
         Id bigint NOT NULL AUTO_INCREMENT,EmpresaId int NOT NULL,ActivoFijoId int NOT NULL,
         Tipo int NOT NULL,Fecha date NOT NULL,PeriodoId int NOT NULL,AsientoId int NULL,
         ReversionDeId bigint NULL,EventoDisposicionId bigint NULL,
         Importe decimal(18,2) NOT NULL,
         AcumuladoAnterior decimal(18,2) NOT NULL,AcumuladoNuevo decimal(18,2) NOT NULL,
         AvanceAnterior decimal(14,2) NOT NULL,AvanceNuevo decimal(14,2) NOT NULL,
         MesAnterior int NOT NULL,MesNuevo int NOT NULL,DispuestoAnterior tinyint(1) NOT NULL,DispuestoNuevo tinyint(1) NOT NULL,
         VersionOrigen bigint NOT NULL,VersionResultado bigint NOT NULL,
         OperacionId char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,PayloadSha256 char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
         UsuarioId int NOT NULL,Responsable varchar(256) NOT NULL,Motivo varchar(350) NOT NULL,RegistroUtc datetime(6) NOT NULL,
         PRIMARY KEY(Id),
         UNIQUE KEY UX_ACE_Owner_Id(EmpresaId,ActivoFijoId,Id),
         UNIQUE KEY UX_ACE_Operacion(EmpresaId,ActivoFijoId,OperacionId),
         UNIQUE KEY UX_ACE_Version(EmpresaId,ActivoFijoId,VersionResultado),
         UNIQUE KEY UX_ACE_Reversion(EmpresaId,ActivoFijoId,ReversionDeId),
         UNIQUE KEY UX_ACE_Asiento(EmpresaId,AsientoId),
         CONSTRAINT FK_ACE_Contrato FOREIGN KEY(EmpresaId,ActivoFijoId) REFERENCES ActivosFijosContabilidad(EmpresaId,ActivoFijoId) ON DELETE RESTRICT,
         CONSTRAINT FK_ACE_Periodo FOREIGN KEY(EmpresaId,PeriodoId) REFERENCES PeriodosContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_ACE_Asiento FOREIGN KEY(EmpresaId,AsientoId) REFERENCES AsientosContables(EmpresaId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_ACE_Reversion FOREIGN KEY(EmpresaId,ActivoFijoId,ReversionDeId) REFERENCES ActivosFijosContabilidadEventos(EmpresaId,ActivoFijoId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_ACE_Disposicion FOREIGN KEY(EmpresaId,ActivoFijoId,EventoDisposicionId) REFERENCES ActivosFijosEventos(EmpresaId,ActivoFijoId,Id) ON DELETE RESTRICT,
         CONSTRAINT FK_ACE_Actor FOREIGN KEY(UsuarioId,EmpresaId) REFERENCES UsuarioEmpresas(UsuarioId,EmpresaId) ON DELETE RESTRICT,
         CONSTRAINT CK_ACE_Basico CHECK(Tipo IN(1,2,3) AND Importe>=0 AND VersionOrigen>=1 AND VersionResultado=VersionOrigen+1 AND TRIM(Motivo)<>'' AND TRIM(Responsable)<>''),
         CONSTRAINT CK_ACE_Origen CHECK((Tipo=1 AND ReversionDeId IS NULL AND EventoDisposicionId IS NULL AND ((Importe=0 AND AsientoId IS NULL) OR (Importe>0 AND AsientoId IS NOT NULL))) OR (Tipo=2 AND ReversionDeId IS NULL AND EventoDisposicionId IS NOT NULL AND AsientoId IS NOT NULL) OR (Tipo=3 AND ReversionDeId IS NOT NULL AND EventoDisposicionId IS NULL))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """,
        """
        CREATE TRIGGER TR_AC_Contrato_BI BEFORE INSERT ON ActivosFijosContabilidad FOR EACH ROW
        BEGIN
         DECLARE saldo DECIMAL(18,2) DEFAULT 0;
         DECLARE asignado DECIMAL(18,2) DEFAULT 0;
         IF NOT EXISTS(SELECT 1 FROM ActivosFijos a WHERE a.EmpresaId=NEW.EmpresaId AND a.Id=NEW.ActivoFijoId
          AND a.Activo=1 AND a.Moneda=NEW.Moneda AND a.ValorAdquisicion=NEW.Costo AND a.CompraId<=>NEW.CompraId AND a.FechaAdquisicion<=NEW.Inicio)
          OR NOT EXISTS(SELECT 1 FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE m.EmpresaId=NEW.EmpresaId AND m.UsuarioId=NEW.UsuarioId AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0)
          OR (SELECT COUNT(*) FROM CuentasContables c WHERE c.EmpresaId=NEW.EmpresaId AND c.Activa=1 AND c.AceptaMovimientos=1 AND ((c.Id IN(NEW.CuentaActivoId,NEW.CuentaAcumuladaId) AND c.Tipo=1) OR (c.Id IN(NEW.CuentaGastoId,NEW.CuentaPerdidaId) AND c.Tipo=5)))<>4
          OR NEW.Acumulado<>0 OR NEW.Avance<>0 OR NEW.Mes<>0 OR NEW.Dispuesto<>0 OR NEW.Version<>1 OR TRIM(NEW.ReferenciaRegla)=''
          OR NOT EXISTS(SELECT 1 FROM ConfigEmpresas c JOIN PerfilesFiscalesRegionales p ON p.Id=c.PerfilFiscalRegionalId JOIN FuentesNormativasFiscales f ON f.Id=p.FuenteId
           WHERE c.EmpresaId=NEW.EmpresaId AND p.Id=NEW.PerfilFiscalId AND p.Version=NEW.PerfilFiscalVersion AND f.HuellaSha256=NEW.PerfilFiscalFuenteSha256
            AND p.Publicado=1 AND p.Retirado=0 AND p.VigenteDesdeUtc<=UTC_TIMESTAMP(6) AND (p.VigenteHastaUtc IS NULL OR p.VigenteHastaUtc>UTC_TIMESTAMP(6)))
          OR EXISTS(SELECT 1 FROM AsientosContables s WHERE s.EmpresaId=NEW.EmpresaId AND s.TipoDocumentoOrigen='Contraasiento' AND s.DocumentoOrigenId=NEW.AsientoAdquisicionId)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato patrimonial: ficha, origen o perfil no acreditado'; END IF;
         IF NEW.CompraId IS NOT NULL AND
           NOT EXISTS(SELECT 1 FROM Compras c JOIN AsientosContables s ON s.EmpresaId=c.EmpresaId AND s.DocumentoOrigenId=c.Id AND s.TipoDocumentoOrigen='Compra'
             WHERE c.EmpresaId=NEW.EmpresaId AND c.Id=NEW.CompraId AND c.Estado='Confirmada' AND c.Eliminado=0 AND s.Id=NEW.AsientoAdquisicionId)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato patrimonial: compra no conciliada'; END IF;
         IF NEW.CompraId IS NULL AND NOT EXISTS(SELECT 1 FROM AsientosContables s JOIN AsientoDetalles d ON d.EmpresaId=s.EmpresaId AND d.AsientoContableId=s.Id
           JOIN ActivosFijos a ON a.EmpresaId=s.EmpresaId AND a.Id=NEW.ActivoFijoId WHERE s.EmpresaId=NEW.EmpresaId AND s.Id=NEW.AsientoAdquisicionId
            AND s.TipoDocumentoOrigen IS NULL AND d.CuentaContableId=NEW.CuentaActivoId AND d.Debe>0 AND d.Referencia=a.ReferenciaOrigen)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato patrimonial: referencia externa no conciliada'; END IF;
         SELECT COALESCE(SUM(Debe-Haber),0) INTO saldo FROM AsientoDetalles WHERE EmpresaId=NEW.EmpresaId AND AsientoContableId=NEW.AsientoAdquisicionId AND CuentaContableId=NEW.CuentaActivoId;
         SELECT COALESCE(SUM(Costo),0) INTO asignado FROM ActivosFijosContabilidad WHERE EmpresaId=NEW.EmpresaId AND AsientoAdquisicionId=NEW.AsientoAdquisicionId AND CuentaActivoId=NEW.CuentaActivoId;
         IF saldo-asignado<NEW.Costo THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato patrimonial: saldo de adquisición insuficiente'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_AC_Evento_BI BEFORE INSERT ON ActivosFijosContabilidadEventos FOR EACH ROW
        BEGIN
         DECLARE costo DECIMAL(18,2);
         DECLARE residual DECIMAL(18,2);
         DECLARE metodo INT;
         DECLARE vm INT;
         DECLARE vu DECIMAL(14,2);
         DECLARE de INT;
         DECLARE init DATE;
         DECLARE ca INT; DECLARE cc INT; DECLARE cg INT; DECLARE cp INT;
         DECLARE sumaDebe DECIMAL(18,2) DEFAULT 0;
         DECLARE sumaHaber DECIMAL(18,2) DEFAULT 0;
         IF NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidad c WHERE c.EmpresaId=NEW.EmpresaId AND c.ActivoFijoId=NEW.ActivoFijoId
          AND c.Version=NEW.VersionOrigen AND c.Acumulado=NEW.AcumuladoAnterior AND c.Avance=NEW.AvanceAnterior AND c.Mes=NEW.MesAnterior AND c.Dispuesto=NEW.DispuestoAnterior)
          OR NOT EXISTS(SELECT 1 FROM PeriodosContables p WHERE p.EmpresaId=NEW.EmpresaId AND p.Id=NEW.PeriodoId AND p.Estado=1 AND p.CerradoEnUtc IS NULL)
          OR NOT EXISTS(SELECT 1 FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE m.EmpresaId=NEW.EmpresaId AND m.UsuarioId=NEW.UsuarioId AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0)
          OR EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos ev WHERE ev.EmpresaId=NEW.EmpresaId AND ev.ActivoFijoId=NEW.ActivoFijoId AND ev.Fecha>NEW.Fecha)
          THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento contable: autoridad, período o proyección anterior inválidos'; END IF;
         SELECT c.Costo,c.Residual,c.Metodo,c.VidaMeses,c.VidaUnidades,c.Decimales,c.Inicio,c.CuentaActivoId,c.CuentaAcumuladaId,c.CuentaGastoId,c.CuentaPerdidaId
          INTO costo,residual,metodo,vm,vu,de,init,ca,cc,cg,cp FROM ActivosFijosContabilidad c WHERE c.EmpresaId=NEW.EmpresaId AND c.ActivoFijoId=NEW.ActivoFijoId FOR UPDATE;
         IF NEW.Fecha<init OR NEW.AcumuladoNuevo<0 OR NEW.AcumuladoNuevo>costo-residual OR NEW.AvanceNuevo<0 OR NEW.MesNuevo<0
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento contable: saldo fuera de contrato'; END IF;
         IF NEW.AsientoId IS NOT NULL THEN
          SELECT COALESCE(SUM(Debe),0),COALESCE(SUM(Haber),0) INTO sumaDebe,sumaHaber FROM AsientoDetalles WHERE EmpresaId=NEW.EmpresaId AND AsientoContableId=NEW.AsientoId;
          IF sumaDebe<>sumaHaber OR sumaDebe<>NEW.Importe OR NOT EXISTS(SELECT 1 FROM AsientosContables s JOIN PeriodosContables p ON p.EmpresaId=s.EmpresaId AND p.Id=NEW.PeriodoId
            WHERE s.EmpresaId=NEW.EmpresaId AND s.Id=NEW.AsientoId AND s.Fecha BETWEEN p.FechaInicio AND p.FechaFin)
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento contable: asiento no conciliado'; END IF;
         END IF;
         IF NEW.Tipo=1 THEN
          IF NEW.DispuestoAnterior<>0 OR NEW.DispuestoNuevo<>0 OR NEW.AcumuladoNuevo-NEW.AcumuladoAnterior<>NEW.Importe
           OR EXISTS(SELECT 1 FROM ActivosFijosEventos f WHERE f.EmpresaId=NEW.EmpresaId AND f.ActivoFijoId=NEW.ActivoFijoId AND f.Tipo=10 AND f.Fecha<NEW.Fecha)
           OR (metodo=1 AND (NEW.MesNuevo<>NEW.MesAnterior+1 OR NEW.MesNuevo>vm OR NEW.AvanceNuevo<>NEW.MesNuevo OR NEW.Fecha<DATE_ADD(init,INTERVAL NEW.MesNuevo MONTH)
               OR NEW.AcumuladoNuevo<>ROUND(CAST((costo-residual)*NEW.MesNuevo AS DECIMAL(48,18))/vm,de)))
           OR (metodo=2 AND (NEW.MesNuevo<>0 OR NEW.AvanceNuevo<=NEW.AvanceAnterior OR NEW.AvanceNuevo>vu OR NEW.AcumuladoNuevo<>ROUND(CAST((costo-residual)*NEW.AvanceNuevo AS DECIMAL(48,18))/vu,de)))
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Depreciación: cálculo o transición inválidos'; END IF;
          IF NEW.AsientoId IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM AsientosContables s WHERE s.EmpresaId=NEW.EmpresaId AND s.Id=NEW.AsientoId AND s.TipoDocumentoOrigen='DepreciacionActivoFijo' AND s.DocumentoOrigenId=NEW.ActivoFijoId)
           OR (SELECT COUNT(*) FROM AsientoDetalles d WHERE d.EmpresaId=NEW.EmpresaId AND d.AsientoContableId=NEW.AsientoId AND ((d.CuentaContableId=cg AND d.Debe=NEW.Importe AND d.Haber=0) OR (d.CuentaContableId=cc AND d.Haber=NEW.Importe AND d.Debe=0)))<>2)
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Depreciación: cuentas no conciliadas'; END IF;
         ELSEIF NEW.Tipo=2 THEN
          IF NEW.DispuestoAnterior<>0 OR NEW.DispuestoNuevo<>1 OR NEW.Importe<>costo OR NEW.AcumuladoAnterior<>NEW.AcumuladoNuevo OR NEW.AvanceAnterior<>NEW.AvanceNuevo OR NEW.MesAnterior<>NEW.MesNuevo
           OR NOT EXISTS(SELECT 1 FROM ActivosFijosEventos f JOIN ActivosFijosCiclos c ON c.EmpresaId=f.EmpresaId AND c.ActivoFijoId=f.ActivoFijoId AND c.UltimoEventoId=f.Id WHERE f.EmpresaId=NEW.EmpresaId AND f.ActivoFijoId=NEW.ActivoFijoId AND f.Id=NEW.EventoDisposicionId AND f.Tipo=10 AND f.Fecha<=NEW.Fecha AND c.Estado=4)
           OR NOT EXISTS(SELECT 1 FROM AsientosContables s WHERE s.EmpresaId=NEW.EmpresaId AND s.Id=NEW.AsientoId AND s.TipoDocumentoOrigen='BajaActivoFijo' AND s.DocumentoOrigenId=NEW.ActivoFijoId)
           OR (SELECT COALESCE(SUM(Haber),0) FROM AsientoDetalles d WHERE d.EmpresaId=NEW.EmpresaId AND d.AsientoContableId=NEW.AsientoId AND d.CuentaContableId=ca)<>costo
           OR (SELECT COALESCE(SUM(Debe),0) FROM AsientoDetalles d WHERE d.EmpresaId=NEW.EmpresaId AND d.AsientoContableId=NEW.AsientoId AND d.CuentaContableId=cc)<>NEW.AcumuladoNuevo
           OR (SELECT COALESCE(SUM(Debe),0) FROM AsientoDetalles d WHERE d.EmpresaId=NEW.EmpresaId AND d.AsientoContableId=NEW.AsientoId AND d.CuentaContableId=cp)<>costo-NEW.AcumuladoNuevo
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Baja: disposición o cuentas no conciliadas'; END IF;
         ELSEIF NEW.Tipo=3 THEN
          IF NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos f WHERE f.EmpresaId=NEW.EmpresaId AND f.ActivoFijoId=NEW.ActivoFijoId AND f.Id=NEW.ReversionDeId AND f.Tipo IN(1,2)
            AND f.AcumuladoNuevo=NEW.AcumuladoAnterior AND f.AcumuladoAnterior=NEW.AcumuladoNuevo AND f.MesNuevo=NEW.MesAnterior AND f.MesAnterior=NEW.MesNuevo
            AND f.AvanceNuevo=NEW.AvanceAnterior AND f.AvanceAnterior=NEW.AvanceNuevo AND f.DispuestoNuevo=NEW.DispuestoAnterior AND f.DispuestoAnterior=NEW.DispuestoNuevo AND f.Importe=NEW.Importe
            AND ((f.AsientoId IS NULL AND NEW.AsientoId IS NULL) OR EXISTS(SELECT 1 FROM AsientosContables s WHERE s.EmpresaId=NEW.EmpresaId AND s.Id=NEW.AsientoId AND s.TipoDocumentoOrigen='ReversionActivoFijo' AND s.DocumentoOrigenId=f.AsientoId))
            AND NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos posterior WHERE posterior.EmpresaId=f.EmpresaId AND posterior.ActivoFijoId=f.ActivoFijoId AND posterior.VersionResultado>f.VersionResultado AND posterior.Tipo IN(1,2)
              AND NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos rev WHERE rev.EmpresaId=posterior.EmpresaId AND rev.ActivoFijoId=posterior.ActivoFijoId AND rev.ReversionDeId=posterior.Id)))
           THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reversión: último evento vigente no conciliado'; END IF;
          IF NEW.AsientoId IS NOT NULL AND EXISTS(
            SELECT 1 FROM AsientoDetalles original
            JOIN ActivosFijosContabilidadEventos ev ON ev.EmpresaId=original.EmpresaId AND ev.AsientoId=original.AsientoContableId
            WHERE ev.EmpresaId=NEW.EmpresaId AND ev.ActivoFijoId=NEW.ActivoFijoId AND ev.Id=NEW.ReversionDeId
             AND (SELECT COALESCE(SUM(r.Haber-r.Debe),0) FROM AsientoDetalles r
                  WHERE r.EmpresaId=NEW.EmpresaId AND r.AsientoContableId=NEW.AsientoId AND r.CuentaContableId=original.CuentaContableId)
              <> (SELECT COALESCE(SUM(o.Debe-o.Haber),0) FROM AsientoDetalles o
                  WHERE o.EmpresaId=original.EmpresaId AND o.AsientoContableId=original.AsientoContableId AND o.CuentaContableId=original.CuentaContableId)
           ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reversión: detalle inverso no conciliado'; END IF;
         END IF;
        END
        """,
        """
        CREATE TRIGGER TR_AC_Contrato_BU BEFORE UPDATE ON ActivosFijosContabilidad FOR EACH ROW
        BEGIN
         IF NEW.EmpresaId<>OLD.EmpresaId OR NEW.ActivoFijoId<>OLD.ActivoFijoId OR NOT(NEW.CompraId<=>OLD.CompraId) OR NEW.AsientoAdquisicionId<>OLD.AsientoAdquisicionId
         OR NEW.CuentaActivoId<>OLD.CuentaActivoId OR NEW.CuentaAcumuladaId<>OLD.CuentaAcumuladaId OR NEW.CuentaGastoId<>OLD.CuentaGastoId OR NEW.CuentaPerdidaId<>OLD.CuentaPerdidaId
         OR NEW.PerfilFiscalId<>OLD.PerfilFiscalId OR NEW.PerfilFiscalVersion<>OLD.PerfilFiscalVersion OR NEW.PerfilFiscalFuenteSha256<>OLD.PerfilFiscalFuenteSha256 OR NEW.ReferenciaRegla<>OLD.ReferenciaRegla
         OR NEW.Metodo<>OLD.Metodo OR NEW.Inicio<>OLD.Inicio OR NEW.VidaMeses<>OLD.VidaMeses OR NOT(NEW.VidaUnidades<=>OLD.VidaUnidades) OR NEW.Moneda<>OLD.Moneda
         OR NEW.Decimales<>OLD.Decimales OR NEW.Redondeo<>OLD.Redondeo OR NEW.Costo<>OLD.Costo OR NEW.Residual<>OLD.Residual
         OR NEW.OperacionId<>OLD.OperacionId OR NEW.PayloadSha256<>OLD.PayloadSha256 OR NEW.UsuarioId<>OLD.UsuarioId OR NEW.Responsable<>OLD.Responsable OR NEW.RegistroUtc<>OLD.RegistroUtc
         OR NEW.Version<>OLD.Version+1 OR NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos f WHERE f.EmpresaId=OLD.EmpresaId AND f.ActivoFijoId=OLD.ActivoFijoId AND f.VersionOrigen=OLD.Version AND f.VersionResultado=NEW.Version
            AND f.AcumuladoNuevo=NEW.Acumulado AND f.AvanceNuevo=NEW.Avance AND f.MesNuevo=NEW.Mes AND f.DispuestoNuevo=NEW.Dispuesto)
         THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato: sólo proyección de un evento contable inmutable'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_AC_Contrato_BD BEFORE DELETE ON ActivosFijosContabilidad FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Contrato histórico no se elimina'
        """,
        """
        CREATE TRIGGER TR_AC_Evento_BU BEFORE UPDATE ON ActivosFijosContabilidadEventos FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento contable inmutable'
        """,
        """
        CREATE TRIGGER TR_AC_Evento_BD BEFORE DELETE ON ActivosFijosContabilidadEventos FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Evento contable histórico no se elimina'
        """,
        """
        CREATE TRIGGER TR_AC_Ficha_BU BEFORE UPDATE ON ActivosFijos FOR EACH ROW
        BEGIN
         IF EXISTS(SELECT 1 FROM ActivosFijosContabilidad c WHERE c.EmpresaId=OLD.EmpresaId AND c.ActivoFijoId=OLD.Id)
         AND (NEW.EmpresaId<>OLD.EmpresaId OR NEW.Id<>OLD.Id OR NEW.TipoId<>OLD.TipoId OR NEW.Codigo<>OLD.Codigo OR NOT(NEW.Serie<=>OLD.Serie) OR NOT(NEW.Placa<=>OLD.Placa)
          OR NEW.FechaAdquisicion<>OLD.FechaAdquisicion OR NEW.ValorAdquisicion<>OLD.ValorAdquisicion OR NEW.Moneda<>OLD.Moneda OR NOT(NEW.CompraId<=>OLD.CompraId) OR NOT(NEW.ReferenciaOrigen<=>OLD.ReferenciaOrigen))
         THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Activo: adquisición vinculada inmutable'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_AC_Compra_BU BEFORE UPDATE ON Compras FOR EACH ROW
        BEGIN
         IF EXISTS(SELECT 1 FROM ActivosFijosContabilidad c WHERE c.EmpresaId=OLD.EmpresaId AND c.CompraId=OLD.Id)
         AND (NEW.Estado<>'Confirmada' OR NEW.Eliminado<>0 OR NOT(NEW.EmpresaId<=>OLD.EmpresaId) OR NEW.Total<>OLD.Total)
         THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Compra: adquisición vinculada requiere conciliación'; END IF;
        END
        """,
        """
        CREATE TRIGGER TR_AC_Asiento_BI BEFORE INSERT ON AsientosContables FOR EACH ROW
        BEGIN
         IF NEW.TipoDocumentoOrigen='Contraasiento' AND (EXISTS(SELECT 1 FROM ActivosFijosContabilidad c WHERE c.EmpresaId=NEW.EmpresaId AND c.AsientoAdquisicionId=NEW.DocumentoOrigenId)
         OR EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos ev WHERE ev.EmpresaId=NEW.EmpresaId AND ev.AsientoId=NEW.DocumentoOrigenId))
         THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Asiento patrimonial requiere reversión propia'; END IF;
        END
        """
    ];
    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        var tablas=await db.Database.SqlQueryRaw<string>("SELECT TABLE_NAME AS Value FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ActivosFijosContabilidad','ActivosFijosContabilidadEventos')").ToListAsync(ct);
        if(!tablas.ToHashSet(StringComparer.Ordinal).SetEquals(["ActivosFijosContabilidad","ActivosFijosContabilidadEventos"]))throw new InvalidOperationException("PHY07: tablas incompletas.");
        var claves=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) AS Value FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND TABLE_NAME IN ('ActivosFijosContabilidad','ActivosFijosContabilidadEventos') GROUP BY TABLE_NAME,INDEX_NAME").ToListAsync(ct);
        if(!claves.ToHashSet(StringComparer.Ordinal).SetEquals(["ActivosFijosContabilidad:PRIMARY:EmpresaId,ActivoFijoId","ActivosFijosContabilidad:UX_ActivoContable_Alta:EmpresaId,OperacionId","ActivosFijosContabilidadEventos:PRIMARY:Id","ActivosFijosContabilidadEventos:UX_ACE_Owner_Id:EmpresaId,ActivoFijoId,Id","ActivosFijosContabilidadEventos:UX_ACE_Operacion:EmpresaId,ActivoFijoId,OperacionId","ActivosFijosContabilidadEventos:UX_ACE_Version:EmpresaId,ActivoFijoId,VersionResultado","ActivosFijosContabilidadEventos:UX_ACE_Reversion:EmpresaId,ActivoFijoId,ReversionDeId","ActivosFijosContabilidadEventos:UX_ACE_Asiento:EmpresaId,AsientoId"]))throw new InvalidOperationException("PHY07: claves únicas incompatibles.");
        var triggers=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE() AND (EVENT_OBJECT_TABLE IN ('ActivosFijosContabilidad','ActivosFijosContabilidadEventos') OR TRIGGER_NAME IN ('TR_AC_Ficha_BU','TR_AC_Compra_BU','TR_AC_Asiento_BI'))").ToListAsync(ct);
        if(!triggers.ToHashSet(StringComparer.Ordinal).SetEquals(["TR_AC_Contrato_BI","TR_AC_Evento_BI","TR_AC_Contrato_BU","TR_AC_Contrato_BD","TR_AC_Evento_BU","TR_AC_Evento_BD","TR_AC_Ficha_BU","TR_AC_Compra_BU","TR_AC_Asiento_BI"]))throw new InvalidOperationException("PHY07: protección física incompleta.");
        var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(CONSTRAINT_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION),'->',REFERENCED_TABLE_NAME,':',GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION)) AS Value FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('ActivosFijosContabilidad','ActivosFijosContabilidadEventos') AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,REFERENCED_TABLE_NAME").ToListAsync(ct);
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(["FK_AC_Activo:EmpresaId,ActivoFijoId->ActivosFijos:EmpresaId,Id","FK_AC_Compra:EmpresaId,CompraId->Compras:EmpresaId,Id","FK_AC_Asiento:EmpresaId,AsientoAdquisicionId->AsientosContables:EmpresaId,Id","FK_AC_CuentaActivo:EmpresaId,CuentaActivoId->CuentasContables:EmpresaId,Id","FK_AC_CuentaAcum:EmpresaId,CuentaAcumuladaId->CuentasContables:EmpresaId,Id","FK_AC_CuentaGasto:EmpresaId,CuentaGastoId->CuentasContables:EmpresaId,Id","FK_AC_CuentaPerdida:EmpresaId,CuentaPerdidaId->CuentasContables:EmpresaId,Id","FK_AC_Perfil:PerfilFiscalId->PerfilesFiscalesRegionales:Id","FK_AC_Actor:UsuarioId,EmpresaId->UsuarioEmpresas:UsuarioId,EmpresaId","FK_ACE_Contrato:EmpresaId,ActivoFijoId->ActivosFijosContabilidad:EmpresaId,ActivoFijoId","FK_ACE_Periodo:EmpresaId,PeriodoId->PeriodosContables:EmpresaId,Id","FK_ACE_Asiento:EmpresaId,AsientoId->AsientosContables:EmpresaId,Id","FK_ACE_Reversion:EmpresaId,ActivoFijoId,ReversionDeId->ActivosFijosContabilidadEventos:EmpresaId,ActivoFijoId,Id","FK_ACE_Disposicion:EmpresaId,ActivoFijoId,EventoDisposicionId->ActivosFijosEventos:EmpresaId,ActivoFijoId,Id","FK_ACE_Actor:UsuarioId,EmpresaId->UsuarioEmpresas:UsuarioId,EmpresaId"]))throw new InvalidOperationException("PHY07: claves de titularidad incompletas.");
    }
    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId)||await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY07: adopción sólo en base nueva y vacía.");
        foreach(var ddl in Sentencias())await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
