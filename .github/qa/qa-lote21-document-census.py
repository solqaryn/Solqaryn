"""Aggregate purchase-document QA census; no locator or business row output."""
import json
import os
import re
import subprocess
from pathlib import Path

def need(condition, label):
    if not condition:
        raise SystemExit("QA_LOTE21_CENSUS_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def main():
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
         and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1",
         "strict QA")
    head = os.environ["GITHUB_SHA"]
    need(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse","HEAD") == head, "exact identity")
    need(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com"
         and os.environ.get("DB_PORT") == "14402" and os.environ.get("DB_NAME") == "solqaryn_qa"
         and os.environ.get("DB_USER") == "solqaryn_qa_user" and os.environ.get("DB_PASSWORD"), "QA database binding")
    cmd = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--batch","--raw","--skip-column-names",
           "--connect-timeout=20","--init-command=SET SESSION TRANSACTION READ ONLY","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],
           "-u",os.environ["DB_USER"],os.environ["DB_NAME"]]
    env = dict(os.environ)
    env["MYSQL_PWD"] = env.pop("DB_PASSWORD")
    sql = """START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1),VERSION();
SELECT COUNT(*),
       COALESCE(SUM(d.Eliminado=0),0),
       COALESCE(SUM(d.Eliminado<>0),0),
       COALESCE(SUM(d.Eliminado=0 AND NOT (d.Url LIKE 'private:v1:%' AND d.ResourceType='raw-authenticated')),0),
       COALESCE(SUM(d.Eliminado<>0 AND NOT (d.Url LIKE 'private:v1:%' AND d.ResourceType='raw-authenticated')),0),
       COALESCE(SUM(d.Url LIKE 'private:v1:%' OR d.ResourceType='raw-authenticated'),0),
       COALESCE(SUM((d.Url LIKE 'private:v1:%' OR d.ResourceType='raw-authenticated') AND
         NOT (d.ResourceType='raw-authenticated' AND BINARY d.Url=BINARY CONCAT('private:v1:',d.PublicId)
          AND d.EmpresaId>0 AND BINARY d.PublicId LIKE BINARY CONCAT('solqaryn_qa/solqaryn/compras/empresas/',d.EmpresaId,'/privados/%'))),0),
       COALESCE(SUM(c.Id IS NULL OR d.EmpresaId IS NULL OR c.EmpresaId IS NULL OR d.EmpresaId<>c.EmpresaId),0)
FROM CompraDocumentos d LEFT JOIN Compras c ON c.Id=d.CompraId;
ROLLBACK;"""
    process = subprocess.run(cmd, input=sql, text=True, env=env, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, timeout=60, check=False)
    need(process.returncode == 0, "aggregate read failed")
    lines = process.stdout.strip().splitlines()
    need(len(lines)==2, "unexpected result shape")
    identity = lines[0].split("\t")
    need(len(identity)==3 and identity[:2]==["solqaryn_qa","solqaryn_qa_user"]
         and identity[2].split("-")[0]=="8.4.11","server identity")
    values = lines[1].split("\t")
    need(len(values)==8 and all(re.fullmatch(r"[0-9]+",v) for v in values),"aggregate shape")
    keys = ("total","active","retired","active_legacy","retired_legacy","private_references",
            "inconsistent_private","ownership_mismatch")
    counts = dict(zip(keys,map(int,values)))
    need(counts["total"]==counts["active"]+counts["retired"],"counts reconcile")
    report = {"sha":head,"environment":"QA","database_writes":0,"counts":counts}
    Path(os.environ["RUNNER_TEMP"],"qa-lote21-document-census.json").write_text(
        json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print("QA_LOTE21_DOCUMENT_CENSUS_COUNTS " + " ".join(f"{k}={v}" for k,v in counts.items()))
    # Retired rows are only candidate reconciliation references, not proof of
    # provider-side orphan status; never delete or migrate anything here.
    need(counts["inconsistent_private"]==0 and counts["ownership_mismatch"]==0,
         "private locator or ownership inconsistency")
    print("QA_LOTE21_DOCUMENT_CENSUS=PASS")
if __name__=="__main__":
    main()
