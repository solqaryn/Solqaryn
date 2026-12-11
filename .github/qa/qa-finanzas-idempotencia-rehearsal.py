"""Exact finance idempotency migration rehearsal; exclusively disposable loopback MySQL."""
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

require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REF")=="refs/heads/qa","QA-only rehearsal")
require(sys.argv[1:] in (["capture"],["verify"]),"Explicit local-only target required")
db="solqaryn_qa_restore_ephemeral"
password=os.environ.get("LOCAL_MYSQL_PASSWORD")
require(password=="solqaryn-ci-qa-disposable-only","Disposable credential required")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=password
args=["mysql","--protocol=TCP","--default-character-set=utf8mb4","--binary-as-hex=OFF","--connect-timeout=12","-h","127.0.0.1","-P","3306","-u","root","--batch","--raw","--skip-column-names",db]
def run_bytes(sql, label, expected=None):
    # MySQL metadata can carry binary defaults or historical non-UTF8 bytes.
    # Keep exact output for hashes, and parse only explicit text contracts.
    p=subprocess.run(args,input=sql.encode("utf-8"),capture_output=True,env=env,timeout=90)
    if expected is not None:
        m=re.search(rb"ERROR ([0-9]+)",p.stderr)
        require(p.returncode!=0 and m and int(m.group(1)) in expected,label+": expected rejection not observed")
        return b""
    if p.returncode:
        m=re.search(rb"ERROR ([0-9]+)",p.stderr)
        raise RuntimeError(label+": SQL error "+(m.group(1).decode("ascii") if m else "unknown"))
    return p.stdout
def run(sql,label,expected=None):
    return run_bytes(sql,label,expected).decode("utf-8",errors="strict").splitlines()
def raw_digest(raw):
    return hashlib.sha256(raw).hexdigest()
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
require(scalar("SELECT VERSION()","target version").split("-")[0]=="8.4.11","Wrong MySQL version")

require(not any(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","BACKUP_PASSPHRASE")), "Live credentials must be removed")
require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
# Exercise actual binary metadata transport without decoding or lossy replacement.
probe=run_bytes("SELECT UNHEX('F3FF00')","binary metadata transport")
require(probe==b"\xf3\xff\x00\n","Exact binary metadata transport mismatch")
require(raw_digest(probe)!=raw_digest(b"\xef\xbf\xbd\xef\xbf\xbd\x00\n"),"Lossy metadata hashing")
print("QA_LOTE22_BINARY_METADATA=PASS",flush=True)
def columns(t):
    return run(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY ORDINAL_POSITION","columns "+t)
def names():
    return run("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME","tables")
def fingerprint(t,c,where=""):
    projection=", ".join(f"IF({q(x)} IS NULL,'N',CONCAT('V',HEX(CAST({q(x)} AS BINARY))))" for x in c)
    rows=run(f"SELECT {projection} FROM {q(t)} {where}","fingerprint "+t)
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]

marker="20261211010000_QaFinanzasIdempotencia"
prior="20261201124500_QaCentroCostoOwnershipV10"
fp=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-finanzas-idempotencia-fingerprints.json"
tables={"MovimientosFinancieros":("CreadoPorUsuarioId","UX_MovFin_Empresa_Usuario_Clave","CK_MovFin_Idempotencia_Atomica"),"RevisionesFinancieras":("RevisadoPorUsuarioId","UX_RevFin_Empresa_Usuario_Clave","CK_RevFin_Idempotencia_Atomica")}
newcols={"ClaveIdempotenciaHash","HuellaSolicitud"}
def schema():
    queries = {
        "columns": "SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND NOT(TABLE_NAME IN ('MovimientosFinancieros','RevisionesFinancieras') AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud')) ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks": "SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes": "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NOT((TABLE_NAME='MovimientosFinancieros' AND INDEX_NAME='UX_MovFin_Empresa_Usuario_Clave') OR (TABLE_NAME='RevisionesFinancieras' AND INDEX_NAME='UX_RevFin_Empresa_Usuario_Clave')) ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks": "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND t.CONSTRAINT_NAME NOT IN ('CK_MovFin_Idempotencia_Atomica','CK_RevFin_Idempotencia_Atomica') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers": "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables": "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    }
    return {key: raw_digest(run_bytes(sql,key)) for key,sql in queries.items()}

def history(mid):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{mid}'","migration marker")

def original_columns(t):
    return [c for c in columns(t) if not (t in tables and c in newcols)]
require(len(names())==142 and history(prior)=="1","V10 baseline missing")
if sys.argv[1]=="capture":
    require(history(marker)=="0" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="119","Baseline history mismatch")
    for t in tables:
        require(not(set(columns(t)) & newcols),"Partial migration detected")
    orig={t:columns(t) for t in names()}
    fp.write_text(json.dumps({"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema()}))
    fp.chmod(0o600)
    print("QA_LOTE22_RESTORED_BASELINE=PASS tables=142 history=119",flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted(orig["columns"]),"Table set changed")
    require(history(marker)=="1" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="120","Migration history mismatch")
    require(schema()==orig["schema"],"Unapproved structural drift")
    for t,c in orig["columns"].items():
        require(original_columns(t)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    for t,(user,index,check) in tables.items():
        require(set(columns(t))==set(orig["columns"][t])|newcols,"Unexpected columns")
        cs=run(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud') ORDER BY COLUMN_NAME","new columns")
        require(cs==["ClaveIdempotenciaHash:varchar(64):YES","HuellaSolicitud:varchar(64):YES"],"Column contract")
        ix=run(f"SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND INDEX_NAME='{index}' ORDER BY SEQ_IN_INDEX","unique index")
        require(ix==["1:EmpresaId:0","2:"+user+":0","3:ClaveIdempotenciaHash:0"],"Index contract")
        require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND CONSTRAINT_NAME='{check}' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'","enforced check")=="1","Missing check")
        require(scalar(f"SELECT COUNT(*) FROM {q(t)} WHERE ClaveIdempotenciaHash IS NOT NULL OR HuellaSolicitud IS NOT NULL","historical values")=="0","Legacy values changed")
    print("QA_LOTE22_EXACT_REHEARSAL=PASS tables=142 history=120 historical_data=preserved unique_indexes=2 enforced_checks=2",flush=True)
    print("QA_ORIGINAL_DB_WRITES=0",flush=True)
