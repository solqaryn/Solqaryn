"""Exact costeo ownership DDL rehearsal; exclusively disposable loopback MySQL."""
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
require(sys.argv[1:] == ["rehearse"],"Explicit local-only target required")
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
require(scalar("SELECT VERSION()","target version").split("-")[0]=="8.4.11","Wrong MySQL version")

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


# Keep original data in all tables, including IAM and the unowned legacy policy.
TABLE="PoliticasCosteoInventario"
DDL=pathlib.Path(".github/qa/qa-lote37-costeo-ownership.sql")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","baseline history")=="121","Expected V12 migration history")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'","baseline marker")=="1","Missing V12")
tables=names()
require(len(tables)==142,"Unexpected table count")
oldcols={t:columns(t) for t in tables}
require("EmpresaId" not in oldcols[TABLE] and "EmpresaVigenteId" not in oldcols[TABLE],"Ownership DDL already present")
before={t:fingerprint(t,oldcols[t]) for t in tables}
legacy_count=before[TABLE][0]
require(legacy_count>0,"Expected historical policy rows")
# All writes below target the isolated restored database, never the QA source.
marker="20261214140000_QaCosteoOwnership"
manifest={"tables":tables,"columns":oldcols,"data":before}
pathlib.Path(os.environ["RUNNER_TEMP"],"qa-costeo-before.json").write_text(json.dumps(manifest),encoding="utf8")
efsql=pathlib.Path(os.environ["RUNNER_TEMP"],"qa-costeo-exact.sql")
canonical=DDL.read_text(encoding="utf8")
canonical="\n".join(line for line in canonical.splitlines() if not line.startswith("--")).strip()
def normalize(s): return " ".join(s.split())
require(normalize(canonical) in normalize(efsql.read_text(encoding="utf8")),"EF SQL differs from rehearsed DDL")
connection="Server=127.0.0.1;Port=3306;Database="+db+";User=root;Password="+password+";SslMode=Disabled;AllowPublicKeyRetrieval=True;"
efenv=dict(env,ConnectionStrings__DefaultConnection=connection,Database__ServerVersion="8.4.11")
cmd=["dotnet","ef","database","update",marker,"--project","src/Infrastructure.Migrations/Solqaryn.Infrastructure.Migrations.csproj","--startup-project","src/API/Solqaryn.API.csproj","--context","AppDbContext","--configuration","Release","--no-build"]
p=subprocess.run(cmd,cwd="backend",env=efenv,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=180)
require(p.returncode==0,"Exact EF migration failed on restored copy")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='"+marker+"'","new marker")=="1","EF marker")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","updated history")=="122","EF history count")
print("QA_COSTEO_EXACT_EF_REHEARSAL=PASS",flush=True)
require(names()==tables,"Unexpected new tables")
require(set(columns(TABLE))-set(oldcols[TABLE])=={"EmpresaId","EmpresaVigenteId"},"Unexpected new columns")
for t in tables:
    require([x for x in columns(t) if t!=TABLE or x not in ("EmpresaId","EmpresaVigenteId")]==oldcols[t],"Existing column set changed "+t)
    require(fingerprint(t,oldcols[t],"WHERE MigrationId<>\'"+marker+"\'" if t=="__EFMigrationsHistory" else "")==before[t],"Historical data changed "+t)
require(scalar("SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId IS NOT NULL OR EmpresaVigenteId IS NOT NULL","legacy owners")=="0","Historical owner assigned")
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND COLUMN_NAME IN ('EmpresaId','EmpresaConfiguracionId','EmpresaVigenteId') AND IS_NULLABLE='YES' AND DATA_TYPE='int'","ownership columns")=="3","Owner column contract")
require(run("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME='UX_PoliticasCosteo_EmpresaId_Vigente' ORDER BY SEQ_IN_INDEX","active unique")==["1:EmpresaVigenteId:0"],"Unique current owner")
require(run("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME='UX_QACT_PoliticasCosteoInventario_OwnerId' ORDER BY SEQ_IN_INDEX","owner key")==["1:EmpresaId:0","2:Id:0"],"Owner key")
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='FK_QACT_PoliticasCosteoInventario_Empresa' AND COLUMN_NAME='EmpresaId' AND REFERENCED_TABLE_NAME='Empresas' AND REFERENCED_COLUMN_NAME='Id'","owner FK")=="1","Owner FK")
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND CONSTRAINT_NAME='CK_PoliticasCosteo_Ambito' AND ENFORCED='YES'","owner check")=="1","Owner check")
print("QA_COSTEO_DDL_HISTORY_PRESERVED=PASS tables="+str(len(tables))+" policy_rows="+str(legacy_count),flush=True)
# Reversible synthetic fixtures. Each failing statement runs in its own connection;
# disconnect rolls back the uncommitted setup. No historical row is modified.
prefix="QA37"+os.environ["GITHUB_RUN_ID"]
require(re.fullmatch(r"QA37[0-9]{1,14}",prefix) is not None,"Fixture name")
require(scalar("SELECT COUNT(*) FROM Empresas WHERE Nombre IN ('"+prefix+"A','"+prefix+"B')","fixture collision")=="0","Fixture collision")
setup=f"""START TRANSACTION;
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{prefix}A',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @a=LAST_INSERT_ID();
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{prefix}B',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @b=LAST_INSERT_ID();
SET @start=UTC_TIMESTAMP(6);
"""
def ins(owner,config="NULL",method=1,start="@start",end="NULL",reason="QA37"):
    return "INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,VigenteHastaUtc,Motivo,FechaCreacion,FechaActualizacion) VALUES ("+f"{owner},{config},{method},{start},{end},'{reason}',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));\n"
a=ins("@a")
b=ins("@b",method=2)
c=ins("@a",method=3,start="DATE_ADD(@start,INTERVAL 1 SECOND)")
positive=setup+a+b+"""
SET @pa=(SELECT Id FROM PoliticasCosteoInventario WHERE EmpresaVigenteId=@a);
UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=DATE_ADD(@start,INTERVAL 1 SECOND) WHERE Id=@pa AND EmpresaId=@a;
"""+c+"""
SELECT CONCAT_WS(':',
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId=@a),
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaVigenteId=@a AND Metodo=3),
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId=@a AND Id=@pa AND VigenteHastaUtc=DATE_ADD(@start,INTERVAL 1 SECOND)),
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaVigenteId=@b AND Metodo=2),
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId=@b AND Id=@pa),
  (SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId IS NULL));
ROLLBACK;
"""
require(run(positive,"independent policies and temporal history")==["2:1:1:1:0:"+str(legacy_count)],"A/B temporal ownership")
run(setup+a+ins("@a",method=2)+"ROLLBACK;","second current same owner",expected=(1062,))
run(setup+ins("NULL")+"ROLLBACK;","missing both identities",expected=(3819,))
run(setup+"SET @cfg=(SELECT EmpresaConfiguracionId FROM PoliticasCosteoInventario WHERE EmpresaId IS NULL LIMIT 1);\n"+ins("@a","@cfg")+"ROLLBACK;","mixed owner identities",expected=(3819,))
run(setup+"SET @missing=(SELECT MAX(Id)+1 FROM Empresas);\n"+ins("@missing")+"ROLLBACK;","nonexistent owner",expected=(1452,))
for t in tables:
    require(fingerprint(t,oldcols[t],"WHERE MigrationId<>\'"+marker+"\'" if t=="__EFMigrationsHistory" else "")==before[t],"Historical data or IAM changed after rollback "+t)
print("QA_COSTEO_A_B_PHYSICAL=PASS independent_current=2 history=PASS negative=4",flush=True)
print("QA_COSTEO_REHEARSAL=PASS source_writes=0 historical_assignments=0",flush=True)
result={"sha":os.environ["GITHUB_SHA"],"environment":"QA","mode":"RESTORED_COPY_ONLY","ddlSha256":hashlib.sha256(DDL.read_bytes()).hexdigest(),"tablesPreserved":len(tables),"legacyRowsPreserved":legacy_count,"historicalOwnersAssigned":0,"sourceWrites":0,"independentCurrentPolicies":2,"negativeConstraints":4,"physical":"PASS","efMigration":marker,"efHistory":122,"application":"CI_SEPARATE","live":"NOT_RUN"}
pathlib.Path(os.environ["RUNNER_TEMP"],"qa-lote37-costeo-ownership-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
