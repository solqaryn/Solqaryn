"""Exact V13 E164 rehearsal; exclusively disposable loopback MySQL."""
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

def schema():
    queries = {
        "columns": "SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,GENERATION_EXPRESSION,CHARACTER_SET_NAME,COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION",
        "fks": "SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
        "indexes": "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE,INDEX_TYPE,SUB_PART,EXPRESSION FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        "checks": "SELECT t.TABLE_NAME,t.CONSTRAINT_NAME,t.ENFORCED,c.CHECK_CLAUSE FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK' AND NOT(t.TABLE_NAME='ConfiguracionesWhatsAppEmpresa' AND t.CONSTRAINT_NAME='CK_ConfiguracionesWhatsAppEmpresa_Numero_E164') ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",
        "triggers": "SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,EVENT_MANIPULATION,ACTION_TIMING,ACTION_STATEMENT,DEFINER,SQL_MODE FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME",
        "tables": "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    }
    return {k:hashlib.sha256(("\n".join(run(v,k))+"\n").encode()).hexdigest() for k,v in queries.items()}


marker="20261213193000_QaWhatsAppE164V13"
prior="20261213140000_QaCargaMasivaOwnershipV12"
fp=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-lote30-v13-fingerprints.json"
def history(mid):
    return scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{mid}'","migration marker")
def check_clause():
    return scalar("""SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE)
        FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
        ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
        WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='ConfiguracionesWhatsAppEmpresa'
        AND t.CONSTRAINT_NAME='CK_ConfiguracionesWhatsAppEmpresa_Numero_E164' AND t.CONSTRAINT_TYPE='CHECK'""","physical check")
def try_number(number):
    require(re.fullmatch(r"[+0-9A-Z-]{1,16}",number) is not None,"fixture format")
    probe=f"""START TRANSACTION;
    INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion)
      VALUES ('QA V13 disposable probe {number}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @fixture=LAST_INSERT_ID();
    INSERT INTO ConfiguracionesWhatsAppEmpresa
      (EmpresaId,NumeroTelefonoE164,TokenSecretoReferencia,WebhookSecretoReferencia,Activa,Version,FechaCreacion,FechaActualizacion)
      VALUES (@fixture,'{number}','fixture://qa/token','fixture://qa/webhook',1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE EmpresaId=@fixture AND NumeroTelefonoE164='{number}';
    ROLLBACK;"""
    p=subprocess.run(args,input=probe,text=True,capture_output=True,env=env,timeout=45)
    if p.returncode==0:
        require(p.stdout.strip()=="1","Missing local readback")
        return True
    m=re.search(r"ERROR ([0-9]+)",p.stderr)
    require(m is not None and int(m.group(1)) in (3819,3688,3690),"Unexpected local fixture error")
    # The client's disconnected transaction is rolled back on failure.
    return False
def behavior():
    valid=["+12345678","+12025550123","+123456789012345"]
    invalid=["12025550123","+1234567","+12345678A","+1234-5678"]
    return all([try_number(n) for n in valid]) and not any([try_number(n) for n in invalid])
require(len(names())==142 and history(prior)=="1","V12 restored baseline missing")
require(scalar("SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE NOT REGEXP_LIKE(NumeroTelefonoE164,'^[+][0-9]{8,15}$')","E164 existing rows")== "0","Existing invalid E164 data")
if sys.argv[1:]==["capture"]:
    require(history(marker)=="0" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="121","Unexpected restored baseline history")
    clause=check_clause()
    require(clause.startswith("YES:"),"CHECK must be enforced")
    orig={t:columns(t) for t in names()}
    saved={"columns":orig,"data":{t:fingerprint(t,c) for t,c in orig.items()},"schema":schema(),"priorCheck":clause,"priorBehaviorValid":behavior()}
    fp.write_text(json.dumps(saved))
    fp.chmod(0o600)
    print("QA_V13_RESTORED_BASELINE=PASS tables=142 history=121 e164Before="+("VALID" if saved["priorBehaviorValid"] else "DEFECT_CONFIRMED"),flush=True)
else:
    orig=json.loads(fp.read_text())
    require(names()==sorted(orig["columns"]),"Table set drift")
    require(history(marker)=="1" and scalar("SELECT COUNT(*) FROM __EFMigrationsHistory","history")=="122","V13 history mismatch")
    require(schema()==orig["schema"],"Unapproved schema drift")
    require(check_clause().startswith("YES:") and "^[+][0-9]{8,15}$" in check_clause(),"V13 canonical physical CHECK missing")
    require(behavior(),"V13 valid/invalid number behavior")
    for t,c in orig["columns"].items():
        require(columns(t)==c,"Historical columns changed "+t)
        where=f"WHERE MigrationId<>'{marker}'" if t=="__EFMigrationsHistory" else ""
        require(fingerprint(t,c,where)==orig["data"][t],"Historical data changed "+t)
    print("QA_V13_EXACT_REHEARSAL=PASS tables=142 history=122 historical_data=preserved iam_data=preserved e164=PASS",flush=True)
    print("QA_V13_SOURCE_DDL=NOT_RUN",flush=True)
