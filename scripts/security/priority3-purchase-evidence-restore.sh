#!/usr/bin/env bash
# C14-02.M06.06: test-only recovery of real purchase/audit tables in the
# existing Priority 3 MySQL service. No provider traffic or live data.
set -euo pipefail
[[ $# == 2 && "${GITHUB_ACTIONS:-}" == true ]] || { echo 'ISOLATED_GITHUB_SERVICE_REQUIRED' >&2; exit 64; }
mode="$1"
cid="$2"
[[ "$mode" == seed || "$mode" == verify ]] || exit 64
[[ "$cid" =~ ^[a-f0-9]{64}$ ]] || exit 64
[[ "$(docker inspect --format '{{.Config.Image}}' "$cid")" == mysql:8.4 ]] || exit 64
source_db=solqaryn_p3_source
restore_db=solqaryn_p3_restore
mysql_ci() {
  local db="$1"; shift
  [[ "$db" == "$source_db" || "$db" == "$restore_db" ]] || return 64
  docker exec -i -e MYSQL_PWD=root "$cid" mysql --protocol=socket -uroot --batch --raw --skip-column-names "$db" "$@"
}
assert_eq() {
  if [[ "$1" != "$2" ]]; then
    printf 'C1402_RESTORE_ASSERT_FAILED=%s\n' "$3" >&2
    exit 1
  fi
}
check_db() {
  local db="$1"
  assert_eq "$(mysql_ci "$db" -e 'SELECT DATABASE()')" "$db" database
  [[ "$(mysql_ci "$db" -e 'SELECT VERSION()')" =~ ^8\.4\. ]] || exit 64
}
check_db "$source_db"
if [[ "$mode" == seed ]]; then
  # Fixed reserved fixture IDs: any collision aborts instead of replacing data.
  # These actors are disabled, with no grants or memberships. Historical audit
  # facts are synthetic, not a claim that Cloudinary received any operation.
  mysql_ci "$source_db" <<'SQL'
START TRANSACTION;
SET @ts = '2026-01-01 00:00:00.123456';
INSERT INTO Empresas (Id,Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES
 (14020601,'C14 restore fixture A',1,@ts,@ts),(14020602,'C14 restore fixture B',1,@ts,@ts);
INSERT INTO Roles (Id,Nombre,NombreNormalizado,EmpresaId,Ambito,EsSistema,EsAdministrador,Activo,Eliminado,FechaCreacion) VALUES
 (14020601,'C14 restore disabled A','C14_RESTORE_DISABLED_A',14020601,1,0,0,0,0,@ts),
 (14020602,'C14 restore disabled B','C14_RESTORE_DISABLED_B',14020602,1,0,0,0,0,@ts);
INSERT INTO Usuarios (Id,NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES
 (14020601,'c14-restore-disabled-a','Synthetic disabled A','disabled',14020601,0,1,0,@ts),
 (14020602,'c14-restore-disabled-b','Synthetic disabled B','disabled',14020602,0,1,0,@ts);
INSERT INTO Compras (Id,EmpresaId,NumeroCompra,Fecha,ProveedorNombre,Estado,EstadoPago,MetodoPago,Subtotal,Descuento,Impuesto,Total,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId) VALUES
 (14020601,14020601,'C14-R-A',@ts,'Synthetic CI','Borrador','Pendiente','Efectivo',0,0,0,0,0,@ts,@ts,14020601),
 (14020602,14020602,'C14-R-B',@ts,'Synthetic CI','Borrador','Pendiente','Efectivo',0,0,0,0,0,@ts,@ts,14020602);
SET @oa='00000000000000000000000000000141', @ob='00000000000000000000000000000142', @od='00000000000000000000000000000143';
SET @pa=CONCAT('dev/solqaryn/compras/empresas/14020601/comprobante-',@oa,'.pdf');
SET @pb=CONCAT('dev/solqaryn/compras/empresas/14020602/comprobante-',@ob,'.pdf');
SET @pd='dev/solqaryn/compras/empresas/14020602/previous.pdf';
SET @ua=CONCAT('https://example.invalid/',@pa), @ub=CONCAT('https://example.invalid/',@pb), @ud=CONCAT('https://example.invalid/',@pd);
SET @ra=UPPER(SHA2(CONCAT('{"version":1,"cloudName":"ci-invalid","empresaId":14020601,"usuarioId":14020601,"publicId":"',@pa,'","resourceType":"raw"}'),256));
SET @rb=UPPER(SHA2(CONCAT('{"version":1,"cloudName":"ci-invalid","empresaId":14020602,"usuarioId":14020602,"publicId":"',@pb,'","resourceType":"raw"}'),256));
SET @ha=UPPER(SHA2(CONCAT('{"empresaId":14020601,"compraId":14020601,"Url":"',@ua,'","PublicId":"',@pa,'","ResourceType":"raw"}'),256));
SET @hb=UPPER(SHA2(CONCAT('{"empresaId":14020602,"compraId":14020602,"Url":"',@ub,'","PublicId":"',@pb,'","ResourceType":"raw"}'),256));
SET @hd=UPPER(SHA2(CONCAT('{"empresaId":14020602,"compraId":14020602,"Url":"',@ud,'","PublicId":"',@pd,'","ResourceType":"raw"}'),256));
INSERT INTO CompraDocumentos (Id,EmpresaId,CompraId,NombreOriginal,ContentType,SizeBytes,Url,PublicId,ResourceType,Eliminado,FechaCreacion,CreadoPorUsuarioId,FechaEliminacion,EliminadoPorUsuarioId) VALUES
 (14020601,14020601,14020601,'active.pdf','application/pdf',64,@ua,@pa,'raw',0,@ts,14020601,NULL,NULL),
 (14020602,14020602,14020602,'withdrawn.pdf','application/pdf',64,@ud,@pd,'raw',1,@ts,14020602,@ts,14020602);
INSERT INTO RegistrosAuditoria (Id,Fecha,UsuarioId,NombreUsuario,EmpresaId,AmbitoAutoridad,Modulo,Accion,Entidad,ReferenciaId,Descripcion,ValoresNuevos,CorrelationId,Resultado) VALUES
 (14020601,@ts,14020601,'synthetic A',14020601,1,'Compras','Editar','CompraDocumentoCarga',14020601,'Synthetic restore only',JSON_OBJECT('compraId',14020601,'operacionId',@oa,'tipoRecurso','raw','huellaDestino',@ra,'estado','INTENCION_CARGA'),@oa,'Exito'),
 (14020602,@ts,14020601,'synthetic A',14020601,1,'Compras','Editar','CompraDocumentoCarga',14020601,'Synthetic restore only',JSON_OBJECT('compraId',14020601,'operacionId',@oa,'tipoRecurso','raw','huellaDestino',@ra,'huellaObjeto',@ha,'estado','ACK_CARGA_PROVEEDOR'),@oa,'Exito'),
 (14020603,@ts,14020601,'synthetic A',14020601,1,'Compras','Editar','CompraDocumento',14020601,'Synthetic restore only',JSON_OBJECT('compraId',14020601,'operacionId',@oa,'tipoRecurso','raw','huellaDestino',@ra,'huellaObjeto',@ha,'estado','CARGA_LOCAL_CONFIRMADA'),@oa,'Exito'),
 (14020604,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumentoCarga',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'operacionId',@ob,'tipoRecurso','raw','huellaDestino',@rb,'estado','INTENCION_CARGA'),@ob,'Exito'),
 (14020605,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumentoCarga',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'operacionId',@ob,'tipoRecurso','raw','huellaDestino',@rb,'huellaObjeto',@hb,'estado','ACK_CARGA_PROVEEDOR'),@ob,'Exito'),
 (14020606,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumentoCarga',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'operacionId',@ob,'tipoRecurso','raw','huellaDestino',@rb,'huellaObjeto',@hb,'estado','INTENCION_COMPENSACION_CARGA'),@ob,'Exito'),
 (14020607,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumentoCarga',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'operacionId',@ob,'tipoRecurso','raw','huellaDestino',@rb,'huellaObjeto',@hb,'estado','ACK_COMPENSACION_CARGA'),@ob,'Exito'),
 (14020608,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumento',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'documentoId',14020602,'operacionId',@od,'huellaObjeto',@hd,'estado','INTENCION'),@od,'Exito'),
 (14020609,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumento',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'documentoId',14020602,'operacionId',@od,'huellaObjeto',@hd,'estado','ACK_PROVEEDOR'),@od,'Exito'),
 (14020610,@ts,14020602,'synthetic B',14020602,1,'Compras','Editar','CompraDocumento',14020602,'Synthetic restore only',JSON_OBJECT('compraId',14020602,'documentoId',14020602,'operacionId',@od,'huellaObjeto',@hd,'Eliminado',CAST('true' AS JSON),'estado','RETIRO_LOCAL_CONFIRMADO'),@od,'Exito');
COMMIT;
SQL
fi

# Stream exact rows instead of GROUP_CONCAT (which can truncate large JSON).
# Only a digest of the explicitly synthetic fixtures is compared or logged.
fingerprint() {
  local db="$1"
  mysql_ci "$db" -e "SELECT * FROM Empresas WHERE Id IN (14020601,14020602) ORDER BY Id;
    SELECT * FROM Roles WHERE Id IN (14020601,14020602) ORDER BY Id;
    SELECT * FROM Usuarios WHERE Id IN (14020601,14020602) ORDER BY Id;
    SELECT * FROM Compras WHERE Id IN (14020601,14020602) ORDER BY Id;
    SELECT * FROM CompraDocumentos WHERE Id IN (14020601,14020602) ORDER BY Id;
    SELECT * FROM RegistrosAuditoria WHERE Id BETWEEN 14020601 AND 14020610 ORDER BY Id;" | sha256sum | cut -d' ' -f1
}
check_fixture() {
  local db="$1"
  local seq_a seq_b seq_d
  seq_a="$(mysql_ci "$db" -e "SELECT JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.estado')) FROM RegistrosAuditoria WHERE EmpresaId=14020601 AND UsuarioId=14020601 AND JSON_EXTRACT(ValoresNuevos,'$.compraId')=14020601 AND CorrelationId='00000000000000000000000000000141' ORDER BY Id")"
  seq_b="$(mysql_ci "$db" -e "SELECT JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.estado')) FROM RegistrosAuditoria WHERE EmpresaId=14020602 AND UsuarioId=14020602 AND JSON_EXTRACT(ValoresNuevos,'$.compraId')=14020602 AND CorrelationId='00000000000000000000000000000142' ORDER BY Id")"
  seq_d="$(mysql_ci "$db" -e "SELECT JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.estado')) FROM RegistrosAuditoria WHERE EmpresaId=14020602 AND UsuarioId=14020602 AND JSON_EXTRACT(ValoresNuevos,'$.compraId')=14020602 AND CorrelationId='00000000000000000000000000000143' ORDER BY Id")"
  assert_eq "$seq_a" $'INTENCION_CARGA\nACK_CARGA_PROVEEDOR\nCARGA_LOCAL_CONFIRMADA' upload_order
  assert_eq "$seq_b" $'INTENCION_CARGA\nACK_CARGA_PROVEEDOR\nINTENCION_COMPENSACION_CARGA\nACK_COMPENSACION_CARGA' compensation_order
  assert_eq "$seq_d" $'INTENCION\nACK_PROVEEDOR\nRETIRO_LOCAL_CONFIRMADO' withdrawal_order
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM RegistrosAuditoria WHERE Id BETWEEN 14020601 AND 14020610 AND (EmpresaId<>UsuarioId OR Modulo<>'Compras' OR Accion<>'Editar' OR Resultado<>'Exito' OR JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.operacionId'))<>CorrelationId OR ValoresNuevos LIKE '%example.invalid%' OR ValoresNuevos LIKE '%dev/solqaryn/%')")" 0 audit_shape
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM RegistrosAuditoria WHERE Id BETWEEN 14020601 AND 14020610")" 10 audit_count
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM (SELECT CorrelationId FROM RegistrosAuditoria WHERE Id BETWEEN 14020601 AND 14020610 GROUP BY CorrelationId HAVING COUNT(DISTINCT JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.huellaObjeto')))=1 AND COUNT(DISTINCT EmpresaId)=1 AND COUNT(DISTINCT UsuarioId)=1) x")" 3 stable_chain_digests
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM (SELECT CorrelationId FROM RegistrosAuditoria WHERE Id BETWEEN 14020601 AND 14020607 GROUP BY CorrelationId HAVING COUNT(DISTINCT JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.huellaDestino')))=1 AND COUNT(JSON_EXTRACT(ValoresNuevos,'$.huellaDestino'))=COUNT(*)) x")" 2 stable_reservations
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM Usuarios WHERE Id IN (14020601,14020602) AND Activo=0 AND Bloqueado=1")" 2 disabled_actors
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM RolPermisos WHERE RolId IN (14020601,14020602)")" 0 no_fixture_grants
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId=14020601 AND CorrelationId IN ('00000000000000000000000000000142','00000000000000000000000000000143')")" 0 tenant_a_not_b
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId=14020602 AND CorrelationId='00000000000000000000000000000141'")" 0 tenant_b_not_a
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM CompraDocumentos d JOIN Compras c ON c.Id=d.CompraId AND c.EmpresaId=d.EmpresaId WHERE d.Id IN (14020601,14020602) AND d.CreadoPorUsuarioId=d.EmpresaId")" 2 ownership
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM CompraDocumentos WHERE EmpresaId=14020601 AND CompraId=14020601 AND Eliminado=0")" 1 active_a
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM CompraDocumentos WHERE EmpresaId=14020602 AND CompraId=14020602 AND Eliminado=0")" 0 no_active_b
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM CompraDocumentos WHERE EmpresaId=14020602 AND CompraId=14020602 AND Eliminado=1 AND FechaEliminacion IS NOT NULL AND EliminadoPorUsuarioId=14020602")" 1 retained_tombstone
  assert_eq "$(mysql_ci "$db" -e "SELECT COUNT(*) FROM CompraDocumentos d JOIN RegistrosAuditoria a ON a.ReferenciaId=d.Id AND a.EmpresaId=d.EmpresaId AND a.UsuarioId=d.CreadoPorUsuarioId WHERE d.Id IN (14020601,14020602) AND JSON_UNQUOTE(JSON_EXTRACT(a.ValoresNuevos,'$.estado')) IN ('CARGA_LOCAL_CONFIRMADA','RETIRO_LOCAL_CONFIRMADO') AND JSON_UNQUOTE(JSON_EXTRACT(a.ValoresNuevos,'$.huellaObjeto'))=UPPER(SHA2(CONCAT('{\"empresaId\":',d.EmpresaId,',\"compraId\":',d.CompraId,',\"Url\":',JSON_QUOTE(d.Url),',\"PublicId\":',JSON_QUOTE(d.PublicId),',\"ResourceType\":',JSON_QUOTE(d.ResourceType),'}'),256))")" 2 locator_digest
}
check_fixture "$source_db"
if [[ "$mode" == verify ]]; then
  check_db "$restore_db"
  check_fixture "$restore_db"
  source_hash="$(fingerprint "$source_db")"
  assert_eq "$(fingerprint "$restore_db")" "$source_hash" restored_exact_rows
  # Negative proof: corrupt only the disposable restored record inside a
  # transaction, detect the mismatched digest and verify rollback, not deletion.
  negative="$(mysql_ci "$restore_db" -e "START TRANSACTION;
    UPDATE RegistrosAuditoria SET ValoresNuevos=JSON_SET(ValoresNuevos,'$.huellaObjeto',REPEAT('F',64)) WHERE Id=14020603 AND EmpresaId=14020601 AND UsuarioId=14020601;
    SELECT ROW_COUNT();
    SELECT COUNT(*) FROM RegistrosAuditoria a JOIN CompraDocumentos d ON d.Id=a.ReferenciaId AND d.EmpresaId=a.EmpresaId WHERE a.Id=14020603 AND JSON_UNQUOTE(JSON_EXTRACT(a.ValoresNuevos,'$.huellaObjeto'))=UPPER(SHA2(CONCAT('{\"empresaId\":',d.EmpresaId,',\"compraId\":',d.CompraId,',\"Url\":',JSON_QUOTE(d.Url),',\"PublicId\":',JSON_QUOTE(d.PublicId),',\"ResourceType\":',JSON_QUOTE(d.ResourceType),'}'),256));
    ROLLBACK;")"
  assert_eq "$negative" $'1\n0' changed_digest_rejected
  check_fixture "$restore_db"
  assert_eq "$(fingerprint "$restore_db")" "$source_hash" rollback_exact_rows
  assert_eq "$(fingerprint "$source_db")" "$source_hash" source_unchanged
  printf 'C1402_PURCHASE_EVIDENCE_RESTORE=PASS ROWS_AUDIT=10 DOCUMENTS=2 EXACT_DIGEST_AND_ROLLBACK=TRUE SYNTHETIC_ONLY=TRUE\n'
else
  printf 'C1402_PURCHASE_EVIDENCE_FIXTURE=READY SYNTHETIC_ONLY=TRUE\n'
fi
