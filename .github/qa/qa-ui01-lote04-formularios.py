"""Cierre causal de formularios del lote 04, exclusivo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="cab57075fc65d7a4bfeb56172ad511b38040bf6b"
PRIOR="7083af39f1e953e08b3dd9815e3912135676a499"
PRIOR_RUN=47944933933
FAILED="8e0a4496f83333c75d861e779d86df6691d238dd"
FAILED_RUN=47949399338
SCHEMA_RUN=47949399243
HYGIENE_FAILED="72c5ea8958ef1aa7f35e5566a7b874c4024bbd90"
HYGIENE_RUN=47952309888
LOG_FAILED="29fbd284759d9ae97099f0659a9f5638c041cb42"
LOG_RUN=47953436661
LIVE_BASE="e6d261df7cf684f9b6185de3890eb4876ab2e1f0"
LIVE_FAILED_RUN=47953981144
LIVE_SCHEMA_RUN=47952309602
EMPTY_BASE="5722cbd4c1735f34a36c8662ee9cdda750bb8207"
EMPTY_RUN=48036724005
CATEGORY_BASE="f2567369fbf25d5784d2476131159eb476355019"
CATEGORY_CAUSAL="9cd008ff88b3e4f7c8a4a7e2b7369ce1f9812a71"
CATEGORY_CAUSAL_RUN=48037615678
CATEGORY_PLAN_FAILED="d11be4d9d9ba4a5b94593c2909b406603c7db7de"
CATEGORY_PLAN_FAILED_RUN=48043027552
CATEGORY_PLAN_REPAIR_FILES=set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
CATEGORY_FILES=set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote04-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
CATEGORY_TARGET="/categorias/1/editar"
CATEGORY_PRESERVED={"/categorias/nueva","/tipo-clientes/nuevo","/tipo-clientes/1/editar"}
EMPTY_FILES=set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote04-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
LIVE_FILES=set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
HYGIENE_FILES=set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
RECOVERY_FILES=set(["backend/src/Application/Services/TipoClienteService.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md"])
FAILED_CASE="QA-UI-01 lote 04 clasificación del sistema no predeterminada"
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
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^") in (BASE,FAILED,HYGIENE_FAILED,LOG_FAILED,LIVE_BASE,EMPTY_BASE,CATEGORY_BASE,CATEGORY_PLAN_FAILED),"procedencia")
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
    if git("rev-parse","HEAD^") in (CATEGORY_BASE,CATEGORY_PLAN_FAILED):
        category_final_plan(head)
        return
    if git("rev-parse","HEAD^")==EMPTY_BASE:
        empty_recovery_plan(head)
        return
    if git("rev-parse","HEAD^")==LIVE_BASE:
        live_only_plan(head)
        return
    if git("rev-parse","HEAD^") in (FAILED,HYGIENE_FAILED,LOG_FAILED):
        recovery_plan(head)
        return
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
def expected_cases():
    families={"/categorias","/tipo-clientes"}
    expected={"QA-UI-01 lote 04 detalle recuperable "+p for p in families}
    expected.update("QA-UI-01 lote 04 validación de alta "+p for p in families)
    expected.update({"QA-UI-01 lote 04 galería de categoría recuperable","QA-UI-01 lote 04 clasificación del sistema no predeterminada"})
    expected.update("QA-UI-01 formularios: alta y validación local "+p for p in ("/categorias/nueva","/tipo-clientes/nuevo"))
    expected.update("QA-UI-01 formularios: detalle de edición y recuperación "+p+"/1/editar" for p in families)
    expected.update("QA-UI-01 cierre formularios: altas y ediciones con MySQL "+p for p in families)
    return expected
def prior_run(run_id,conclusion):
    r=gh(f"actions/runs/{run_id}")
    need(r["head_sha"]==FAILED and r["head_branch"]=="qa" and r["status"]=="completed" and
         r["conclusion"]==conclusion and r["event"]=="push" and r["run_attempt"]==1,"ejecución causal "+str(run_id))
def frontend_equivalence(head):
    need(git("rev-parse","HEAD^") in (FAILED,HYGIENE_FAILED,LOG_FAILED) and set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY_FILES,"alcance recuperación frontend")
    need(git("rev-parse",FAILED+":frontend")==git("rev-parse",head+":frontend"),"árbol frontend intacto")
    prior_run(FAILED_RUN,"failure")
    jobs=gh(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]),"lista completa de trabajos")
    matching=[j for j in jobs["jobs"] if j["id"]==147083350749]
    need(len(matching)==1,"trabajo frontend exacto")
    j=matching[0]
    need(j["run_id"]==FAILED_RUN and j.get("head_sha",FAILED)==FAILED and j["status"]=="completed" and
         j["conclusion"]=="success" and j["name"]=="ci / Frontend producción y routing","frontend aprobado")
    print("QA_LOTE04_FRONTEND_EQUIVALENCE=PASS")
def recovery_plan(head):
    need(git("rev-parse",FAILED+"^")==BASE and gh("branches/qa")["commit"]["sha"]==head,"base fallida y HEAD")
    parent=git("rev-parse","HEAD^")
    if parent==LOG_FAILED:
        need(git("rev-parse",LOG_FAILED+"^")==HYGIENE_FAILED and
             set(git("diff","--name-only",LOG_FAILED,head).splitlines())==HYGIENE_FILES,"alcance exacto de reparación de lectura")
        subprocess.check_call(["git","diff","--exit-code",LOG_FAILED,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows"])
        subprocess.check_call(["git","diff","--check",LOG_FAILED,head])
        log_run=gh(f"actions/runs/{LOG_RUN}")
        need(log_run["head_sha"]==LOG_FAILED and log_run["head_branch"]=="qa" and
             log_run["status"]=="completed" and log_run["conclusion"]=="failure" and
             log_run["run_attempt"]==1 and log_run["event"]=="push","identidad del intento de lectura")
        log_jobs=gh(f"actions/runs/{LOG_RUN}/jobs?per_page=100")
        need(log_jobs["total_count"]==len(log_jobs["jobs"]) and
             all(j["status"]=="completed" and j["conclusion"] in ("failure","skipped") for j in log_jobs["jobs"]) and
             {j["id"] for j in log_jobs["jobs"] if j["conclusion"]=="failure"}=={147097204825,147097463201},"bloqueo exclusivo de lectura y cierre")
    if parent in (HYGIENE_FAILED,LOG_FAILED):
        hygiene_head=LOG_FAILED if parent==LOG_FAILED else head
        need(git("rev-parse",HYGIENE_FAILED+"^")==FAILED and
             set(git("diff","--name-only",HYGIENE_FAILED,hygiene_head).splitlines())==HYGIENE_FILES,"alcance reparación de higiene")
        subprocess.check_call(["git","diff","--exit-code",HYGIENE_FAILED,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows"])
        previous_run=gh(f"actions/runs/{HYGIENE_RUN}")
        need(previous_run["head_sha"]==HYGIENE_FAILED and previous_run["head_branch"]=="qa" and
             previous_run["status"]=="completed" and previous_run["conclusion"]=="failure" and
             previous_run["run_attempt"]==1 and previous_run["event"]=="push","identidad de recuperación bloqueada")
        previous_jobs=gh(f"actions/runs/{HYGIENE_RUN}/jobs?per_page=100")
        need(previous_jobs["total_count"]==len(previous_jobs["jobs"]) and
             all(j["status"]=="completed" and j["conclusion"] in ("failure","skipped") for j in previous_jobs["jobs"]) and
             {j["id"] for j in previous_jobs["jobs"] if j["conclusion"]=="failure"}=={147093273325,147093402513},"bloqueo previo exclusivo de plan y cierre")
        subprocess.check_call(["git","diff","--check",HYGIENE_FAILED,head])
    need(set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES,"lote original exacto")
    need(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY_FILES,"recuperación exacta")
    subprocess.check_call(["git","diff","--check",FAILED,head])
    subprocess.check_call(["git","diff","--exit-code",FAILED,head,"--","frontend","scripts","render.yaml",".agents","AGENTS.md","backend/src/Infrastructure","backend/src/Infrastructure.Migrations","backend/src/API","backend/src/Domain"])
    frontend_equivalence(head)
    prior_run(SCHEMA_RUN,"success")
    schema=gh(f"actions/runs/{SCHEMA_RUN}/jobs?per_page=100")
    need(schema["total_count"]==len(schema["jobs"])==1 and schema["jobs"][0]["id"]==147083211555 and
         schema["jobs"][0]["conclusion"]=="success","esquema anterior aprobado")
    jobs=gh(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    groups={147083350588:"320,360,375,390",147083350658:"412,414,430,480",
            147083350565:"768,1024,1280,1440",147083350573:"1920,2048,2400,2560"}
    success={147083212822,147083350568,147083350644,147083350695,147083350749}
    failures=set(groups)|{147088136052}
    need(jobs["total_count"]==len(jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("success","failure","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}==success and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="failure"}==failures and
         any(j["id"]==147088136977 and j["conclusion"]=="skipped" for j in jobs["jobs"]),"fallos y aprobaciones causales")
    expected=expected_cases()-{FAILED_CASE}
    for job_id,widths in groups.items():
        j=next(x for x in jobs["jobs"] if x["id"]==job_id)
        need(j["name"]=="sweep / Rutas y tema - "+widths,"grupo de resolución")
        # GitHub CLI exige autorización explícita para leer logs con ANSI.
        # Capturar sin emitir el contenido; eliminar las secuencias antes de analizarlo.
        logs=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job_id}/logs"],text=True)
        logs=re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",logs)
        passed=re.findall(r"✓\s+\d+\s+e2e/qa-functional-interactions\.qa\.ts:\d+:\d+\s+›\s+(.+?)\s+\([^)]+\)",logs)
        failed=re.findall(r"✘\s+\d+\s+e2e/qa-functional-interactions\.qa\.ts:\d+:\d+\s+›\s+(.+?)\s+\([^)]+\)",logs)
        need(len(passed)==11 and set(passed)==expected and failed==[FAILED_CASE] and "11 passed" in logs and
             "1 failed" in logs and "Error: Respuesta API HTTP 400" in logs and
             "qa-functional-interactions.qa.ts:4501:11" in logs,"once casos aprobados y fallo de restauración "+widths)
    previous,current=rows(FAILED),rows(head)
    need(len(previous)==len(current)==150 and previous==current and
         sum(x.endswith("| CERTIFICADA |") for x in current.values())==14 and
         all(current[k].endswith("| NO CERTIFICADA |") for k in TARGETS),"matriz sin certificación anticipada")
    print("QA_LOTE04_RECOVERY_PLAN=PASS preserved_cases=44 pending_cases=4")
def live_only_plan(head):
    need(git("rev-parse","HEAD^")==LIVE_BASE and git("rev-parse",LIVE_BASE+"^")==LOG_FAILED and
         gh("branches/qa")["commit"]["sha"]==head,"base LIVE exacta y HEAD")
    need(set(git("diff","--name-only",LIVE_BASE,head).splitlines())==LIVE_FILES,"alcance exclusivo LIVE")
    subprocess.check_call(["git","diff","--check",LIVE_BASE,head])
    subprocess.check_call(["git","diff","--exit-code",LIVE_BASE,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/qa/qa-ui01-lote04-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml"])
    current=rows(head)
    need(rows(LIVE_BASE)==current and len(current)==150 and
         sum(x.endswith("| CERTIFICADA |") for x in current.values())==14 and
         all(current[k].endswith("| NO CERTIFICADA |") for k in TARGETS),"matriz y certificaciones intactas")
    run=gh(f"actions/runs/{LIVE_FAILED_RUN}")
    need(run["head_sha"]==LIVE_BASE and run["head_branch"]=="qa" and run["event"]=="push" and
         run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="failure","run funcional causal")
    jobs=gh(f"actions/runs/{LIVE_FAILED_RUN}/jobs?per_page=100")
    success={147099084657,147099259208,147099259358,147099259441,147099259518,
             147099259535,147099259661,147099259694,147099259767}
    need(jobs["total_count"]==len(jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("success","failure","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}==success and
         {j["name"] for j in jobs["jobs"] if j["conclusion"]=="failure"}=={"lote04-live","verify-required-closure"} and
         any(j["id"]==147101479464 and j["name"]=="lote04-live" and j["conclusion"]=="failure" for j in jobs["jobs"]),"nueve aprobaciones y fallo exclusivo LIVE y cierre")
    def read_log(job_id):
        log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job_id}/logs"],text=True)
        return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",log)
    planned=read_log(147099084657)
    need("QA_LOTE04_RECOVERY_PLAN=PASS preserved_cases=44 pending_cases=4" in planned and
         "QA_LOTE04_FRONTEND_EQUIVALENCE=PASS" in planned,"evidencia 44 casos preservados")
    backend_log=read_log(147099259441)
    need(re.search(r"Passed!\s+- Failed:\s+0, Passed:\s+2731, Skipped:\s+0, Total:\s+2731",backend_log),"2731 pruebas backend")
    groups={147099259661:"320,360,375,390",147099259535:"412,414,430,480",
            147099259694:"768,1024,1280,1440",147099259767:"1920,2048,2400,2560"}
    for job_id,widths in groups.items():
        j=next(x for x in jobs["jobs"] if x["id"]==job_id)
        need(j["name"]=="sweep / Rutas y tema - "+widths,"grupo exacto")
        log=read_log(job_id)
        need("QA_LOTE04_FORMULARIOS=PASS cases=1 widths="+widths in log and
             "QA_LOTE04_PREDETERMINADA=PASS retained=YES persisted=YES unique=YES" in log,"persistencia y caso dirigido "+widths)
    live_log=read_log(147101479464)
    need("QA_LOTE04_LIVE=FAIL stage=initial deployed identity QA_LOTE04_LIVE_NO_GO:deployed source equivalence not established" in live_log,"causa exclusiva de identidad")
    schema=gh(f"actions/runs/{LIVE_SCHEMA_RUN}")
    need(schema["head_sha"]==HYGIENE_FAILED and schema["head_branch"]=="qa" and schema["event"]=="push" and
         schema["status"]=="completed" and schema["conclusion"]=="success","esquema Oracle aprobado")
    need(git("rev-parse",HYGIENE_FAILED+":backend")==git("rev-parse",head+":backend"),"backend idéntico a esquema aprobado")
    print("QA_LOTE04_LIVE_ONLY_PLAN=PASS preserved_cases=48 backend_tests=2731")
def empty_recovery_plan(head):
    need(git("rev-parse","HEAD^")==EMPTY_BASE and git("rev-parse",EMPTY_BASE+"^")==LIVE_BASE and
         gh("branches/qa")["commit"]["sha"]==head,"base exacta de recuperación de catálogo vacío")
    need(set(git("diff","--name-only",EMPTY_BASE,head).splitlines())==EMPTY_FILES,"alcance exacto")
    subprocess.check_call(["git","diff","--check",EMPTY_BASE,head])
    subprocess.check_call(["git","diff","--exit-code",LIVE_BASE,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml"])
    current=rows(head)
    need(rows(EMPTY_BASE)==current and len(current)==150 and
         sum(x.endswith("| CERTIFICADA |") for x in current.values())==14 and
         all(current[k].endswith("| NO CERTIFICADA |") for k in TARGETS),"matriz y certificaciones intactas")
    run=gh(f"actions/runs/{EMPTY_RUN}")
    need(run["head_sha"]==EMPTY_BASE and run["head_branch"]=="qa" and run["event"]=="push" and
         run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="failure","run causal vacío")
    jobs=gh(f"actions/runs/{EMPTY_RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("success","failure","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}=={147375275472} and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="failure"}=={147375469824,147376480951},"plan aprobado y único fallo LIVE")
    def read_log(job_id):
        log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job_id}/logs"],text=True)
        return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",log)
    need("QA_LOTE04_LIVE_ONLY_PLAN=PASS preserved_cases=48 backend_tests=2731" in read_log(147375275472),"48 casos y 2731 pruebas preservados")
    live_log=read_log(147375469824)
    need(all(marker in live_log for marker in (
         "QA_LOTE04_LIVE_IDENTITY=PASS","QA_LOTE04_LIVE_CONTEXT=PASS",
         "QA_LOTE04_LIVE=FAIL stage=/categorias read existing fixture QA_LOTE04_LIVE_NO_GO:existing LIVE record required /categorias")),
         "causa exacta sin registro y contexto aprobado")
    print("QA_LOTE04_EMPTY_RECOVERY_PLAN=PASS preserved_cases=48 backend_tests=2731")
def category_final_plan(head):
    parent=git("rev-parse","HEAD^")
    need(parent in (CATEGORY_BASE,CATEGORY_PLAN_FAILED) and git("rev-parse",CATEGORY_BASE+"^")==CATEGORY_CAUSAL and
         gh("branches/qa")["commit"]["sha"]==head,"base documental exacta y HEAD")
    if parent==CATEGORY_PLAN_FAILED:
        need(git("rev-parse",CATEGORY_PLAN_FAILED+"^")==CATEGORY_BASE and
             set(git("diff","--name-only",CATEGORY_PLAN_FAILED,head).splitlines())==CATEGORY_PLAN_REPAIR_FILES,"reparación exacta del plan")
        subprocess.check_call(["git","diff","--check",CATEGORY_PLAN_FAILED,head])
        subprocess.check_call(["git","diff","--exit-code",CATEGORY_PLAN_FAILED,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows",".github/qa/qa-ui01-lote04-live.mjs"])
        failed=gh(f"actions/runs/{CATEGORY_PLAN_FAILED_RUN}")
        need(failed["head_sha"]==CATEGORY_PLAN_FAILED and failed["head_branch"]=="qa" and
             failed["event"]=="push" and failed["run_attempt"]==1 and failed["status"]=="completed" and
             failed["conclusion"]=="failure","identidad exacta del plan bloqueado")
        failed_jobs=gh(f"actions/runs/{CATEGORY_PLAN_FAILED_RUN}/jobs?per_page=100")
        need(failed_jobs["total_count"]==len(failed_jobs["jobs"]) and
             all(j["status"]=="completed" and j["conclusion"] in ("failure","skipped") for j in failed_jobs["jobs"]) and
             {j["id"] for j in failed_jobs["jobs"] if j["conclusion"]=="failure"}=={147396958846,147397108161},"fallo exclusivo del plan, sin operación LIVE")
        failed_log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/147396958846/logs"],text=True)
        need("QA_LOTE04_NO_GO: run causal aprobado" in failed_log,"causa exacta del identificador incorrecto")
    need(set(git("diff","--name-only",CATEGORY_CAUSAL,CATEGORY_BASE).splitlines())=={
         "CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",MATRIX,
         "docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md"},"certificación previa solo documental")
    need(set(git("diff","--name-only",CATEGORY_BASE,head).splitlines())==CATEGORY_FILES,"alcance edición categoría")
    subprocess.check_call(["git","diff","--check",CATEGORY_BASE,head])
    subprocess.check_call(["git","diff","--exit-code",CATEGORY_CAUSAL,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml"])
    prior,current=rows(CATEGORY_CAUSAL),rows(head)
    need(len(current)==150 and len(prior)==150 and rows(CATEGORY_BASE)==current and
         sum(x.endswith("| CERTIFICADA |") for x in current.values())==17,"17 certificaciones preservadas")
    need({k for k in current if current[k].endswith("| CERTIFICADA |") and not prior[k].endswith("| CERTIFICADA |")}==CATEGORY_PRESERVED and
         current[CATEGORY_TARGET].endswith("| NO CERTIFICADA |"),"tres rutas independientes aprobadas y una pendiente")
    run=gh(f"actions/runs/{CATEGORY_CAUSAL_RUN}")
    need(run["head_sha"]==CATEGORY_CAUSAL and run["head_branch"]=="qa" and run["event"]=="push" and
         run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="success","run causal aprobado")
    jobs=gh(f"actions/runs/{CATEGORY_CAUSAL_RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and
         all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]) and
         {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}=={147378327728,147378520780,147379172557},"plan, LIVE y cierre anteriores")
    def read_log(job_id):
        log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job_id}/logs"],text=True)
        return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",log)
    need("QA_LOTE04_EMPTY_RECOVERY_PLAN=PASS preserved_cases=48 backend_tests=2731" in read_log(147378327728),"48 casos y 2731 pruebas anteriores")
    live_log=read_log(147378520780)
    need("QA_LOTE04_LIVE_SUBSET_RESULT=PASS routes=3 widths=16 writes=0 excluded=/categorias/1/editar" in live_log and
         "QA_LOTE04_LIVE_DATA_BLOCKED route=/categorias/1/editar reason=catalogo_real_vacio rows=0" in live_log,"única brecha causal")
    for route in CATEGORY_PRESERVED:
        need("QA_LOTE04_LIVE_ROUTE=PASS route="+route+" widths=16" in live_log,"ruta previa "+route)
    need("QA_LOTE04_SUBSET_CLOSURE=PASS routes=3; /categorias/1/editar NO CERTIFICADA" in read_log(147379172557),"cierre de tres rutas")
    print("QA_LOTE04_CATEGORY_PLAN=PASS preserved_routes=17 preserved_cases=48 backend_tests=2731 pending_routes=1")
def junit(path,retry=False):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS,"grupo exacto")
    cases=list(ET.parse(path).iter("testcase"))
    expected={FAILED_CASE} if retry else expected_cases()
    need(len(cases)==len(expected) and {c.attrib["name"] for c in cases}==expected,"casos dirigidos exactos")
    need(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"sin fallos u omisiones")
    print("QA_LOTE04_FORMULARIOS=PASS cases="+str(len(expected))+" widths="+os.environ["QA_RESPONSIVE_WIDTHS"])
def result(path,empty_recovery=False,category_final=False):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(empty_recovery==(git("rev-parse","HEAD^")==EMPTY_BASE) and category_final==(git("rev-parse","HEAD^") in (CATEGORY_BASE,CATEGORY_PLAN_FAILED)),"modo exacto de recuperación")
    fields={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"}
    if empty_recovery: fields.add("blocked")
    if category_final: fields.update(("preserved","fixture"))
    need(set(r)==fields,"estructura del informe")
    blocked=r.get("blocked",[])
    need(blocked in ([],[{"path":"/categorias/1/editar","reason":"catalogo_real_vacio","rows":0}]),"única exclusión permitida por ausencia real")
    if not empty_recovery: need(not blocked,"sin exclusiones en cierre completo")
    targets=TARGETS-{x["path"] for x in blocked}
    if category_final:
        need(r["preserved"]==["/categorias/nueva","/tipo-clientes/nuevo","/tipo-clientes/1/editar"],"tres rutas preservadas explícitamente")
        fixture=r["fixture"]
        need(fixture in ({"mode":"existing","created":False,"cleaned":False,"post":0,"deleted":0},
                         {"mode":"temporary","created":True,"cleaned":True,"post":1,"deleted":1}),"ciclo de vida autorizado y verificado")
        targets={CATEGORY_TARGET}
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"identidad del informe")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==len(blocked),"seguridad")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"identidad servida")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"equivalencia "+tree)
    need(len(r["routes"])==len(targets) and {c["path"] for c in r["routes"]}==targets,"rutas exactas y exclusión explícita")
    for c in r["routes"]:
        need(set(c)=={"path","edit","realRecord","detailRecovered","galleryRecovered","validations","discarded","responsive","businessWrites"},"campos de ruta")
        edit=c["path"].endswith("/editar")
        gallery=c["path"]=="/categorias/1/editar"
        need(c["edit"] is edit and c["realRecord"] is edit and c["detailRecovered"] is edit and c["galleryRecovered"] is gallery and
             c["validations"] is True and c["discarded"] is True and c["responsive"]==16 and c["businessWrites"]==0,"controles "+c["path"])
    if category_final:
        print("QA_LOTE04_CATEGORY_RESULT=PASS routes=1 preserved=3 widths=16 fixture="+r["fixture"]["mode"])
    elif blocked:
        print("QA_LOTE04_LIVE_SUBSET_RESULT=PASS routes=3 widths=16 writes=0 excluded=/categorias/1/editar")
    else:
        print("QA_LOTE04_LIVE_RESULT=PASS routes=4 widths=16 writes=0")
    if os.environ.get("GITHUB_OUTPUT"):
        with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
            out.write("routes="+str(len(targets))+"\n")
            out.write("blocked="+str(len(blocked))+"\n")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif sys.argv[1:]==["frontend"]:frontend_equivalence(scope())
    elif len(sys.argv)==3 and sys.argv[1] in ("junit","junit-retry"):junit(sys.argv[2],sys.argv[1]=="junit-retry")
    elif len(sys.argv)==3 and sys.argv[1] in ("result","result-empty-recovery","result-category-final"):result(sys.argv[2],sys.argv[1]=="result-empty-recovery",sys.argv[1]=="result-category-final")
    else:raise SystemExit("Modo inválido")
