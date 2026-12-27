"""AUTH09: medición acotada en QA activo; sin reintentos ni secretos en salida."""
import concurrent.futures,json,os,ssl,time,urllib.request,urllib.error,math,sys
from pathlib import Path
BASE="https://solqaryn.onrender.com"
EXPECTED="ee71ea4a67fc41d3039135fa1a355204d56f1dac"
if (os.getenv("CI"),os.getenv("GITHUB_REPOSITORY"),os.getenv("GITHUB_REF")) != ("true","solqaryn/Solqaryn","refs/heads/qa"):
    raise SystemExit("QA scope required")
user=os.getenv("QA_LIVE_USERNAME",""); password=os.getenv("QA_LIVE_PASSWORD",""); tenant=os.getenv("QA_LIVE_TENANT","")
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
      headers={"Accept":"application/json","Content-Type":"application/json",**(headers or {})})
    try:
        with opener.open(req,timeout=timeout) as r:
            status=r.status;sha=r.headers.get("X-Solqaryn-Backend-Commit","");payload=r.read(1048577)
        if len(payload)>1048576: return status,round((time.monotonic()-start)*1000),{},sha
        try: j=json.loads(payload)
        except (ValueError,UnicodeError):j={}
        return status,round((time.monotonic()-start)*1000),j,sha
    except urllib.error.HTTPError as e:
        return e.code,round((time.monotonic()-start)*1000),{},e.headers.get("X-Solqaryn-Backend-Commit","")
    except (OSError,TimeoutError,urllib.error.URLError):
        return 0,round((time.monotonic()-start)*1000),{},""
if not user or not password or not tenant.isdigit() or int(tenant)<=0: finish(1,"NOT_RUN_MISSING_DESIGNATED_QA_ACCOUNT")
# Readiness first; cold start is isolated from authenticated latency. It may
# not be observed if already warm. No pausing or synthetic wake by writes.
pre=[]; start=time.monotonic()
for _ in range(5):
    status,ms,j,sha=call("/health",timeout=30);pre.append({"stage":"health","status":status,"elapsed_ms":ms})
    if status==200 and sha!=EXPECTED:report["readiness"]=pre;finish(1,"RUNTIME_SHA_UNEXPECTED")
    if status==200 and sha==EXPECTED and j.get("status")=="ok":
        status,ms,j,_=call("/health/ready",timeout=30);pre.append({"stage":"ready","status":status,"elapsed_ms":ms})
        if status==200 and j.get("status")=="ready" and j.get("database")=="connected":break
    time.sleep(8)
else:report["readiness"]=pre;finish(1,"READINESS_FAILED")
report["readiness"]=pre
if len(pre)>2 or pre[0]["elapsed_ms"]>5000:report["cold"]="slow_readiness_observed";report["cold_readiness_total_ms"]=round((time.monotonic()-start)*1000)
def journey(_):
    st,ms,j,sha=call("/auth/login",{"nombreUsuario":user,"password":password})
    result={"login_status":st,"login_ms":ms,"context_status":None,"context_ms":None,"verified":False}
    if st!=200 or j.get("success") is not True:return result
    d=j.get("data") or {}; token=d.get("token");rol=d.get("rol")
    if not isinstance(token,str) or d.get("empresaEntradaId")!=int(tenant) or not rol:return result
    st2,ms2,c,sha2=call("/tenant-context/"+tenant,headers={"Authorization":"Bearer "+token,"X-Empresa-Id":tenant})
    e=c.get("data") or {}
    result.update(context_status=st2,context_ms=ms2,verified=st2==200 and c.get("success") is True and e.get("empresaId")==int(tenant) and e.get("rolId",0)>0)
    return result
# Three concurrent, same designated owner to demonstrate lock pressure. No
# retry, no invalid password and no 429 stress against the live account.
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    report["journeys"]=list(pool.map(journey,range(3)))
r=report["journeys"]
ms=sorted(x["login_ms"] for x in r)
report["login_p95_ms"]=ms[math.ceil(.95*len(ms))-1]
report["journey_max_ms"]=max(x["login_ms"]+(x["context_ms"] or 0) for x in r)
report["count_429"]=sum(x["login_status"]==429 for x in r)
report["count_5xx"]=sum(x["login_status"]>=500 or (x["context_status"] or 0)>=500 for x in r)
post_status,post_ms,post,post_sha=call("/health")
report["post_binding"]={"status":post_status,"ms":post_ms,"verified":post_status==200 and post_sha==EXPECTED and post.get("status")=="ok"}
ok=report["post_binding"]["verified"] and all(x["verified"] for x in r) and report["login_p95_ms"]<=2500 and report["journey_max_ms"]<=5000
finish(0 if ok else 1,"PASS" if ok else "BUDGET_OR_CONTRACT_FAILED")
