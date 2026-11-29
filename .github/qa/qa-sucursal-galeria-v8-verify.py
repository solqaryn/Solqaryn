"""Exact V8 branch gallery migration rehearsal; exclusively disposable loopback MySQL."""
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
require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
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
if sys.argv[1]=="capture":
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="116","Baseline history mismatch")
    require(history(marker)=="0" and table not in names() and not index_rows("Sucursales",index),"V8 objects already present")
    orig={t:columns(t) for t in names()}
    require(len(orig)==138,"Baseline table count mismatch")
    fp.write_text(json.dumps({"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema()}))
    fp.chmod(0o600)
    print("QA_SUCURSAL_V8_RESTORE_BASELINE=PASS",flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted([*orig["columns"],table]),"Unexpected table set")
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="117" and history(marker)=="1","V8 history mismatch")
    require(schema()==orig["schema"],"Unapproved historical structural drift")
    for t,c in orig["columns"].items():
        require(columns(t)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    actual=run("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias' ORDER BY COLUMN_NAME","V8 columns")
    require(actual==["EmpresaId:int:NO","ImagenesJson:longtext:NO","PendientesRetiroJson:longtext:NO","SucursalId:int:NO","Version:varchar(32):NO"],"V8 columns differ")
    require(index_rows("Sucursales",index)==["1:EmpresaId:0","2:Id:0"],"Owner unique index differs")
    require(index_rows(table,"PRIMARY")==["1:EmpresaId:0","2:SucursalId:0"],"Gallery primary key differs")
    require(index_rows(table,"IX_SucursalesGalerias_SucursalId")==["1:SucursalId:1"],"Sucursal index differs")
    fks=run("SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='SucursalesGalerias' AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION","V8 foreign keys")
    fks=[s.removesuffix(":NO ACTION")+":RESTRICT" if s.endswith(":NO ACTION") else s for s in fks]
    require(set(fks)=={
        "FK_SucursalesGalerias_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT",
        "FK_SucursalesGalerias_Owner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT",
        "FK_SucursalesGalerias_Owner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT",
        "FK_SucursalesGalerias_Sucursales_SucursalId:1:SucursalId:Sucursales:Id:RESTRICT:RESTRICT"
    } and len(fks)==4,"V8 foreign keys differ")
    # MySQL rewrites CHECK expressions when storing them in the data dictionary.
    # Compare with an independently defined reference on the SAME local server,
    # instead of stripping tokens from the expression (which can hide differences).
    def read_check(t, constraint):
        return scalar(f"SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='{t}' AND t.CONSTRAINT_NAME='{constraint}' AND t.CONSTRAINT_TYPE='CHECK'","V8 check "+t)
    check=read_check(table,"CK_SucursalesGalerias_Estado")
    reference="qa_v8_check_reference"
    require(reference not in names(),"Reference fixture already exists")
    run("""CREATE TABLE `qa_v8_check_reference` (
        `Version` varchar(32) NOT NULL,
        `ImagenesJson` longtext NOT NULL,
        `PendientesRetiroJson` longtext NOT NULL,
        CONSTRAINT `CK_qa_v8_check_reference` CHECK (CHAR_LENGTH(`Version`) = 32 AND JSON_VALID(`ImagenesJson`) AND JSON_TYPE(`ImagenesJson`) = 'ARRAY' AND JSON_LENGTH(`ImagenesJson`) <= 5 AND JSON_VALID(`PendientesRetiroJson`) AND JSON_TYPE(`PendientesRetiroJson`) = 'ARRAY' AND JSON_LENGTH(`PendientesRetiroJson`) <= 50)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;""","Create disposable reference CHECK")
    try:
        expected=read_check(reference,"CK_qa_v8_check_reference")
        require(check.startswith("YES:") and expected.startswith("YES:"),"V8 CHECK not enforced")
        if check!=expected:
            # Schema-only metadata, no rows or credentials.
            print("V8 CHECK actual:",repr(check),flush=True)
            print("V8 CHECK expected:",repr(expected),flush=True)
        require(check==expected,"V8 CHECK differs from canonical reference")
    finally:
        run("DROP TABLE `qa_v8_check_reference`;","Remove disposable reference CHECK")
    require(names()==sorted([*orig["columns"],table]) and schema()==orig["schema"],"Reference fixture cleanup/schema drift")
    print("QA_SUCURSAL_V8_CHECK_CANONICAL=PASS",flush=True)
    require(scalar("SELECT ENGINE FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias'","V8 engine")=="InnoDB","Wrong storage engine")
    require(scalar("SELECT COUNT(*) FROM SucursalesGalerias","Initial gallery rows")=="0","Unexpected gallery data/backfill")
    print("QA_SUCURSAL_V8_EXACT_REHEARSAL=PASS history=117 tables=139 historical_data=preserved other_constraints=preserved owner_fk=verified",flush=True)
    print("QA_ORIGINAL_DB_WRITES=0",flush=True)
