"""Exact V8 branch gallery migration rehearsal; read-only live QA parity."""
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

require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1","QA one-shot only")
require(sys.argv[1:] in (["before"],["after"]),"Explicit verification mode")
require(all(os.environ.get(k)==v for k,v in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items()),"Source binding mismatch")
db="solqaryn_qa"
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=os.environ["DB_PASSWORD"]
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--init-command=SET SESSION TRANSACTION READ ONLY","--connect-timeout=12","-h",os.environ["DB_HOST"],"-P","14402","-u","solqaryn_qa_user","--batch","--raw","--skip-column-names",db]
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
require(scalar("SELECT DATABASE()","database")==db,"Wrong database")
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)","user")=="solqaryn_qa_user","Wrong user")
require(re.fullmatch(r"8\.4\.11(?:-.*)?",scalar("SELECT VERSION()","version")) is not None,"Wrong version")
def quiet():
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB=DATABASE() AND ID<>CONNECTION_ID()","sessions")=="0","Concurrent sessions")
quiet()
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
        "columns":"SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'SucursalesGalerias' ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks":"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME<>'SucursalesGalerias' AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes":"SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'SucursalesGalerias' AND NOT(TABLE_NAME='Sucursales' AND INDEX_NAME='UX_Sucursales_EmpresaId_Id') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks":"SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND t.TABLE_NAME<>'SucursalesGalerias' ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers":"SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables":"SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME<>'SucursalesGalerias' ORDER BY TABLE_NAME"
    }.items():
        result[label]=hashlib.sha256(("\n".join(run(sql,label))+"\n").encode()).hexdigest()
    return result

marker="20261129152000_QaSucursalGaleriaV8"
prior="20261128211500_QaFacturaPagoIdempotenciaV7"
table="SucursalesGalerias"
index="UX_Sucursales_EmpresaId_Id"
fp=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-sucursal-galeria-v8-fingerprints.json"
require(scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{prior}'","V7 marker")=="1","V7 missing")
def history(id):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{id}'","migration marker")
def index_rows(t,i):
    return run(f"SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND INDEX_NAME='{i}' ORDER BY SEQ_IN_INDEX","index contract")
before=sys.argv[1]=="before"
orig=json.loads(fp.read_text())
require(names()==sorted(orig["columns"] if before else [*orig["columns"],table]),"Table set drift")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")==("116" if before else "117"),"History drift")
require(history(marker)==("0" if before else "1"),"V8 marker mismatch")
require(schema()==orig["schema"],"Historical schema drift")
for t,c in orig["columns"].items():
    require(columns(t)==c,"Historical columns changed "+t)
    where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" and not before else ""
    require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
grant_hash=hashlib.sha256(("\n".join(sorted(run("SHOW GRANTS FOR CURRENT_USER()","grants")))+"\n").encode()).hexdigest()
# Compare the fresh backup's grant hash (shell sort and newline).
require(grant_hash==(pathlib.Path(os.environ["RUNNER_TEMP"])/"solqaryn-qa-oracle-backup"/"qa-source-grants.sha256").read_text().strip(),"Source grants changed")
if before:
    require(not index_rows("Sucursales",index),"V8 index already exists")
else:
    require(scalar("SELECT COUNT(*) FROM SucursalesGalerias","gallery rows")=="0","Unexpected gallery rows")
    require(index_rows("Sucursales",index)==["1:EmpresaId:0","2:Id:0"],"Owner index differs")
    expected=json.loads((pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-v8-local-physical.json").read_text())
    for label,sql in expected["queries"].items():
        require(run(sql,label)==expected["values"][label],"V8 physical mismatch "+label)
quiet()
print("QA_SUCURSAL_V8_SOURCE_"+("BEFORE" if before else "AFTER")+"=PASS",flush=True)
