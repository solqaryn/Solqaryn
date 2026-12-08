"""Lote 06: cierre causal de almacenes y ubicaciones, sólo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="aa38d28920ffe0d5fc98c5045b913cc2ce513bbd"
CAUSAL="3f980eb770f6bf84185a467ddee377ae1a2aba32"
RUN=48065331748
FAILED="3a01ff29f969e2cdf6945f15066fe7c4fc519519"
FAILED_RUN=48070286804
SPEC="frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts"
REPAIR_FILES=set(["frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts",".github/qa/qa-ui01-lote06-formularios.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote06-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_06_ALMACENES_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
FRONTEND_APPROVED_STEPS=["Regresión de límite de galerías de categorías","Regresión de galería privada de sucursales","Regresión de galerías privadas de almacenes, ubicaciones y proveedores","Regresión de contrato del historial comercial","Regresión de catálogos y métodos de pago","Regresión de tabla única de Clientes","Regresión de edición y stock inicial de variantes","Regresión de consulta de registros y catálogo de permisos","Regresión de rutas únicas y permisos","Regresión del contrato visual empresarial","Regresión de listados de Solicitudes, Centros de costo y Cuentas por cobrar"]
SWEEP_JOBS={147491287403:"768,1024,1280,1440",147491287496:"320,360,375,390",147491287530:"412,414,430,480",147491287745:"1920,2048,2400,2560"}
BACKEND_SHA="e6d261df7cf684f9b6185de3890eb4876ab2e1f0"
BACKEND_RUN=47953981144
MATRIX="docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
FILES=set(["frontend/src/app/features/almacenes/almacenes-list.component.ts","frontend/src/app/features/almacenes/almacenes-list.component.html","frontend/src/app/features/almacenes/almacen-form.component.ts","frontend/src/app/features/almacenes/almacen-form.component.html","frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.html","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.html","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote06-formularios.py",".github/qa/qa-ui01-lote06-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_06_ALMACENES_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"])
DOCS={"CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",MATRIX,"docs/evidencias/QA_UI_01_LOTE_05_PROVEEDORES_2026-12-08.md"}
TARGETS={"/almacenes","/ubicaciones-almacen"}
CASES=set(["QA-UI-01 funcional: almacén, confirmación, persistencia, filtros y cancelación","QA-UI-01 funcional: ubicaciones y catálogo de padres vinculado al almacén","QA-UI-01 lote 06 catálogos y formulario recuperables /almacenes","QA-UI-01 lote 06 mutación y respuesta rechazada /almacenes","QA-UI-01 lote 06 catálogos y formulario recuperables /ubicaciones-almacen","QA-UI-01 lote 06 mutación y respuesta rechazada /ubicaciones-almacen"])
GROUPS={"320,360,375,390","412,414,430,480","768,1024,1280,1440","1920,2048,2400,2560"}

def need(ok,label):
    if not ok: raise SystemExit("QA_LOTE06_NO_GO: "+label)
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
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^") in (BASE,FAILED),"procedencia exacta")
    return head
def rows(ref):
    lines=git("show",ref+":"+MATRIX).splitlines()
    found=[l for l in lines if re.fullmatch(r"\| \x60[^\x60]+\x60 \|.*\| (CERTIFICADA|NO CERTIFICADA) \|",l)]
    return {l.split("|")[1].strip().strip(chr(96)):l for l in found}
def check_scope(head):
    need(git("rev-parse",BASE+"^")==CAUSAL and gh("branches/qa")["commit"]["sha"]==head,"base documental y HEAD")
    need(set(git("diff","--name-only",CAUSAL,BASE).splitlines())==DOCS,"cierre documental precedente")
    parent=git("rev-parse","HEAD^")
    if parent==FAILED:
        need(git("rev-parse",FAILED+"^")==BASE and
             set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES and
             set(git("diff","--name-only",FAILED,head).splitlines())==REPAIR_FILES and
             set(git("diff","--name-only",BASE,head).splitlines())==FILES|REPAIR_FILES,"recuperación exacta")
        subprocess.check_call(["git","diff","--check",FAILED,head])
        subprocess.check_call(["git","diff","--exit-code",FAILED,head,"--","frontend",":!"+SPEC,"backend","scripts","render.yaml",".agents","AGENTS.md"])
    else:
        need(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"changeset exacto")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts","render.yaml",".agents","AGENTS.md"])
    current=rows(head)
    need(len(current)==150 and rows(BASE)==current and sum(x.endswith("| CERTIFICADA |") for x in current.values())==20 and
         all(current[p].endswith("| NO CERTIFICADA |") for p in TARGETS),"20 certificaciones y dos rutas pendientes")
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
    print("QA_LOTE06_BACKEND_EQUIVALENCE=PASS tests=2731")
def recovery_jobs(head):
    need(git("rev-parse","HEAD^")==FAILED,"modo exclusivo de recuperación")
    check_scope(head)
    run=gh(f"actions/runs/{FAILED_RUN}")
    need(run["head_sha"]==FAILED and run["head_branch"]=="qa" and run["event"]=="push" and
         run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="failure","run fallido exacto")
    listing=gh(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in listing["jobs"]}
    need(listing["total_count"]==len(jobs)==35 and all(j["status"]=="completed" and j["conclusion"] in ("success","failure","skipped") for j in jobs.values()),"lista completa")
    need({j["id"] for j in jobs.values() if j["conclusion"]=="success"}=={147490992836,147491287193,147491287375,147491287457}|set(SWEEP_JOBS),"ocho trabajos aprobados")
    need({j["id"] for j in jobs.values() if j["conclusion"]=="failure"}=={147491287435,147494163169} and
         jobs[147494163009]["conclusion"]=="skipped","fallo de frontend y cierre; LIVE pendiente")
    return jobs
def sweep_equivalence(head):
    jobs=recovery_jobs(head)
    for job_id,widths in SWEEP_JOBS.items():
        need(jobs[job_id]["name"]=="sweep / Rutas y tema - "+widths,"grupo de resoluciones exacto")
        log=read_log(job_id)
        need("QA_LOTE06_FORMULARIOS=PASS cases=6 widths="+widths in log and re.search(r"6 passed \(",log),"JUnit y total "+widths)
        for case in CASES:
            pattern=r"✓\s+\d+\s+e2e/qa-functional-interactions\.qa\.ts:\d+:\d+\s+›\s+"+re.escape(case)+r"\s+\("
            need(len(re.findall(pattern,log))==1,"caso aprobado "+case+" "+widths)
    print("QA_LOTE06_SWEEP_EQUIVALENCE=PASS cases=24 widths=16")
def frontend_equivalence(head):
    jobs=recovery_jobs(head)
    job=jobs[147491287435]
    steps={s["number"]:s for s in job["steps"]}
    for number,name in enumerate(FRONTEND_APPROVED_STEPS,8):
        need(steps[number]["name"]==name and steps[number]["conclusion"]=="success","regresión previa "+name)
    need(steps[19]["name"]=="Regresión de operaciones financieras, inventario y configuración" and steps[19]["conclusion"]=="failure","grupo fallido exacto")
    need(all(steps[n]["conclusion"]=="skipped" for n in (20,21,22,23,24,26,27,28,29)),"controles aún pendientes")
    log=read_log(147491287435)
    need(re.search(r"Tests\s+4 failed\s+\|\s+55 passed \(59\)",log) and
         re.search(r"Test Files\s+1 failed\s+\|\s+7 passed \(8\)",log),"cuatro fallos y 55 casos aprobados")
    for name in ("impide que el listado anterior sobrescriba los almacenes filtrados",
                 "distingue carga, rechazo lógico, error de transporte y recuperación en ambos listados",
                 "cancela listado y opciones de padres del almacén anterior",
                 "limpia el catálogo dependiente y cancela su carga al restablecer filtros"):
        need(re.search(r"×\s+"+re.escape(name)+r"\s+",log),"fallo del contrato de prueba "+name)
    need("src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts (4 tests | 4 failed)" in log,"archivo exacto")
    print("QA_LOTE06_FRONTEND_EQUIVALENCE=PASS groups=11 preserved_group_cases=55 failed_cases=4")
def plan():
    head=scope()
    check_scope(head)
    run=gh(f"actions/runs/{RUN}")
    need(run["head_sha"]==CAUSAL and run["head_branch"]=="qa" and run["event"]=="push" and run["run_attempt"]==1 and
         run["status"]=="completed" and run["conclusion"]=="success","cierre causal lote 05")
    jobs=gh(f"actions/runs/{RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}=={147473792603,147474003194,147474003402,147474003405,147474003522,147474003901,147474003946,147474003976,147474003981,147478650072,147479496020},"once controles cierre previo")
    need("QA_LOTE05_PLAN=PASS preserved_routes=18 targeted_cases=6 routes=2" in read_log(147473792603),"plan previo")
    need("QA_LOTE05_LIVE_RESULT=PASS routes=2 widths=16 fixture=temporary" in read_log(147478650072),"validación previa")
    need("QA_LOTE05_CLOSURE=PASS routes=2" in read_log(147479496020),"cierre previo")
    backend(head)
    if git("rev-parse","HEAD^")==FAILED:
        sweep_equivalence(head)
        frontend_equivalence(head)
    print("QA_LOTE06_PLAN=PASS preserved_routes=20 targeted_cases=6 routes=2")
def junit(path):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS,"grupo exacto")
    cases=list(ET.parse(path).iter("testcase"))
    need(len(cases)==len(CASES) and {c.attrib["name"] for c in cases}==CASES,"seis casos exactos")
    need(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"sin fallos ni omisiones")
    print("QA_LOTE06_FORMULARIOS=PASS cases=6 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])
def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"},"estructura")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"identidad informe")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"seguridad")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"identidad servida")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha),"identidad "+tree)
            exact=git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree)
            test_only=tree=="frontend" and git("rev-parse","HEAD^")==FAILED and git("rev-parse",sha+":frontend")==git("rev-parse",FAILED+":frontend")
            if test_only:
                subprocess.check_call(["git","diff","--exit-code",FAILED,head,"--","frontend",":!"+SPEC])
            need(exact or test_only,"equivalencia "+tree)
    need(len(r["routes"])==2 and {c["path"] for c in r["routes"]}==TARGETS,"dos rutas")
    for c in r["routes"]:
        need(set(c)=={"path","responsive","modalResponsive","realEmpty","catalogRecovered","createRecovered","ownerAvailable","populatedEdit","gallery","parentFilter","businessWrites"},"campos ruta")
        need(all(c[k] is True for k in ("realEmpty","catalogRecovered","createRecovered")) and c["responsive"]==16 and c["modalResponsive"]==16 and c["businessWrites"]==0,"controles "+c["path"])
        need(all(type(c[k]) is bool for k in ("ownerAvailable","populatedEdit","gallery","parentFilter")) and c["gallery"]==c["populatedEdit"],"alcance real poblado")
        if c["path"]=="/almacenes": need(not c["parentFilter"],"filtro padre no aplica")
        if c["path"]=="/ubicaciones-almacen": need(c["parentFilter"]==c["ownerAvailable"],"filtro padre cuando existe propietario")
    populated=sum(c["populatedEdit"] for c in r["routes"])
    print("QA_LOTE06_LIVE_RESULT=PASS routes=2 widths=16 writes=0 populated="+str(populated))
    if populated<2:
        print("QA_LOTE06_DATA_PENDING: edición LIVE poblada no ejecutable en "+str(2-populated)+" rutas; no certificar esas rutas")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif sys.argv[1:]==["backend"]:
        head=scope()
        check_scope(head)
        backend(head)
    elif sys.argv[1:]==["sweep-equivalence"]:sweep_equivalence(scope())
    elif sys.argv[1:]==["frontend-equivalence"]:frontend_equivalence(scope())
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("Modo inválido")
