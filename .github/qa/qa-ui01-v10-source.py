"""Read-only source verification for the authorized one-shot V10 QA migration."""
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
require(sys.argv[1:] in (["capture"],["verify"]),"Explicit read-only source verification")
require(all(os.environ.get(k)==v for k,v in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items()),"Source binding mismatch")
db="solqaryn_qa"
password=os.environ.get("DB_PASSWORD")
require(bool(password),"Source credential missing")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=password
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
require(scalar("SELECT DATABASE()","target DB")==db,"Wrong database")
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)","target user")=="solqaryn_qa_user","Wrong user")
require(scalar("SELECT VERSION()","target version").split("-")[0]=="8.4.11","Wrong MySQL version")

def quiet():
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB=DATABASE() AND ID<>CONNECTION_ID()","sessions")=="0","Concurrent QA sessions")
quiet()
import qa_v9_grants
qa_v9_grants.REQUIRED=frozenset(("SELECT","INSERT","UPDATE","ALTER","INDEX","CREATE","REFERENCES"))
grants=run("SHOW GRANTS FOR CURRENT_USER()","grants")
missing, violations=qa_v9_grants.assess(grants)
require(not missing and not violations,"QA V10 exact schema grants insufficient or overbroad")
grant_hash=hashlib.sha256(("\n".join(sorted(grants))+"\n").encode()).hexdigest()
folder=pathlib.Path(os.environ["RUNNER_TEMP"]) / "solqaryn-qa-oracle-backup"
require(grant_hash==(folder/"qa-source-grants.sha256").read_text().strip(),"Source IAM changed")
require(scalar("SELECT SHA2(CURRENT_USER(),256)","source identity")==(folder/"qa-source-definer.sha256").read_text().strip(),"Source identity changed")
require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
def columns(t):
    return run(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY ORDINAL_POSITION","columns "+t)
def names():
    return run("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME","tables")
def fingerprint(t,c,where=""):
    projection=", ".join(f"IF({q(x)} IS NULL,'N',CONCAT('V',HEX(CAST({q(x)} AS BINARY))))" for x in c)
    rows=run(f"SELECT {projection} FROM {q(t)} {where}","fingerprint "+t)
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]
# Only the intended V10 delta may differ; compare the remainder of the
# historical schema and every original row without printing business data.
marker = "20261201124500_QaCentroCostoOwnershipV10"
prior = "20261129200500_QaRegistroGaleriaV9"
fp = pathlib.Path(os.environ["RUNNER_TEMP"]) / "qa-centros-costo-v10-source-fingerprints.json"
localfp = pathlib.Path(os.environ["RUNNER_TEMP"]) / "qa-centros-costo-v10-fingerprints.json"
table = "CentrosCosto"
new_indexes = ("IX_CentrosCosto_EmpresaId", "IX_CentrosCosto_EmpresaId_SucursalId")
new_fks = ("FK_CentrosCosto_Empresas_EmpresaId", "FK_CentrosCosto_SucursalOwner")

def schema():
    queries = {
        "columns": "SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND NOT(TABLE_NAME='CentrosCosto' AND COLUMN_NAME IN ('EmpresaId','CodigoActivoUnico')) ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks": "SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL AND NOT(k.TABLE_NAME='CentrosCosto' AND k.CONSTRAINT_NAME IN ('FK_CentrosCosto_Empresas_EmpresaId','FK_CentrosCosto_SucursalOwner')) ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes": "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NOT(TABLE_NAME='CentrosCosto' AND INDEX_NAME IN ('IX_CentrosCosto_EmpresaId','IX_CentrosCosto_EmpresaId_SucursalId')) ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks": "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers": "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables": "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    }
    return {key: hashlib.sha256(("\n".join(run(sql,key))+"\n").encode()).hexdigest()
            for key,sql in queries.items()}

def history(mid):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{mid}'","migration marker")
def original_columns(t):
    return [c for c in columns(t) if t != table or c not in ("EmpresaId","CodigoActivoUnico")]
def owner_fingerprint(before):
    if before:
        sql = "SELECT c.Id,IF(c.Tipo=1,IFNULL(CAST(s.EmpresaId AS CHAR),'N'),'N') FROM CentrosCosto c LEFT JOIN Sucursales s ON s.Id=c.SucursalId"
    else:
        sql = "SELECT Id,IFNULL(CAST(EmpresaId AS CHAR),'N') FROM CentrosCosto"
    rows = run(sql,"owner mapping")
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]

require(history(prior)=="1","V9 missing")
require(len(names())==142,"Unexpected pre/post V10 table count")
if sys.argv[1]=="capture":
    require(history(marker)=="0" and "EmpresaId" not in columns(table),"V10 already applied or partial DDL")
    require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="118","Baseline history mismatch")
    orig = {t:original_columns(t) for t in names()}
    require("CodigoActivoUnico" in columns(table),"Old uniqueness key missing")
    require(scalar("SELECT COUNT(*) FROM CentrosCosto c LEFT JOIN Sucursales s ON s.Id=c.SucursalId WHERE c.Tipo=1 AND s.Id IS NULL","historical branch links")=="0","Orphan branch link")
    data = {t:fingerprint(t,c) for t,c in orig.items()}
    restored=json.loads(localfp.read_text())
    owner=owner_fingerprint(True)
    require(orig==restored["columns"] and data==restored["data"] and owner==restored["owner"],"Live source differs from restored backup; no DDL")
    current_schema=schema()
    require(current_schema==restored["schema"],"Live source schema differs from restored backup; no DDL")
    fp.write_text(json.dumps({"columns":orig,"data":data,"schema":current_schema,"owner":owner}))
    fp.chmod(0o600)
    quiet()
    print("QA_V10_SOURCE_BEFORE=PASS tables=142 history=118 backup_exact=YES",flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted(orig["columns"]),"Unexpected table set")
    require(history(marker)=="1" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="119","V10 history mismatch")
    require(schema()==orig["schema"],"Unapproved historical structural drift")
    for t,c in orig["columns"].items():
        require(original_columns(t)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    require(owner_fingerprint(False)==orig["owner"],"Historical owner mapping differs from deterministic branch relation")
    colrows=run("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME IN ('EmpresaId','CodigoActivoUnico') ORDER BY COLUMN_NAME","V10 columns")
    require(colrows==["CodigoActivoUnico:varchar(64):YES","EmpresaId:int:YES"],"V10 columns mismatch")
    expression=scalar("SELECT GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME='CodigoActivoUnico' AND EXTRA='STORED GENERATED'","V10 generated key").lower()
    require(all(x in expression for x in ("empresaid","legacy","eliminado","codigo","upper","trim","concat")),"V10 generated expression mismatch")
    require(scalar("SELECT COUNT(*) FROM CentrosCosto WHERE NOT(CodigoActivoUnico <=> IF(Eliminado=0,CONCAT(IF(EmpresaId IS NULL,'LEGACY',CONCAT('E:',EmpresaId)),':',UPPER(TRIM(Codigo))),NULL))","V10 generated key data")=="0","V10 generated key value mismatch")
    indexes=run("SELECT CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' ORDER BY INDEX_NAME,SEQ_IN_INDEX","V10 indexes")
    expected={"UX_CentrosCosto_Codigo_Activo:1:CodigoActivoUnico:0","IX_CentrosCosto_EmpresaId:1:EmpresaId:1","IX_CentrosCosto_EmpresaId_SucursalId:1:EmpresaId:1","IX_CentrosCosto_EmpresaId_SucursalId:2:SucursalId:1"}
    require(expected.issubset(set(indexes)),"V10 indexes mismatch")
    fks=run("SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='CentrosCosto' AND k.CONSTRAINT_NAME IN ('FK_CentrosCosto_Empresas_EmpresaId','FK_CentrosCosto_SucursalOwner') ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION","V10 foreign keys")
    require(set(x.replace(":NO ACTION",":RESTRICT") for x in fks)=={"FK_CentrosCosto_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT","FK_CentrosCosto_SucursalOwner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT","FK_CentrosCosto_SucursalOwner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT"},"V10 foreign keys mismatch")
    # Counts are from the immutable restored snapshot, not independent live reads.
    for line in run("SELECT CONCAT('QA_V10_OWNER_COUNTS:type=',Tipo,',rows=',COUNT(*),',unassigned=',SUM(EmpresaId IS NULL),',unassigned_active=',SUM(EmpresaId IS NULL AND Eliminado=0 AND Activo=1)) FROM CentrosCosto GROUP BY Tipo ORDER BY Tipo","V10 aggregate owner counts"):
        require(re.fullmatch(r"QA_V10_OWNER_COUNTS:type=[1-4],rows=[0-9]+,unassigned=[0-9]+,unassigned_active=[0-9]+",line) is not None,"Unexpected owner counts format")
        print(line,flush=True)
    quiet()
    print("QA_V10_SOURCE_AFTER=PASS tables=142 history=119 historical_data=preserved deterministic_owners=verified other_schema=preserved iam=unchanged",flush=True)
