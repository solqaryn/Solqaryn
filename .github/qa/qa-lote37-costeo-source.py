"""Read-only source comparison with the freshly restored costeo backup; no DDL here."""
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
require(os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 37 cierre integral" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1","One-shot QA workflow required")
require(sys.argv[1:] in (["before"],["after"]),"Explicit source readback phase")
binding={"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}
require(all(os.environ.get(k)==v for k,v in binding.items()),"Source QA binding")
db=binding["DB_NAME"]
password=os.environ.get("DB_PASSWORD")
require(bool(password),"QA credential required")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=password
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--init-command=SET SESSION TRANSACTION READ ONLY","--connect-timeout=12","-h",binding["DB_HOST"],"-P",binding["DB_PORT"],"-u",binding["DB_USER"],"--batch","--raw","--skip-column-names",db]
def run(sql, label, expected=None):
    require(sql.lstrip().upper().startswith(("SELECT ","SHOW GRANTS ")),"Read-only source verifier")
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

import qa_v9_grants
qa_v9_grants.REQUIRED=frozenset(("SELECT","INSERT","ALTER","INDEX","REFERENCES","UPDATE","DELETE"))
grants=run("SHOW GRANTS FOR CURRENT_USER()","source IAM")
missing,violations=qa_v9_grants.assess(grants)
require(not missing and not violations,"QA least privilege mismatch")
folder=pathlib.Path(os.environ["RUNNER_TEMP"])/"solqaryn-qa-oracle-backup"
require(hashlib.sha256(("\n".join(sorted(grants))+"\n").encode()).hexdigest()==(folder/"qa-source-grants.sha256").read_text().strip(),"IAM changed")
require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
def columns(t):
    return run(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY ORDINAL_POSITION","columns "+t)
def names():
    return run("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME","tables")
def fingerprint(t,c,where=""):
    projection=", ".join(f"IF({q(x)} IS NULL,'N',CONCAT('V',HEX(CAST({q(x)} AS BINARY))))" for x in c)
    rows=run(f"SELECT {projection} FROM {q(t)} {where}","fingerprint "+t)
    return [len(rows),hashlib.sha256(("\n".join(sorted(rows))+"\n").encode()).hexdigest()]


marker="20261214140000_QaCosteoOwnership"
table="PoliticasCosteoInventario"
data=json.loads(pathlib.Path(os.environ["RUNNER_TEMP"],"qa-costeo-before.json").read_text())
before=sys.argv[1]=="before"
require(names()==data["tables"] and len(data["tables"])==142,"QA topology changed")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='"+marker+"'","migration marker")==("0" if before else "1"),"Migration state mismatch")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")==("121" if before else "122"),"Unexpected migration history")
# No writer may be active when applying; never kill sessions or remove grants.
if before:
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB=DATABASE() AND ID<>CONNECTION_ID() AND COMMAND<>'Sleep'","active sessions")=="0","Concurrent QA operation")
for t in data["tables"]:
    actual=columns(t)
    if t==table and not before:
        require(set(actual)-set(data["columns"][t])=={"EmpresaId","EmpresaVigenteId"},"New column mismatch")
        actual=[x for x in actual if x not in ("EmpresaId","EmpresaVigenteId")]
    require(actual==data["columns"][t],"Unexpected source columns "+t)
    where="WHERE MigrationId<>'"+marker+"'" if t=="__EFMigrationsHistory" and not before else ""
    if fingerprint(t,actual,where)!=data["data"][t]:
        if before:
            print("QA_COSTEO_BACKUP_DATA_DRIFT="+t,flush=True)
            raise SystemExit(42)
        raise RuntimeError("Source data differs from verified backup "+t)
if before:
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB=DATABASE() AND ID<>CONNECTION_ID() AND COMMAND<>'Sleep'","active sessions final")=="0","Concurrent QA operation")
    print("QA_COSTEO_SOURCE_BEFORE=PASS tables=142 history=121 backup_exact=YES",flush=True)
else:
    require(scalar("SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId IS NOT NULL OR EmpresaVigenteId IS NOT NULL","historical owner")=="0","Legacy reassignment")
    require(run("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME='UX_PoliticasCosteo_EmpresaId_Vigente' ORDER BY SEQ_IN_INDEX","active unique")==["1:EmpresaVigenteId:0"],"Current uniqueness")
    require(run("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME='UX_QACT_PoliticasCosteoInventario_OwnerId' ORDER BY SEQ_IN_INDEX","owner unique")==["1:EmpresaId:0","2:Id:0"],"Owner key")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='FK_QACT_PoliticasCosteoInventario_Empresa' AND COLUMN_NAME='EmpresaId' AND REFERENCED_TABLE_NAME='Empresas' AND REFERENCED_COLUMN_NAME='Id'","owner FK")=="1","Owner FK")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='CK_PoliticasCosteo_Ambito' AND ENFORCED='YES'","owner check")=="1","Owner check")
    print("QA_COSTEO_SOURCE_AFTER=PASS tables=142 history=122 historical_data=preserved iam=unchanged",flush=True)
    pathlib.Path(os.environ["RUNNER_TEMP"],"qa-costeo-source-result.json").write_text(json.dumps({"sha":os.environ["GITHUB_SHA"],"migration":marker,"environment":"QA","history":122,"tablesPreserved":142,"legacyRowsPreserved":data["data"][table][0],"historicalOwnersAssigned":0,"status":"PASS"}),encoding="utf8")
