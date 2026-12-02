"""Verify exact causal predecessor, scope and selected residual changes."""
import json
import os
import subprocess
BASE="50eb53355a6bf8d0fa926f14bac25191ef77d665"
CAUSAL="325578a194b966b8bd0b21ecdd52b03913190422"
ALLOWED=frozenset((
    ".github/workflows/qa-ui01-residual.yml",
    ".github/qa/qa-ui01-residual/qa-residual.qa.ts",
    ".github/qa/qa-ui01-residual/playwright.qa-residual.config.ts",
    ".github/qa/qa-ui01-residual/plan-cuentas-readonly.py",
    ".github/qa/qa-ui01-residual/verify-causal.py",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/evidencias/QA_UI_01_RESIDUAL_CATALOGOS_PLAN_2026-12-01.md",
))
def require(ok,stage):
    if not ok: raise RuntimeError("QA residual blocked: "+stage)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
require(os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and
        os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("QA_BEFORE")==BASE,"identity")
head=os.environ["GITHUB_SHA"]
require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"fixed parent")
require(api("branches/qa")["commit"]["sha"]==head,"current HEAD")
require(set(git("diff","--name-only",BASE,head).splitlines())==ALLOWED,"exact residual changes")
subprocess.check_call(["git","diff","--check",BASE,head])
subprocess.check_call(["git","diff","--exit-code",CAUSAL,head,"--","backend","frontend","scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","render.yaml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-v10-source.py"])
r=api("actions/runs/46815114387")
require(r["head_sha"]==CAUSAL and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,"prior live certification")
jobs=api("actions/runs/46815114387/jobs?per_page=100")
require(jobs["total_count"]==len(jobs["jobs"]),"complete prior jobs")
j={x["id"]:x["conclusion"] for x in jobs["jobs"]}
require(all(j.get(i)=="success" for i in (143234708158,143234816642,143235258689,143235501804,143236516099)),"prior required gates")
print("QA_RESIDUAL_CAUSAL_SCOPE=PASS no_repeat_ddl=YES no_repeat_suites=YES")
