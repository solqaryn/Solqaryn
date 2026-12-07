"""QA lote 03: validate scope, prior closure, exact local and LIVE results."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="b3d63089b8075b3b73a62be198fea4be747be2fa"
FAILED="cb6f9528e4f6eb00772be5ced49ea3eeebb85ada"
FAILED_RUN=47942003084
RECOVERY=set([".github/qa/qa-ui01-lote03-formularios.py",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md"])
LIVE="5094edf81475a2fcddd9e2dd02150faa83b47c82"
FILES=set(["frontend/src/app/features/clientes/cliente-form.component.ts","frontend/src/app/features/clientes/cliente-form.component.html","frontend/src/app/features/clientes/cliente-form.component.scss","frontend/src/app/features/sucursales/sucursal-form.component.ts","frontend/src/app/features/sucursales/sucursal-form.component.html","frontend/src/app/features/sucursales/sucursal-form.component.scss","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote03-formularios.py",".github/qa/qa-ui01-lote03-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md"])
MATRIX="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
TARGETS={"/clientes/nuevo","/clientes/1/editar","/sucursales/nueva","/sucursales/1/editar"}
GROUPS={"320,360,375,390","412,414,430,480","768,1024,1280,1440","1920,2048,2400,2560"}
def need(ok,label):
    if not ok: raise SystemExit("QA_LOTE03_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def gh(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPO}/{path}"],text=True))
def scope():
    head=os.environ["GITHUB_SHA"]
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","identity")
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==FAILED and git("rev-parse",FAILED+"^")==BASE,"source chain")
    return head
def plan():
    head=scope()
    need(git("rev-parse",BASE+"^")==LIVE and gh("branches/qa")["commit"]["sha"]==head,"current head and predecessor")
    need(set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES,"exact original changeset")
    need(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY,"exact scope recovery")
    need(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact cumulative changeset")
    subprocess.check_call(["git","diff","--exit-code",FAILED,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows"])
    failure=gh(f"actions/runs/{FAILED_RUN}")
    need(failure["head_sha"]==FAILED and failure["head_branch"]=="qa" and failure["status"]=="completed" and
         failure["conclusion"]=="failure" and failure["run_attempt"]==1 and failure["event"]=="push","causal failed run")
    failed_jobs=gh(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    need(failed_jobs["total_count"]==len(failed_jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("failure","skipped") for j in failed_jobs["jobs"]) and
         {j["id"] for j in failed_jobs["jobs"] if j["conclusion"]=="failure"}=={147057650212,147057802875},"only plan and closure failed")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/147057650212/logs"],text=True)
    need("SOLQARYN PROJECT SCOPE GATE FAILED" in log and
         "retired identity token remains in tracked content: .github/qa/qa-ui01-lote03-formularios.py" in log,"exact scope failure")
    print("QA_LOTE03_SCOPE_RECOVERY=PASS original_changes_preserved=YES")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts","render.yaml",".agents","AGENTS.md"])
    run=gh("actions/runs/47928637386")
    need(run["head_sha"]==LIVE and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]=="success" and run["run_attempt"]==1,"previous LIVE closure")
    jobs=gh("actions/runs/47928637386/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"])==3 and
         {j["id"]:j["conclusion"] for j in jobs["jobs"]}=={147010700859:"success",147010941288:"success",147012174916:"success"},"previous gates")
    def rows(sha):
        return {line.split("|")[1].strip().strip(chr(96)):line for line in git("show",sha+":"+MATRIX).splitlines()
                if re.match(r"^\| "+chr(96)+r".*"+chr(96)+r" \|.*\| (CERTIFICADA|NO CERTIFICADA) \|$",line)}
    previous,current=rows(BASE),rows(head)
    need(len(previous)==len(current)==150 and set(previous)==set(current),"conteo de rutas de la matriz")
    need({k for k,v in previous.items() if v.endswith("| CERTIFICADA |")}==
         {k for k,v in current.items() if v.endswith("| CERTIFICADA |")} and
         sum(v.endswith("| CERTIFICADA |") for v in current.values())==10,"preserve ten certified")
    need({k for k in previous if previous[k]!=current[k]}==TARGETS and
         all("54 prioritarias" in current[k] and current[k].endswith("| NO CERTIFICADA |") for k in TARGETS),"only four pending priority rows")
    print("QA_LOTE03_PLAN=PASS certified_preserved=10 target_routes=4")
def junit(path):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS,"exact width group")
    cases=list(ET.parse(path).iter("testcase"))
    expected={"QA-UI-01 lote 03 catálogo dependiente: "+a+" "+p for a in ("alta","edición") for p in ("/clientes","/sucursales")}
    expected.add("QA-UI-01 lote 03 clasificación inactiva: conservar y reasignar /clientes")
    expected.update("QA-UI-01 formularios: alta y validación local "+p for p in ("/clientes/nuevo","/sucursales/nueva"))
    expected.update("QA-UI-01 formularios: detalle de edición y recuperación "+p for p in ("/clientes/1/editar","/sucursales/1/editar"))
    expected.update("QA-UI-01 cierre formularios: altas y ediciones con MySQL "+p for p in ("/clientes","/sucursales"))
    need(len(cases)==11 and {c.attrib["name"] for c in cases}==expected,"exact directed cases")
    need(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"no failures or skips")
    print("QA_LOTE03_FORMULARIOS=PASS cases=11 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])
def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"},"report schema")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"report identity")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"security")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"served identity")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"served tree equivalence "+tree)
    need(len(r["routes"])==4 and {c["path"] for c in r["routes"]}==TARGETS,"four distinct routes")
    for c in r["routes"]:
        need(set(c)=={"path","edit","realRecord","catalog","recovered","discarded","responsive","businessWrites"},"route fields")
        edit=c["path"].endswith("/editar")
        need(c["edit"] is edit and c["realRecord"] is edit and
             all(c[k] is True for k in ("catalog","recovered","discarded")) and
             c["responsive"]==16 and c["businessWrites"]==0,"route controls "+c["path"])
    print("QA_LOTE03_LIVE_RESULT=PASS routes=4 widths=16 writes=0")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("Invalid mode")
