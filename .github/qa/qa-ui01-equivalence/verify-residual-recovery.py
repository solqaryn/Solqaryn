"""QA-only recovery: no runtime edits; retain the completed public LIVE evidence."""
import json
import os
import re
import subprocess

BASE="6fd153aa7a24da73ac739dfaf260c3dea2637e69"
FILES=frozenset([".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa-ui01-equivalence/verify-residual-recovery.py",".github/workflows/qa-ui01-equivalence-residual-recovery.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md"])
def require(ok,label):
    if not ok:
        raise RuntimeError("QA_RESIDUAL_RECOVERY_BLOCKED: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
def run_info(run_id,sha):
    r=api(f"actions/runs/{run_id}")
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["event"]=="push" and
            r["run_attempt"]==1 and r["status"]=="completed" and r["conclusion"]=="failure","Exact predecessor")
    j=api(f"actions/runs/{run_id}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs),"Complete prior jobs")
    return jobs
def main():
    head=os.environ.get("GITHUB_SHA","")
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
            os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Recuperacion funcional local de nueve interfaces","QA identity")
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Exact recovery files")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","render.yaml","Dockerfile",".dockerignore",".github/workflows/qa-ui01-equivalence.yml",".github/qa/qa-ui01-equivalence/verify.py",".github/qa/qa-ui01-equivalence/verify-live-recovery.py",".github/qa/qa-ui01-equivalence/qa-equivalence-residual.qa.ts",".github/qa/qa-ui01-equivalence/playwright.qa-equivalence-residual.config.ts",".github/workflows/qa-ui01-equivalence-live-recovery.yml"])
    require(api("branches/qa")["commit"]["sha"]==head,"Concurrent QA HEAD")
    old=run_info(47009954412,"7a27eb82e9ec69adfe458bf970eee22604244bae")
    require({i:j["conclusion"] for i,j in old.items()}=={143924921852:"success",143925174102:"failure",143925174144:"cancelled",143966745335:"failure"},"Original job conclusions")
    s={x["name"]:x["conclusion"] for x in old[143925174144]["steps"]}
    require(s.get("Preparar API y MySQL aislado")=="success" and s.get("Preparar navegador y frontend local")=="cancelled" and s.get("Ejecutar nueve recuperaciones nuevas sin repetir pruebas verdes")=="skipped","No prior local E2E was executed")
    live=run_info(47013779643,BASE)
    require({i:j["conclusion"] for i,j in live.items()}=={143938021338:"success",143938257005:"success",143943192911:"failure"},"Preserved public LIVE and missing authentication")
    s={x["name"]:x["conclusion"] for x in live[143938257005]["steps"]}
    require(all(s.get(k)=="success" for k in ("Preparar identidad y revalidar las 42 denegaciones","Rutas protegidas y funcionalidad LIVE con cuenta QA existente","Comprobar estabilidad causal final")),"Public LIVE checks")
    # The authenticated control was explicitly NOT_RUN; do not certify it or invoke it without an authorized account.
    print("QA_RESIDUAL_RECOVERY_PLAN=PASS prior_local_e2e=0 prior_public_live=preserved authenticated=not_run",flush=True)
if __name__=="__main__":
    main()
