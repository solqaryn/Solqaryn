"""Focused authenticated QA close for purchases and finance. No business writes."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "2984ca2bc42703cadffecfc562a3b82391f83b29"
FINANCE_BASE = "bfb66c2f488100768f11030025c98ec92143359d"
FINANCE_CODE = "ab14a354e8df7521d68e6d3e3bb8a84cb077a73e"
PURCHASE_BASE = "eb8490782baaf77f38f83dcfde57a31f28059e0c"
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
FILES = {
    ".github/qa/qa-finanzas-lote22/live.mjs",
    ".github/qa/qa-finanzas-lote22/verify-live.py",
    ".github/workflows/qa-lotes21-22-live.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
}

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre LIVE focalizado lotes 21 y 22","exact QA caller")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"exact QA head")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact scoped changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,
        ".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-equivalence/browser.mjs",
        ".github/qa/qa_catalog_recovery.py",".github/qa/qa_ui01_live_identity.py",".github/qa/qa_v9_transport.py"))
    equivalent(FINANCE_BASE,head,("frontend", "backend/src/Application/Services/FinanzasService.cs",
        "backend/src/API/Controllers/FinanzasController.cs",
        "backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs",
        "backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs"))
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    return head

def prior(run_id, sha):
    r=api(f"actions/runs/{run_id}")
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="success" and r["run_attempt"]==1,"prior causal run")
    return r

def plan():
    head=scope()
    for run_id in (48705252407,48705252337,48705252334,48705252412,48705252682):
        prior(run_id,BASE)
    prior(48703865643,"35427c2b21995a1ff8ce61e02d91f67352693280")
    prior(48680460629,PURCHASE_BASE)
    prior(48702301346,FINANCE_CODE)
    prior(48703088049,FINANCE_BASE)
    print("QA_LOTES21_22_CAUSAL=PASS prior_runs=9",flush=True)

def approved_pair(pair,head):
    require(len(pair)==2 and all(x in (BASE,head) for x in pair),"allowed served QA SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    statuses=api(f"commits/{pair[1]}/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in statuses),"Vercel QA status")
    return tuple(pair)

def snapshot():
    head=scope()
    pair=None
    # Both layers may remain on the preceding deployed commit: the exact
    # application and guard trees are unchanged. This prevents a checksPass loop.
    for attempt in range(12):
        observed=approved_pair(identity(head),head)
        if observed==pair:
            break
        pair=observed
        if attempt<11:
            time.sleep(5)
    else:
        raise RuntimeError("stable approved QA deployment not observed")
    Path(os.environ["RUNNER_TEMP"],"qa-lotes21-22-pair.json").write_text(
        json.dumps({"head":head,"pair":list(observed)}),encoding="utf8")
    print("QA_LOTES21_22_DEPLOYED_IDENTITY=PASS",flush=True)

def finish_common():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lotes21-22-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head,"snapshot commit")
    approved_pair(saved["pair"],head)
    approved_pair(identity(head),head)
    return head

def purchases():
    head=finish_common()
    r=json.loads(Path("qa-ui01-lote21-detalles-live.json").read_text(encoding="utf8"))
    require(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"}
        and r["repository"]==REPOSITORY and r["branch"]=="qa" and r["head"]==head
        and all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified"))
        and r["businessWrites"]==0 and r["skipped"]==0,"authenticated purchase report")
    for endpoint in ("start","end"):
        require(set(r[endpoint])=={"back","front"},"observed layer identity")
        approved_pair((r[endpoint]["back"],r[endpoint]["front"]),head)
    routes={x["path"]:x for x in r["routes"]}
    require(len(r["routes"])==2 and set(routes)=={"/compras/1","/ventas/1"},"two exact detail routes")
    for path,item in routes.items():
        require(set(item)=={"path","responsive","businessWrites","population","invalidId","missingAndRetry","identity","documents"}
            and item["responsive"]==16 and item["businessWrites"]==0 and item["invalidId"]=="PASS"
            and item["missingAndRetry"]=="PASS" and item["population"] in ("EMPTY","POPULATED"),"detail controls")
        require(item["identity"]==("PASS" if item["population"]=="POPULATED" else "NOT_RUN_NO_RECORDS"),"population identity")
        allowed=("NOT_RUN_NO_RECORDS",) if item["population"]=="EMPTY" else (("EMPTY","POPULATED") if path=="/compras/1" else ("NOT_APPLICABLE",))
        require(item["documents"] in allowed,"document population")
    p=routes["/compras/1"]
    print("QA_LOTE21_LIVE_READ=PASS population="+p["population"]+" documents="+p["documents"]+" writes=0",flush=True)
    # A read-only check does not pretend to have performed a new upload,
    # a physical retirement or a populated document list.

def finance():
    head=finish_common()
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-live-results.json").read_text(encoding="utf8"))
    require(set(r)=={"sha","environment","anonymousRoutes","businessWrites","population","detail","validatedWidths","recovery","shape","summary"}
        and r["sha"]==head and r["environment"]=="QA" and r["anonymousRoutes"]==1 and r["businessWrites"]==0
        and r["validatedWidths"]==WIDTHS and all(r[k]=="PASS" for k in ("recovery","shape","summary")),"mandatory finance report")
    require((r["population"],r["detail"]) in (("EMPTY","NOT_RUN_NO_RECORDS"),("POPULATED","PASS")),"financial population distinction")
    print("QA_LOTE22_LIVE_IDENTITY_STABLE=PASS population="+r["population"],flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"purchases":purchases,"finance":finance}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
