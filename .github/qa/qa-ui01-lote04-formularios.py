"""Cierre causal de formularios del lote 04, exclusivo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="cab57075fc65d7a4bfeb56172ad511b38040bf6b"
PRIOR="7083af39f1e953e08b3dd9815e3912135676a499"
PRIOR_RUN=47944933933
FILES=set(["frontend/src/app/features/categorias/categoria-form.component.ts","frontend/src/app/features/categorias/categoria-form.component.html","frontend/src/app/features/categorias/categoria-form.component.scss","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.ts","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.html","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.scss","backend/src/Application/Services/TipoClienteService.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md",".github/qa/qa-ui01-lote04-formularios.py",".github/qa/qa-ui01-lote04-live.mjs"])
MATRIX="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
TARGETS={"/categorias/nueva","/categorias/1/editar","/tipo-clientes/nuevo","/tipo-clientes/1/editar"}
GROUPS={"320,360,375,390","412,414,430,480","768,1024,1280,1440","1920,2048,2400,2560"}
def need(ok,label):
    if not ok: raise SystemExit("QA_LOTE04_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def gh(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPO}/{path}"],text=True))
def scope():
    head=os.environ["GITHUB_SHA"]
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","identidad")
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"procedencia")
    return head
def rows(sha):
    result={}
    for line in git("show",sha+":"+MATRIX).splitlines():
        if re.match(r"^\| "+chr(96)+r"[^"+chr(96)+r"]+"+chr(96)+r" \|.*\| (CERTIFICADA|NO CERTIFICADA) \|$",line):
            path=line.split("|")[1].strip().strip(chr(96))
            need(path not in result,"ruta duplicada")
            result[path]=line
    return result
def plan():
    head=scope()
    need(git("rev-parse",BASE+"^")==PRIOR and gh("branches/qa")["commit"]["sha"]==head,"base documental y HEAD")
    need(set(git("diff","--name-only",PRIOR,BASE).splitlines())=={"CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",MATRIX,"docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md"},"equivalencia documental lote 03")
    subprocess.check_call(["git","diff","--exit-code",PRIOR,BASE,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github"])
    need(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"alcance exacto")
    subprocess.check_call(["git","diff","--check",BASE,head])
    run=gh(f"actions/runs/{PRIOR_RUN}")
    need(run["head_sha"]==PRIOR and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","cierre causal anterior")
    jobs=gh(f"actions/runs/{PRIOR_RUN}/jobs?per_page=100")
    success={147067865403,147068059671,147068059742,147068059850,147068059884,147068059898,147068059910,147068060137,147068060142,147073346941,147074078126}
    need(jobs["total_count"]==len(jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}==success,"controles anteriores")
    previous,current=rows(BASE),rows(head)
    need(len(previous)==len(current)==150 and set(previous)==set(current),"conteo de rutas")
    need({k for k,v in previous.items() if v.endswith("| CERTIFICADA |")}==
         {k for k,v in current.items() if v.endswith("| CERTIFICADA |")} and
         sum(v.endswith("| CERTIFICADA |") for v in current.values())==14,"preservar catorce certificados")
    need({k for k in previous if previous[k]!=current[k]}==TARGETS and
         all("54 prioritarias" in current[k] and current[k].endswith("| NO CERTIFICADA |") for k in TARGETS),"cuatro filas pendientes")
    print("QA_LOTE04_PLAN=PASS certified_preserved=14 target_routes=4")
def junit(path):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS,"grupo exacto")
    cases=list(ET.parse(path).iter("testcase"))
    families={"/categorias","/tipo-clientes"}
    expected={"QA-UI-01 lote 04 detalle recuperable "+p for p in families}
    expected.update("QA-UI-01 lote 04 validación de alta "+p for p in families)
    expected.update({"QA-UI-01 lote 04 galería de categoría recuperable","QA-UI-01 lote 04 clasificación del sistema no predeterminada"})
    expected.update("QA-UI-01 formularios: alta y validación local "+p for p in ("/categorias/nueva","/tipo-clientes/nuevo"))
    expected.update("QA-UI-01 formularios: detalle de edición y recuperación "+p+"/1/editar" for p in families)
    expected.update("QA-UI-01 cierre formularios: altas y ediciones con MySQL "+p for p in families)
    need(len(cases)==12 and {c.attrib["name"] for c in cases}==expected,"casos dirigidos exactos")
    need(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"sin fallos u omisiones")
    print("QA_LOTE04_FORMULARIOS=PASS cases=12 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])
def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"},"estructura del informe")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"identidad del informe")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"seguridad")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"identidad servida")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"equivalencia "+tree)
    need(len(r["routes"])==4 and {c["path"] for c in r["routes"]}==TARGETS,"cuatro rutas")
    for c in r["routes"]:
        need(set(c)=={"path","edit","realRecord","detailRecovered","galleryRecovered","validations","discarded","responsive","businessWrites"},"campos de ruta")
        edit=c["path"].endswith("/editar")
        gallery=c["path"]=="/categorias/1/editar"
        need(c["edit"] is edit and c["realRecord"] is edit and c["detailRecovered"] is edit and c["galleryRecovered"] is gallery and
             c["validations"] is True and c["discarded"] is True and c["responsive"]==16 and c["businessWrites"]==0,"controles "+c["path"])
    print("QA_LOTE04_LIVE_RESULT=PASS routes=4 widths=16 writes=0")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("Modo inválido")
