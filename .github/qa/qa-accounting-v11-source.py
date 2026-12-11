"""Read-only QA source verification of the exact one-shot V11 accounting migration."""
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
require(os.environ.get("GITHUB_WORKFLOW")=="QA - V11 aplicacion coordinada unica","Exact workflow required")
require(sys.argv[1:] in (["capture"],["verify"]),"Explicit read-only source verification")
binding={"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}
require(all(os.environ.get(k)==v for k,v in binding.items()),"Source binding mismatch")
db=binding["DB_NAME"]
password=os.environ.get("DB_PASSWORD")
require(bool(password),"Source credential missing")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=password
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--init-command=SET SESSION TRANSACTION READ ONLY","--connect-timeout=12","-h",binding["DB_HOST"],"-P",binding["DB_PORT"],"-u",binding["DB_USER"],"--batch","--raw","--skip-column-names",db]
def run(sql, label, expected=None):
    require(sql.lstrip().upper().startswith(("SELECT ","SHOW GRANTS ")),"Non-read-only verification query")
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
missing,violations=qa_v9_grants.assess(grants)
require(not missing and not violations,"QA schema grants insufficient or overbroad")
folder=pathlib.Path(os.environ["RUNNER_TEMP"])/"solqaryn-qa-oracle-backup"
grant_hash=hashlib.sha256(("\n".join(sorted(grants))+"\n").encode()).hexdigest()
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

marker = "20261210190000_QaAccountingOwnershipV11"
prior = "20261201124500_QaCentroCostoOwnershipV10"
fp = pathlib.Path(os.environ["RUNNER_TEMP"]) / "qa-accounting-v11-fingerprints.json"
owned = ("CuentasContables","PeriodosContables","AsientosContables","AsientoDetalles","ConfiguracionesContables")
natural = {
    "CuentasContables": ("UX_CuentasContables_Codigo", ["Codigo"]),
    "PeriodosContables": ("UX_PeriodosContables_Rango", ["FechaInicio","FechaFin"]),
    "AsientosContables": ("UX_AsientosContables_Numero", ["Numero"]),
    "ConfiguracionesContables": ("UX_ConfiguracionesContables_Evento", ["Evento"]),
}
edges = (
    ("CuentasContables","CuentaPadreId","CuentasContables","RESTRICT"),
    ("AsientoDetalles","AsientoContableId","AsientosContables","CASCADE"),
    ("AsientoDetalles","CuentaContableId","CuentasContables","RESTRICT"),
    ("ConfiguracionesContables","CuentaDebeId","CuentasContables","RESTRICT"),
    ("ConfiguracionesContables","CuentaHaberId","CuentasContables","RESTRICT"),
)
def literal(s):
    require(re.fullmatch(r"[A-Za-z0-9_]+",s) is not None,"Invalid SQL constant")
    return "'"+s+"'"
def literals(values):
    return ",".join(literal(s) for s in values)
def history(mid):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId={literal(mid)}","migration marker")
def original_columns(t):
    return [c for c in columns(t) if t not in owned or c not in ("EmpresaId","EmpresaUnicidad")]
def schema():
    table_filter = "TABLE_NAME IN ("+literals(owned)+")"
    natural_indexes = [v[0] for v in natural.values()]
    indexes = natural_indexes + ["UX_QACT_"+t+"_OwnerId" for t in owned] + [f"IX_QAC11_{i:02}" for i in range(1,6)]
    fks = ["FK_QACT_"+t+"_Empresa" for t in owned] + [f"FK_QAC11_{i:02}" for i in range(1,6)]
    queries = {
        "columns": "SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND NOT("+table_filter+" AND COLUMN_NAME IN ('EmpresaId','EmpresaUnicidad')) ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks": "SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL AND NOT(k.TABLE_NAME IN ("+literals(owned)+") AND k.CONSTRAINT_NAME IN ("+literals(fks)+")) ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes": "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NOT("+table_filter+" AND INDEX_NAME IN ("+literals(indexes)+")) ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks": "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers": "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables": "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    }
    return {k:hashlib.sha256(("\n".join(run(v,k))+"\n").encode()).hexdigest() for k,v in queries.items()}

def verify_index(t,index,fields,unique):
    rows=run(f"SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={literal(t)} AND INDEX_NAME={literal(index)} ORDER BY SEQ_IN_INDEX","index "+t)
    require(rows==[f"{i+1}:{c}:{0 if unique else 1}" for i,c in enumerate(fields)],"Index mismatch "+t+"."+index)

def verify_fk(t,fk,fields,parent,principal,delete):
    sql=f"""SELECT CONCAT(k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE)
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
        ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
        WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME={literal(t)} AND k.CONSTRAINT_NAME={literal(fk)}
        ORDER BY k.ORDINAL_POSITION"""
    rows=[v.replace(":NO ACTION",":RESTRICT") for v in run(sql,"FK "+t)]
    require(rows==[f"{i+1}:{c}:{parent}:{principal[i]}:{delete}:RESTRICT" for i,c in enumerate(fields)],"FK mismatch "+t+"."+fk)

require(len(names())==142 and history(prior)=="1","V10 restored baseline missing")
if sys.argv[1]=="capture":
    require(history(marker)=="0" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="119","Unexpected baseline history")
    for t in owned:
        require("EmpresaId" not in columns(t) and "EmpresaUnicidad" not in columns(t),"Unexpected existing ownership "+t)
    for t,(index,fields) in natural.items():
        verify_index(t,index,fields,True)
    orig={t:columns(t) for t in names()}
    local=json.loads(fp.read_text())
    current={"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema()}
    require(current==local,"Source differs from verified restored backup")
    require(all(current["data"][t][0]==0 for t in owned),"Historical accounting no longer empty")
    quiet()
    print("QA_V11_SOURCE_BEFORE=PASS tables=142 history=119 backup_exact=YES",flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted(orig["columns"]),"Table set drift")
    require(history(marker)=="1" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="120","V11 history mismatch")
    require(schema()==orig["schema"],"Unapproved historical schema drift")
    for t,c in orig["columns"].items():
        require(original_columns(t)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>{literal(marker)}" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    legacy_total=0
    for t in owned:
        expected=["EmpresaId:int:YES"]+([] if t not in natural else ["EmpresaUnicidad:int:NO"])
        actual=run(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={literal(t)} AND COLUMN_NAME IN ('EmpresaId','EmpresaUnicidad') ORDER BY COLUMN_NAME","ownership columns "+t)
        require(actual==expected,"V11 ownership columns mismatch "+t)
        require(scalar("SELECT COUNT(*) FROM "+q(t)+" WHERE EmpresaId IS NOT NULL","no inferred owners")=="0","Unexpected historical owner "+t)
        verify_index(t,"UX_QACT_"+t+"_OwnerId",["EmpresaId","Id"],True)
        verify_fk(t,"FK_QACT_"+t+"_Empresa",["EmpresaId"],"Empresas",["Id"],"RESTRICT")
        legacy_total+=orig["data"][t][0]
        print(f"QA_V11_HISTORICAL_ROWS table={t} rows={orig['data'][t][0]} owner_unassigned={orig['data'][t][0]}",flush=True)
    for t,(index,fields) in natural.items():
        expr=scalar(f"SELECT GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={literal(t)} AND COLUMN_NAME='EmpresaUnicidad' AND EXTRA='STORED GENERATED'","scope expression")
        require(re.sub(r"[\s\x60]","",expr).lower()=="coalesce(empresaid,0)","Computed scope mismatch "+t)
        require(scalar("SELECT COUNT(*) FROM "+q(t)+" WHERE NOT(EmpresaUnicidad <=> COALESCE(EmpresaId,0))","scope values")=="0","Computed data mismatch "+t)
        verify_index(t,index,["EmpresaUnicidad"]+fields,True)
    for i,(t,col,parent,delete) in enumerate(edges,1):
        verify_index(t,f"IX_QAC11_{i:02}",["EmpresaId",col],False)
        verify_fk(t,f"FK_QAC11_{i:02}",["EmpresaId",col],parent,["EmpresaId","Id"],delete)
    print(f"QA_V11_HISTORICAL_OWNERS_UNRESOLVED={legacy_total}",flush=True)
    legacy_docs=scalar("SELECT COUNT(*) FROM CompraDocumentos WHERE Eliminado=0 AND Url NOT LIKE 'private:v1:%'","historical document count")
    require(legacy_docs.isdecimal(),"Invalid document count")
    print("QA_LOTE21_LEGACY_DOCUMENTS="+legacy_docs,flush=True)
    require(legacy_total==0,"Historical accounting unexpectedly populated")
    quiet()
    print("QA_V11_SOURCE_AFTER=PASS tables=142 history=120 historical_data=preserved iam=unchanged",flush=True)
    print("QA_V11_SOURCE_READONLY_VERIFIER_WRITES=0",flush=True)
