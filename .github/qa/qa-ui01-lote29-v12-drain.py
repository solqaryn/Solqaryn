"""Owner-authorized QA-only connection drain. No schema or business writes."""
import json
import os
import pathlib
import re
import subprocess
import time

def need(ok, label):
    if not ok:
        raise RuntimeError("QA_V12_DRAIN_NO_GO: "+label)

binding={"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402",
         "DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}
need(os.environ.get("CI")=="true" and
     os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and
     os.environ.get("GITHUB_REF")=="refs/heads/qa" and
     os.environ.get("GITHUB_EVENT_NAME")=="push" and
     os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and
     os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 29 V12 ventana y drenaje",
     "exact QA runner")
need(all(os.environ.get(k)==v for k,v in binding.items()),"exact QA database")
need(bool(os.environ.get("DB_PASSWORD")),"authorized QA credential")
env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","BACKUP_PASSPHRASE","MYSQL_PWD")}
env["MYSQL_PWD"]=os.environ["DB_PASSWORD"]
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--connect-timeout=12",
      "--init-command=SET SESSION TRANSACTION READ ONLY","--batch","--raw","--skip-column-names",
      "-h",binding["DB_HOST"],"-P",binding["DB_PORT"],"-u",binding["DB_USER"],binding["DB_NAME"]]
def sql(s, allow_failure=False):
    proc=subprocess.run(args,input=s,text=True,capture_output=True,env=env,timeout=30)
    if proc.returncode:
        if allow_failure:
            return None
        match=re.search(r"ERROR ([0-9]+)",proc.stderr)
        raise RuntimeError("QA_V12_DRAIN_SQL_ERROR "+(match.group(1) if match else "unknown"))
    return proc.stdout.strip()

need(sql("SELECT CONCAT_WS(':',DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1));")==
     "solqaryn_qa:solqaryn_qa_user","identity")
need(sql("SELECT VERSION();").split("-")[0]=="8.4.11","version")
topology="SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11'),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'));"
need(sql(topology)=="142:120:1:0","exact V11 baseline")
need(sql("SELECT COUNT(*) FROM CargasMasivas;")=="0","historical imports must be empty")
# Only sessions with the dedicated QA username AND selected QA database are eligible.
# Do not inspect statement contents, hosts, credentials or any other environment.
filter_sql="USER='solqaryn_qa_user' AND DB='solqaryn_qa' AND ID<>CONNECTION_ID()"
def rows():
    value=sql("SELECT CONCAT_WS(':',ID,COMMAND,IFNULL(TIME,0)) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE "+filter_sql+" ORDER BY ID;")
    found=[]
    for line in value.splitlines():
        m=re.fullmatch(r"([1-9][0-9]*):([A-Za-z ]+):([0-9]+)",line)
        need(m is not None,"session metadata shape")
        found.append((int(m[1]),m[2],int(m[3])))
    return found

# A sleeping connection can still own an open transaction. Require independent
# transaction evidence before terminating; never terminate an active query or a
# session whose database or account is no longer the exact QA binding.
def no_open_transaction(ident):
    check=sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.INNODB_TRX WHERE trx_mysql_thread_id="+str(ident)+";",True)
    return check=="0"

initial=rows()
print("QA_V12_DRAIN_INITIAL_VISIBLE="+str(len(initial)),flush=True)
closed=0
quiet=0
blocked_transactions=False
for attempt in range(18):
    others=rows()
    foreign=sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.PROCESSLIST WHERE DB='solqaryn_qa' AND USER<>'solqaryn_qa_user' AND ID<>CONNECTION_ID();")
    need(foreign=="0","another visible account in QA; never terminate it with the application credential")
    if not others:
        quiet+=1
        if quiet>=4:
            break
    else:
        quiet=0
        for ident,command,age in others:
            if command!="Sleep" or age<5:
                continue
            if not no_open_transaction(ident):
                blocked_transactions=True
                continue
            fresh=rows()
            if not any(i==ident and cmd=="Sleep" and seconds>=5 for i,cmd,seconds in fresh):
                continue
            result=sql("KILL CONNECTION "+str(ident)+";",True)
            if result is None:
                need(not any(i==ident for i,_,_ in rows()),"QA session termination failed")
            else:
                closed+=1
                print("QA_V12_DRAIN_IDLE_SESSION_TERMINATED",flush=True)
    time.sleep(5)
end=rows()
need(sql(topology)=="142:120:1:0","schema changed unexpectedly")
need(sql("SELECT COUNT(*) FROM CargasMasivas;")=="0","historical imports changed")
# PROCESSLIST visibility is not by itself a writer fence. Never claim that all
# privileged or disconnected external clients are excluded by this probe.
report={"repository":"solqaryn/Solqaryn","branch":"qa","sha":os.environ["GITHUB_SHA"],
        "environment":"QA","topology":"142:120:1:0","initialVisible":len(initial),
        "terminatedIdle":closed,"finalVisible":len(end),"quietSamples":quiet,
        "unverifiedTransactionSafety":blocked_transactions,"ddl":False,
        "businessWrites":0,"sustainedExternalWriterExclusionCertified":False}
path=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-v12-drain.json"
path.write_text(json.dumps(report,indent=2)+"\n",encoding="utf8")
path.chmod(0o600)
print("QA_V12_DRAIN_OBSERVED="+str(len(end))+" terminated="+str(closed)+" quiet="+str(quiet)+" ddl=0",flush=True)
if blocked_transactions and end:
    print("QA_V12_DRAIN_LIMIT=transaction_state_not_proven",flush=True)
need(not end and quiet>=4,"visible sessions remain or reconnect")
print("QA_V12_VISIBLE_QUIET=PASS",flush=True)
print("QA_V12_SUSTAINED_EXCLUSION=NOT_CERTIFIED",flush=True)
