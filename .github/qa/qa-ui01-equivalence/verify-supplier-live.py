"""QA-only supplier LIVE continuation with preserved prior authenticated results."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity, stable, normalize_log
from qa_ui01_live_identity import REPOSITORY, git, require

BASE="94441738214cce87f897f654e10fe7b7759e7164"
FILES=frozenset([".github/qa/qa-ui01-equivalence/supplier-live.mjs",".github/qa/qa-ui01-equivalence/verify-supplier-live.py",".github/workflows/qa-ui01-supplier-live.yml","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_PROVEEDORES_2026-12-03.md"])
BROWSER=".github/qa/qa-ui01-equivalence/browser.mjs"
def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
            and os.environ.get("GITHUB_REF")=="refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME")=="push"
            and os.environ.get("GITHUB_RUN_ATTEMPT")=="1"
            and os.environ.get("GITHUB_WORKFLOW")=="QA - Equivalencia LIVE documental de proveedores","QA authenticated continuation only")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head
            and git("rev-parse","HEAD^")==BASE,"Exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Exact QA changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,BROWSER,
                         ".github/qa/qa-ui01-equivalence/verify-authenticated.py",
                         ".github/workflows/qa-ui01-equivalence-authenticated.yml",
                         ".github/qa/qa_catalog_recovery.py",
                         ".github/qa/qa_ui01_live_identity.py",
                         ".github/qa/qa_v9_transport.py",
                         ".github/qa/qa-ui01-supplier-forms",
                         ".github/workflows/qa-ui01-supplier-forms-retry.yml"))
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    return head


def log(job):
    require(job in (144336076249,144336316305,144338352114),"Fixed preceding job")
    result=subprocess.run(["gh","api","--allow-escape-sequences",f"repos/{REPOSITORY}/actions/jobs/{job}/logs"],
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=90,check=True)
    return normalize_log(result.stdout)
def markers(job, expected):
    lines=log(job).splitlines()
    for marker in expected:
        require(any(re.search(r"Z "+re.escape(marker)+r"\s*$",line) for line in lines),"Historical evidence marker: "+marker)
def plan():
    scope()
    run=api("actions/runs/47129802842")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
            and run["conclusion"]=="success" and run["event"]=="push" and run["run_attempt"]==1,"Exact previous authenticated run")
    j=api("actions/runs/47129802842/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and {i:x["conclusion"] for i,x in jobs.items()}==
            {144336076249:"success",144336316305:"success",144338352114:"success"},"Exact prior jobs")
    steps={s["name"]:s["conclusion"] for s in jobs[144336316305]["steps"]}
    require(all(steps.get(s)=="success" for s in ("Comprobar referencias de acceso QA sin revelar valores","Fijar identidad exacta antes del navegador","Nueve interfaces autenticadas sin mutaciones de negocio","Comprobar estabilidad causal final")),"Prior authentication actually executed")
    markers(144336076249,["QA_LIVE_AUTH_CONTINUATION_CAUSAL=PASS supplier_forms=9 residual_local=9 no_repeat=YES"])
    markers(144336316305,["QA_LIVE_ACCESS=CONFIGURED",
        "QA_LIVE_AUTH_IDENTITY=PASS backend=79a86fabe8f4d760b64320c436ff19e6600f249e frontend="+BASE,
        "QA_EQUIVALENCE_ANONYMOUS_BROWSER=PASS routes=9",
        *["QA_EQUIVALENCE_LIST_LIVE_"+x+"=PASS" for x in ("AUDITORIA","PERIODOS","SOLICITUDES","ORDENES","COLORES","TALLAS","MARCAS","MODELOS")],
        "QA_EQUIVALENCE_REPORT_LIVE=PASS","QA_EQUIVALENCE_AUTHENTICATED=PASS routes=9","QA_LIVE_AUTH_IDENTITY_STABLE=PASS"])
    markers(144338352114,["QA_LIVE_AUTHENTICATED_CLOSURE=PASS routes=9"])
    print("QA_SUPPLIER_LIVE_CAUSAL=PASS preserved_authenticated=9 preserved_supplier_forms=9",flush=True)
def snapshot():
    head=scope()
    pair=stable(head)
    require(pair[1]==head,"Exact QA frontend")
    path=Path(os.environ["RUNNER_TEMP"])/"qa-supplier-live-pair.json"
    path.write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_SUPPLIER_LIVE_IDENTITY=PASS",flush=True)
def finish():
    head=scope()
    path=Path(os.environ["RUNNER_TEMP"])/"qa-supplier-live-pair.json"
    saved=json.loads(path.read_text(encoding="utf-8"))
    require(saved["head"]==head and saved["pair"][1]==head and tuple(saved["pair"])==identity(head),"QA served identity changed")
    report=json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-supplier-live-results.json").read_text(encoding="utf-8"))
    require(set(report)=={"sha","environment","anonymousRoutes","viewports","businessWrites","families"} and report["sha"]==head and report["environment"]=="QA" and report["anonymousRoutes"]==6 and report["viewports"]==16 and report["businessWrites"]==0,"Safe evidence contract")
    families=report["families"]
    require(len(families)==3 and {x["family"] for x in families}=={"facturas","devoluciones","notas"},"Exact supplier families")
    allowed={"pagination":{"PASS","NOT_APPLICABLE_SINGLE_PAGE"},"createForm":{"PASS","NOT_RUN_NO_CREATE_LINK"},"populatedDetail":{"PASS","NOT_RUN_NO_RECORDS"},"editForm":{"PASS","NOT_RUN_NO_EDITABLE_RECORD"}}
    for x in families:
        require(set(x)=={"family","list","negativeDetail",*allowed} and x["list"]==x["negativeDetail"]=="PASS","Mandatory list and negative detail")
        require(all(x[k] in vals for k,vals in allowed.items()),"Explicit non-applicable/absent optional cases")
        require(x["editForm"]!="PASS" or x["populatedDetail"]=="PASS","Editable record provenance")
        print("QA_SUPPLIER_LIVE_RESULT "+x["family"]+" "+" ".join(k+"="+x[k] for k in allowed),flush=True)
    print("QA_SUPPLIER_LIVE_EVIDENCE=PASS mandatory=6",flush=True)
if __name__=="__main__":
    commands={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in commands,"Unknown operation")
    commands[sys.argv[1]]()
