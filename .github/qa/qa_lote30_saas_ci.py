"""Read-only causal gate for the exact approved L30 SaaS runtime."""
import os
from qa_catalog_recovery import api

RUNTIME_RUN = 49151617200
RUNTIME_SHA = "f30995ae62cbd7907139076b3477285c61170180"
REQUIRED_JOBS = {
    "plan": 151199559756,
    "ci / Higiene y scope": 151199633499,
    "ci / Frontend producción y routing": 151199633552,
    "ci / Backend Release y pruebas": 151199633594,
    "smoke / QA disponibilidad, aislamiento y smoke": 151199633605,
    "sweep / Rutas y tema - 320,360,375,390": 151199633751,
    "sweep / Rutas y tema - 412,414,430,480": 151199633756,
    "sweep / Rutas y tema - 1920,2048,2400,2560": 151199633796,
    "sweep / Rutas y tema - 768,1024,1280,1440": 151199633822,
    "verify-required-closure": 151205866029
}

def require(condition, label):
    if not condition:
        raise RuntimeError(label)

def verify_runtime_payload(run, payload):
    require(run["id"] == RUNTIME_RUN and run["head_sha"] == RUNTIME_SHA
            and run["head_branch"] == "qa" and run["event"] == "push"
            and run["run_attempt"] == 1 and run["status"] == "completed"
            and run["conclusion"] == "success", "Exact approved runtime run")
    jobs = payload["jobs"]
    require(len(jobs) == payload["total_count"], "Complete CI job list")
    active = [j for j in jobs if j["conclusion"] != "skipped"]
    require(len(active) == len(REQUIRED_JOBS)
            and {j["name"]: j["id"] for j in active} == REQUIRED_JOBS
            and all(j["status"] == "completed" and j["conclusion"] == "success"
                    and j["run_id"] == RUNTIME_RUN and j["head_sha"] == RUNTIME_SHA
                    for j in active), "Exact runtime jobs and final closure")
    return len(active)

def verify_runtime_ci():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Lote 30 SaaS poblado LIVE",
            "Exact QA caller")
    run = api(f"actions/runs/{RUNTIME_RUN}")
    jobs = api(f"actions/runs/{RUNTIME_RUN}/jobs?per_page=100")
    count = verify_runtime_payload(run, jobs)
    print(f"QA_LOTE30_RUNTIME_CAUSAL=PASS jobs={count} finalClosure=PASS", flush=True)

if __name__ == "__main__":
    verify_runtime_ci()
