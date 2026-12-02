"""Exact causal predecessor and read-only scope for the new catalog consumer batch."""
import json
import os
import subprocess

BASE = "2cb185b8ee5714d594b17cf9f6a6f9b463518de6"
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
        os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("QA_BEFORE")==BASE,"identity")
head=os.environ["GITHUB_SHA"]
require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"exact parent")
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
print("QA_CATALOG_FINAL_CAUSAL=PASS prior=46914406830 no_runtime_changes=YES")
