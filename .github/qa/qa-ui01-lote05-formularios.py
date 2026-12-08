"""Lote 05: cierre causal de los formularios de proveedores, sólo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="75b56c31391c22c90ce601d4b31464994fe926f1"
CAUSAL="11e26a3dab35ecbd2c0a06634e3567e14044de92"
RUN=48058947954
BACKEND_SHA="e6d261df7cf684f9b6185de3890eb4876ab2e1f0"
BACKEND_RUN=47953981144
MATRIX="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
FILES=set(["frontend/src/app/features/proveedores/proveedor-form.component.ts","frontend/src/app/features/proveedores/proveedor-form.component.html","frontend/src/app/features/proveedores/proveedor-form.component.scss","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote05-formularios.py",".github/qa/qa-ui01-lote05-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_05_PROVEEDORES_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"])
DOCS={"CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",MATRIX,"docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md"}
TARGETS={"/proveedores/nuevo","/proveedores/1/editar"}
CASES=set(["QA-UI-01 formularios: alta y validación local /proveedores/nuevo","QA-UI-01 formularios: detalle de edición y recuperación /proveedores/1/editar","QA-UI-01 cierre formularios: altas y ediciones con MySQL /proveedores","QA-UI-01 lote 05 límites y validación de proveedor","QA-UI-01 lote 05 recuperación de detalle y galería privada","QA-UI-01 lote 05 navegación entre proveedores"])
GROUPS={"320,360,375,390","412,414,430,480","768,1024,1280,1440","1920,2048,2400,2560"}

def need(ok,label):
    if not ok: raise SystemExit("QA_LOTE05_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def gh(suffix):
    return json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/"+suffix],text=True))
def read_log(job):
    raw=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job}/logs"],text=True)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",raw)
def scope():
    head=os.environ["GITHUB_SHA"]
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","identidad QA")
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"procedencia exacta")
    return head
def rows(ref):
    lines=git("show",ref+":"+MATRIX).splitlines()
    found=[l for l in lines if re.fullmatch(r"\| \x60[^\x60]+\x60 \|.*\| (CERTIFICADA|NO CERTIFICADA) \|",l)]
    return {l.split("|")[1].strip().strip(chr(96)):l for l in found}
def check_scope(head):
    need(git("rev-parse",BASE+"^")==CAUSAL and gh("branches/qa")["commit"]["sha"]==head,"base documental y HEAD")
    need(set(git("diff","--name-only",CAUSAL,BASE).splitlines())==DOCS,"cierre documental precedente")
    need(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"changeset exacto")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts","render.yaml",".agents","AGENTS.md"])
    current=rows(head)
    need(len(current)==150 and rows(BASE)==current and sum(x.endswith("| CERTIFICADA |") for x in current.values())==18 and
         all(current[p].endswith("| NO CERTIFICADA |") for p in TARGETS),"18 certificaciones y dos rutas pendientes")
def backend(head):
    need(git("rev-parse",BACKEND_SHA+":backend")==git("rev-parse",head+":backend"),"equivalencia backend")
    run=gh(f"actions/runs/{BACKEND_RUN}")
    need(run["head_sha"]==BACKEND_SHA and run["head_branch"]=="qa" and run["event"]=="push" and
         run["run_attempt"]==1 and run["status"]=="completed","run backend causal")
    jobs=gh(f"actions/runs/{BACKEND_RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]),"lista backend completa")
    approved=[j for j in jobs["jobs"] if j["id"]==147099259441]
    need(len(approved)==1 and approved[0]["status"]=="completed" and approved[0]["conclusion"]=="success","trabajo backend exacto")
    need(re.search(r"Passed!\s+- Failed:\s+0, Passed:\s+2731, Skipped:\s+0, Total:\s+2731",read_log(147099259441)),"2731 pruebas sin fallo ni omisión")
    schema=gh("actions/runs/47952309602")
    need(schema["head_sha"]=="72c5ea8958ef1aa7f35e5566a7b874c4024bbd90" and schema["head_branch"]=="qa" and schema["status"]=="completed" and schema["conclusion"]=="success","esquema aprobado")
    need(git("rev-parse",schema["head_sha"]+":backend")==git("rev-parse",head+":backend"),"backend idéntico al esquema")
    print("QA_LOTE05_BACKEND_EQUIVALENCE=PASS tests=2731")
def plan():
    head=scope()
    check_scope(head)
    run=gh(f"actions/runs/{RUN}")
    need(run["head_sha"]==CAUSAL and run["head_branch"]=="qa" and run["event"]=="push" and run["run_attempt"]==1 and
         run["status"]=="completed" and run["conclusion"]=="success","cierre causal lote 04")
    jobs=gh(f"actions/runs/{RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}=={147451682176,147451859043,147453238829},"tres controles cierre previo")
    need("QA_LOTE04_CATEGORY_PLAN=PASS preserved_routes=17 preserved_cases=48 backend_tests=2731 pending_routes=1" in read_log(147451682176),"plan previo")
    need("QA_LOTE04_CATEGORY_RESULT=PASS routes=1 preserved=3 widths=16 fixture=temporary" in read_log(147451859043),"validación residual previa")
    need("QA_LOTE04_CATEGORY_CLOSURE=PASS preserved=3 executed=1" in read_log(147453238829),"cierre previo")
    backend(head)
    print("QA_LOTE05_PLAN=PASS preserved_routes=18 targeted_cases=6 routes=2")
def junit(path):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS,"grupo exacto")
    cases=list(ET.parse(path).iter("testcase"))
    need(len(cases)==len(CASES) and {c.attrib["name"] for c in cases}==CASES,"seis casos exactos")
    need(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"sin fallos ni omisiones")
    print("QA_LOTE05_FORMULARIOS=PASS cases=6 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])
def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","fixture","businessWrites","skipped"},"estructura")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"identidad informe")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"seguridad")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"identidad servida")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"equivalencia "+tree)
    need(len(r["routes"])==2 and {c["path"] for c in r["routes"]}==TARGETS,"dos rutas sin exclusión")
    for c in r["routes"]:
        need(set(c)=={"path","edit","realRecord","detailRecovered","galleryRecovered","validations","discarded","responsive","businessWrites"},"campos ruta")
        edit=c["path"].endswith("/editar")
        need(all(c[k] is edit for k in ("edit","realRecord","detailRecovered","galleryRecovered")) and
             c["validations"] is True and c["discarded"] is True and c["responsive"]==16 and c["businessWrites"]==0,"controles "+c["path"])
    need(r["fixture"] in ({"mode":"existing","created":False,"cleaned":False,"post":0,"deleted":0},
                         {"mode":"temporary","created":True,"cleaned":True,"post":1,"deleted":1}),"ciclo de vida acotado")
    print("QA_LOTE05_LIVE_RESULT=PASS routes=2 widths=16 fixture="+r["fixture"]["mode"])
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif sys.argv[1:]==["backend"]:
        head=scope()
        check_scope(head)
        backend(head)
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("Modo inválido")
