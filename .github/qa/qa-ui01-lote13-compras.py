"""Lote 13: conservar la evidencia causal y validar el cierre autenticado."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile

REPO = "solqaryn/Solqaryn"
SOURCE = "d9be8980b546c78ca09d2736a7aa8f2b35a22f8a"
SWEEP = "9eba24de65507e24faa2dc13e19d2bd20267a64d"
FAILED = "689cf6eb0aee338f595ad4ef31cdd28da46d05ee"
FAILED_RUN = 48606029936
LOGIN_RECOVERY_FILES = ["frontend/api/backend-proxy.js","frontend/vercel.json","frontend/scripts/validate-environment-routing.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote13-compras.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
CI_RUN = 48601776370
SWEEP_RUN = 48597716356
ROUTES = {"/solicitudes-compra", "/ordenes-compra"}
WIDTHS = {320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560}
FILES = [".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",".github/qa/qa-ui01-lote13-compras.py"]
RECOVERY_FILES = {"frontend/e2e/superficies-institucionales.spec.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"}
CI_JOBS = {149350100028,149350199976,149350200011,149350200012,149350200089,149356604052}
SWEEP_JOBS = {149335116237,149335116252,149335116269,149335116325}
ARCHIVES = {
    16432570598:("qa-route-audit-0",14905,"02fc407ebe8fbfca8320abd87233e429dcd38ab18afe8b6c0c20eb69a4ed2a64"),
    16431517915:("qa-route-audit-3",14946,"e1597314e4fafa57fac695a02d95647655a6f9a5d8297da3633e0d4f7ffcd8d1"),
    16431477713:("qa-route-audit-2",14925,"47c11e21c28822e6f1ca729f41ce805a195e4fd795b2ecb532ac30da4034d20b"),
    16429019950:("qa-route-audit-1",14902,"236a5caf11708db0bdfb4d050a525ec207bb5043e1d0a2e917fb20b42596f3d2"),
}

def need(ok,label):
    if not ok:
        raise SystemExit("QA_LOTE13_NO_GO: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/"+path],text=True,timeout=90))

def log(jid):
    s=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/jobs/"+str(jid)+"/logs"],text=True,encoding="utf-8",timeout=90)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",s)

def scope(geometry_result=False):
    head=os.environ["GITHUB_SHA"]
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","strict QA scope")
    need(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and
         git("rev-parse","HEAD^") in ((SOURCE,FAILED,"ccd2279ad6f34f645f1401100b0754b5306b3e84") if geometry_result else (SOURCE,FAILED)),"causal head")
    return head

def run_jobs(rid,sha,conclusion):
    run=api("actions/runs/"+str(rid))
    need(run["head_sha"]==sha and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]==conclusion and run["run_attempt"]==1 and
         run["path"]==".github/workflows/qa-ui01-cierre-unico.yml","causal run "+str(rid))
    data=api("actions/runs/"+str(rid)+"/jobs?per_page=100")
    need(data["total_count"]==len(data["jobs"]) and all(j["status"]=="completed" for j in data["jobs"]),"complete jobs")
    return {j["id"]:j["conclusion"] for j in data["jobs"] if j["conclusion"]!="skipped"}

def plan():
    head=scope()
    need(api("branches/qa")["commit"]["sha"]==head,"current QA head")
    recovery=git("rev-parse","HEAD^")==FAILED
    if recovery:
        need(git("rev-parse",FAILED+"^")==SOURCE and set(git("diff","--name-only",SOURCE,FAILED).splitlines())==set(FILES),
             "original LIVE changeset")
        need(set(git("diff","--name-only",FAILED,head).splitlines())==set(LOGIN_RECOVERY_FILES),"exact login recovery changeset")
        failed=run_jobs(FAILED_RUN,FAILED,"failure")
        need(failed.get(149365081751)=="success" and failed.get(149365366372)=="failure","isolated live login failure")
        need("QA_LOTE13_LOCAL_EQUIVALENCE=PASS" in log(149365081751),"local evidence already reconciled")
        failure=log(149365366372)
        need("QA_LOTE10_LIVE_IDENTITY=PASS" in failure and "authentication HTTP 502" in failure and
             failure.count("QA_LOTE10_LIVE_STAGE=login_response HTTP_502")==2,"confirmed proxy timeout")
        need(set(git("diff","--name-only",SOURCE,head,"--","frontend").splitlines())==
             {"frontend/api/backend-proxy.js","frontend/vercel.json","frontend/scripts/validate-environment-routing.mjs"},
             "only QA proxy and targeted regression")
        subprocess.check_call(["node","--check","frontend/api/backend-proxy.js"])
        subprocess.check_call(["node","frontend/scripts/validate-environment-routing.mjs"])
    else:
        need(set(git("diff","--name-only",SOURCE,head).splitlines())==set(FILES),"exact LIVE changeset")
    need(git("rev-parse",SOURCE+"^")==SWEEP and set(git("diff","--name-only",SWEEP,SOURCE).splitlines())==RECOVERY_FILES,
         "only visual fixture and documents changed after sweep")
    subprocess.check_call(["git","diff","--check",SOURCE,head])
    for path in (("frontend/src","frontend/e2e","frontend/package.json","frontend/package-lock.json") if recovery else ("frontend",))+("backend","scripts",".agents","AGENTS.md","render.yaml"):
        need(git("rev-parse",SOURCE+":"+path)==git("rev-parse",head+":"+path),"unchanged "+path)
    ci=run_jobs(CI_RUN,SOURCE,"success")
    need(set(ci)==CI_JOBS and all(v=="success" for v in ci.values()),"six required jobs successful")
    old=run_jobs(SWEEP_RUN,SWEEP,"failure")
    need(all(old.get(j)=="success" for j in SWEEP_JOBS) and old.get(149335116716)=="failure",
         "four prior sweeps approved; isolated visual failure")
    need("QA_REQUIRED_CLOSURE=PASS" in log(149356604052),"approved coordinated closure")
    need("SOLQARYN PROJECT SCOPE GATE OK" in log(149350200011),"scope proof")
    front=log(149350200012)
    need("105 passed (" in front and "ordenes-compra-shell.component.spec.ts (6 tests)" in front and
         "solicitudes-compra-shell.component.spec.ts (14 tests)" in front,"full visual and purchase units")
    need("Passed:  2740, Skipped:     0, Total:  2740" in log(149350200089),"backend regression")
    for jid in SWEEP_JOBS:
        content=log(jid)
        need("153 passed (" in content and all(name in content for name in
             ("QA-UI-01 estados internos: órdenes de compra","QA-UI-01 estados internos: catálogo independiente de proveedores de órdenes",
              "QA-UI-01 estados internos: listado reconciliado /solicitudes-compra")),"purchase sweep "+str(jid))
    listing=api("actions/runs/"+str(SWEEP_RUN)+"/artifacts?per_page=100")
    need(listing["total_count"]==len(listing["artifacts"]),"complete artifact list")
    actual={a["id"]:(a["name"],a["size_in_bytes"],a["digest"].removeprefix("sha256:"))
            for a in listing["artifacts"] if a["id"] in ARCHIVES and not a["expired"] and
            a["workflow_run"]["id"]==SWEEP_RUN and a["workflow_run"]["head_sha"]==SWEEP and a["workflow_run"]["head_branch"]=="qa"}
    need(actual==ARCHIVES,"pinned responsive archives")
    seen=set()
    for aid,(name,size,digest) in ARCHIVES.items():
        blob=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/artifacts/"+str(aid)+"/zip"],timeout=90)
        need(len(blob)==size and hashlib.sha256(blob).hexdigest()==digest,"verified archive "+name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            reports=[p for p in z.namelist() if p.rsplit("/",1)[-1]=="qa-route-audit.json"]
            need(len(reports)==4,"four widths "+name)
            for path in reports:
                data=json.loads(z.read(path))
                width=data["width"]
                need(data["sha"]==SWEEP and width in WIDTHS and width not in seen,"causal width")
                seen.add(width)
                rows=data["resultados"]
                targets=[r for r in rows if r["ruta"] in ROUTES]
                need(len(targets)==2 and {r["ruta"] for r in targets}==ROUTES and
                     all(r["estado"]=="PASS" for r in rows) and all(bool(r["interfaz"]) for r in targets),"authenticated purchase routes")
        print("QA_LOTE13_ARCHIVE=PASS "+name,flush=True)
    need(seen==WIDTHS,"sixteen widths")
    matrix="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
    need(git("rev-parse",SOURCE+":"+matrix)==git("rev-parse",head+":"+matrix),"matrix preserved")
    rows=[r for r in git("show",head+":"+matrix).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|",r)]
    need(len(rows)==150 and sum(r.endswith("| CERTIFICADA |") for r in rows)==42,"42 previously certified")
    need(all(any(r.startswith("| "+chr(96)+route+chr(96)+" |") and r.endswith("| NO CERTIFICADA |") for r in rows) for route in ROUTES),
         "two routes still pending")
    print("QA_LOTE13_LOCAL_EQUIVALENCE=PASS ci=48601776370 sweep=48597716356 cases=612 widths=16")

def result(filename):
    head=scope(geometry_result=True)
    with open(filename,encoding="utf-8") as f:
        report=json.load(f)
    need(report["repository"]==REPO and report["branch"]=="qa" and report["head"]==head and
         all(report[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and
         report["businessWrites"]==0 and report["skipped"]==0,"authenticated scope")
    for identity in (report["start"],report["end"]):
        for key,path in (("front","frontend"),("back","backend")):
            sha=identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+path)==git("rev-parse",head+":"+path),"deployed identity "+path)
    routes=report["routes"]
    need(len(routes)==2 and {r["path"] for r in routes}==ROUTES,"exact routes")
    for r in routes:
        need(r["responsive"]==16 and r["businessWrites"]==0 and
             all(r[k] is True for k in ("readValidated","permissionControls","emptyValidated","recovered","inconsistentRejected")),
             "required route checks "+r["path"])
        need(type(r["populated"]) is bool and r["detailValidated"]==r["populated"] and
             r["paginationValidated"]==r["populated"] and type(r["confirmationCancelled"]) is bool,
             "actual document availability "+r["path"])
    print("QA_LOTE13_LIVE_RESULT=PASS routes=2 widths=16 writes=0 populated="+str(sum(r["populated"] for r in routes)))

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Modo desconocido")
