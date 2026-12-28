"""AUTH09: medición acotada en QA activo; sin reintentos ni secretos en salida."""
import concurrent.futures,json,os,ssl,time,urllib.request,urllib.error,math,sys
from pathlib import Path
BASE="https://admin.solqarynqa.cloud/api"
EXPECTED="d85feca9dcdcea63c2214e99b86118c0c201bb06"
EXPECTED_FRONTEND="6761f805f11c4fb95fa6a9c0be5e504d8544335a"
if (os.getenv("CI"),os.getenv("GITHUB_REPOSITORY"),os.getenv("GITHUB_REF")) != ("true","solqaryn/Solqaryn","refs/heads/qa"):
    raise SystemExit("QA scope required")
user=os.getenv("QA_LIVE_USERNAME",""); password=os.getenv("QA_LIVE_PASSWORD",""); tenant=None; expected_company=os.getenv("QA_LIVE_EXPECTED_COMPANY","")
out=Path(os.environ["RUNNER_TEMP"])/"auth09-live.json"
report={"runtime_expected":EXPECTED,"sample":3,"budget":{"login_p95_ms":2500,"journey_max_ms":5000},"rate_limit":"fixed window per trusted IP; effective minimum 5/min from source contract","cold":"not_observed"}
def finish(code,reason):
    report["result"]=reason
    out.write_text(json.dumps(report,indent=2))
    print("QA_AUTH09_LIVE="+reason)
    raise SystemExit(code)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
def call(path,body=None,headers=None,timeout=15):
    if not path.startswith("/") or path.startswith("//"):raise ValueError("invalid path")
    start=time.monotonic()
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,
      headers={"Accept":"application/json","Content-Type":"application/json","User-Agent":"Solqaryn-QA-AUTH09/1.0 (GitHub Actions; authorized synthetic performance test)",**(headers or {})})
    try:
        with opener.open(req,timeout=timeout) as r:
            status=r.status;sha=r.headers.get("X-Solqaryn-QA-Origin-Revision","") if r.headers.get("X-Solqaryn-QA-Frontend-Revision","")==EXPECTED_FRONTEND else "";payload=r.read(1048577)
        if len(payload)>1048576: return status,round((time.monotonic()-start)*1000),{},sha
        try: j=json.loads(payload)
        except (ValueError,UnicodeError):j={}
        return status,round((time.monotonic()-start)*1000),j,sha
    except urllib.error.HTTPError as e:
        return e.code,round((time.monotonic()-start)*1000),{},e.headers.get("X-Solqaryn-QA-Origin-Revision","")
    except (OSError,TimeoutError,urllib.error.URLError):
        return 0,round((time.monotonic()-start)*1000),{},""
if not user or not password or not user.startswith("qa_auth09_") or not expected_company.startswith("QA CERT "): finish(1,"NOT_RUN_MISSING_DESIGNATED_QA_ACCOUNT")
# Readiness first; cold start is isolated from authenticated latency. It may
# not be observed if already warm. No pausing or synthetic wake by writes.
pre=[]; start=time.monotonic()
for _ in range(1):
    status,ms,j,sha=call("/health",timeout=30);pre.append({"stage":"health","status":status,"elapsed_ms":ms})
    if status==403:report["readiness"]=pre;finish(1,"QA_HTTP_403_PREAUTH")
    if status==200 and sha!=EXPECTED:report["readiness"]=pre;finish(1,"RUNTIME_SHA_UNEXPECTED")
    if status==200 and sha==EXPECTED and j.get("status")=="ok":
        status,ms,j,ready_sha=call("/health/ready",timeout=30);pre.append({"stage":"ready","status":status,"elapsed_ms":ms})
        if status==200 and ready_sha==EXPECTED and j.get("status")=="ready" and j.get("database")=="connected":break
else:report["readiness"]=pre;finish(1,"READINESS_FAILED")
report["readiness"]=pre
if len(pre)>2 or pre[0]["elapsed_ms"]>5000:report["cold"]="slow_readiness_observed";report["cold_readiness_total_ms"]=round((time.monotonic()-start)*1000)
def journey(expected_tenant):
    st,ms,j,sha=call("/auth/login",{"nombreUsuario":user,"password":password,"accesoDirecto":True})
    result={"login_status":st,"login_ms":ms,"context_status":None,"context_ms":None,"verified":False}
    if st!=200 or sha!=EXPECTED or j.get("success") is not True:return result
    d=j.get("data") or {}; token=d.get("token");rol=d.get("rol")
    tid=d.get("empresaEntradaId")
    if not isinstance(token,str) or type(tid) is not int or tid<=0 or not rol or d.get("sesionPlataforma") is True:return result
    if expected_tenant is not None and tid!=expected_tenant:return result
    headers={"Authorization":"Bearer "+token,"X-Empresa-Id":str(tid)}
    st2,ms2,c,context_sha=call("/tenant-context/"+str(tid),headers=headers)
    e=c.get("data") or {}
    result.update(context_status=st2,context_ms=ms2,verified=st2==200 and context_sha==EXPECTED and c.get("success") is True and e.get("empresaId")==tid and e.get("rolId",0)>0)
    if expected_tenant is None:
        # Scope validated by authenticated server identity, not a guessed ID.
        st3,_,identity,identity_sha=call("/tenant-context/"+str(tid)+"/identidad",headers=headers)
        ident=identity.get("data") or {}
        result["verified"]=result["verified"] and st3==200 and identity_sha==EXPECTED and identity.get("success") is True and ident.get("empresaId")==tid and ident.get("nombre")==expected_company
        if result["verified"]:result["tenant_id"]=tid
    return result
# Only run after the QA synthetic account and secret references have been
# confirmed by an authorized administrator. A single validation request precedes
# the three measured concurrent samples; any failure stops without retry.
preflight=journey(None)
report["identity_preflight"]={"login_status":preflight["login_status"],"context_status":preflight["context_status"],"verified":preflight["verified"]}
if not preflight["verified"]:
    print("QA_AUTH09_PREFLIGHT="+json.dumps(report["identity_preflight"],separators=(",",":")))
    finish(1,"SYNTHETIC_IDENTITY_NOT_VERIFIED")
tenant=preflight.pop("tenant_id")
# Three concurrent, same designated owner to demonstrate lock pressure. No
# retry, no invalid password and no 429 stress against the live account.
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    report["journeys"]=list(pool.map(journey,[tenant]*3))
r=report["journeys"]
ms=sorted(x["login_ms"] for x in r)
report["login_p95_ms"]=ms[math.ceil(.95*len(ms))-1]
report["journey_max_ms"]=max(x["login_ms"]+(x["context_ms"] or 0) for x in r)
report["count_429"]=sum(x["login_status"]==429 for x in r)
report["count_5xx"]=sum(x["login_status"]>=500 or (x["context_status"] or 0)>=500 for x in r)
post_status,post_ms,post,post_sha=call("/health")
report["post_binding"]={"status":post_status,"ms":post_ms,"verified":post_status==200 and post_sha==EXPECTED and post.get("status")=="ok"}
ok=report["post_binding"]["verified"] and all(x["verified"] for x in r) and report["login_p95_ms"]<=2500 and report["journey_max_ms"]<=5000
print("QA_AUTH09_LIVE_READBACK="+json.dumps({k:report[k] for k in ("readiness","cold","journeys","login_p95_ms","journey_max_ms","count_429","count_5xx","post_binding")},separators=(",",":")))
finish(0 if ok else 1,"PASS" if ok else "BUDGET_OR_CONTRACT_FAILED")
