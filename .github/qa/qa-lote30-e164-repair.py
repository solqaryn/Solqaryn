"""QA-only E164 physical repair. No migration marker, no fixture writes on source."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys

def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 operaciones aisladas MySQL" and os.environ.get("GITHUB_JOB")=="isolated","Exact QA repair runner")
require(len(sys.argv)==2 and sys.argv[1] in ("self-test","capture","rehearse","apply-source"),"Explicit mode required")
mode=sys.argv[1]
source=mode=="apply-source"
binding={"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD","GH_TOKEN")}
if source:
    require(all(os.environ.get(k)==v for k,v in binding.items()) and bool(os.environ.get("DB_PASSWORD")),"Exact source identity")
    db=binding["DB_NAME"]
    user=binding["DB_USER"]
    env["MYSQL_PWD"]=os.environ["DB_PASSWORD"]
    args=["mysql","--protocol=TCP","--default-character-set=utf8mb4","--binary-as-hex=OFF","--ssl-mode=REQUIRED","--connect-timeout=12","--batch","--raw","--skip-column-names","-h",binding["DB_HOST"],"-P",binding["DB_PORT"],"-u",user,db]
    read_args=args[:1]+["--init-command=SET SESSION TRANSACTION READ ONLY"]+args[1:]
else:
    require(not any(os.environ.get(k) for k in (*binding,"DB_PASSWORD","BACKUP_PASSPHRASE")),"No source credentials in rehearsal")
    db="mysql" if mode=="self-test" else "solqaryn_qa_restore_ephemeral"
    user="root"
    password=os.environ.get("LOCAL_MYSQL_PASSWORD")
    require(password=="solqaryn-ci-qa-disposable-only","Disposable credential required")
    env["MYSQL_PWD"]=password
    args=["mysql","--protocol=TCP","--default-character-set=utf8mb4","--binary-as-hex=OFF","--connect-timeout=12","-h","127.0.0.1","-P","3306","-u",user,"--batch","--raw","--skip-column-names",db]
    read_args=args
# Same atomic statement in restored copy and source. Explicit target writer
# exclusion during DDL; bound metadata/row lock acquisition, no kill or retry.
DDL="SET SESSION lock_wait_timeout=5; SET SESSION innodb_lock_wait_timeout=5; ALTER TABLE `ConfiguracionesWhatsAppEmpresa` DROP CHECK `CK_ConfiguracionesWhatsAppEmpresa_Numero_E164`, ADD CONSTRAINT `CK_ConfiguracionesWhatsAppEmpresa_Numero_E164` CHECK (`NumeroTelefonoE164` REGEXP '^[+][0-9]{8,15}$'), LOCK=EXCLUSIVE;"
def sql_process(client,sql,timeout):
    # MySQL metadata can include raw binary defaults. Never coerce or discard
    # output bytes merely to obtain an apparently matching schema digest.
    return subprocess.run(client,input=sql.encode("utf-8"),capture_output=True,env=env,timeout=timeout)
def sql_error(proc):
    m=re.search(rb"ERROR ([0-9]+)",proc.stderr)
    return m.group(1).decode("ascii") if m else "unknown"
def apply_ddl():
    proc=sql_process(args,DDL,120)
    if proc.returncode:
        raise RuntimeError("E164 atomic DDL not acknowledged; inspect current CHECK before any retry; SQL error "+sql_error(proc))
def run_raw(sql,label):
    proc=sql_process(read_args,sql,90)
    if proc.returncode:
        raise RuntimeError(label+": SQL error "+sql_error(proc))
    return proc.stdout
def run(sql,label):
    data=run_raw(sql,label)
    try:
        return data.decode("utf-8",errors="strict").splitlines()
    except UnicodeDecodeError as exc:
        raise RuntimeError(label+": unexpected non-text output at byte "+str(exc.start)) from None
def raw_digest(sql,label):
    return hashlib.sha256(run_raw(sql,label)).hexdigest()
def scalar(sql,label):
    rows=run(sql,label)
    require(len(rows)==1,label+": expected one row")
    return rows[0]
def q(v):
    require(re.fullmatch(r"[A-Za-z0-9_]+",v) is not None,"Invalid identifier")
    return "\x60"+v+"\x60"
def cols(xs): return ", ".join(q(x) for x in xs)
require(scalar("SELECT DATABASE()","target DB")==db,"Wrong database")
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)","target user")==user,"Wrong user")
require(scalar("SELECT VERSION()","target version").split("-")[0]=="8.4.11","Wrong MySQL version")

if source:
    require(scalar("SELECT @@transaction_read_only","source read mode")=="1","Source reads must be read-only")
def columns(t):
    return run(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY ORDINAL_POSITION","columns "+t)
def names():
    return run("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME","tables")
def fingerprint(t,c,where=""):
    projection=", ".join(f"IF({q(x)} IS NULL,'N',CONCAT('V',HEX(CAST({q(x)} AS BINARY))))" for x in c)
    rows=run(f"SELECT {projection} FROM {q(t)} {where}","fingerprint "+t)
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]

def schema():
    queries = {
        "columns": "SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks": "SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes": "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks": "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND NOT(t.TABLE_NAME='ConfiguracionesWhatsAppEmpresa' AND t.CONSTRAINT_NAME='CK_ConfiguracionesWhatsAppEmpresa_Numero_E164') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers": "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables": "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    }
    return {k:raw_digest(v,"schema "+k) for k,v in queries.items()}


prior="20261213140000_QaCargaMasivaOwnershipV12"
fp=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-lote30-e164-fingerprints.json"
def history(mid):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{mid}'","migration marker")
def check_clause():
    return scalar("""SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE)
        FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
        ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
        WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='ConfiguracionesWhatsAppEmpresa'
        AND t.CONSTRAINT_NAME='CK_ConfiguracionesWhatsAppEmpresa_Numero_E164' AND t.CONSTRAINT_TYPE='CHECK'""","physical check")
def try_number(number, strict=False):
    require(not source,"Fixture writes prohibited on source")
    require(re.fullmatch(r"[+0-9A-Z-]{1,16}",number) is not None,"fixture format")
    probe=f"""START TRANSACTION;
    INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion)
      VALUES ('QA E164 disposable probe {number}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @fixture=LAST_INSERT_ID();
    INSERT INTO ConfiguracionesWhatsAppEmpresa
      (EmpresaId,NumeroTelefonoE164,TokenSecretoReferencia,WebhookSecretoReferencia,Activa,Version,FechaCreacion,FechaActualizacion)
      VALUES (@fixture,'{number}','fixture://qa/token','fixture://qa/webhook',1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE EmpresaId=@fixture AND NumeroTelefonoE164='{number}';
    ROLLBACK;"""
    proc=sql_process(args,probe,45)
    if proc.returncode==0:
        require(proc.stdout.strip()==b"1","Missing local readback")
        return True
    require(sql_error(proc) in (("3819",) if strict else ("3819","3688","3690")),"Unexpected local fixture error "+sql_error(proc))
    # The client's disconnected transaction is rolled back on failure.
    return False
def behavior(strict=False):
    valid=["+12345678","+12025550123","+123456789012345"]
    invalid=["12025550123","+1234567","+12345678A","+1234-5678"]
    accepted=[try_number(n,strict) for n in valid]
    rejected=[try_number(n,strict) for n in invalid]
    return all(accepted) and not any(rejected)

def topology():
    require(len(names())==142 and history(prior)=="1","V12 baseline missing")
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="121","History must remain exactly 121")
    require(scalar("SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE NOT REGEXP_LIKE(NumeroTelefonoE164,'^[+][0-9]{8,15}$')","E164 existing rows")=="0","Existing invalid E164 data; no automatic correction")
def head_guard():
    sha=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",sha) is not None,"SHA format")
    require(subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()==sha,"Checkout SHA mismatch")
    require(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/branches/qa","--jq",".commit.sha"],text=True).strip()==sha,"QA HEAD changed")
def source_grants():
    raw=run_raw("SHOW GRANTS FOR CURRENT_USER();","grants")
    require(raw.endswith(b"\n") and len(raw)>1,"Missing grants output")
    return hashlib.sha256(b"\n".join(sorted(raw[:-1].split(b"\n")))+b"\n").hexdigest()
def canonical(clause):
    return clause.startswith("YES:") and "^[+][0-9]{8,15}$" in clause

if mode=="self-test":
    require(not source and db=="mysql","Local binary probe only")
    require(scalar("SELECT @@character_set_client","client charset")=="utf8mb4","Explicit client charset required")
    expected=b"\xf3\n"
    require(run_raw("SELECT UNHEX('F3');","binary metadata probe")==expected,"Binary metadata transport changed bytes")
    require(raw_digest("SELECT UNHEX('F3');","binary digest probe")==hashlib.sha256(expected).hexdigest(),"Binary metadata digest mismatch")
    require(scalar("SELECT CONVERT(0xC3B3 USING utf8mb4);","UTF-8 metadata probe")=="\u00f3","UTF-8 text transport mismatch")
    print("QA_E164_METADATA_TRANSPORT=PASS binary_lossless=true utf8mb4=true",flush=True)
    sys.exit(0)

topology()
if mode=="capture":
    clause=check_clause()
    require(clause.startswith("YES:"),"Existing CHECK must be enforced")
    orig={t:columns(t) for t in names()}
    saved={"sha":os.environ["GITHUB_SHA"],"run":os.environ["GITHUB_RUN_ID"],"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema(),"priorCheck":clause,"priorBehaviorValid":behavior(),"rehearsed":False}
    fp.write_text(json.dumps(saved))
    fp.chmod(0o600)
    print("QA_E164_RESTORED_BASELINE=PASS tables=142 history=121",flush=True)
elif mode=="rehearse":
    orig=json.loads(fp.read_text())
    require(orig["sha"]==os.environ["GITHUB_SHA"] and orig["run"]==os.environ["GITHUB_RUN_ID"] and not orig["rehearsed"],"Exact fresh restore required")
    require(check_clause()==orig["priorCheck"] and schema()==orig["schema"],"Restore changed before DDL")
    apply_ddl()
    topology()
    require(names()==sorted(orig["columns"]) and schema()==orig["schema"],"Unapproved restored schema drift")
    require(canonical(check_clause()),"Canonical enforced CHECK missing")
    require(behavior(True),"Physical E164 positive/negative test failed")
    for t,c in orig["columns"].items():
        require(columns(t)==c and fingerprint(t,c)==orig["data"][t],"Restored historical data changed "+t)
    orig["canonicalCheck"]=check_clause()
    orig["rehearsed"]=True
    orig["ddlHash"]=hashlib.sha256(DDL.encode()).hexdigest()
    fp.write_text(json.dumps(orig))
    print("QA_E164_EXACT_REHEARSAL=PASS tables=142 history=121 valid=3 rejected=4 historical_data=preserved iam_data=preserved",flush=True)
else:
    head_guard()
    orig=json.loads(fp.read_text())
    require(orig["sha"]==os.environ["GITHUB_SHA"] and orig["run"]==os.environ["GITHUB_RUN_ID"] and orig["rehearsed"] and orig["ddlHash"]==hashlib.sha256(DDL.encode()).hexdigest(),"Exact same-run rehearsal required")
    folder=pathlib.Path(os.environ["RUNNER_TEMP"])/"solqaryn-qa-oracle-backup"
    require((folder/"qa.sql.enc").stat().st_size>0,"Encrypted recovery backup required")
    expected_grants=(folder/"qa-source-grants.sha256").read_text().strip()
    require(source_grants()==expected_grants,"Source IAM grants changed")
    require(names()==sorted(orig["columns"]),"Source table set changed")
    prior_clause=check_clause()
    require(prior_clause in (orig["priorCheck"],orig["canonicalCheck"]),"Unexpected physical CHECK; no DDL")
    target="ConfiguracionesWhatsAppEmpresa"
    protected=[t for t in names() if t in (target,"__EFMigrationsHistory","Roles","UsuarioEmpresas","RolPermisos","Permisos")]
    require(target in protected and "__EFMigrationsHistory" in protected,"Source protected tables missing")
    protected_columns={t:columns(t) for t in protected}
    require(all(protected_columns[t]==orig["columns"][t] for t in protected),"Protected column drift")
    before={t:fingerprint(t,protected_columns[t]) for t in protected}
    require(before[target]==orig["data"][target] and before["__EFMigrationsHistory"]==orig["data"]["__EFMigrationsHistory"],"Target data or history changed since restore; no DDL")
    before_schema=schema()
    head_guard()
    if prior_clause==orig["canonicalCheck"]:
        print("QA_E164_SOURCE_DDL=ALREADY_CORRECT_NOOP",flush=True)
    else:
        print("QA_E164_SOURCE_DDL=START atomic_target_lock timeout=5 no_retry",flush=True)
        apply_ddl()
        print("QA_E164_SOURCE_DDL=ACKNOWLEDGED",flush=True)
    topology()
    require(check_clause()==orig["canonicalCheck"] and canonical(check_clause()),"Source physical CHECK differs from rehearsal")
    require(schema()==before_schema,"Unexpected source schema drift")
    require(source_grants()==expected_grants,"Source grants changed")
    require(all(fingerprint(t,protected_columns[t])==before[t] for t in protected),"Protected source data changed during operation; inspect, do not retry")
    head_guard()
    print("QA_E164_SOURCE_PHYSICAL=PASS history=121 tables=142 check_enforced=YES protected_data=preserved grants=preserved fixture_writes=0",flush=True)
