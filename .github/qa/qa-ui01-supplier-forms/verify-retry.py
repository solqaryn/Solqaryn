"""Recover exactly the two failed supplier editor cases; preserve seven approved cases and all green CI."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

BASE="85b0adfa3222f21a36490f8d0fb0a9d728f7e94a"
FILES=set([".github/qa/qa-ui01-supplier-forms/qa-supplier-forms.qa.ts",".github/qa/qa-ui01-supplier-forms/verify-retry.py",".github/workflows/qa-ui01-supplier-forms-retry.yml","docs/evidencias/QA_UI_01_FORMULARIOS_DOCUMENTOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
SPEC=".github/qa/qa-ui01-supplier-forms/qa-supplier-forms.qa.ts"
CHANGES=[["      await expect(control(host,'numeroFactura')).toHaveValue(String(body.numeroFactura));","      // The API canonicalizes document numbers on create and update.\n      const canonical=String(body.numeroFactura).trim().toUpperCase();\n      expect(doc!.numeroFactura).toBe(canonical);\n      await expect(control(host,'numeroFactura')).toHaveValue(canonical);"],["      await expect(control(host,'numeroNotaCredito')).toHaveValue(String(body.numeroNotaCredito));","      // Assert the exact persisted canonical number before touching the field.\n      const canonical=String(body.numeroNotaCredito).trim().toUpperCase();\n      expect(doc!.numeroNotaCredito).toBe(canonical);\n      await expect(control(host,'numeroNotaCredito')).toHaveValue(canonical);"],["          if(draft)expect(actual.id).toBe(draft.id);","          if(draft)expect(actual.id).toBe(draft.id);\n          if(draft&&(c.kind==='invoice'||c.kind==='note')){\n            // The PUT still sends the original mixed-case input. Verify the\n            // real API response and independent readback use the canonical value.\n            const canonical=String(input.body[c.field]).trim().toUpperCase();\n            expect(saved![c.field]).toBe(canonical);\n            expect(actual[c.field]).toBe(canonical);\n          }"]]
RUN=47125718093
ARTIFACT=15732377929
DIGEST="55b622cd7a77c8e3a8f8dc777f4a05b61daafa73938d18e9b8998ac2614fd7d8"
FAILED={"supplier-form facturas Editar","supplier-form notas Editar"}
EXPECTED={"supplier-form "+d+" "+a for d in ("facturas","devoluciones","notas") for a in ("Crear","Editar","Identificador")}
def require(ok,label):
    if not ok: raise RuntimeError("QA_SUPPLIER_FORMS_RETRY_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True,timeout=60).strip()
def api(path): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))
def main():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Recuperacion de formularios de proveedores","QA identity")
    require(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact head and parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-supplier-forms.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-supplier-forms/playwright.qa-supplier-forms.config.ts",".github/qa/qa-ui01-supplier-forms/verify.py",".github/qa/qa-ui01-supplier-rbac",".github/qa/qa-ui01-purchase-rbac"])
    original=subprocess.check_output(["git","show",BASE+":"+SPEC],text=True)
    revised=original
    for before,after in CHANGES:
        require(revised.count(before)==1,"unique test assertion")
        revised=revised.replace(before,after,1)
    require(Path(SPEC).read_text()==revised,"only edit-specific changes; seven independent cases unchanged")
    # Verify the production contract has not changed and is the explicit source of the expectation.
    invoice=Path("backend/src/Application/Services/FacturaProveedorService.cs").read_text()
    note=Path("backend/src/Application/Services/NotaCreditoProveedorService.cs").read_text()
    require("dto.NumeroFactura = dto.NumeroFactura.Trim().ToUpperInvariant();" in invoice and "factura.NumeroFactura = dto.NumeroFactura.Trim().ToUpperInvariant();" in invoice,"invoice canonicalization")
    require("entity.NumeroNotaCredito = numero;" in note and "private static string NormalizarNumero(string value) =>" in note and "value.Trim().ToUpperInvariant();" in note,"credit note canonicalization")
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed" and run["conclusion"]=="failure" and run["run_attempt"]==1,"exact failed run")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    expected_jobs={144321426627:"success",144321624473:"success",144321624596:"success",144321624639:"success",144321624742:"failure",144321625000:"success",144324050770:"failure",144326840823:"failure"}
    require(j["total_count"]==len(jobs)==20 and {i:x["conclusion"] for i,x in jobs.items() if x["conclusion"]!="skipped"}==expected_jobs,"preserve exact approved plan, CI and smoke")
    steps={s["name"]:s["conclusion"] for s in jobs[144321624742]["steps"]}
    require(all(steps.get(x)=="success" for x in ("Scope y credenciales desechables","Preparar API y MySQL aislado","Compilar y comprobar frontend local","Publicar evidencia individual de cierre")) and steps.get("Ejecutar nueve escenarios de formularios sin repetir RBAC aprobado")=="failure","previous browser execution")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names=z.namelist()
        require(len(names)==1 and names[0].endswith("qa-supplier-forms-results.xml"),"prior JUnit file")
        cases=list(ET.fromstring(z.read(names[0])).iter("testcase"))
    require(len(cases)==9 and {x.attrib["name"] for x in cases}==EXPECTED,"nine exact prior cases")
    require(all(x.find("error") is None and x.find("skipped") is None for x in cases),"no other failures or skipped cases")
    require({x.attrib["name"] for x in cases if x.find("failure") is not None}==FAILED,"only two expected edit failures")
    for case in cases:
        if case.attrib["name"] not in FAILED: continue
        failure=case.find("failure")
        msg=failure.attrib.get("message","")+"".join(failure.itertext())
        require("toHaveValue" in msg and ("numeroFactura" if "facturas" in case.attrib["name"] else "numeroNotaCredito") in msg,"exact normalization assertion")
    print("QA_SUPPLIER_FORMS_RETRY_CAUSAL=PASS preserved=7 prior_ci=PASS prior_smoke=PASS selected=2",flush=True)
if __name__=="__main__": main()
