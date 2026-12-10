"""Cierre causal de las dos rutas del lote 13; sin escrituras LIVE."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET

REPO = "solqaryn/Solqaryn"
BASE = "46810e83b7a528b232959d832605abc7cd0a6cc7"
RUN = 48626603582
PLAN_JOB = 149438934970
LIVE_JOB = 149439282387
ARTIFACT = 16445560529
DIGEST = "dd9b6798b8168c6e2501bbb8728c09d51d16326be6b095f045752eb043854dbe"
FILES = [".github/workflows/qa-ui01-purchase-rbac.yml",".github/qa/qa-ui01-purchase-rbac/playwright.qa-purchase-rbac.config.ts",".github/qa/qa-ui01-purchase-rbac/verify-lote13.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
ROUTES = {"/solicitudes-compra", "/ordenes-compra"}
WIDTHS = {320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560}
PROFILES = ("Crear","Editar","Confirmar","Aprobar","Rechazar","Anular","Lector","SinAcceso")

def need(ok, msg):
    if not ok:
        raise SystemExit("QA_LOTE13_PURCHASE_NO_GO: " + msg)

def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/"+path],text=True,timeout=90))

def log(job):
    raw=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/jobs/"+str(job)+"/logs"],text=True,encoding="utf-8",timeout=90)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",raw)

def scope():
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","strict QA scope")
    head=os.environ["GITHUB_SHA"]
    need(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head,"exact head")
    return head

def plan():
    head=scope()
    need(git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact causal head")
    need(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"exact closing changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    for layer in ("frontend","backend","scripts",".agents","AGENTS.md","render.yaml",
                  ".github/qa/qa-ui01-purchase-lifecycle",".github/qa/qa-ui01-purchase-rbac/qa-purchase-rbac.qa.ts",
                  ".github/qa/qa-ui01-purchase-rbac/qa-purchase-rbac-setup.ts"):
        need(git("rev-parse",BASE+":"+layer)==git("rev-parse",head+":"+layer),"unchanged "+layer)
    run=api("actions/runs/"+str(RUN))
    need(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["event"]=="push" and
         run["status"]=="completed" and run["conclusion"]=="success" and run["run_attempt"]==1 and
         run["path"]==".github/workflows/qa-ui01-cierre-unico.yml","approved LIVE")
    jobs=api("actions/runs/"+str(RUN)+"/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}=={PLAN_JOB,LIVE_JOB,149440758565},"exact prior jobs")
    closed=log(149440758565)
    need("QA_LOTE13_COMPRAS_CLOSURE=PASS routes=2 ci=48601776370 sweep=48597716356" in closed and
         "QA_REQUIRED_CLOSURE=PASS" in closed,"approved coordinated closure")
    p=log(PLAN_JOB)
    need(all(marker in p for marker in ("SOLQARYN PROJECT SCOPE GATE OK","QA_PROXY_LOGIN_TIMEOUT=PASS cases=8 no_retries=1",
         "QA_LOTE13_LOCAL_EQUIVALENCE=PASS ci=48601776370 sweep=48597716356 cases=612 widths=16",
         "QA_LOTE13_ARCHIVE=PASS qa-route-audit-0","QA_LOTE13_ARCHIVE=PASS qa-route-audit-1",
         "QA_LOTE13_ARCHIVE=PASS qa-route-audit-2","QA_LOTE13_ARCHIVE=PASS qa-route-audit-3")),"previous causal controls")
    l=log(LIVE_JOB)
    need("QA_LOTE13_DATABASE_READY=PASS" in l and "QA_LOTE10_LIVE_STAGE=login_response HTTP_200" in l and
         "QA_LOTE10_LIVE_CONTEXT=PASS" in l and "QA_LOTE13_LIVE_RESULT=PASS routes=2 widths=16 writes=0 populated=0" in l,
         "real authenticated empty state")
    for route in ROUTES:
        widths={int(w) for w in re.findall(r"QA_LOTE10_LIVE_WIDTH=PASS scope="+re.escape(route)+r" width=(\d+)",l)}
        need(widths==WIDTHS and "QA_LOTE13_LIVE_ROUTE=PASS route="+route+" widths=16 populated=false detail=false writes=0" in l,"LIVE "+route)
    listing=api("actions/runs/"+str(RUN)+"/artifacts?per_page=100")
    artifacts=[a for a in listing["artifacts"] if a["id"]==ARTIFACT]
    need(len(artifacts)==1,"LIVE artifact")
    a=artifacts[0]
    need(not a["expired"] and a["name"]=="qa-ui01-lote13-live-48626603582" and a["size_in_bytes"]==561 and
         a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN and a["workflow_run"]["head_sha"]==BASE and
         a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/artifacts/"+str(ARTIFACT)+"/zip"],timeout=90)
    need(len(blob)==561 and hashlib.sha256(blob).hexdigest()==DIGEST,"artifact integrity")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names=z.namelist()
        need(len(names)==1 and names[0]=="qa-ui01-lote13-compras-live.json","exact safe report")
        report=json.loads(z.read(names[0]))
    need(report["repository"]==REPO and report["branch"]=="qa" and report["head"]==BASE and
         all(report[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and
         report["businessWrites"]==0 and report["skipped"]==0,"report scope")
    for identity in (report["start"],report["end"]):
        for key,layer in (("front","frontend"),("back","backend")):
            sha=identity[key]
            need(re.fullmatch(r"[0-9a-f]{40}",sha) and git("rev-parse",sha+":"+layer)==git("rev-parse",head+":"+layer),
                 "deployed layer "+layer)
    routes=report["routes"]
    need(len(routes)==2 and {r["path"] for r in routes}==ROUTES,"exact two LIVE routes")
    for r in routes:
        need(r["responsive"]==16 and r["businessWrites"]==0 and
             all(r[k] is True for k in ("readValidated","permissionControls","emptyValidated","recovered","inconsistentRejected")) and
             all(r[k] is False for k in ("populated","detailValidated","paginationValidated","confirmationCancelled")),
             "empty state explicitly distinguished "+r["path"])
    matrix="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
    need(git("rev-parse",BASE+":"+matrix)==git("rev-parse",head+":"+matrix),"matrix preserved")
    rows=[r for r in git("show",head+":"+matrix).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|",r)]
    need(len(rows)==150 and sum(r.endswith("| CERTIFICADA |") for r in rows)==42,"42 prior certifications")
    need(all(any(r.startswith("| "+chr(96)+route+chr(96)+" |") and r.endswith("| NO CERTIFICADA |") for r in rows) for route in ROUTES),
         "only close after populated tests")
    print("QA_LOTE13_LIVE_EQUIVALENCE=PASS routes=2 widths=16 writes=0")

def junit(filename):
    scope()
    cases=list(ET.parse(filename).iter("testcase"))
    expected={"purchase-rbac "+p for p in PROFILES}|{"purchase-lifecycle "+p+" tabla poblada y decisiones reales" for p in ("ordenes","solicitudes")}
    need(len(cases)==10 and {c.attrib["name"] for c in cases}==expected and
         all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"ten exact passing cases")
    print("QA_LOTE13_PURCHASE_LOCAL=PASS lifecycle=2 profiles=8 routes=2")

if __name__=="__main__":
    if sys.argv[1:]==[]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Modo desconocido")
