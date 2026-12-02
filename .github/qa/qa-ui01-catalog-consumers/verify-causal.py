"""Exact causal predecessor and read-only scope for the new catalog consumer batch."""
import json
import os
import subprocess

BASE = "2cb185b8ee5714d594b17cf9f6a6f9b463518de6"
FAILED = "0cf03977fcdd3922949efc0b7c09067b75f408a6"
CORRECTION = frozenset((
    ".github/workflows/qa-ui01-catalog-consumers.yml",
    ".github/qa/qa-ui01-catalog-consumers/verify-causal.py",
    "CHANGELOG_AI.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md",
))
ALLOWED = frozenset((
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_CERTIFICACION_LIVE_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CIERRE_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md",
    ".github/qa/qa-ui01-catalog-consumers/qa-catalog-consumers.qa.ts",
    ".github/qa/qa-ui01-catalog-consumers/playwright.qa-catalog-consumers.config.ts",
    ".github/qa/qa-ui01-catalog-consumers/verify-causal.py",
    ".github/workflows/qa-ui01-catalog-consumers.yml",
))
def require(ok, label):
    if not ok:
        raise RuntimeError("QA_CATALOG_FINAL_BLOCKED: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def api(suffix):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and
        os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
        os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("QA_BEFORE")==FAILED,"identity")
head=os.environ["GITHUB_SHA"]
require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==FAILED and
        git("rev-parse",FAILED+"^")==BASE,"exact corrective chain")
require(set(git("diff","--name-only",FAILED,head).splitlines())==CORRECTION,"exact correction scope")
require(set(git("diff","--name-only",BASE,FAILED).splitlines())==ALLOWED,"exact original scope")
subprocess.check_call(["git","diff","--check",FAILED,head])
failed=api("actions/runs/46917784464")
require(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["status"]=="completed" and
        failed["conclusion"]=="failure" and failed["run_attempt"]==1,"failed predecessor")
fj=api("actions/runs/46917784464/jobs?per_page=100")
fjobs={x["id"]:x for x in fj["jobs"]}
require(fj["total_count"]==len(fj["jobs"])==3 and set(fjobs)=={143590492269,143590664564,143590665645},"failed job identity")
require(fjobs[143590492269]["conclusion"]=="failure" and fjobs[143590664564]["conclusion"]=="failure" and
        fjobs[143590665645]["conclusion"]=="skipped","no browser cases executed")
fsteps={s["name"]:s["conclusion"] for s in fjobs[143590492269]["steps"]}
require(fsteps.get("Scope Lock y causalidad de controles aprobados")=="failure" and
        fsteps.get("Inventario actual de consumidores de catalogos")=="skipped","exact failed step")
require(api("branches/qa")["commit"]["sha"]==head,"current QA HEAD")
require(set(git("diff","--name-only",BASE,head).splitlines())==ALLOWED,"exact changeset")
subprocess.check_call(["git","diff","--check",BASE,head])
subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md"])
run=api("actions/runs/46914406830")
require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed" and
        run["conclusion"]=="success" and run["run_attempt"]==1,"prior LIVE causal run")
j=api("actions/runs/46914406830/jobs?per_page=100")
require(j["total_count"]==len(j["jobs"])==3,"prior job count")
jobs={x["id"]:x for x in j["jobs"]}
require(set(jobs)=={143578282982,143578533608,143580900294} and
        all(x["conclusion"]=="success" for x in jobs.values()),"prior required closure")
steps={s["name"]:s["conclusion"] for s in jobs[143578533608]["steps"]}
require(all(steps.get(name)=="success" for name in (
    "Revalidar identidad por capa y readiness",
    "Validar consumidores desplegados sin escrituras de negocio",
    "Comprobar revocación independiente")),"prior deployed evidence")
print("QA_CATALOG_FINAL_CAUSAL=PASS prior=46914406830 recovered=46917784464 no_runtime_changes=YES")
