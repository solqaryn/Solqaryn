"""V9 one-shot: read-only source parity and exact local physical contract."""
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
require(os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1","QA one-shot only")
require(sys.argv[1:] in (["preflight"],["local-contract"],["before"],["after"]),"Explicit verification mode")
mode=sys.argv[1]
local=mode=="local-contract"
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
if local:
    require(not any(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","BACKUP_PASSPHRASE")),"Live credentials must be removed")
    db="solqaryn_qa_restore_ephemeral"
    password=os.environ.get("LOCAL_MYSQL_PASSWORD")
    require(password=="solqaryn-ci-qa-disposable-only","Disposable credential required")
    args=["mysql","--protocol=TCP","--connect-timeout=12","-h","127.0.0.1","-P","3306","-u","root","--batch","--raw","--skip-column-names",db]
else:
    require(all(os.environ.get(k)==v for k,v in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items()),"Source binding mismatch")
    db="solqaryn_qa"
    password=os.environ["DB_PASSWORD"]
    require(bool(password),"Source credential missing")
    args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--init-command=SET SESSION TRANSACTION READ ONLY","--connect-timeout=12","-h",os.environ["DB_HOST"],"-P","14402","-u","solqaryn_qa_user","--batch","--raw","--skip-column-names",db]
env["MYSQL_PWD"]=password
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
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)","target user")==("root" if local else "solqaryn_qa_user"),"Wrong user")
require(scalar("SELECT VERSION()","target version").split("-")[0]=="8.4.11","Wrong MySQL version")

if not local:
    def quiet():
        require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB=DATABASE() AND ID<>CONNECTION_ID()","sessions")=="0","Concurrent QA sessions")
    quiet()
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
        "columns":"SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME NOT IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks":"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME NOT IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes":"SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME NOT IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks":"SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND t.TABLE_NAME NOT IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers":"SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME NOT IN ('TR_AlmacenesGalerias_Owner_BI','TR_AlmacenesGalerias_Owner_BU','TR_UbicacionesAlmacenGalerias_Owner_BI','TR_UbicacionesAlmacenGalerias_Owner_BU','TR_ProveedoresGalerias_Owner_BI','TR_ProveedoresGalerias_Owner_BU','TR_Sucursales_GaleriasOwner_BU','TR_Almacenes_GaleriasOwner_BU','TR_UbicacionesAlmacen_GaleriasOwner_BU') ORDER BY TRIGGER_NAME",
        "tables":"SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME NOT IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME"
    }.items():
        result[label]=hashlib.sha256(("\n".join(run(sql,label))+"\n").encode()).hexdigest()
    return result


marker="20261129200500_QaRegistroGaleriaV9"
prior="20261129152000_QaSucursalGaleriaV8"
folder=pathlib.Path(os.environ["RUNNER_TEMP"])
specs=["AlmacenesGalerias","UbicacionesAlmacenGalerias","ProveedoresGalerias"]
triggers=["TR_AlmacenesGalerias_Owner_BI","TR_AlmacenesGalerias_Owner_BU","TR_UbicacionesAlmacenGalerias_Owner_BI","TR_UbicacionesAlmacenGalerias_Owner_BU","TR_ProveedoresGalerias_Owner_BI","TR_ProveedoresGalerias_Owner_BU","TR_Sucursales_GaleriasOwner_BU","TR_Almacenes_GaleriasOwner_BU","TR_UbicacionesAlmacen_GaleriasOwner_BU"]
def history(id):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{id}'","marker")
require(history(prior)=="1","V8 marker missing")

def grants():
    return run("SHOW GRANTS FOR CURRENT_USER()","grants")
def permissions():
    # Direct global/schema privileges only; do not change IAM or infer role grants.
    privileges=set()
    for line in grants():
        m=re.match(r"^GRANT (.+?) ON (.+?) TO ",line,re.IGNORECASE)
        if m and m.group(2).replace(chr(96),"") in ("*.*","solqaryn_qa.*"):
            privileges.update(p.strip().upper() for p in m.group(1).split(","))
    require("ALL PRIVILEGES" in privileges or {"SELECT","INSERT","UPDATE","CREATE","REFERENCES","TRIGGER"}.issubset(privileges),"QA grants insufficient for exact V9 DDL")
    require(scalar("SELECT IF(@@GLOBAL.log_bin=0 OR @@GLOBAL.log_bin_trust_function_creators=1,1,0)","binary log permissions")=="1","Trigger creation binary log restriction")
    print("QA_V9_TRIGGER_PRIVILEGES=PASS",flush=True)
def check_absent():
    require(history(marker)=="0" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="117","V9 history precondition")
    require(len(names())==139 and not set(specs).intersection(names()),"Partial V9 table objects")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('TR_AlmacenesGalerias_Owner_BI','TR_AlmacenesGalerias_Owner_BU','TR_UbicacionesAlmacenGalerias_Owner_BI','TR_UbicacionesAlmacenGalerias_Owner_BU','TR_ProveedoresGalerias_Owner_BI','TR_ProveedoresGalerias_Owner_BU','TR_Sucursales_GaleriasOwner_BU','TR_Almacenes_GaleriasOwner_BU','TR_UbicacionesAlmacen_GaleriasOwner_BU')","triggers")=="0","Partial V9 triggers")
queries={
    "columns":"SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME,ORDINAL_POSITION",
    "indexes":"SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
    "fks":"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
    "checks":"SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND t.TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
    "tables":"SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias') ORDER BY TABLE_NAME",
    "triggers":"SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_ORDER,HEX(ACTION_STATEMENT) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('TR_AlmacenesGalerias_Owner_BI','TR_AlmacenesGalerias_Owner_BU','TR_UbicacionesAlmacenGalerias_Owner_BI','TR_UbicacionesAlmacenGalerias_Owner_BU','TR_ProveedoresGalerias_Owner_BI','TR_ProveedoresGalerias_Owner_BU','TR_Sucursales_GaleriasOwner_BU','TR_Almacenes_GaleriasOwner_BU','TR_UbicacionesAlmacen_GaleriasOwner_BU') ORDER BY TRIGGER_NAME"
}
def physical():
    result={k:run(sql,k) for k,sql in queries.items()}
    require(len(result["columns"])==15 and len(result["tables"])==3 and len(result["triggers"])==9 and len(result["checks"])==3 and len(result["fks"])==8 and len(result["indexes"])==9,"V9 physical object count mismatch")
    return result
contract=folder/"qa-v9-local-contract.json"
if mode=="preflight":
    check_absent()
    permissions()
    quiet()
    print("QA_V9_SOURCE_PREFLIGHT=PASS",flush=True)
    sys.exit(0)
if local:
    require(history(marker)=="1" and len(names())==142,"Local V9 missing")
    contract.write_text(json.dumps(physical()))
    contract.chmod(0o600)
    print("QA_V9_LOCAL_PHYSICAL_CONTRACT=PASS",flush=True)
    sys.exit(0)
before=mode=="before"
if before:
    check_absent()
    permissions()
orig=json.loads((folder/"qa-registro-galeria-v9-fingerprints.json").read_text())
require(names()==sorted(orig["columns"] if before else [*orig["columns"],*specs]),"Table set drift")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")==("117" if before else "118"),"History drift")
require(history(marker)==("0" if before else "1"),"V9 marker mismatch")
require(schema()==orig["schema"],"Historical schema drift")
for t,c in orig["columns"].items():
    require(columns(t)==c,"Historical columns changed "+t)
    where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" and not before else ""
    require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
grant_hash=hashlib.sha256(("\n".join(sorted(grants()))+"\n").encode()).hexdigest()
require(grant_hash==(folder/"solqaryn-qa-oracle-backup"/"qa-source-grants.sha256").read_text().strip(),"Source grants changed")
if not before:
    require(physical()==json.loads(contract.read_text()),"Live physical V9 differs from exact rehearsal")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('TR_AlmacenesGalerias_Owner_BI','TR_AlmacenesGalerias_Owner_BU','TR_UbicacionesAlmacenGalerias_Owner_BI','TR_UbicacionesAlmacenGalerias_Owner_BU','TR_ProveedoresGalerias_Owner_BI','TR_ProveedoresGalerias_Owner_BU','TR_Sucursales_GaleriasOwner_BU','TR_Almacenes_GaleriasOwner_BU','TR_UbicacionesAlmacen_GaleriasOwner_BU') AND DEFINER=CURRENT_USER()","trigger definers")=="9","Unexpected V9 definer")
    for t in specs:
        require(scalar("SELECT COUNT(*) FROM "+q(t),"gallery rows")=="0","Unexpected V9 gallery data")
quiet()
print("QA_REGISTRO_V9_SOURCE_"+("BEFORE" if before else "AFTER")+"=PASS",flush=True)
