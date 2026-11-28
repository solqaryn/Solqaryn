"""Exact V7 migration rehearsal; exclusively disposable loopback MySQL."""
import hashlib
import json
import os
import pathlib
import re
import secrets
import subprocess
import sys

def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REF")=="refs/heads/qa","QA-only rehearsal")
require(sys.argv[1:] in (["capture"],["verify"]),"Explicit local-only target required")
db="solqaryn_qa_restore_ephemeral"
password=os.environ.get("LOCAL_MYSQL_PASSWORD")
require(password=="solqaryn-ci-qa-disposable-only","Disposable credential required")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=password
args=["mysql","--protocol=TCP","--connect-timeout=12","-h","127.0.0.1","-P","3306","-u","root","--batch","--raw","--skip-column-names",db]
def run(sql, label, expected=None):
    p=subprocess.run(args,input=sql,text=True,capture_output=True,env=env,timeout=90)
    if expected is not None:
        m=re.search(r"ERROR ([0-9]+)",p.stderr)
        require(p.returncode!=0 and m and int(m.group(1)) in expected,label+": expected rejection not observed")
        return []
    if p.returncode:
        m=re.search(r"ERROR ([0-9]+)",p.stderr)
        raise RuntimeError(label+": SQL error "+(m.group(1) if m else "unknown"))
    return p.stdout.splitlines()
def scalar(sql,label):
    rows=run(sql,label)
    require(len(rows)==1,label+": expected one row")
    return rows[0]
def q(v):
    require(re.fullmatch(r"[A-Za-z0-9_]+",v) is not None,"Invalid identifier")
    return "\x60"+v+"\x60"
def cols(xs): return ", ".join(q(x) for x in xs)
require(scalar("SELECT DATABASE()","target DB")==db,"Wrong database")
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)","target user")=="root","Wrong user")
require(scalar("SELECT VERSION()","target version").startswith("8.4."),"Wrong MySQL version")

require(not any(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","BACKUP_PASSPHRASE")), "Live credentials must be removed")
def provision_local_trigger_definers():
    # mysqldump of one application database preserves the original DEFINER
    # metadata, but does not export mysql.user. Error 1449 on UPDATE means
    # this restored server lacks the execution identity of a stored object.
    # Use the exact restored trigger identity, never the live account secret.
    # The only accounts created here are locked and limited to this ephemeral DB.
    require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
    definers = run(
        "SELECT DISTINCT DEFINER FROM INFORMATION_SCHEMA.TRIGGERS "
        "WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='FacturaPagos' "
        "AND EVENT_MANIPULATION='UPDATE' ORDER BY DEFINER", "restored payment trigger definers")
    created = 0
    for identity in definers:
        user, sep, host = identity.rpartition("@")
        require(sep and re.fullmatch(r"[A-Za-z0-9_.$-]{1,32}",user) and
                re.fullmatch(r"[A-Za-z0-9_.:%/-]{1,255}",host), "Unsupported restored definer")
        predicate = f"User='{user}' AND Host='{host}'"
        present = scalar("SELECT COUNT(*) FROM mysql.user WHERE "+predicate, "local definer identity")
        require(present in ("0","1"), "Ambiguous restored definer")
        if present == "1":
            continue
        require(user not in ("root","mysql.sys","mysql.session","mysql.infoschema"), "Missing system definer")
        account = f"'{user}'@'{host}'"
        secret = secrets.token_hex(32)
        run(f"CREATE USER {account} IDENTIFIED BY '{secret}' ACCOUNT LOCK;", "create locked local definer")
        run(f"GRANT SELECT ON `{db}`.* TO {account};", "local trigger read authority")
        run(f"GRANT TRIGGER, UPDATE ON `{db}`.`FacturaPagos` TO {account};", "local payment trigger authority")
        require(scalar("SELECT account_locked FROM mysql.user WHERE "+predicate,"definer lock") == "Y",
                "Local definer must remain locked")
        created += 1
    require(definers, "No restored payment UPDATE trigger found; cannot attribute error 1449")
    print(f"QA_RESTORE_TRIGGER_DEFINERS=PASS observed={len(definers)} locked_local_created={created}",flush=True)

def columns(t):
    return run(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY ORDINAL_POSITION","columns "+t)
def names():
    return run("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME","tables")
def fingerprint(t,c,where=""):
    projection=", ".join(f"IF({q(x)} IS NULL,'N',CONCAT('V',HEX(CAST({q(x)} AS BINARY))))" for x in c)
    rows=run(f"SELECT {projection} FROM {q(t)} {where}","fingerprint "+t)
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]
def schema():
    result={}
    for label,sql in {
        "columns":"SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND NOT(TABLE_NAME='FacturaPagos' AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud')) ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks":"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes":"SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NOT(TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks":"SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND NOT(t.TABLE_NAME='FacturaPagos' AND t.CONSTRAINT_NAME='CK_FacturaPagos_Idempotencia_Atomica') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers":"SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables":"SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME"
    }.items():
        result[label]=hashlib.sha256(("\n".join(run(sql,label))+"\n").encode()).hexdigest()
    return result
marker="20261128211500_QaFacturaPagoIdempotenciaV7"
fields={"ClaveIdempotenciaHash","HuellaSolicitud"}
fp=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-cobros-v7-fingerprints.json"
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6'","V6 marker")=="1","V6 missing")
if sys.argv[1]=="capture":
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="115","Baseline history mismatch")
    require(not fields.intersection(columns("FacturaPagos")),"V7 fields already exist")
    require(scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{marker}'","V7 marker")=="0","V7 already applied")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia'","V7 index before")=="0","Unexpected index")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND CONSTRAINT_NAME='CK_FacturaPagos_Idempotencia_Atomica'","V7 constraint before")=="0","Unexpected constraint")
    orig={t:columns(t) for t in names()}
    require(len(orig)==138,"Baseline table count mismatch")
    fp.write_text(json.dumps({"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema()}))
    fp.chmod(0o600)
    print("QA_COBROS_V7_RESTORE_BASELINE=PASS",flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted(orig["columns"]),"Table set drift")
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="116","Unexpected history")
    require(scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{marker}'","V7 marker")=="1","V7 missing")
    require(schema()==orig["schema"],"Unapproved structural drift")
    for t,c in orig["columns"].items():
        actual=columns(t)
        require(([x for x in actual if x not in fields] if t=="FacturaPagos" else actual)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    actual=run("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud')","new columns")
    require(set(actual)=={"ClaveIdempotenciaHash\tvarchar(64)\tYES","HuellaSolicitud\tvarchar(64)\tYES"},"V7 fields differ")
    idx=run("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia' ORDER BY SEQ_IN_INDEX","V7 unique index")
    require(idx==["1:FacturaId:0","2:ClaveIdempotenciaHash:0"],"Unique key differs")
    check=scalar("SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='FacturaPagos' AND t.CONSTRAINT_NAME='CK_FacturaPagos_Idempotencia_Atomica'","payment constraint")
    normalize=lambda x: re.sub(r"[\s`()]","",x).lower()
    require(normalize(check)==normalize("YES:((`ClaveIdempotenciaHash` IS NULL AND `HuellaSolicitud` IS NULL) OR (`ClaveIdempotenciaHash` IS NOT NULL AND `HuellaSolicitud` IS NOT NULL AND CHAR_LENGTH(`ClaveIdempotenciaHash`) = 64 AND CHAR_LENGTH(`HuellaSolicitud`) = 64))"),"Constraint differs")
    require(scalar("SELECT COUNT(*) FROM FacturaPagos WHERE ClaveIdempotenciaHash IS NOT NULL OR HuellaSolicitud IS NOT NULL","historical key values")=="0","Historical payments changed")
    # Any historical fixture stays unchanged. Test the constraint only inside rollback.
    if int(scalar("SELECT COUNT(*) FROM FacturaPagos","payment fixture"))>0:
        provision_local_trigger_definers()
        require(run("START TRANSACTION; UPDATE FacturaPagos SET ClaveIdempotenciaHash=REPEAT('a',64),HuellaSolicitud=REPEAT('b',64) LIMIT 1; SELECT ROW_COUNT(); ROLLBACK;","valid pair")==["1"],"Valid pair not accepted")
        run("START TRANSACTION; UPDATE FacturaPagos SET ClaveIdempotenciaHash=REPEAT('a',64) LIMIT 1; ROLLBACK;","partial pair",expected=(3819,))
        require(fingerprint("FacturaPagos",orig["columns"]["FacturaPagos"])==orig["data"]["FacturaPagos"],"Rehearsal did not roll back")
        require(scalar("SELECT COUNT(*) FROM FacturaPagos WHERE ClaveIdempotenciaHash IS NOT NULL OR HuellaSolicitud IS NOT NULL","post rollback keys")=="0","Rehearsal left key")
        require(schema()==orig["schema"],"Trigger/schema changed during rehearsal")
        for t,c in orig["columns"].items():
            where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
            require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed after rollback "+t)
        print("QA_COBROS_V7_PHYSICAL_PAIR=PASS valid=accepted partial=rejected rollback=verified",flush=True)
    else:
        raise RuntimeError("No historical payment fixture; physical rehearsal cannot be certified")
    print("QA_COBROS_V7_EXACT_REHEARSAL=PASS history=116 historical_data=preserved iam=preserved other_constraints=preserved unique_key=verified",flush=True)
    print("QA_ORIGINAL_DB_WRITES=0",flush=True)
