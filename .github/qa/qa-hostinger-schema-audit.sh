#!/bin/bash
# Installed root-owned at /usr/local/sbin/solqaryn-qa-audit-once.
# No external input, no data values, no DDL, no MySQL credentials on runner.
set -euo pipefail
export LC_ALL=C
[ "$#" = 0 ] && [ "$(/bin/hostname -s)" = srv2124141 ] || exit 1
q() { /usr/bin/mysql --no-defaults --protocol=SOCKET -uroot -NB solqaryn_qa --init-command='SET SESSION TRANSACTION READ ONLY' -e "$1" </dev/null; }
is() { [[ "$2" == "$3" ]] || { printf 'QA_AUDIT_FAILED:%s\n' "$1" >&2; exit 1; }; }
is db "$(q 'SELECT DATABASE()')" solqaryn_qa
is version "$(q 'SELECT SUBSTRING_INDEX(VERSION(),"-",1)')" 8.4.13
is tables "$(q "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")" 148
is history "$(q 'SELECT COUNT(*) FROM __EFMigrationsHistory')" 132
is last "$(q 'SELECT MAX(MigrationId) FROM __EFMigrationsHistory')" 20261225023700_QaHistorialEnvioFacturaResultado
is markers "$(q "SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId IN ('20261006111818_OracleBaseline','20261128150000_QaCommercialOwnershipV4','20261210190000_QaAccountingOwnershipV11','20261220154434_QaTesoreriaP5','20261222170500_QaIdentidadVisualEmpresa','20261223001500_QaTiendaPublicacion','20261223133000_QaStorefrontCuentaTenant','20261224233000_QaCajaMovimientoIdempotencia','20261225023700_QaHistorialEnvioFacturaResultado')")" 9
is triggers "$(q 'SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')" 35
is trigger_owner "$(q "SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND DEFINER='solqaryn_qa_user@%'")" 35
is cross_fk "$(q 'SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA<>DATABASE()')" 0
is owners "$(q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='EmpresaId' AND TABLE_NAME IN ('CuentasContables','PeriodosContables','AsientosContables','AsientoDetalles','ConfiguracionesContables')")" 5
is owner_fks "$(q "SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='EmpresaId' AND REFERENCED_COLUMN_NAME='EmpresaId' AND ORDINAL_POSITION=1 AND CONSTRAINT_NAME IN ('FK_QAC11_01','FK_QAC11_02','FK_QAC11_03','FK_QAC11_04','FK_QAC11_05')")" 5
is treasury_cols "$(q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND (TABLE_NAME,COLUMN_NAME) IN (('Cajas','EmpresaId'),('CajaMovimientos','CobroFacturaPagoId'),('CajaMovimientos','PagoProveedorAplicacionId'),('CajaMovimientos','ReversionMovimientoId'),('MovimientosFinancieros','ClaveTrasladoCajaHash'),('MovimientosFinancieros','CobroFacturaPagoId'),('MovimientosFinancieros','PagoProveedorAplicacionId'),('MovimientosFinancieros','TrasladoCajaMovimientoId'))")" 8
is caja_idempotencia_column "$(q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajaMovimientos' AND COLUMN_NAME='ClaveIdempotencia' AND COLUMN_TYPE='varchar(36)' AND IS_NULLABLE='YES' AND COLUMN_DEFAULT IS NULL")" 1
is caja_idempotencia_index "$(q "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajaMovimientos' AND INDEX_NAME='UX_CajaMovimientos_Sesion_Clave' AND NON_UNIQUE=0 AND SUB_PART IS NULL")" CajaSesionId,ClaveIdempotencia
is historial_envio_resultado "$(q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='HistorialEnviosFactura' AND COLUMN_NAME='Resultado' AND COLUMN_TYPE='varchar(50)' AND IS_NULLABLE='NO'")" 1
is pub_primary "$(q "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendasPublicadas' AND INDEX_NAME='PRIMARY' AND NON_UNIQUE=0")" EmpresaId
is pub_slug "$(q "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendasPublicadas' AND INDEX_NAME='UX_TiendasPublicadas_Slug' AND NON_UNIQUE=0")" Slug
is pub_domain "$(q "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendasPublicadas' AND INDEX_NAME='UX_TiendasPublicadas_Dominio' AND NON_UNIQUE=0")" DominioPropio
is tenant_email "$(q "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendaCuentasCliente' AND INDEX_NAME='UX_TiendaCuentasCliente_Empresa_Correo' AND NON_UNIQUE=0")" EmpresaId,CorreoNormalizado
is no_global_email "$(q "SELECT COUNT(*) FROM (SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendaCuentasCliente' AND NON_UNIQUE=0 GROUP BY INDEX_NAME HAVING GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)='CorreoNormalizado') q")" 0
is tenant_fk "$(q "SELECT GROUP_CONCAT(CONCAT(COLUMN_NAME,':',REFERENCED_COLUMN_NAME) ORDER BY ORDINAL_POSITION) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendaCuentasCliente' AND CONSTRAINT_NAME='FK_TiendaCuentasCliente_Cliente_Empresa' AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='Clientes'")" EmpresaId:EmpresaId,ClienteId:Id
is owner_nonnull "$(q "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendaCuentasCliente' AND COLUMN_NAME='EmpresaId' AND IS_NULLABLE='NO'")" 1
is no_cross_accounts "$(q "SELECT COUNT(*) FROM TiendaCuentasCliente a LEFT JOIN Clientes c ON c.Id=a.ClienteId AND c.EmpresaId=a.EmpresaId WHERE c.Id IS NULL")" 0
is definer_locked "$(q "SELECT account_locked FROM mysql.user WHERE User='solqaryn_qa_user' AND Host='%'")" Y
is runtime_tls_required "$(q "SELECT CONCAT(account_locked,':',ssl_type) FROM mysql.user WHERE User='solqaryn_render_qa_app' AND Host='127.0.0.1'")" N:ANY
# Pooled MySQL sessions may have reset DATABASE() to NULL, while TLS remains active.
# In that case require the exact runtime user and no grants beyond the QA schema.
is runtime_global_grants "$(q "SELECT COUNT(*) FROM information_schema.USER_PRIVILEGES WHERE GRANTEE=CONCAT(CHAR(39),'solqaryn_render_qa_app',CHAR(39),'@',CHAR(39),'127.0.0.1',CHAR(39)) AND PRIVILEGE_TYPE<>'USAGE'")" 0
is runtime_other_schema_grants "$(q "SELECT (SELECT COUNT(*) FROM mysql.db WHERE User='solqaryn_render_qa_app' AND Host='127.0.0.1' AND Db<>DATABASE())+(SELECT COUNT(*) FROM mysql.tables_priv WHERE User='solqaryn_render_qa_app' AND Host='127.0.0.1' AND Db<>DATABASE())+(SELECT COUNT(*) FROM mysql.columns_priv WHERE User='solqaryn_render_qa_app' AND Host='127.0.0.1' AND Db<>DATABASE())+(SELECT COUNT(*) FROM mysql.procs_priv WHERE User='solqaryn_render_qa_app' AND Host='127.0.0.1' AND Db<>DATABASE())+(SELECT COUNT(*) FROM mysql.role_edges WHERE TO_USER='solqaryn_render_qa_app' AND TO_HOST='127.0.0.1')")" 0
is runtime_other_db_sessions "$(q "SELECT COUNT(*) FROM performance_schema.threads WHERE PROCESSLIST_USER='solqaryn_render_qa_app' AND PROCESSLIST_DB IS NOT NULL AND PROCESSLIST_DB<>DATABASE()")" 0
j="$(q "SELECT COUNT(*) FROM performance_schema.threads t JOIN performance_schema.status_by_thread s ON s.THREAD_ID=t.THREAD_ID AND s.VARIABLE_NAME='Ssl_cipher' WHERE t.PROCESSLIST_USER='solqaryn_render_qa_app' AND (t.PROCESSLIST_DB=DATABASE() OR t.PROCESSLIST_DB IS NULL) AND s.VARIABLE_VALUE<>''")"
[[ "$j" =~ ^[1-9][0-9]*$ ]] || { echo QA_AUDIT_FAILED:no_active_render_qa_tls >&2; exit 1; }
# Full deterministic physical schema fingerprint; only metadata (not rows).
schema_hash="$({
  q "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME";
  q "SELECT TABLE_NAME,ORDINAL_POSITION,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COALESCE(HEX(COLUMN_DEFAULT),'NULL'),EXTRA,COALESCE(HEX(GENERATION_EXPRESSION),'NULL'),COALESCE(COLLATION_NAME,'NULL') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION";
  q "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COALESCE(COLUMN_NAME,'NULL'),NON_UNIQUE,INDEX_TYPE,COALESCE(SUB_PART,0),IS_VISIBLE,COALESCE(HEX(EXPRESSION),'NULL') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX";
  q "SELECT TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION,COLUMN_NAME,COALESCE(REFERENCED_TABLE_NAME,'NULL'),COALESCE(REFERENCED_COLUMN_NAME,'NULL') FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION";
  q "SELECT TABLE_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME,UPDATE_RULE,DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() ORDER BY TABLE_NAME,CONSTRAINT_NAME";
  q "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,HEX(c.CHECK_CLAUSE) FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME";
  q "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_ORDER,DEFINER,HEX(ACTION_STATEMENT),SQL_MODE FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME";
  q "SELECT MigrationId,ProductVersion FROM __EFMigrationsHistory ORDER BY MigrationId";
} | /usr/bin/sha256sum | /usr/bin/cut -d' ' -f1)"
[[ "$schema_hash" =~ ^[0-9a-f]{64}$ ]] || exit 1
printf 'QA_HOSTINGER_SCHEMA_SHA256=%s\n' "$schema_hash"
printf 'QA_HOSTINGER_AUDITOR_SHA256=%s\n' "$(/usr/bin/sha256sum /usr/local/sbin/solqaryn-qa-audit-once | /usr/bin/cut -d' ' -f1)"
printf '%s\n' 'QA_HOSTINGER_SCHEMA_COMPATIBILITY=PASS mysql=8.4.13 tables=148 history=132 triggers=35 accounting_fks=5'
printf '%s\n' 'QA_HOSTINGER_CAJA_IDEMPOTENCIA=PASS' 'QA_HOSTINGER_HISTORIAL_ENVIO_RESULTADO=PASS' 'QA_HOSTINGER_PUBLICATION_ACCOUNT_TENANCY=PASS' 'QA_HOSTINGER_QA_RUNTIME_BINDING=PASS schema=solqaryn_qa tls=required and_active=YES' 'QA_DATABASE_WRITES=0'
