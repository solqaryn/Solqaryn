"""QA-only single-run routing, preserving existing push path coverage."""
import fnmatch
import json
import os
import re
import subprocess
from pathlib import Path
from qa_ui01_live_identity import POST_V10_BASE, POST_V10_FILES, verify_post_v10_tree

if os.environ.get("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" or os.environ.get("GITHUB_REF") != "refs/heads/qa":
    raise SystemExit("QA-only orchestration")
before = os.environ["QA_BEFORE"]
head = os.environ["GITHUB_SHA"]
if not before or before == "0"*40:
    raise SystemExit("Unverified QA predecessor")
if subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip() != head:
    raise SystemExit("QA SHA mismatch")
changed = subprocess.check_output(["git","diff","--name-only",before,head],text=True).splitlines()
if not changed:
    raise SystemExit("Empty QA batch")
# AUTH-09: publicación por equivalencia del logo administrativo.
if before == "f9df330abafaa8bd1461460f57e125a66cc5858d" and set(changed) == set(["backend/src/API/Filters/R2VisualResultFilter.cs","backend/src/API/Controllers/TenantContextController.cs","backend/tests/Solqaryn.Tests/R2TenantShellVisualContextTests.cs","docs/QA_AUTH09_ADMIN_BRANDING.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"]):
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 branding predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    overlay=".github/qa/qa-auth09/ux-followup/admin-branding-candidate.json"
    if subprocess.check_output(["git","hash-object",overlay],text=True).strip()!="6b76c3fdc182cb57e315a63354c6806378370612":
        raise SystemExit("AUTH09 branding overlay mismatch")
    approved=json.loads(Path(overlay).read_bytes())["files"]
    if set(approved)!=set(["backend/src/API/Filters/R2VisualResultFilter.cs","backend/src/API/Controllers/TenantContextController.cs","backend/tests/Solqaryn.Tests/R2TenantShellVisualContextTests.cs"]):
        raise SystemExit("AUTH09 branding source set mismatch")
    for name,contents in approved.items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 branding approved source mismatch: "+name)
    def branding_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/"+path],text=True))
    directed=branding_api("runs/52192613074"); job=branding_api("jobs/161395650214")
    steps={x["name"]:x["conclusion"] for x in job["steps"]}
    if (directed["head_sha"],directed["head_branch"])!=("220a943467c501541b507a6bee75e1dc4eb5e054","qa") or job["run_id"]!=52192613074 or steps.get("Validar identidad y autorización visual")!="success" or steps.get("Scope Lock y candidato exacto")!="success":
        raise SystemExit("AUTH09 branding directed tests not approved")
    package=branding_api("runs/52193370310"); packjob=branding_api("jobs/161398086930"); artifact=branding_api("artifacts/18009851500")
    if (package["head_sha"],package["head_branch"],package["conclusion"])!=("f9df330abafaa8bd1461460f57e125a66cc5858d","qa","success") or packjob["run_id"]!=52193370310 or packjob["conclusion"]!="success":
        raise SystemExit("AUTH09 branding package not approved")
    if artifact["expired"] or artifact["size_in_bytes"]!=217275893 or artifact["digest"]!="sha256:acee5fd66fc54576ab6705c27f76e8afaacb1df86489a93b7a595a983152387d":
        raise SystemExit("AUTH09 branding artifact mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_ADMIN_BRANDING_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE")
    raise SystemExit(0)
# AUTH-09: normalización de un espacio de prueba y smoke del runtime publicado.
if before == "091db436b42e572e519f5077e3db88c90e7dc9ce" and set(changed) == {".github/qa/qa-auth09/ux-followup/native-zoom-actions.cjs", ".github/qa/qa-ui01-cierre-plan.py"}:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 whitespace predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    test_path=".github/qa/qa-auth09/ux-followup/native-zoom-actions.cjs"
    previous=subprocess.check_output(["git","show",before+":"+test_path],text=True)
    current=Path(test_path).read_text()
    normal="\n".join(line.rstrip(" \t") for line in previous.split("\n"))
    if current!=normal or sum(a!=b for a,b in zip(previous.split("\n"),current.split("\n")))!=1:
        raise SystemExit("AUTH09 non-whitespace test delta")
    subprocess.check_call(["git","diff","--exit-code","6761f805f11c4fb95fa6a9c0be5e504d8544335a",head,"--","frontend/src","frontend/server","frontend/api","frontend/angular.json","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--exit-code","c380ed779b7c5372e959ebd810640a4b889635af",head,"--","backend/src","backend/ops"])
    overlay=".github/qa/qa-auth09/ux-followup/actions-handoff-candidate.json"
    if subprocess.check_output(["git","hash-object",overlay],text=True).strip()!="3e4c83258a5f32cd744c6f97ed6d763a4f1880d8":
        raise SystemExit("AUTH09 approved overlay mismatch")
    approved=json.loads(Path(overlay).read_bytes())["files"]
    for name,contents in approved.items():
        expected=contents
        if name==test_path:
            expected="\n".join(line.rstrip(" \t") for line in contents.split("\n"))
        if Path(name).read_bytes()!=expected.encode("utf-8"):
            raise SystemExit("AUTH09 approved source mismatch: "+name)
    def fetch_actions(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/"+path],text=True))
    run=fetch_actions("runs/52189452747")
    job=fetch_actions("jobs/161385475560")
    artifact=fetch_actions("artifacts/18006943632")
    if (run["head_sha"],run["head_branch"],run["conclusion"])!=("6a9160c65bf598b2a391cebd0172febabbac9e9b","qa","success") or job["run_id"]!=52189452747 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 approved browser evidence mismatch")
    if artifact["digest"]!="sha256:c796937045ce57b2d3fcdfc73d0df7c1bf65f2fbd73d248a50d44698da75cfdd" or artifact["size_in_bytes"]!=1969897 or artifact["expired"]:
        raise SystemExit("AUTH09 exact artifact mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=true\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_ACTIONS_WHITESPACE_EQUIVALENCE=PASS; SMOKE_VIVO=REQUIRED")
    raise SystemExit(0)
# AUTH-09: publicación por equivalencia de acciones y acceso empresarial.
if before == "2bf96bd0a3b7a6ac39aa5f82f8cf533c3eebdc72" and set(changed) == set(["frontend/src/app/features/storefront/storefront-productos.component.html","frontend/src/app/features/storefront/storefront-productos.component.scss",".github/qa/qa-auth09/ux-followup/native-zoom-actions.cjs","frontend/src/styles.scss","frontend/src/app/features/storefront/storefront.visual.ts","frontend/src/app/features/storefront/storefront-categoria.component.html","frontend/src/app/features/storefront/storefront-producto.component.html","frontend/src/app/features/storefront/storefront.component.html","frontend/src/app/features/storefront/storefront-commercial-shared.scss","frontend/src/app/features/storefront/storefront-commercial-styles.component.ts","frontend/src/app/features/storefront/storefront-header.component.ts","frontend/src/app/features/storefront/storefront-header.component.html","frontend/scripts/validate-storefront-fase11.mjs","frontend/src/app/app-shell-entrada.spec.ts","frontend/server/vps-gateway.js","frontend/server/private-entry.js",".github/qa/qa-auth09/ux-followup/handoff-real.cjs",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","ARCHITECTURE.md","docs/QA_AUTH09_ACTIONS_HANDOFF.md"]):
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 actions predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    overlay=".github/qa/qa-auth09/ux-followup/actions-handoff-candidate.json"
    if subprocess.check_output(["git","hash-object",overlay],text=True).strip()!="3e4c83258a5f32cd744c6f97ed6d763a4f1880d8":
        raise SystemExit("AUTH09 handoff overlay mismatch")
    approved=json.loads(Path(overlay).read_bytes())["files"]
    artifact_source=json.loads(subprocess.check_output(["git","show","958fbd897132a00a43e11a347cb4626ffe988a37:"+overlay]))["files"]
    if set(approved)!=set(["frontend/src/app/features/storefront/storefront-productos.component.html","frontend/src/app/features/storefront/storefront-productos.component.scss",".github/qa/qa-auth09/ux-followup/native-zoom-actions.cjs","frontend/src/styles.scss","frontend/src/app/features/storefront/storefront.visual.ts","frontend/src/app/features/storefront/storefront-categoria.component.html","frontend/src/app/features/storefront/storefront-producto.component.html","frontend/src/app/features/storefront/storefront.component.html","frontend/src/app/features/storefront/storefront-commercial-shared.scss","frontend/src/app/features/storefront/storefront-commercial-styles.component.ts","frontend/src/app/features/storefront/storefront-header.component.ts","frontend/src/app/features/storefront/storefront-header.component.html","frontend/scripts/validate-storefront-fase11.mjs","frontend/src/app/app-shell-entrada.spec.ts","frontend/server/vps-gateway.js","frontend/server/private-entry.js",".github/qa/qa-auth09/ux-followup/handoff-real.cjs"]) or set(approved)!=set(artifact_source) or [k for k in approved if approved[k]!=artifact_source[k]]!=[".github/qa/qa-auth09/ux-followup/handoff-real.cjs"]:
        raise SystemExit("AUTH09 executable equivalence mismatch")
    for name,contents in approved.items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 actions approved source mismatch: "+name)
    def api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/"+path],text=True))
    run=api("runs/52189452747"); job=api("jobs/161385475560"); artifact=api("artifacts/18006943632")
    if (run["head_sha"],run["head_branch"],run["conclusion"])!=("6a9160c65bf598b2a391cebd0172febabbac9e9b","qa","success") or job["run_id"]!=52189452747 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 real handoff evidence mismatch")
    if artifact["expired"] or artifact["digest"]!="sha256:c796937045ce57b2d3fcdfc73d0df7c1bf65f2fbd73d248a50d44698da75cfdd" or artifact["size_in_bytes"]!=1969897:
        raise SystemExit("AUTH09 exact artifact mismatch")
    oldjob=api("jobs/161384679090")
    steps={x["name"]:x["conclusion"] for x in oldjob["steps"]}
    if oldjob["run_id"]!=52189210123 or any(steps.get(x)!="success" for x in ("Reutilizar lint y pruebas de identidad aprobados por equivalencia","Compilar y verificar presupuesto inicial de 650 kB","Conservar paquete exacto no autorizado hasta aprobar Chromium")):
        raise SystemExit("AUTH09 previous compiled evidence mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_ACTIONS_HANDOFF_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE_DESPLIEGUE")
    raise SystemExit(0)
# AUTH-09: publicación exacta de ajustes posteriores, sin certificar runtime.
if before == "a359208a7c436605be54b581cecc7891241ca01c" and set(changed) == set(["frontend/src/app/features/storefront/storefront-categoria.component.html","frontend/src/app/features/storefront/storefront-productos.component.html","frontend/src/app/features/storefront/storefront-producto.component.scss","frontend/src/app/features/storefront/storefront-journey.public-qa.component.ts","frontend/src/styles.scss","frontend/src/main.public-qa.ts","frontend/src/app/features/storefront/storefront-directorio.public-qa.component.ts","frontend/src/app/features/storefront/storefront-publicacion.component.ts","frontend/src/app/app.component.ts","frontend/src/index.html","frontend/src/app/features/storefront/storefront.component.html","frontend/src/app/features/storefront/storefront.responsive.scss","frontend/src/app/features/storefront/storefront.component.scss","frontend/src/app/features/storefront/storefront-cuenta.service.ts","frontend/src/app/features/storefront/storefront.config.ts","frontend/server/vps-gateway.js","backend/src/Application/Services/IdentidadVisualEmpresaCodec.cs","frontend/src/app/features/storefront/storefront-admin-entry.spec.ts","backend/src/Application/DTOs/EmpresaConfiguracionDto.cs","frontend/src/app/services/empresa-configuracion.service.ts","backend/src/Application/Services/EmpresaConfiguracionService.cs","backend/src/Application/Services/TiendaBootstrapService.cs","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/storefront/storefront-catalog-footer.component.ts","frontend/src/app/features/storefront/storefront.component.ts","frontend/src/app/features/storefront/storefront-categorias.component.ts","frontend/src/app/features/storefront/storefront-categoria.component.ts","frontend/src/app/features/storefront/storefront-cuenta.component.ts","frontend/src/app/features/storefront/storefront-categorias.component.html","frontend/src/app/features/storefront/storefront-carrito.component.html","frontend/src/app/features/storefront/storefront-carrito.component.ts","frontend/src/app/features/storefront/storefront-cuenta.component.html","frontend/src/app/features/storefront/storefront-checkout.component.ts","frontend/src/app/features/storefront/storefront-pedido.component.html","backend/tests/Solqaryn.Tests/QaIdentidadVisualEmpresaTests.cs","frontend/src/app/features/storefront/storefront-pedido.component.ts","frontend/src/app/features/storefront/storefront-checkout.component.html","frontend/src/app/features/storefront/storefront-catalog-chrome.spec.ts","frontend/public-qa/test/vps-gateway.test.js","frontend/src/app/features/storefront/storefront-cuenta.component.scss","frontend/src/index.public-qa.html",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","ARCHITECTURE.md","docs/QA_AUTH09_UX_FOLLOWUP.md"]):
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 followup predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    approved={}
    for name,blob in (("frontend","7f8547ebddb7c67e08bc93b64e46b0b4cc9a73bf"),("backend","f3a05158e23950ec1048c1f1f80103298da06b78")):
        path=".github/qa/qa-auth09/ux-followup/"+name+".json"
        if subprocess.check_output(["git","hash-object",path],text=True).strip()!=blob:
            raise SystemExit("AUTH09 approved overlay mismatch")
        approved.update(json.loads(Path(path).read_bytes())["files"])
    if set(approved)!=set(["frontend/src/app/features/storefront/storefront-categoria.component.html","frontend/src/app/features/storefront/storefront-productos.component.html","frontend/src/app/features/storefront/storefront-producto.component.scss","frontend/src/app/features/storefront/storefront-journey.public-qa.component.ts","frontend/src/styles.scss","frontend/src/main.public-qa.ts","frontend/src/app/features/storefront/storefront-directorio.public-qa.component.ts","frontend/src/app/features/storefront/storefront-publicacion.component.ts","frontend/src/app/app.component.ts","frontend/src/index.html","frontend/src/app/features/storefront/storefront.component.html","frontend/src/app/features/storefront/storefront.responsive.scss","frontend/src/app/features/storefront/storefront.component.scss","frontend/src/app/features/storefront/storefront-cuenta.service.ts","frontend/src/app/features/storefront/storefront.config.ts","frontend/server/vps-gateway.js","backend/src/Application/Services/IdentidadVisualEmpresaCodec.cs","frontend/src/app/features/storefront/storefront-admin-entry.spec.ts","backend/src/Application/DTOs/EmpresaConfiguracionDto.cs","frontend/src/app/services/empresa-configuracion.service.ts","backend/src/Application/Services/EmpresaConfiguracionService.cs","backend/src/Application/Services/TiendaBootstrapService.cs","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/storefront/storefront-catalog-footer.component.ts","frontend/src/app/features/storefront/storefront.component.ts","frontend/src/app/features/storefront/storefront-categorias.component.ts","frontend/src/app/features/storefront/storefront-categoria.component.ts","frontend/src/app/features/storefront/storefront-cuenta.component.ts","frontend/src/app/features/storefront/storefront-categorias.component.html","frontend/src/app/features/storefront/storefront-carrito.component.html","frontend/src/app/features/storefront/storefront-carrito.component.ts","frontend/src/app/features/storefront/storefront-cuenta.component.html","frontend/src/app/features/storefront/storefront-checkout.component.ts","frontend/src/app/features/storefront/storefront-pedido.component.html","backend/tests/Solqaryn.Tests/QaIdentidadVisualEmpresaTests.cs","frontend/src/app/features/storefront/storefront-pedido.component.ts","frontend/src/app/features/storefront/storefront-checkout.component.html","frontend/src/app/features/storefront/storefront-catalog-chrome.spec.ts","frontend/public-qa/test/vps-gateway.test.js","frontend/src/app/features/storefront/storefront-cuenta.component.scss","frontend/src/index.public-qa.html"]):
        raise SystemExit("AUTH09 followup source scope mismatch")
    for name,contents in approved.items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 source mismatch: "+name)
    def api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/"+path],text=True))
    for run_id,job_id,revision,artifact_id,digest in (
        (52184920047,161370891348,before,18006730325,"9051f43f87e179f1a29b55ff8dba2a90c6f84ebb10a46d557c6eaf539b6dea67"),
        (52184151941,161368370495,"b62bbd979ec9a665c8b02cfad9d134cf467d221f",18006191262,"f58e8f7b8116472934145191ea0e353eb3d00b0fef9c650ed08ecc5dc2007e81")):
        run=api(f"runs/{run_id}")
        job=api(f"jobs/{job_id}")
        artifact=api(f"artifacts/{artifact_id}")
        if (run["head_sha"],run["head_branch"],run["status"])!=(revision,"qa","completed") or job["run_id"]!=run_id or job["conclusion"]!="success" or artifact["expired"] or artifact["digest"]!="sha256:"+digest:
            raise SystemExit("AUTH09 followup evidence mismatch")
    if api("runs/52184920047")["conclusion"]!="success" or api("jobs/161371535994")["conclusion"]!="success":
        raise SystemExit("AUTH09 directed closure missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_FOLLOWUP_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE_DESPLIEGUE")
    raise SystemExit(0)
# AUTH-09: publicación exacta de candidato visual aprobado, todavía NO desplegado.
auth09_visual_publication_files = set(["frontend/src/app/app.component.ts","frontend/src/app/app.component.scss","frontend/src/app/features/storefront/storefront-header.component.scss","frontend/src/app/features/storefront/storefront.component.scss","frontend/src/app/features/storefront/storefront.responsive.scss","frontend/src/app/features/storefront/storefront-productos.component.scss","frontend/src/app/features/storefront/storefront-categorias.component.scss","frontend/src/app/features/storefront/storefront-categoria.component.scss","frontend/src/app/features/storefront/storefront-producto.component.scss","frontend/src/app/features/storefront/storefront-carrito.component.scss","frontend/src/app/features/perfil/perfil.component.scss","frontend/src/app/features/configuracion/configuracion.component.scss","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/shared/telefonia/telefono-regla-selector.component.ts","frontend/server/vps-gateway.js","frontend/server/public-branding.js","frontend/src/app/features/storefront/storefront-directorio.public-qa.component.ts","frontend/src/app/app-shell-entrada.spec.ts","frontend/public-qa/test/vps-gateway.test.js","frontend/src/app/shared/telefonia/telefono-regla-selector.component.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-vps-auth09-visual-package.yml","CHANGELOG_AI.md","ARCHITECTURE.md","docs/QA_AUTH09_VPS_VISUAL_CANDIDATO.md"])
if before == "ed11a957ff2276662d069b32dc8037d2f62f6d1d" and set(changed) == auth09_visual_publication_files:
    import hashlib
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 visual predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts",".agents","AGENTS.md"])
    data=Path(".github/qa/qa-vps-auth09-visual-candidate.json").read_bytes()
    if hashlib.sha256(data).hexdigest()!="aa759057ca7007368e2c68ace9fd60f8e88d7ab075d4dd6fe47e888ff48bc8a6":
        raise SystemExit("AUTH09 candidate digest mismatch")
    candidate=json.loads(data)
    if set(candidate["files"])!=set(["frontend/src/app/app.component.ts","frontend/src/app/app.component.scss","frontend/src/app/features/storefront/storefront-header.component.scss","frontend/src/app/features/storefront/storefront.component.scss","frontend/src/app/features/storefront/storefront.responsive.scss","frontend/src/app/features/storefront/storefront-productos.component.scss","frontend/src/app/features/storefront/storefront-categorias.component.scss","frontend/src/app/features/storefront/storefront-categoria.component.scss","frontend/src/app/features/storefront/storefront-producto.component.scss","frontend/src/app/features/storefront/storefront-carrito.component.scss","frontend/src/app/features/perfil/perfil.component.scss","frontend/src/app/features/configuracion/configuracion.component.scss","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/shared/telefonia/telefono-regla-selector.component.ts","frontend/server/vps-gateway.js","frontend/server/public-branding.js","frontend/src/app/features/storefront/storefront-directorio.public-qa.component.ts","frontend/src/app/app-shell-entrada.spec.ts","frontend/public-qa/test/vps-gateway.test.js","frontend/src/app/shared/telefonia/telefono-regla-selector.component.spec.ts"]):
        raise SystemExit("AUTH09 visual scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 approved source mismatch: "+name)
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/52175296841"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/161339756484"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(before,"qa","completed","success") or job["run_id"]!=52175296841 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 visual approved run mismatch")
    steps={step["name"]:step["conclusion"] for step in job["steps"]}
    if any(steps.get(s)!="success" for s in ("Acreditar alcance exacto y aplicar candidato aislado","Pruebas dirigidas de marca, perfil, configuración y teléfono","Compilar ambos frontends y conservar evidencia del candidato")):
        raise SystemExit("AUTH09 required predeployment evidence missing")
    # No se certifica el runtime anterior ni se declara el cierre.
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE_DESPLIEGUE")
    raise SystemExit(0)
# VIS-07: cierre documental exacto sin recompilar ni repetir verificaciones aprobadas.
if before=="0f972600fe43d479f506c781909384c1cf09b8b8" and set(changed)=={"docs/evidencias/QA_VIS_07_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import hashlib
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS07 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="394384cae6561d1b6b77d942b8eac5e14223b067"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","backend","frontend","scripts","render.yaml","ops"])
    def json_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/"+path],text=True))
    def evidence_for(run_id,job_id,revision,conclusion,art_id,digest):
        run=json_api(f"runs/{run_id}")
        job=json_api(f"jobs/{job_id}")
        art=json_api(f"artifacts/{art_id}")
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(revision,"qa","completed",conclusion) or job["run_id"]!=run_id or job["conclusion"]!=conclusion:
            raise SystemExit("VIS07 closure run mismatch")
        if art.get("digest")!="sha256:"+digest or art.get("expired") or art.get("workflow_run",{}).get("id")!=run_id:
            raise SystemExit("VIS07 closure artifact mismatch")
        with tempfile.TemporaryDirectory() as dest:
            archive=Path(dest)/"evidence.zip"
            with archive.open("wb") as out:
                subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
            if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
                raise SystemExit("VIS07 artifact digest mismatch")
            with zipfile.ZipFile(archive) as z:
                names=[n for n in z.namelist() if n.endswith("qa-vis07-live.json")]
                if len(names)!=1:
                    raise SystemExit("VIS07 JSON missing")
                return json.loads(z.read(names[0]))
    old_digest="ee45ca3da325fb4abf4dd24cc74b86526af6992af70493dc6dd2d42d328194ee"
    old=evidence_for(52292551163,161719408609,"c17269a64956d5ec6e03a6015dae28d07e0ac2fb","failure",18049541244,old_digest)
    new=evidence_for(52295046434,161727711717,before,"success",18049667342,"2fe18a4c9e59d4acaba41da5040d9bf1475056bc696e80828d4d25b14a6675b8")
    if old.get("release")!=release or old.get("preflight") is not True or old.get("stage")!="COMPANY_A" or old.get("failure")!="BROWSER_TIMEOUT":
        raise SystemExit("VIS07 previous evidence mismatch")
    if new.get("release")!=release or new.get("preflight") is not True or new.get("postflight") is not True or new.get("stage")!="PASS" or new.get("platform") is not None or new.get("priorEvidence")!={"platformRun":52292551163,"artifact":18049541244,"sha256":old_digest}:
        raise SystemExit("VIS07 recovery evidence mismatch")
    for scope,row in (("platform",old.get("platform")),("companyA",new.get("companyA")),("companyB",new.get("companyB"))):
        if not row or row.get("scope")!=scope or row.get("widths")!=16 or row.get("exactWrites")!=1 or row.get("version")!=(None if scope=="platform" else 2) or any(row.get(k) is not True for k in ("login","previewNoWrites","contrast","save","reload","apiErpEquivalent","calendar")):
            raise SystemExit("VIS07 editor proof mismatch: "+scope)
    for scope in ("A","B"):
        inherited=(old.get("publicInherited") or {}).get(scope)
        public=(new.get("publicAB") or {}).get(scope)
        if not inherited or inherited.get("theme") is not True or inherited.get("css") is not True or not public or public.get("theme") is not True or public.get("css") is not True or public.get("widths")!=16:
            raise SystemExit("VIS07 public proof mismatch")
    if new["publicAB"].get("distinct") is not True or new.get("crossTenant")!={"read":403,"write":403} or any(new.get(k)!={"readOnly":True,"denied":403} for k in ("platformReader","companyReader")):
        raise SystemExit("VIS07 access isolation mismatch")
    acta=Path("docs/evidencias/QA_VIS_07_ACTA_CIERRE_2026-12-28.md").read_text(encoding="utf-8")
    if "QA_VIS07_CLEANUP_ALL=PASS" not in acta or "ambas versiones 3" not in acta or "41/83" not in acta:
        raise SystemExit("VIS07 operator cleanup record missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS07_CLOSURE=PASS; EDITORS=3; RESPONSIVE=80; NEGATIVE_RBAC=4; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-06: cierre documental de calendario estacional, modelo y esquema verificados.
if before=="d9da3803760aa86466a8e6125c356f45f3ae7c42" and set(changed)=={"docs/evidencias/QA_VIS_06_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import hashlib
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS06 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="394384cae6561d1b6b77d942b8eac5e14223b067"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","backend","frontend","scripts","render.yaml","ops"])
    for run_id,job_id,expected in ((52269144071,161641488679,"daaf2b80c520fe1aed07ee9653c213049adf5679"),(52270366031,161645572493,release),(52270366031,161645573095,release),(52273016620,161654402894,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS06 closure run mismatch")
    def vis06_close_artifact(art_id,digest,run_id):
        art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
        if art.get("digest")!="sha256:"+digest or art.get("expired") or art.get("workflow_run",{}).get("id")!=run_id:
            raise SystemExit("VIS06 closure artifact mismatch")
        with tempfile.TemporaryDirectory() as dest:
            archive=Path(dest)/"evidence.zip"
            with archive.open("wb") as out:
                subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
            if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
                raise SystemExit("VIS06 closure digest mismatch")
            with zipfile.ZipFile(archive) as z:
                if run_id==52270366031:
                    sql=[n for n in z.namelist() if n.endswith("qa-vis06-calendar.sql")]
                    trx=[n for n in z.namelist() if n.endswith("qa-vis06-residual.trx")]
                    if len(sql)!=1 or len(trx)!=1 or hashlib.sha256(z.read(sql[0])).hexdigest()!="77275defd8b858301d8a9c7433af6c1218e205e4ae65d98ef8177be264dfe3a4":
                        raise SystemExit("VIS06 SQL not exact")
                    results=XML.fromstring(z.read(trx[0])).findall(".//{*}UnitTestResult")
                    if len(results)!=5 or any(r.attrib.get("outcome")!="Passed" for r in results):
                        raise SystemExit("VIS06 model regression evidence missing")
                    return None
                names=[n for n in z.namelist() if n.endswith("qa-vis06-live.json")]
                if len(names)!=1:
                    raise SystemExit("VIS06 live JSON missing")
                return json.loads(z.read(names[0]))
    vis06_close_artifact(18038389453,"4f7fa36a94fbdd503894d3bb4161cb267c2b1069d2d1288359751eb96f37a643",52270366031)
    evidence=vis06_close_artifact(18039379699,"0dc64a959efac773622961c4140d77ee0246c6622f21ece735e3e6efff945888",52273016620)
    if evidence.get("release")!=release or evidence.get("apiRelease")!=release or evidence.get("preflight") is not True or evidence.get("postflight") is not True:
        raise SystemExit("VIS06 live revision mismatch")
    for scope in ("platform","company"):
        row=evidence.get(scope) or {}
        if row.get("scope")!=scope or row.get("viewport")!=[360,375,1280] or row.get("versionSaved")!=1 or row.get("rollbackVersion")!=2 or row.get("exactWrites")!=2 or row.get("tenant")!=(202 if scope=="company" else None) or any(row.get(k) is not True for k in ("login","previewNoWrites","inactiveOnly","reload","baseUnchanged")):
            raise SystemExit("VIS06 live evidence mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS06_CLOSURE=PASS; LIVE_SCOPES=2; SCHEMA_193_150_111; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-06: publicación exacta de calendario estacional y contexto de plataforma.
vis06_sources=set(["backend/src/Domain/Entities/TemaCalendario.cs","backend/src/Application/DTOs/TemaCalendarioDto.cs","backend/src/Application/Interfaces/ITemaCalendarioRepository.cs","backend/src/Application/Services/TemaCalendarioPolicy.cs","backend/src/Application/Services/TemaCalendarioService.cs","backend/src/Infrastructure/Persistence/Configurations/TemaCalendarioConfiguration.cs","backend/src/Infrastructure/Repositories/TemaCalendarioRepository.cs","backend/src/Infrastructure.Migrations/Migrations/20261228090000_QaTemaCalendario.cs","backend/src/Infrastructure/Persistence/QaTemaCalendarioPhysicalContract.cs","backend/src/Application/DTOs/TemaVisualDto.cs","backend/src/Infrastructure/Persistence/Configurations/TemaVisualConfiguration.cs","backend/src/Infrastructure/Persistence/AppDbContext.cs","backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs","backend/tools/Solqaryn.DatabaseBootstrap/Program.cs","backend/src/API/Program.cs","backend/src/API/Controllers/TemaCalendarioController.cs","backend/src/API/Controllers/TemaVisualController.cs","backend/src/API/Controllers/TenantContextController.cs","backend/src/Application/Services/TiendaBootstrapService.cs","backend/src/API/Filters/PublicHttpCacheAttribute.cs","backend/tests/Solqaryn.Tests/QaVis06TemaCalendarioTests.cs","backend/tests/Solqaryn.Tests/QaVis06TemaCalendarioMySqlTests.cs","frontend/src/app/features/configuracion/tema-calendario.component.ts","frontend/src/app/features/configuracion/tema-calendario.component.html","frontend/src/app/features/configuracion/tema-calendario.component.scss","frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.scss","frontend/src/app/services/tema-visual.service.ts","frontend/src/app/services/tema-visual.public-qa.service.ts","frontend/src/app/features/configuracion/configuracion.component.ts","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/configuracion-confirmaciones.spec.ts","frontend/src/app/services/theme-applier.service.ts","frontend/src/app/features/storefront/storefront.models.ts","frontend/src/app/features/storefront/storefront-journey.public-qa.component.ts","frontend/e2e/qa-vis06-calendario.qa.ts","frontend/src/app/app.component.ts","frontend/src/app/app-shell-entrada.spec.ts"])
if before=="44b528c5f3846ab8aa6be4ade85c106d5b7ea203" and set(changed)=={"docs/evidencias/QA_VIS_06_CANDIDATO_2026-12-28.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import hashlib
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS06 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    exact_candidate="8e0697576e6a7bdd5307aad9770a3e33d0155c00"
    if subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip()!=exact_candidate:
        raise SystemExit("VIS06 recovery parent mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","ARCHITECTURE.md","CHANGELOG_AI.md"])
    prior_changes=set(subprocess.check_output(["git","diff","--name-only",exact_candidate,before],text=True).splitlines())
    if prior_changes!=vis06_sources|{"docs/evidencias/QA_VIS_06_CANDIDATO_2026-12-28.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
        raise SystemExit("VIS06 prior publication scope mismatch")
    doc="docs/evidencias/QA_VIS_06_CANDIDATO_2026-12-28.md"
    prior_doc=subprocess.check_output(["git","show",before+":"+doc],text=True)
    if Path(doc).read_text()!="\n".join(line.rstrip() for line in prior_doc.split("\n")):
        raise SystemExit("VIS06 documentation correction mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/ops","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis06/calendar-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="92b9e6dbbc0ab9b65411b63220bcca9c500004bc":
        raise SystemExit("VIS06 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if candidate["base"]!="fa34c8add8355a2fa6f58d38b994bce688b12a2d" or set(candidate["files"])!=vis06_sources:
        raise SystemExit("VIS06 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS06 source mismatch: "+name)
    for name,blob in candidate["original"].items():
        if subprocess.check_output(["git","rev-parse",exact_candidate+":"+name],text=True).strip()!=blob:
            raise SystemExit("VIS06 original mismatch: "+name)
    initial=json.loads(subprocess.check_output(["git","show","c0a0df7446aa5405308ecf6f88513d8e2f8de034:"+candidate_path],text=True))
    recovery=json.loads(subprocess.check_output(["git","show","d68937510dd77ec9961db279fd5fb74dfd47533e:"+candidate_path],text=True))
    recovery2=json.loads(subprocess.check_output(["git","show","046ded23aca68a3412da8d8cd80f7a879fcb8d4b:"+candidate_path],text=True))
    migration="backend/src/Infrastructure.Migrations/Migrations/20261228090000_QaTemaCalendario.cs"
    html="frontend/src/app/features/configuracion/tema-calendario.component.html"
    shell={"frontend/src/app/app.component.ts","frontend/src/app/app-shell-entrada.spec.ts"}
    if set(initial["files"])!=set(recovery["files"]) or initial["original"]!=recovery["original"] or set(recovery["files"])|shell!=vis06_sources:
        raise SystemExit("VIS06 causal scope mismatch")
    if {n for n in initial["files"] if initial["files"][n]!=recovery["files"][n]}!={migration} or {n for n in recovery["files"] if recovery["files"][n]!=recovery2["files"][n]}!={html}:
        raise SystemExit("VIS06 causal sources mismatch")
    if set(recovery2["files"])!=vis06_sources or recovery2["original"]!=candidate["original"] or {n for n in recovery2["files"] if recovery2["files"][n]!=candidate["files"][n]}!={html,"frontend/src/app/app.component.ts","frontend/e2e/qa-vis06-calendario.qa.ts"}:
        raise SystemExit("VIS06 final causal sources mismatch")
    if any(candidate["original"].get(n)!=v for n,v in recovery["original"].items()):
        raise SystemExit("VIS06 previous original mismatch")
    def vis06_run(run_id,job_id,sha,state):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(sha,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS06 run mismatch")
        return {step["name"]:step["conclusion"] for step in job["steps"]}
    u="Unidades de calendario y regresión, lint y ambos builds"
    m="Preparar API y MySQL aislado"
    n="Preparar navegador y frontend local"
    e="Calendario real aislado, permisos y contraste previo"
    a="Conservar evidencia dirigida"
    r1=vis06_run(52263299219,161622198493,"c0a0df7446aa5405308ecf6f88513d8e2f8de034","failure")
    r2=vis06_run(52264211303,161625188241,"d68937510dd77ec9961db279fd5fb74dfd47533e","failure")
    r3=vis06_run(52265928971,161630823289,"046ded23aca68a3412da8d8cd80f7a879fcb8d4b","failure")
    r4=vis06_run(52267183646,161634964769,exact_candidate,"success")
    if (r1.get(u),r2.get(m),r2.get(n),r2.get(e),r2.get(a),r3.get(u),r3.get(m),r3.get(n),r3.get(e),r3.get(a),r4.get(u),r4.get(m),r4.get(n),r4.get(e),r4.get(a))!=("success","success","success","failure","success","success","success","success","failure","success","success","success","success","success","success"):
        raise SystemExit("VIS06 causal step mismatch")
    def vis06_cases(art_id,digest,run_id,require_sql=False):
        art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
        if art.get("digest")!="sha256:"+digest or art.get("expired") or art.get("workflow_run",{}).get("id")!=run_id:
            raise SystemExit("VIS06 artifact mismatch")
        with tempfile.TemporaryDirectory() as dest:
            archive=Path(dest)/"evidence.zip"
            with archive.open("wb") as out:
                subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
            if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
                raise SystemExit("VIS06 archive digest mismatch")
            with zipfile.ZipFile(archive) as bundle:
                names=[n for n in bundle.namelist() if n.endswith("qa-vis06-calendario.xml")]
                if len(names)!=1:
                    raise SystemExit("VIS06 evidence missing")
                if require_sql:
                    sql=[n for n in bundle.namelist() if n.endswith("qa-vis06-calendar.sql")]
                    if len(sql)!=1 or hashlib.sha256(bundle.read(sql[0])).hexdigest()!="77275defd8b858301d8a9c7433af6c1218e205e4ae65d98ef8177be264dfe3a4":
                        raise SystemExit("VIS06 exact SQL missing")
                cases=list(XML.fromstring(bundle.read(names[0])).iter("testcase"))
                return {c.attrib["name"] for c in cases if not any(c.find(x) is not None for x in ("failure","error","skipped"))},len(cases)
    p,c1=vis06_cases(18037896057,"ae36d18266c3767b2ed4297b5c5069657d08b6aa8705ac9454a2527657ce831f",52264211303,True)
    q2,c2a=vis06_cases(18036799750,"1adff8978eb2de6e86638883f82225faf880a1d2ca24928812fc6aa8ca814802",52265928971)
    q,c2=vis06_cases(18039131036,"7b67f7a6200d7456aaa01f66b2a9e25e7636cff9a7ebafb6aef47a8866154731",52267183646)
    expected_old={"plataforma editor A VIS05 contraste y estados","plataforma lector A VIS05 contraste y estados","empresa editor A VIS05 contraste y estados","empresa lector A VIS05 contraste y estados","empresa editor B VIS05 contraste y estados","plataforma VIS05 API rechaza contraste insuficiente","empresa VIS05 API rechaza contraste insuficiente","plataforma VIS06 calendario lector y permisos negativos","empresa VIS06 calendario lector y permisos negativos"}
    expected_new={"plataforma editor A VIS05 contraste y estados","plataforma lector A VIS05 contraste y estados","plataforma VIS05 API rechaza contraste insuficiente","plataforma VIS06 calendario lector y permisos negativos","plataforma VIS06 calendario guardar, conflicto, recarga y restaurar","empresa VIS06 calendario guardar, conflicto, recarga y restaurar"}
    if c1!=11 or c2a!=6 or c2!=6 or p!=expected_old or q2!=expected_new-{"plataforma VIS06 calendario guardar, conflicto, recarga y restaurar","empresa VIS06 calendario guardar, conflicto, recarga y restaurar"} or q!=expected_new or len(p|q)!=11:
        raise SystemExit("VIS06 exact browser evidence mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS06_SOURCE_EQUIVALENCE=PASS; SCHEMA_REHEARSAL=PENDING; LIVE=PENDING; BROWSER_CASES=11")
    raise SystemExit(0)
# VIS-05: cierre documental y contraste vivo autenticado.
if before=="cf68d939f73c62987ed252e8d9c06a3080d8efc0" and set(changed)=={"docs/evidencias/QA_VIS_05_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import hashlib
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS05 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="fa8eb28f4f2335b7fe13fbcf108a07dd018c659b"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","backend","frontend","scripts","render.yaml","ops"])
    for run_id,job_id,expected in ((52256879621,161601044142,release),(52258685034,161606947769,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS05 closure run mismatch")
    art_id=18033858661
    digest="a8547cf7fbc47f0f7a2e338010bd28fb159fb9f71a9c8525ff845babe9776dec"
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:"+digest or art.get("expired") or art.get("workflow_run",{}).get("id")!=52258685034:
        raise SystemExit("VIS05 live artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
            raise SystemExit("VIS05 live digest mismatch")
        with zipfile.ZipFile(archive) as z:
            names=[n for n in z.namelist() if n.endswith("qa-vis05-live.json")]
            if len(names)!=1:
                raise SystemExit("VIS05 live JSON missing")
            evidence=json.loads(z.read(names[0]))
    if evidence.get("release")!=release or evidence.get("apiRelease")!=release or evidence.get("preflight") is not True or evidence.get("postflight") is not True:
        raise SystemExit("VIS05 live revision mismatch")
    for scope in ("platform","company"):
        row=evidence.get(scope) or {}
        if row.get("scope")!=scope or row.get("pairs")!=17 or row.get("minimumText")!=4.5 or row.get("minimumControl")!=3 or row.get("viewport")!=[360,375,1280] or any(row.get(k) is not True for k in ("login","editor","blockedUnsafe","explicitSuggestion","states","reducedMotion","rootUnchanged","discard","noWrites")):
            raise SystemExit("VIS05 live evidence mismatch")
        if row.get("tenant")!=(202 if scope=="company" else None):
            raise SystemExit("VIS05 tenant mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS05_CLOSURE=PASS; LIVE_SCOPES=2; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-05: publicación exacta de contraste y estados, con recuperación causal.
vis05_sources=set(["backend/src/Domain/Entities/TemaVisual.cs","backend/src/Application/Services/TemaVisualService.cs","backend/src/Application/Services/EmpresaConfiguracionService.cs","backend/src/Application/Services/TemaContrastePolicy.cs","backend/tests/Solqaryn.Tests/QaVis05TemaContrasteTests.cs","frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/configuracion.component.ts","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.scss","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts","frontend/e2e/qa-vis04-preview.qa.ts","frontend/e2e/qa-vis05-contraste.qa.ts","frontend/src/app/features/configuracion/configuracion-confirmaciones.spec.ts"])
if before=="2aea1532247a4c66fd01b1afcb039869c73a6cd2" and set(changed)==vis05_sources|{"docs/evidencias/QA_VIS_05_CANDIDATO_2026-12-28.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS05 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/ops","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis05/contrast-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="9a6071ab223dd50c6bda50c8f0059bc16533a888":
        raise SystemExit("VIS05 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if candidate["base"]!="82f64291166f44c4f6a6b80afacbc7ad7ef5d274" or set(candidate["files"])!=vis05_sources:
        raise SystemExit("VIS05 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS05 source mismatch: "+name)
    for name,blob in candidate["original"].items():
        if subprocess.check_output(["git","rev-parse",before+":"+name],text=True).strip()!=blob:
            raise SystemExit("VIS05 original mismatch: "+name)
    # Todas las recuperaciones conservaron los binarios; solo cambió el ensayo, no el producto.
    prior1=json.loads(subprocess.check_output(["git","show","9958a05c6013c4fc6111671c684f779bd9c0627d:"+candidate_path],text=True))
    prior2=json.loads(subprocess.check_output(["git","show","808d15dd8407713a29926e5af22d095c0692c206:"+candidate_path],text=True))
    prior3=json.loads(subprocess.check_output(["git","show","b5e88f0806df8a32afce5adcb30ee6bdad15b4af:"+candidate_path],text=True))
    change1="frontend/src/app/features/configuracion/configuracion-confirmaciones.spec.ts"
    change2="frontend/e2e/qa-vis05-contraste.qa.ts"
    if set(prior1["files"])!=vis05_sources-{change1} or prior2!=prior3:
        raise SystemExit("VIS05 recovery scope mismatch")
    if any(prior1["files"][n]!=prior2["files"][n] for n in prior1["files"]) or any(prior3["files"][n]!=candidate["files"][n] for n in vis05_sources-{change2}):
        raise SystemExit("VIS05 recovery source mismatch")
    def vis05_run(run_id,job_id,sha,state):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(sha,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS05 run mismatch")
        return {step["name"]:step["conclusion"] for step in job["steps"]}
    u="Unidades de contraste, lint y presupuesto inicial"
    m="Preparar API y MySQL aislado"
    e="Editor real aislado y 16 resoluciones por ámbito"
    a="Conservar evidencia dirigida"
    r1=vis05_run(52252441816,161586659583,"9958a05c6013c4fc6111671c684f779bd9c0627d","failure")
    r2=vis05_run(52252793547,161587754840,"808d15dd8407713a29926e5af22d095c0692c206","failure")
    r3=vis05_run(52253451706,161589894968,"b5e88f0806df8a32afce5adcb30ee6bdad15b4af","failure")
    r4=vis05_run(52254570193,161593512221,before,"success")
    if (r1.get(u),r2.get(u),r2.get(m),r3.get(m),r3.get(e),r3.get(a),r4.get(e),r4.get(a))!=("failure","success","failure","success","failure","success","success","success"):
        raise SystemExit("VIS05 causal step mismatch")
    def vis05_cases(art_id,digest,run_id):
        art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
        if art.get("digest")!="sha256:"+digest or art.get("expired") or art.get("workflow_run",{}).get("id")!=run_id:
            raise SystemExit("VIS05 artifact mismatch")
        with tempfile.TemporaryDirectory() as dest:
            archive=Path(dest)/"evidence.zip"
            with archive.open("wb") as out:
                subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
            with zipfile.ZipFile(archive) as bundle:
                names=[n for n in bundle.namelist() if n.endswith("qa-vis05-contraste.xml")]
                if len(names)!=1:
                    raise SystemExit("VIS05 evidence missing")
                cases=list(XML.fromstring(bundle.read(names[0])).iter("testcase"))
                return {c.attrib["name"] for c in cases if not any(c.find(x) is not None for x in ("failure","error","skipped"))},len(cases)
    api_cases,api_count=vis05_cases(18033611044,"a9b7e4cf4484cce4d47b3acbc92de05d5f0a8c048ba6f5d20564debdafc7e5e7",52253451706)
    preview_cases,preview_count=vis05_cases(18033047948,"02836811e42acdeb18f9b0998df1fce355c88898e92f26a2c1638569dd1e31fc",52254570193)
    if api_count!=7 or api_cases!={"plataforma VIS05 API rechaza contraste insuficiente","empresa VIS05 API rechaza contraste insuficiente"}:
        raise SystemExit("VIS05 partial API evidence mismatch")
    expected={"plataforma editor A VIS05 contraste y estados","plataforma lector A VIS05 contraste y estados","empresa editor A VIS05 contraste y estados","empresa lector A VIS05 contraste y estados","empresa editor B VIS05 contraste y estados"}
    if preview_count!=5 or preview_cases!=expected:
        raise SystemExit("VIS05 final preview mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS05_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING; BROWSER_CASES=7")
    raise SystemExit(0)
# VIS-04: cierre documental con vista previa viva y limpieza comprobadas.
if before=="7f5b024d89eb896ca05829d1c8cd5cccbf0063ca" and set(changed)=={"docs/evidencias/QA_VIS_04_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS04 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="aefc5dff6a533e3d980092aa98872069a26025ad"
    api="e64f7073f998acf30e5835622384b8b172b2631e"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","frontend","backend","scripts","render.yaml"])
    for run_id,job_id,expected in ((52249643977,161577683269,release),(52250501001,161580427741,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS04 closure run mismatch")
    art_id=18031682266
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:d472d8002a7d370fe506955aa6f963f591775f19b67a7130df7854f40f367675" or art.get("expired"):
        raise SystemExit("VIS04 artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        with zipfile.ZipFile(archive) as z:
            names=[n for n in z.namelist() if n.endswith("qa-vis04-live.json")]
            if len(names)!=1:
                raise SystemExit("VIS04 live JSON missing")
            evidence=json.loads(z.read(names[0]))
    if evidence.get("release")!=release or evidence.get("apiRelease")!=api or evidence.get("preflight") is not True or evidence.get("postflight") is not True:
        raise SystemExit("VIS04 live revision mismatch")
    for scope in ("platform","company"):
        row=evidence.get(scope) or {}
        if row.get("scope")!=scope or row.get("tokens")!=15 or row.get("viewport")!=[360,375,1280] or any(row.get(k) is not True for k in ("login","editor","allApplied","erp","public","rootUnchanged","discard","localNavigation","noWrites")):
            raise SystemExit("VIS04 live evidence mismatch")
        if scope=="company" and row.get("tenant")!=202:
            raise SystemExit("VIS04 tenant mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS04_CLOSURE=PASS; LIVE_SCOPES=2; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-04: publicación exacta del sandbox visual y prueba recuperada.
vis04_sources=set(["frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.scss","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts","frontend/e2e/qa-vis04-preview.qa.ts"])
if before=="ebca2b70de10dfe121b9b468e7a1963ac3280fd9" and set(changed)==vis04_sources|{"docs/evidencias/QA_VIS_04_CANDIDATO_2026-12-28.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS04 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis04/preview-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="d0b2c96b620f2f9c2b408a756968c9b44a288531":
        raise SystemExit("VIS04 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if set(candidate["files"])!=vis04_sources:
        raise SystemExit("VIS04 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS04 source mismatch: "+name)
    def vis04_run(run_id,job_id,sha,state):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(sha,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS04 approved run mismatch")
        return {step["name"]:step["conclusion"] for step in job["steps"]}
    prior=vis04_run(52247922219,161572200640,"efb61f8d2e9542c5cec6851b3c30d0c1bf77e9ae","failure")
    if any(prior.get(s)!="success" for s in ("Unidades de preview, lint y presupuesto inicial","Conservar evidencia dirigida")):
        raise SystemExit("VIS04 old evidence missing")
    art_id=18031172145
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:a526c99395b1d19c5b5f2322436b91325e8b7b9835eaa53a54316c9bb3d5299e" or art.get("expired"):
        raise SystemExit("VIS04 partial artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        with zipfile.ZipFile(archive) as bundle:
            names=[n for n in bundle.namelist() if n.endswith("qa-vis04-preview.xml")]
            if len(names)!=1:
                raise SystemExit("VIS04 JUnit missing")
            cases=list(XML.fromstring(bundle.read(names[0])).iter("testcase"))
        good={c.attrib["name"] for c in cases if all(c.find(k) is None for k in ("failure","error","skipped"))}
        if good!={"plataforma lector A VIS04 sandbox de preview","empresa editor A VIS04 sandbox de preview","empresa lector A VIS04 sandbox de preview","empresa editor B VIS04 sandbox de preview"}:
            raise SystemExit("VIS04 retained cases mismatch")
    old=json.loads(subprocess.check_output(["git","show","efb61f8d2e9542c5cec6851b3c30d0c1bf77e9ae:"+candidate_path],text=True))
    if {p for p,v in candidate["files"].items() if old["files"][p]!=v}!={"frontend/e2e/qa-vis04-preview.qa.ts"}:
        raise SystemExit("VIS04 executable equivalence mismatch")
    steps=vis04_run(52248927116,161575379129,before,"success")
    if any(steps.get(s)!="success" for s in ("Scope QA y candidato de preview exacto","Preparar API y MySQL aislado","Preparar navegador y frontend local","Editor real aislado y 16 resoluciones por ámbito","Conservar evidencia dirigida")):
        raise SystemExit("VIS04 platform proof missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS04_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING")
    raise SystemExit(0)
# VIS-03: cierre documental con validación viva y limpieza acreditadas.
if before=="b506d7a6ebf120b663564f463b485591346247c6" and set(changed)=={"docs/evidencias/QA_VIS_03_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS03 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="9c682dbd92667fa6ea10b7f7a92897af0927adf3"
    api="e64f7073f998acf30e5835622384b8b172b2631e"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","frontend","backend","scripts","render.yaml"])
    for run_id,job_id,expected in ((52245122200,161563300197,release),(52246337562,161568239685,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS03 closure run mismatch")
        if run_id==52246337562 and run.get("run_attempt")!=2:
            raise SystemExit("VIS03 attempt mismatch")
    art_id=18030876328
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:a1b0d2d45d3db5780bf277ed601c9a29fc6f02be66311d5d0ddebc75d075b447" or art.get("expired"):
        raise SystemExit("VIS03 artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        with zipfile.ZipFile(archive) as z:
            names=[n for n in z.namelist() if n.endswith("qa-vis03-live.json")]
            if len(names)!=1:
                raise SystemExit("VIS03 live JSON missing")
            evidence=json.loads(z.read(names[0]))
    if evidence.get("release")!=release or evidence.get("apiRelease")!=api or evidence.get("preflight") is not True or evidence.get("postflight") is not True:
        raise SystemExit("VIS03 live revision mismatch")
    for scope in ("platform","company"):
        row=evidence.get(scope) or {}
        if row.get("scope")!=scope or row.get("fields")!=15 or row.get("viewport")!=[360,375,1280] or any(row.get(k) is not True for k in ("login","editor","invalidRejected","restore","discard","secondary","noWrites")):
            raise SystemExit("VIS03 live evidence mismatch")
        if scope=="company" and (row.get("tenant")!=202 or row.get("inherit") is not True):
            raise SystemExit("VIS03 tenant inheritance mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS03_CLOSURE=PASS; LIVE_SCOPES=2; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-03: publicación de fuentes exactas de herencia previamente aprobadas.
vis03_sources=set(["frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts","frontend/e2e/qa-vis03-herencia.qa.ts"])
if before=="3bba3afd29ec5c17631e5d5b183c5d31357e0bee" and set(changed)==vis03_sources|{"docs/evidencias/QA_VIS_03_CANDIDATO_2026-12-28.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS03 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis03/inheritance-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="e2ff7d03eda460562ac3f55943bfb1fd8db57521":
        raise SystemExit("VIS03 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if set(candidate["files"])!=vis03_sources:
        raise SystemExit("VIS03 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS03 approved source mismatch: "+name)
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/52244327002"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/161560763729"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(before,"qa","completed","success") or job["run_id"]!=52244327002 or job["conclusion"]!="success":
        raise SystemExit("VIS03 approved run mismatch")
    steps={step["name"]:step["conclusion"] for step in job["steps"]}
    if any(steps.get(s)!="success" for s in ("Scope QA y candidato de herencia exacto","Unidades de configuración, lint y presupuesto inicial","Preparar API y MySQL aislado","Preparar navegador y frontend local","Editor real aislado y 16 resoluciones por ámbito","Conservar evidencia dirigida")):
        raise SystemExit("VIS03 required proof missing")
    art=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/18028064635"],text=True))
    if art.get("digest")!="sha256:199c767acfc4ac6ca35561ed315015a70d1ebd677202310e93279cda7cc761a9" or art.get("expired"):
        raise SystemExit("VIS03 JUnit artifact mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS03_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING")
    raise SystemExit(0)
# VIS-02: cierre documental con catálogo vivo y limpieza verificada.
if before=="5c009bfac8d956c1e72b207549a2ad45c45124be" and set(changed)=={"docs/evidencias/QA_VIS_02_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS02 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    release="42811007eced464761c92a891fc0e6c5b4fce979"
    api="e64f7073f998acf30e5835622384b8b172b2631e"
    subprocess.check_call(["git","diff","--exit-code",release,before,"--","frontend","backend","scripts","render.yaml"])
    for run_id,job_id,expected in ((52241212475,161550889561,release),(52242295628,161554322609,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS02 closure run mismatch")
    art_id=18028861979
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:6064b12cae3a070bc848cb1125a915c1330f0227a85332766f2e2eb7314b51ef" or art.get("expired"):
        raise SystemExit("VIS02 closure artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        with zipfile.ZipFile(archive) as z:
            names=[n for n in z.namelist() if n.endswith("qa-vis02-live.json")]
            if len(names)!=1:
                raise SystemExit("VIS02 live JSON missing")
            evidence=json.loads(z.read(names[0]))
    if evidence.get("release")!=release or evidence.get("apiRelease")!=api or evidence.get("preflight") is not True or evidence.get("postflight") is not True:
        raise SystemExit("VIS02 live revision mismatch")
    for scope in ("platform","company"):
        row=evidence.get(scope) or {}
        if row.get("scope")!=scope or row.get("palettes")!=19 or row.get("viewport")!=[360,375,1280] or any(row.get(k) is not True for k in ("login","editor","custom","compare","discard","secondary","noWrites")):
            raise SystemExit("VIS02 live evidence mismatch")
        if scope=="company" and row.get("tenant")!=202:
            raise SystemExit("VIS02 tenant mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS02_CLOSURE=PASS; LIVE_SCOPES=2; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-02: publicación exacta del catálogo aprobado antes de LIVE.
vis02_sources=set(["frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.scss","frontend/src/app/features/configuracion/configuracion.component.ts","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts","frontend/e2e/qa-vis02-paletas.qa.ts"])
if before=="90702f87fe9e51e7ddfdb2b53d4688598f4ba510" and set(changed)==vis02_sources|{"docs/evidencias/QA_VIS_02_CANDIDATO_2026-12-28.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    import tempfile
    import zipfile
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS02 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis02/palette-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="360259da9d05f204713927f75cf888a9eccb173e":
        raise SystemExit("VIS02 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if set(candidate["files"])!=vis02_sources:
        raise SystemExit("VIS02 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS02 approved source mismatch: "+name)
    def vis02_run(run_id,job_id,sha,state):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(sha,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS02 approved run mismatch")
        return {step["name"]:step["conclusion"] for step in job["steps"]}
    unit=vis02_run(52238198847,161541350425,"262c5571d2a812032c30c202db4ade572e043f1b","failure")
    if unit.get("Unidades de paleta, lint y presupuesto inicial")!="success":
        raise SystemExit("VIS02 unit/budget evidence missing")
    partial=vis02_run(52239516864,161545550788,"2625ab89bda124be21c1d32fb62799040bbf674e","failure")
    if partial.get("Conservar evidencia dirigida")!="success":
        raise SystemExit("VIS02 partial JUnit missing")
    art_id=18027951315
    art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
    if art.get("digest")!="sha256:893f52c4be425e1221240d325f9680fbc38bb15737375d03184b059664df5ae2" or art.get("expired"):
        raise SystemExit("VIS02 prior artifact mismatch")
    with tempfile.TemporaryDirectory() as dest:
        archive=Path(dest)/"evidence.zip"
        with archive.open("wb") as out:
            subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
        with zipfile.ZipFile(archive) as bundle:
            names=[n for n in bundle.namelist() if n.endswith("qa-vis02-paletas.xml")]
            if len(names)!=1:
                raise SystemExit("VIS02 JUnit not found")
            cases=list(XML.fromstring(bundle.read(names[0])).iter("testcase"))
        good={c.attrib["name"] for c in cases if all(c.find(k) is None for k in ("failure","error","skipped"))}
        if good!={"plataforma editor A VIS02 paletas y comparación aislada","plataforma lector A VIS02 paletas y comparación aislada","empresa lector A VIS02 paletas y comparación aislada"}:
            raise SystemExit("VIS02 retained cases mismatch")
    old=json.loads(subprocess.check_output(["git","show","262c5571d2a812032c30c202db4ade572e043f1b:"+candidate_path],text=True))
    if {p for p,v in candidate["files"].items() if old["files"][p]!=v}!={"frontend/e2e/qa-vis02-paletas.qa.ts"}:
        raise SystemExit("VIS02 prior unit equivalence mismatch")
    steps=vis02_run(52240266124,161547882680,before,"success")
    if any(steps.get(s)!="success" for s in ("Scope QA y candidato de catálogo exacto","Preparar API y MySQL aislado","Preparar navegador y frontend local","Editor real aislado y 16 resoluciones por ámbito","Conservar evidencia dirigida")):
        raise SystemExit("VIS02 new company proof missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS02_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING")
    raise SystemExit(0)
# VIS-01: cierre documental después de verificación viva y limpieza.
vis01_close_base="883098905fbe2d5e8e99d8567b14ec7707fd9bca"
vis01_close_paths={"docs/evidencias/QA_VIS_01_ACTA_CIERRE_2026-12-28.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}
if (before==vis01_close_base and set(changed)==vis01_close_paths) or (before=="5482599076ad623a04cfbd005703b66672d826a4" and set(changed)=={"docs/evidencias/QA_VIS_01_ACTA_CIERRE_2026-12-28.md",".github/qa/qa-ui01-cierre-plan.py"}):
    if before!=vis01_close_base and (subprocess.check_output(["git","rev-parse","HEAD~2"],text=True).strip()!=vis01_close_base or set(subprocess.check_output(["git","diff","--name-only",vis01_close_base,head],text=True).splitlines())!=vis01_close_paths):
        raise SystemExit("VIS01 closure evidence pointer scope mismatch")
    import tempfile
    import zipfile
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS01 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",vis01_close_base,head])
    subprocess.check_call(["git","diff","--exit-code",vis01_close_base,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code","cbd109c91135133a007b026d2416a3a492c59924",before,"--","frontend","backend","scripts","render.yaml"])
    checks=((52233087719,161525142996,"6dd9a41841b0fd13ab19f48c9866b09bab1db9c6","success"),(52233870210,161527635117,"cbd109c91135133a007b026d2416a3a492c59924","success"),(52235115484,161531554167,"e69a48d65517c4806e08c0777edd143cc1947c64","failure"),(52235643155,161535312312,"883098905fbe2d5e8e99d8567b14ec7707fd9bca","success"))
    for run_id,job_id,expected,state in checks:
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS01 closure run mismatch")
    release="cbd109c91135133a007b026d2416a3a492c59924"
    api="e64f7073f998acf30e5835622384b8b172b2631e"
    for art_id,digest,scope in ((18025262746,"sha256:b01a34ce34f3b5990db37232133eb8b6b80223d749532797e83daee970347af9","platform"),(18025309753,"sha256:f63b359c8e4a437e76bbd5d928bc0457812088e36efbfb96751e9624d129ace1","company")):
        art=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}"],text=True))
        if art.get("digest")!=digest or art.get("expired"):
            raise SystemExit("VIS01 closure artifact mismatch")
        with tempfile.TemporaryDirectory() as target:
            archive=Path(target)/"evidence.zip"
            with archive.open("wb") as out:
                subprocess.check_call(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{art_id}/zip"],stdout=out)
            with zipfile.ZipFile(archive) as bundle:
                names=[n for n in bundle.namelist() if n.endswith("qa-vis01-live.json")]
                if len(names)!=1:
                    raise SystemExit("VIS01 live JSON missing")
                evidence=json.loads(bundle.read(names[0]))
        row=evidence.get(scope) or {}
        if evidence.get("release")!=release or evidence.get("apiRelease")!=api or evidence.get("preflight") is not True or evidence.get("postflight") is not True or row.get("scope")!=scope or any(row.get(k) is not True for k in ("login","editor","preview","cancel","readonlyOtherScope","noWrites")) or row.get("viewport")!=[360,375,1280]:
            raise SystemExit("VIS01 live evidence mismatch")
        if scope=="company" and row.get("tenant")!=202:
            raise SystemExit("VIS01 live tenant mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS01_CLOSURE=PASS; LIVE_SCOPES=2; CLEANUP_OPERATOR_VERIFIED")
    raise SystemExit(0)
# VIS-01: optimizacion del peso inicial con nueva evidencia completa.
vis01_budget_sources=set(["frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts"])
if before=="6dd9a41841b0fd13ab19f48c9866b09bab1db9c6" and set(changed)==vis01_budget_sources|{"docs/evidencias/QA_VIS_01_CANDIDATO_2026-12-27.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS01 budget predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    budget_path=".github/qa/qa-vis01/budget-candidate.json"
    if subprocess.check_output(["git","hash-object",budget_path],text=True).strip()!="67f2505cece0c9917c872a107e01a36208fc1a0e":
        raise SystemExit("VIS01 budget overlay mismatch")
    budget=json.loads(Path(budget_path).read_text())
    if set(budget["files"])!=vis01_budget_sources or set(budget["original"])!=vis01_budget_sources:
        raise SystemExit("VIS01 budget scope mismatch")
    for name,contents in budget["files"].items():
        if subprocess.check_output(["git","rev-parse",before+":"+name],text=True).strip()!=budget["original"][name] or Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS01 budget approved source mismatch: "+name)
    # El candidato previo acredita geometría, permisos y equivalencia de archivos no modificados.
    for run_id,job_id,expected in ((52232369612,161522882035,"568e43b572cf6327d8e399074c1d54489cc9a078"),(52233087719,161525142996,before)):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(expected,"qa","completed","success") or job["run_id"]!=run_id or job["conclusion"]!="success":
            raise SystemExit("VIS01 budget run mismatch")
        required=("Scope Lock QA y plan de pruebas",) if run_id==52232369612 else ("Scope QA y candidato de presupuesto exacto","Presupuesto de paquete inicial y unidad de vista previa","Preparar API y MySQL aislado","Preparar navegador y frontend local","Editor real aislado y 16 resoluciones por ámbito","Conservar evidencia dirigida")
        steps={step["name"]:step["conclusion"] for step in job["steps"]}
        if any(steps.get(s)!="success" for s in required):
            raise SystemExit("VIS01 budget required evidence missing")
    # Se verifica el resto del runtime por identidad binaria con publicación previa.
    subprocess.check_call(["git","diff","--exit-code","568e43b572cf6327d8e399074c1d54489cc9a078",before,"--","frontend","backend"])
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS01_BUDGET_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING")
    raise SystemExit(0)
# VIS-01: publicacion de fuentes exactas aprobadas, no cierre de runtime.
vis01_sources=set(["frontend/src/app/features/configuracion/identidad-visual-editor.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.html","frontend/src/app/features/configuracion/identidad-visual-editor.component.scss","frontend/src/app/features/configuracion/configuracion.component.ts","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/configuracion.component.scss","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/identidad-visual-editor.component.spec.ts","frontend/e2e/qa-vis01-editor.qa.ts","frontend/src/app/features/configuracion/automatizacion-configuracion-card.component.ts"])
vis01_base="70a00f221fdb6c54c5fc6bebd249a3d3a07a783b"
vis01_publication_paths=vis01_sources|{"docs/evidencias/QA_VIS_01_CANDIDATO_2026-12-27.md","ARCHITECTURE.md","CHANGELOG_AI.md",".github/qa/qa-ui01-cierre-plan.py"}
if (before==vis01_base and set(changed)==vis01_publication_paths) or (before=="551d34111369ba7be1d192e5a71b213febf94d24" and set(changed)=={"docs/evidencias/QA_VIS_01_CANDIDATO_2026-12-27.md",".github/qa/qa-ui01-cierre-plan.py"}):
    if before!=vis01_base and (subprocess.check_output(["git","rev-parse","HEAD~2"],text=True).strip()!=vis01_base or set(subprocess.check_output(["git","diff","--name-only",vis01_base,head],text=True).splitlines())!=vis01_publication_paths):
        raise SystemExit("VIS01 format recovery scope mismatch")
    import tempfile
    import xml.etree.ElementTree as XML
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("VIS01 predecessor mismatch")
    subprocess.check_call(["git","diff","--check",vis01_base,head])
    subprocess.check_call(["git","diff","--exit-code",vis01_base,head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    candidate_path=".github/qa/qa-vis01/editor-candidate.json"
    if subprocess.check_output(["git","hash-object",candidate_path],text=True).strip()!="9e889670ea5a99a91b3dc5c8f96e15957443d222":
        raise SystemExit("VIS01 overlay mismatch")
    candidate=json.loads(Path(candidate_path).read_text())
    if set(candidate["files"])!=vis01_sources:
        raise SystemExit("VIS01 scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("VIS01 approved source mismatch: "+name)
    def vis01_run(run_id,job_id,sha,state):
        run=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/runs/{run_id}"],text=True))
        job=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(sha,"qa","completed",state) or job["run_id"]!=run_id or job["conclusion"]!=state:
            raise SystemExit("VIS01 approved run mismatch")
        return {step["name"]:step["conclusion"] for step in job["steps"]}
    unit=vis01_run(52226450870,161504069554,"7eeb61c0789c6b270a2476c834afdff56e64e4bd","failure")
    if unit.get("Preparar navegador y frontend local")!="success":
        raise SystemExit("VIS01 unit and lint evidence missing")
    tenant=vis01_run(52228607485,161510968971,"d9d897dcee1af601d6c3749b36334dbbb11c4b47","failure")
    if tenant.get("Conservar evidencia dirigida")!="success":
        raise SystemExit("VIS01 company proof missing")
    artifact=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/18022454691"],text=True))
    if artifact.get("digest")!="sha256:468f249cd41752733f184d886dfd837fec73c096b8b08552258b0c2fc0bca584" or artifact.get("expired"):
        raise SystemExit("VIS01 company artifact mismatch")
    with tempfile.TemporaryDirectory() as target:
        subprocess.check_call(["gh","run","download","52228607485","--name","qa-vis01-editor-candidato","--dir",target])
        xml=list(Path(target).rglob("qa-vis01-editor.xml"))
        if len(xml)!=1:
            raise SystemExit("VIS01 company JUnit missing")
        all_cases=list(XML.parse(xml[0]).iter("testcase"))
        company=[c for c in all_cases if any(x in c.attrib["name"] for x in ("empresa editor VIS01","empresa lector VIS01"))]
        if len(company)!=2 or any(c.find(k) is not None for c in company for k in ("failure","error","skipped")):
            raise SystemExit("VIS01 company cases not approved")
    old=json.loads(subprocess.check_output(["git","show","d9d897dcee1af601d6c3749b36334dbbb11c4b47:"+candidate_path],text=True))
    changed_source={p for p,v in candidate["files"].items() if old["files"].get(p)!=v}
    if changed_source!={"frontend/e2e/qa-vis01-editor.qa.ts","frontend/src/app/features/configuracion/automatizacion-configuracion-card.component.ts"}:
        raise SystemExit("VIS01 prior green source equivalence mismatch")
    steps=vis01_run(52231480110,161520092498,vis01_base,"success")
    if any(steps.get(s)!="success" for s in ("Scope QA y equivalencia de pruebas iniciales","Preparar API y MySQL aislado","Preparar navegador y frontend local","Editor real aislado y 16 resoluciones por ámbito","Conservar evidencia dirigida")):
        raise SystemExit("VIS01 required predeployment evidence missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_VIS01_SOURCE_EQUIVALENCE=PASS; LIVE=PENDING")
    raise SystemExit(0)
# AUTH-10: registro de integración y dependencia externa diferida; no certifica entrega real.
if before=="26c9f8442f47f736ab698eada92a128f17714b52" and set(changed)=={"docs/evidencias/QA_AUTH_10_ACTA_DIFERIDO_2026-12-27.md","docs/QA_MATRIZ_PENDIENTES_AUTORIZADOS.md",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md"}:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH10 deferred predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH10_DOCUMENTARY_ONLY=PASS; ENTREGA_REAL_DIFERIDA")
    raise SystemExit(0)
# AUTH-09: acta funcional y pendientes del propietario; no cambia runtime.
if (before=="3022ba235c645d3eb4ac22fd198b829e5f6de29b" and set(changed)=={"docs/evidencias/QA_AUTH_09_ACTA_CIERRE_2026-12-27.md","docs/QA_MATRIZ_PENDIENTES_AUTORIZADOS.md",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md"}) or (before=="f8ad9d4d64ca2adeba6f750baa5220c79b20c84e" and set(changed)=={"docs/evidencias/QA_AUTH_09_ACTA_CIERRE_2026-12-27.md",".github/qa/qa-ui01-cierre-plan.py"}):
    if before=="f8ad9d4d64ca2adeba6f750baa5220c79b20c84e" and (subprocess.check_output(["git","rev-parse","HEAD~2"],text=True).strip()!="3022ba235c645d3eb4ac22fd198b829e5f6de29b" or set(subprocess.check_output(["git","diff","--name-only","3022ba235c645d3eb4ac22fd198b829e5f6de29b",head],text=True).splitlines())!={"docs/evidencias/QA_AUTH_09_ACTA_CIERRE_2026-12-27.md","docs/QA_MATRIZ_PENDIENTES_AUTORIZADOS.md",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md"}):
        raise SystemExit("AUTH09 closure recovery scope mismatch")
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 closure predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/52223382847"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/161494295571"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=("3022ba235c645d3eb4ac22fd198b829e5f6de29b","qa","completed","success") or job["run_id"]!=52223382847 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 client live evidence mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/161494295571/logs"],text=True)
    lines=[line.split("QA_AUTH09_CLIENT=",1)[-1] for line in log.splitlines() if "QA_AUTH09_CLIENT={" in line]
    result=json.loads(lines[-1])
    if not (result["registered"] and result["preflight"] and result["postflight"] and result["customer"]["functionalPassed"] and not result["customer"]["performancePassed"] and len(result["customer"]["samples"])==3 and all(s["verified"] and s["logout"] for s in result["customer"]["samples"])):
        raise SystemExit("AUTH09 customer exact result mismatch")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_DOCUMENTARY_SCOPE=PASS; RENDIMIENTO_RENDER_NO_ACREDITADO_VPS_DIFERIDO")
    raise SystemExit(0)
# AUTH-09: recuperación exacta del alias público QA; no certifica runtime.
alias_paths={"frontend/server/storefront-publication.js","frontend/server/qa-shared-render-alias.test.cjs"}
if before=="a6e540975860b98536bb3419fa1acac611dd78dc" and set(changed)==alias_paths|{".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md"}:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 client alias predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    overlay=".github/qa/qa-auth09/client-alias-candidate.json"
    if subprocess.check_output(["git","hash-object",overlay],text=True).strip()!="f80328ce1f0730767a69e9f68baf6431b290ce95":
        raise SystemExit("AUTH09 client alias overlay mismatch")
    candidate=json.loads(Path(overlay).read_text())
    if set(candidate["files"])!=alias_paths:
        raise SystemExit("AUTH09 client alias exact scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 approved alias source mismatch: "+name)
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/52221732370"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/161489006781"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(before,"qa","completed","success") or job["run_id"]!=52221732370 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 client alias prior run mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/161489006781/logs"],text=True)
    if "QA_AUTH09_CLIENT_ALIAS=PASS" not in log:
        raise SystemExit("AUTH09 client alias exact evidence missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_CLIENT_ALIAS_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE_DESPLIEGUE")
    raise SystemExit(0)
# AUTH-09: publicación exacta de los 26 casos táctiles recuperados; no certifica runtime.
touch_files = {"frontend/src/app/features/storefront/storefront.component.scss", "frontend/src/app/features/storefront/storefront-commercial-shared.scss"}
touch_publish_files=touch_files | {".github/qa/qa-ui01-cierre-plan.py", "CHANGELOG_AI.md"}
touch_original="33ed1daa30233f7c843335e397dd330c1efdc541"
touch_publication="6de6e424c4febaada4ff68b63f6164ed017bd983"
if (before == touch_original and set(changed) == touch_publish_files) or (before == touch_publication and set(changed) == {".github/qa/qa-ui01-cierre-plan.py"}):
    if before == touch_publication and set(subprocess.check_output(["git","diff","--name-only",touch_original,before],text=True).splitlines())!=touch_publish_files:
        raise SystemExit("AUTH09 touch publication scope mismatch")
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("AUTH09 touch predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    overlay=".github/qa/qa-auth09/qa-touch-recovery-candidate.json"
    if subprocess.check_output(["git","hash-object",overlay],text=True).strip()!="d1cc839187e920d13904ce9f15fd4f21aa2bb7c8":
        raise SystemExit("AUTH09 touch overlay mismatch")
    candidate=json.loads(Path(overlay).read_text())
    if set(candidate["files"])!=touch_files or sum(map(len,candidate["cases"].values()))!=26:
        raise SystemExit("AUTH09 touch exact scope mismatch")
    for name,contents in candidate["files"].items():
        if Path(name).read_bytes()!=contents.encode("utf-8"):
            raise SystemExit("AUTH09 approved source mismatch: "+name)
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/52217706889"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/161476103386"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(touch_original,"qa","completed","success") or job["run_id"]!=52217706889 or job["conclusion"]!="success":
        raise SystemExit("AUTH09 touch prior run mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/161476103386/logs"],text=True)
    if "QA_TOUCH_RECOVERY=PASS cases=26 prior_run=52211552377" not in log or "QA_TOUCH_CANDIDATE_SCOPE=PASS" not in log:
        raise SystemExit("AUTH09 touch exact recovery evidence missing")
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        out.write("auth09_visual_predeploy=true\nci=false\nsweep=false\nsmoke=false\none_shot=false\npost_v10=false\n")
    print("QA_AUTH09_TOUCH_SOURCE_EQUIVALENCE=PASS; CIERRE_VIVO=PENDIENTE_DESPLIEGUE")
    raise SystemExit(0)
# Recuperación puntual del smoke: no cambia aplicación, pruebas ni barridos.
identity_hostinger_base = "745ce28987cf71557d7ad7d1328fba564b36f0ac"
identity_hostinger_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-live-certification.yml",
    "CHANGELOG_AI.md",
}
identity_hostinger_smoke = before in (identity_hostinger_base, "c1c4cf94e5e1ed820012d1d6c643a26cf52a3cee") and set(changed) == identity_hostinger_files
if identity_hostinger_smoke:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != before:
        raise SystemExit("QA Hostinger binding predecessor mismatch")
    subprocess.check_call(["git", "diff", "--check", before, head])
    subprocess.check_call(["git", "diff", "--exit-code", before, head, "--",
                           "backend", "frontend", "scripts", "render.yaml"])
    print("QA_IDENTITY_HOSTINGER_SMOKE_ONLY=PASS")
# AUD-11: header-only QA admin protection and recovery of the historical smoke.
identity_admin_qa_smoke_files = {
    "frontend/vercel.json",
    ".github/workflows/qa-live-certification.yml",
    ".github/qa/qa-ui01-cierre-plan.py",
}
identity_admin_qa_smoke = before == "2de2a26b1947d651adf3740b5c6b5e7381e61be7" and set(changed) == identity_admin_qa_smoke_files
if identity_admin_qa_smoke:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip() != before or os.environ["GITHUB_RUN_ATTEMPT"] != "1":
        raise SystemExit("AUD11 scope/attempt mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code","4bd39ede4d68bec3f58852c8e0cc85bc19ab5c5b",head,"--","backend","frontend/src","frontend/api","frontend/server","frontend/scripts","frontend/e2e","frontend/angular.json","frontend/package.json","frontend/package-lock.json","render.yaml"])
    old_config=json.loads(subprocess.check_output(["git","show",before+":frontend/vercel.json"],text=True))
    new_config=json.loads(Path("frontend/vercel.json").read_bytes())
    expected_header={"source":"/(.*)","has":[{"type":"host","value":"admin.solqarynqa.cloud"}],"headers":[{"key":"X-Robots-Tag","value":"noindex, nofollow"}]}
    if new_config.get("headers",[])[0] != expected_header:
        raise SystemExit("AUD11 admin header scope mismatch")
    new_config["headers"]=new_config["headers"][1:]
    if new_config != old_config:
        raise SystemExit("AUD11 unexpected project config change")
    def aud11_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    for run_id, expected_sha, jobs in (
        (52876499893, "4bd39ede4d68bec3f58852c8e0cc85bc19ab5c5b", {163694498147:"success",163694641611:"success",163694641650:"success",163694641681:"success",163694641845:"success",163694641675:"failure"}),
        (52876881645, before, {163695769570:"success"}),
    ):
        run=aud11_api(f"actions/runs/{run_id}")
        if (run["head_branch"],run["head_sha"],run["run_attempt"]) != ("qa",expected_sha,1):
            raise SystemExit("AUD11 prior run identity mismatch")
        for job_id, expected in jobs.items():
            job=aud11_api(f"actions/jobs/{job_id}")
            if job["run_id"]!=run_id or job["conclusion"]!=expected:
                raise SystemExit("AUD11 prior job mismatch")
    print("QA_AUD11_ADMIN_SMOKE_ONLY=PASS prior_backend_frontend_mysql_and_auth=VERIFIED")
# Integración de fixtures previamente ejecutados; no cambia la aplicación.
identity_fixtures_base = "fe337d5198d96ac286f941d5b120a8db402e2646"
identity_fixture_paths = {
    "frontend/e2e/storefront-fase4.spec.ts",
    "frontend/e2e/storefront-fase6.spec.ts",
    "frontend/e2e/superficies-institucionales.spec.ts",
}
identity_fixtures = before == identity_fixtures_base and set(changed) == identity_fixture_paths | {
    ".github/qa/qa-ui01-cierre-plan.py",
    "CHANGELOG_AI.md",
}
if identity_fixtures:
    if subprocess.check_output(["git","rev-parse","HEAD^"], text=True).strip() != before:
        raise SystemExit("QA fixtures predecessor mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    def identity_fixture_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/" + path], text=True))
    verified = set()
    for run_id, sha, job_id, allowed, conclusion in (
        (51148337968, "745ce28987cf71557d7ad7d1328fba564b36f0ac", 157961847955,
         {"frontend/e2e/storefront-fase4.spec.ts","frontend/e2e/storefront-fase6.spec.ts"}, "failure"),
        (51151506592, identity_fixtures_base, 157972962822,
         {"frontend/e2e/superficies-institucionales.spec.ts"}, "success"),
    ):
        run = identity_fixture_api(f"actions/runs/{run_id}")
        job = identity_fixture_api(f"actions/jobs/{job_id}")
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != (
                "qa",sha,"completed",conclusion,1,run_id,conclusion):
            raise SystemExit("QA fixtures evidence mismatch")
        overlay = json.loads(subprocess.check_output(["git","show",sha+":.github/qa/qa-identidad-navegador-overlay.json"], text=True))
        if {entry["path"] for entry in overlay} != allowed or verified & allowed:
            raise SystemExit("Unexpected QA fixture scope")
        for entry in overlay:
            path = entry["path"]
            original = subprocess.check_output(["git","show",before+":"+path]).decode()
            if original != entry["before"] or Path(path).read_bytes() != entry["after"].encode():
                raise SystemExit("Fixture differs from tested overlay: " + path)
            verified.add(path)
    if verified != identity_fixture_paths:
        raise SystemExit("Incomplete QA fixture evidence")
    print("QA_IDENTITY_FIXTURES_EXACT_MATCH=PASS")
# QA-FN-06 P2: integración exacta del servicio que aprobó el ensayo MySQL.
fn06_p2_base = "3319251414f1a9bc666f84677fe171270c28cbb8"
fn06_p2_service = "backend/src/Application/Services/PedidoVentaService.cs"
fn06_p2_files = {
    fn06_p2_service,
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn06-p2-reserva-aislada.yml",
    "CHANGELOG_AI.md",
}
fn06_p2 = before == fn06_p2_base and set(changed) == fn06_p2_files
if fn06_p2:
    if subprocess.check_output(["git","rev-parse","HEAD^"], text=True).strip() != before:
        raise SystemExit("QA FN06 P2 unexpected parent")
    subprocess.check_call(["git","diff","--check",before,head])
    def fn06_p2_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path], text=True))
    verified = fn06_p2_api("actions/runs/51164350689")
    job = fn06_p2_api("actions/jobs/158017592674")
    if (verified["head_branch"],verified["head_sha"],verified["status"],verified["conclusion"],
        verified["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","success",1,51164350689,"success"):
        raise SystemExit("QA FN06 P2 isolated evidence mismatch")
    overlay = json.loads(subprocess.check_output(["git","show",before+":.github/qa/qa-fn06-p2-servicio-overlay.json"],text=True))
    if (overlay["path"] != fn06_p2_service or
        subprocess.check_output(["git","show",before+":"+fn06_p2_service]).decode()!=overlay["before"] or
        Path(fn06_p2_service).read_bytes()!=overlay["after"].encode()):
        raise SystemExit("QA FN06 P2 changed outside the tested service")
    print("QA_FN06_P2_CAUSAL_SERVICE=PASS")
patterns = {
  "ci": [
    ".github/qa/qa-commercial-schema.py",
    ".github/qa/qa-centros-costo-v10-verify.py",
    ".github/workflows/qa-centros-costo-v10-ef-rehearsal.yml",
    ".github/workflows/qa-responsive-audit.yml",
    ".github/qa/install-chromium.sh",
    "backend/**",
    "frontend/**",
    "scripts/**",
    "render.yaml",
    ".github/workflows/qa-ci.yml",
    ".github/workflows/qa-live-certification.yml",
    ".github/workflows/promotion-source-guard.yml"
  ],
  "sweep": [
    ".github/qa/qa-commercial-schema.py",
    ".github/qa/qa-centros-costo-v10-verify.py",
    ".github/workflows/qa-centros-costo-v10-ef-rehearsal.yml",
    ".github/workflows/qa-responsive-audit.yml",
    ".github/qa/install-chromium.sh",
    "frontend/e2e/responsive-global.spec.ts",
    "frontend/e2e/qa-functional-interactions.qa.ts",
    "frontend/e2e/qa-responsive-setup.ts",
    "frontend/playwright.qa-responsive.config.ts",
    "frontend/scripts/serve-qa-audit.mjs",
    "frontend/e2e/qa-route-fixtures.ts",
    "frontend/src/**",
    "frontend/angular.json",
    "frontend/package.json",
    "frontend/package-lock.json",
    "backend/src/**",
    "backend/tools/Solqaryn.DatabaseBootstrap/**"
  ],
  "priority": [
    ".github/qa/qa-ui01-priority54/**",
    ".github/workflows/qa-ui01-priority54.yml"
  ],
  "smoke": [
    ".github/qa/qa-commercial-schema.py",
    "backend/**",
    "frontend/**",
    "render.yaml",
    ".github/workflows/qa-live-certification.yml"
  ]
}
one = before == "fbffcb0f859898d7ef253fa1176959a2b0740ec5"
recovery_base = "2b1c88730ab1a0dceb1b7d04be0b3c1a7995b7f2"
recovery_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    ".github/workflows/qa-ui01-v10-apply-once.yml",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "CHANGELOG_AI.md",
}
# Exact recovery after the pre-DDL failure; no generic rerun or application change.
recovery = before == recovery_base and set(changed) == recovery_files
post_v10 = before == POST_V10_BASE and set(changed) == POST_V10_FILES
if before == POST_V10_BASE and ".github/qa/qa_ui01_live_identity.py" in changed and not post_v10:
    raise SystemExit("Unexpected post-V10 changeset")
if (one or recovery or post_v10) and os.environ["GITHUB_RUN_ATTEMPT"] != "1":
    raise SystemExit("One-shot V10 cannot be rerun; reconcile source state first")
if recovery:
    def require(ok, label):
        if not ok:
            raise SystemExit("QA_RECOVERY_BLOCKED: " + label)
    def api(suffix):
        return json.loads(subprocess.check_output(
            ["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))
    require(subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==recovery_base,"parent")
    subprocess.check_call(["git","diff","--check",recovery_base,head])
    require(api("branches/qa")["commit"]["sha"]==head,"current QA SHA")
    def run(run_id, conclusion):
        r=api(f"actions/runs/{run_id}")
        require(r["head_branch"]=="qa" and r["head_sha"]==recovery_base and
                r["status"]=="completed" and r["conclusion"]==conclusion and
                r["run_attempt"]==1,"prior run "+str(run_id))
    run(46755359497,"failure")
    for run_id in (46755358864,46755359100,46755358649):
        run(run_id,"success")
    j=api("actions/runs/46755359497/jobs?per_page=100")
    require(j["total_count"]==len(j["jobs"]),"incomplete previous jobs")
    jobs={item["id"]:item for item in j["jobs"]}
    approved={143029300351,143029460315,143029460333,143029460400,
              143029460443,143029460506,143029460510,143029460517,
              143029460524,143029460529,143029460574,143029460665}
    require(all(jobs.get(i,{}).get("conclusion")=="success" for i in approved),"causal CI, sweep or priority missing")
    require({i for i,v in jobs.items() if v["conclusion"]=="failure"}=={143041493700},"unexpected previous failure")
    previous={s["name"]:s["conclusion"] for s in jobs[143041493700]["steps"]}
    require(previous.get("Guard QA solo Aiven 8.4.11 y secretos")=="success" and
            previous.get("Verificar SHA y mantenimiento QA antes del respaldo")=="failure","previous failure not maintenance")
    for name in ("Backup transaccional de QA y cifrado AES-256 (sin dump en artefacto)",
                 "Restore real del respaldo cifrado en MySQL local efímero",
                 "Exact V10 EF migration only on restored loopback database",
                 "Aplicar V10 exacta una sola vez, con fuente y respaldo acreditados"):
        require(previous.get(name)=="skipped","previous source or backup step executed")
    require(all(jobs.get(i,{}).get("conclusion")=="skipped" for i in
                (143029462338,143060806998,143060808903,143060808945)),"unexpected downstream execution")
    print("QA_RECOVERY_CAUSAL_EQUIVALENCE=PASS prior=46755359497 no_source_ddl=YES")
if post_v10:
    verify_post_v10_tree(head)
    def require(ok,label):
        if not ok:
            raise SystemExit("QA_POST_V10_BLOCKED: "+label)
    def api(suffix):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
    require(api("branches/qa")["commit"]["sha"]==head,"current HEAD")
    previous=api("actions/runs/46812364050")
    require(previous["head_sha"]==POST_V10_BASE and previous["head_branch"]=="qa" and
            previous["status"]=="completed" and previous["conclusion"]=="success" and
            previous["run_attempt"]==1,"prior V10 run")
    j=api("actions/runs/46812364050/jobs?per_page=100")
    require(j["total_count"]==len(j["jobs"]),"incomplete prior jobs")
    jobs={item["id"]:item for item in j["jobs"]}
    require(jobs.get(143225507047,{}).get("conclusion")=="success" and
            jobs.get(143225643490,{}).get("conclusion")=="success","prior scope or V10")
    steps={s["name"]:s["conclusion"] for s in jobs[143225643490]["steps"]}
    for name in ("Verificar SHA y mantenimiento QA antes del respaldo",
                 "Backup transaccional de QA y cifrado AES-256 (sin dump en artefacto)",
                 "Restore real del respaldo cifrado en MySQL local efímero",
                 "Exact V10 EF migration only on restored loopback database",
                 "Descargar y verificar respaldo publicado antes del DDL",
                 "Aplicar V10 exacta una sola vez, con fuente y respaldo acreditados"):
        require(steps.get(name)=="success","prior V10 step "+name)
    require(all(jobs.get(i,{}).get("conclusion")=="skipped" for i in
                (143225643766,143225644017,143225644116,143225644175,
                 143230110565,143230111699,143230111805)),"unexpected earlier execution")
    artifact=api("actions/artifacts/15570414893")
    require(not artifact["expired"] and artifact["size_in_bytes"]==1306827 and
            artifact["digest"]=="sha256:ec80dfaa980fcfc0635dec32087fec45ba505ef8c4ec8ce0f64564d4fb34499d" and
            artifact["workflow_run"]["id"]==46812364050 and
            artifact["workflow_run"]["head_sha"]==POST_V10_BASE and
            artifact["workflow_run"]["head_branch"]=="qa","recovery artifact mismatch")
    print("QA_POST_V10_CAUSAL_EQUIVALENCE=PASS prior=46812364050 no_repeat_ddl=YES")
# Exact corrective batch: preserve all unrelated green evidence.
product_retry_base = "1e2d04f4f9d41bb711d4efdf6f42b2113ad72520"
product_retry_files = {
    "frontend/src/app/features/productos/producto-form.component.ts",
    "frontend/src/app/features/productos/producto-form.component.html",
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "docs/evidencias/QA_UI_01_RESIDUAL_CATALOGOS_PLAN_2026-12-01.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "CHANGELOG_AI.md",
    ".github/workflows/qa-ui01-product-form-retry.yml",
}
product_retry = before == product_retry_base and set(changed) == product_retry_files
if before == product_retry_base and ".github/workflows/qa-ui01-product-form-retry.yml" in changed and not product_retry:
    raise SystemExit("Unexpected product-form corrective changeset")
if product_retry:
    import hashlib
    import io
    import zipfile
    import xml.etree.ElementTree as ET

    def require_product(ok, label):
        if not ok:
            raise SystemExit("QA_PRODUCT_RETRY_BLOCKED: " + label)

    def product_api(suffix):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))

    require_product(os.environ["GITHUB_RUN_ATTEMPT"] == "1", "one corrective attempt")
    require_product(subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip() == product_retry_base, "parent")
    subprocess.check_call(["git","diff","--check",product_retry_base,head])
    require_product(product_api("branches/qa")["commit"]["sha"] == head, "current QA HEAD")
    old = product_api("actions/runs/46816789829")
    require_product(old["head_sha"] == product_retry_base and old["head_branch"] == "qa" and
                    old["status"] == "completed" and old["conclusion"] == "failure" and old["run_attempt"] == 1,
                    "original run")
    j = product_api("actions/runs/46816789829/jobs?per_page=100")
    require_product(j["total_count"] == len(j["jobs"]) == 4, "original job count")
    jobs = {x["id"]: x for x in j["jobs"]}
    require_product({i:x["conclusion"] for i,x in jobs.items()} == {
        143240305355: "success", 143240410379: "success",
        143240410400: "failure", 143242447201: "failure"
    }, "original job conclusions")
    browser_steps = {s["name"]: s["conclusion"] for s in jobs[143240410400]["steps"]}
    require_product(all(browser_steps.get(s) == "success" for s in (
        "Scope y credenciales desechables", "Preparar API y MySQL aislado",
        "Preparar navegador y frontend local", "Publicar evidencia individual residual"
    )) and browser_steps.get("Ejecutar el barrido sin depender de Vercel") == "failure", "original browser failure stage")
    artifact = product_api("actions/artifacts/15572944225")
    digest = "28f5af895ef49257385aef56fd8874c4b12a0fbd4dd7eeed4421643cb2c6d49d"
    require_product(not artifact["expired"] and artifact["size_in_bytes"] == 1642 and
                    artifact["digest"] == "sha256:" + digest and artifact["workflow_run"]["id"] == 46816789829 and
                    artifact["workflow_run"]["head_sha"] == product_retry_base and artifact["workflow_run"]["head_branch"] == "qa",
                    "original JUnit artifact")
    blob = subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/actions/artifacts/15572944225/zip"])
    require_product(hashlib.sha256(blob).hexdigest() == digest, "artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        xml_files = [n for n in archive.namelist() if n.endswith("qa-residual-results.xml")]
        require_product(len(xml_files) == 1, "original JUnit file")
        cases = list(ET.fromstring(archive.read(xml_files[0])).iter("testcase"))
    widths = (320, 412, 768, 1920)
    failed = {f"residual {width} /productos formulario modal y selectores activos por empresa" for width in widths}
    passed = {f"residual {width} /{catalog} teclado, confirmaciones y cancelación"
              for width in widths for catalog in ("colores","tallas","marcas","modelos")}
    passed |= {f"residual {width} /productos filtros dependientes, recuperación y datos reales" for width in widths}
    require_product(len(cases) == 24 and {c.attrib.get("name") for c in cases} == failed | passed,
                    "original individual case identities")
    require_product(all(c.find("skipped") is None and c.find("error") is None and
                        (c.find("failure") is not None) == (c.attrib.get("name") in failed) for c in cases),
                    "exact four failed cases")
    print("QA_PRODUCT_RETRY_CAUSAL=PASS prior=46816789829 preserved=20 failed=4 accounting=PASS")
# Exact new consumer batch; no generic gate bypass.
consumer_base = "afa65622659d402390e8086e3a58e1ceb79ce6d7"
consumer_files = {
    "frontend/src/app/features/productos/producto-variantes.component.ts",
    "frontend/src/app/features/productos/producto-variantes.component.html",
    "frontend/src/app/features/productos/producto-combination-generator.component.ts",
    "frontend/src/app/features/productos/producto-combination-generator.component.html",
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_RESIDUAL_CATALOGOS_PLAN_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    ".github/workflows/qa-ui01-product-consumers.yml",
    ".github/qa/qa-ui01-product-consumers/qa-product-consumers.qa.ts",
    ".github/qa/qa-ui01-product-consumers/playwright.qa-product-consumers.config.ts",
    ".github/qa/qa-ui01-product-consumers-live.py",
    ".github/qa/qa-ui01-product-consumers-live.mjs",
    "docs/evidencias/QA_UI_01_FORMULARIO_PRODUCTOS_CERTIFICACION_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_2026-12-02.md",
}
consumer_batch = before == consumer_base and set(changed) == consumer_files
if before == consumer_base and ".github/workflows/qa-ui01-product-consumers.yml" in changed and not consumer_batch:
    raise SystemExit("Unexpected product consumer changeset")
if consumer_batch:
    def require_consumer(ok, label):
        if not ok:
            raise SystemExit("QA_CONSUMER_BLOCKED: " + label)
    def consumer_api(suffix):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
    require_consumer(os.environ["GITHUB_RUN_ATTEMPT"]=="1","single corrective batch")
    require_consumer(subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==consumer_base,"parent")
    require_consumer(consumer_api("branches/qa")["commit"]["sha"]==head,"current QA HEAD")
    subprocess.check_call(["git","diff","--check",consumer_base,head])
    run=consumer_api("actions/runs/46884670298")
    require_consumer(run["head_sha"]==consumer_base and run["head_branch"]=="qa" and run["status"]=="completed" and run["conclusion"]=="success" and run["run_attempt"]==1,"prior product correction")
    j=consumer_api("actions/runs/46884670298/jobs?per_page=100")
    require_consumer(j["total_count"]==len(j["jobs"])==11,"prior job count")
    jobs={x["id"]:x["conclusion"] for x in j["jobs"]}
    require_consumer({i for i,c in jobs.items() if c=="success"}=={143472545312,143472738646,143474905230} and all(c in ("success","skipped") for c in jobs.values()),"prior selected gates")
    artifact=consumer_api("actions/artifacts/15605197647")
    require_consumer(not artifact["expired"] and artifact["size_in_bytes"]==413 and artifact["digest"]=="sha256:1d2ee3bc751f79fc6fbaf151d70a1700d4bf44db2fb7c8cb8fd6620aa61b8b63" and artifact["workflow_run"]["head_sha"]==consumer_base and artifact["workflow_run"]["id"]==46884670298,"prior JUnit")
    print("QA_PRODUCT_CONSUMERS_CAUSAL=PASS prior=46884670298 unrelated=20 no_repeat_ddl=YES")
# Exact new QA purchase-selector correction; retain unrelated green controls.
purchase_base = "058cca0fdda88932a968b9a488fe721901fec326"
purchase_causal = "6ead81aa1090d13b8f5540623266655b4bf445a9"
purchase_files = {
    "frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.html",
    "frontend/src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts",
    ".github/qa/qa-ui01-purchase-variants/qa-purchase-variants.qa.ts",
    ".github/qa/qa-ui01-purchase-variants/playwright.qa-purchase-variants.config.ts",
    ".github/workflows/qa-ui01-purchase-variants.yml",
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_2026-12-02.md",
}
purchase_failed = "aefc8a60118fd80aff010e4f9955e5a570104321"
purchase_repair_files = {
    "frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.html",
    "frontend/src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.spec.ts",
    ".github/workflows/qa-ui01-purchase-variants.yml",
    ".github/qa/qa-ui01-cierre-plan.py",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_2026-12-02.md",
}
purchase_repair = before == purchase_failed and set(changed) == purchase_repair_files
purchase_batch = (before == purchase_base and set(changed) == purchase_files) or purchase_repair
if before in (purchase_base, purchase_failed) and not purchase_batch:
    raise SystemExit("Unexpected purchase selector changeset")
if purchase_batch:
    def require_purchase(ok, label):
        if not ok:
            raise SystemExit("QA_PURCHASE_VARIANTS_BLOCKED: " + label)
    def purchase_api(suffix):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))
    require_purchase(os.environ["GITHUB_RUN_ATTEMPT"] == "1", "single coordinated attempt")
    require_purchase(subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() == before, "exact parent")
    if purchase_repair:
        require_purchase(subprocess.check_output(["git", "rev-parse", purchase_failed+"^"], text=True).strip() == purchase_base, "failed predecessor parent")
        def purchase_delta(left, right):
            return set(subprocess.check_output(["git", "diff", "--name-only", left, right], text=True).splitlines())
        require_purchase(purchase_delta(purchase_base, purchase_failed) == purchase_files, "original exact delta")
        require_purchase(purchase_delta(purchase_failed, head) == purchase_repair_files, "corrective exact delta")
        require_purchase(purchase_delta(purchase_base, head) == purchase_files | purchase_repair_files, "combined exact delta")
        failed = purchase_api("actions/runs/46923848438")
        require_purchase(failed["head_sha"] == purchase_failed and failed["head_branch"] == "qa" and
                         failed["status"] == "completed" and failed["conclusion"] == "failure" and failed["run_attempt"] == 1, "failed predecessor")
        fj = purchase_api("actions/runs/46923848438/jobs?per_page=100")
        require_purchase(fj["total_count"] == len(fj["jobs"]) == 13, "failed predecessor job count")
        actual = {j["id"]: j["conclusion"] for j in fj["jobs"]}
        expected = {143612765833:"failure", 143612951636:"failure",
                    **dict.fromkeys((143612950084,143612950155,143612950217,143612950418,143612950550,
                                    143612950922,143612950975,143612951295,143612952147,143612952478,
                                    143612953563), "skipped")}
        require_purchase(actual == expected, "no prior functional or deployment jobs executed")
        failed_plan = next(j for j in fj["jobs"] if j["id"] == 143612765833)
        require_purchase(any(st["name"] == "Scope Lock QA y plan de pruebas" and st["conclusion"] == "failure"
                             for st in failed_plan["steps"]), "exact failed step")
        subprocess.check_call(["git", "diff", "--check", purchase_failed, head])
        print("QA_PURCHASE_VARIANTS_RECOVERY=PASS predecessor=46923848438 unexecuted_browser=YES")
    require_purchase(subprocess.check_output(["git", "rev-parse", purchase_base+"^"], text=True).strip() == purchase_causal, "documentary parent")
    require_purchase(purchase_api("branches/qa")["commit"]["sha"] == head, "current QA SHA")
    subprocess.check_call(["git", "diff", "--check", purchase_causal, head])
    subprocess.check_call(["git", "diff", "--exit-code", purchase_causal, purchase_base, "--", "frontend", "backend", "scripts", ".github", ".agents", "render.yaml", "AGENTS.md"])
    prior = purchase_api("actions/runs/46920019397")
    require_purchase(prior["head_sha"] == purchase_causal and prior["head_branch"] == "qa" and prior["status"] == "completed" and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "previous batch")
    jobs = purchase_api("actions/runs/46920019397/jobs?per_page=100")
    require_purchase(jobs["total_count"] == len(jobs["jobs"]) == 3 and {j["id"]:j["conclusion"] for j in jobs["jobs"]} == {143598560867:"success",143598789983:"success",143605320537:"success"}, "required previous jobs")
    for aid, digest in ((15629390479, "fa3726be2e15304d62044fd1edaaa011ca10c85a59058606185414161bb5913a"), (15626097272, "59f1c12fffece2fdd090001a42ef315efcf7e93c42022780df060fd0dae50ba8")):
        import hashlib
        art = purchase_api(f"actions/artifacts/{aid}")
        require_purchase(not art["expired"] and art["digest"] == "sha256:"+digest and art["workflow_run"]["id"] == 46920019397 and art["workflow_run"]["head_sha"] == purchase_causal and art["workflow_run"]["head_branch"] == "qa", "artifact metadata")
        content = subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{aid}/zip"])
        require_purchase(hashlib.sha256(content).hexdigest() == digest, "artifact bytes")
    print("QA_PURCHASE_VARIANTS_CAUSAL=PASS prior=46920019397 preserved=20 no_repeat_ddl=YES")
# Browser-only recovery: previous runtime and all 19 unit tests are preserved.
purchase_browser_base = "9c9f895d65a56defc6a27d6abe1cd5db0d29e1aa"
purchase_browser_files = {
    ".github/qa/qa-ui01-purchase-variants/qa-purchase-variants.qa.ts",
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    ".github/workflows/qa-ui01-purchase-variants.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_2026-12-02.md",
}
purchase_browser_retry = before == purchase_browser_base and set(changed) == purchase_browser_files
if before == purchase_browser_base and not purchase_browser_retry:
    raise SystemExit("Unexpected purchase browser recovery changeset")
if purchase_browser_retry:
    import hashlib
    import io
    import zipfile
    import xml.etree.ElementTree as ET

    def require_browser(ok, label):
        if not ok:
            raise SystemExit("QA_PURCHASE_BROWSER_RECOVERY_BLOCKED: " + label)

    def browser_api(suffix):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))

    require_browser(os.environ["GITHUB_RUN_ATTEMPT"] == "1", "single corrective attempt")
    require_browser(subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() == purchase_browser_base, "exact parent")
    require_browser(browser_api("branches/qa")["commit"]["sha"] == head, "current QA SHA")
    require_browser(subprocess.check_output(["git", "rev-parse", purchase_browser_base+"^"], text=True).strip() == purchase_failed, "prior corrective parent")
    subprocess.check_call(["git", "diff", "--check", purchase_causal, head])
    # The complete application, dependencies, tests, schema and scope guard
    # remain identical; the exact allowlist above limits changes to the
    # browser harness, its orchestration, and evidence documents.
    subprocess.check_call(["git", "diff", "--exit-code", purchase_browser_base, head, "--",
                           "frontend", "backend", "scripts", ".agents", "AGENTS.md", "render.yaml"])
    previous = browser_api("actions/runs/46928534844")
    require_browser(previous["head_sha"] == purchase_browser_base and previous["head_branch"] == "qa" and
                    previous["status"] == "completed" and previous["conclusion"] == "failure" and
                    previous["run_attempt"] == 1, "prior browser failure")
    jobs = browser_api("actions/runs/46928534844/jobs?per_page=100")
    expected = {143630261847:"success",143630411920:"failure",143632801568:"failure",
                **dict.fromkeys((143630413245,143630413574,143630414081,143630414153,
                                 143630414669,143630414855,143630415067,143630415463,
                                 143630415948,143630416519), "skipped")}
    require_browser(jobs["total_count"] == len(jobs["jobs"]) == len(expected) and
                    {j["id"]:j["conclusion"] for j in jobs["jobs"]} == expected, "exact prior job results")
    browser_job = next(j for j in jobs["jobs"] if j["id"] == 143630411920)
    steps = {st["name"]:st["conclusion"] for st in browser_job["steps"]}
    require_browser(steps.get("Scope y credenciales desechables") == "success" and
                    steps.get("Preparar API y MySQL aislado") == "success" and
                    steps.get("Preparar navegador y frontend local") == "success" and
                    steps.get("Ejecutar cuatro casos nuevos de selectores de compra") == "failure" and
                    steps.get("Publicar evidencia individual de cierre") == "success", "approved prerequisites and isolated failing step")
    prior_workflow = subprocess.check_output(["git", "show", purchase_browser_base+":.github/workflows/qa-ui01-purchase-variants.yml"], text=True)
    require_browser("npm run test:unit -- --include=src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts --include=src/app/features/solicitudes-compra/solicitudes-compra-shell.component.spec.ts" in prior_workflow,
                    "prior unit command")
    for aid, run_id, sha, digest in (
        (15629390479,46920019397,purchase_causal,"fa3726be2e15304d62044fd1edaaa011ca10c85a59058606185414161bb5913a"),
        (15626097272,46920019397,purchase_causal,"59f1c12fffece2fdd090001a42ef315efcf7e93c42022780df060fd0dae50ba8"),
        (15633636024,46928534844,purchase_browser_base,"6b8d87b2209b525da51b6b04724f1031fc6d121fa2ff1dff78036461c2dc472a"),
    ):
        art = browser_api(f"actions/artifacts/{aid}")
        require_browser(not art["expired"] and art["digest"] == "sha256:"+digest and
                        art["workflow_run"]["id"] == run_id and art["workflow_run"]["head_sha"] == sha and
                        art["workflow_run"]["head_branch"] == "qa", "artifact metadata")
        content = subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{aid}/zip"])
        require_browser(hashlib.sha256(content).hexdigest() == digest, "artifact bytes")
        if aid == 15633636024:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                require_browser(z.namelist() == ["qa-purchase-variants-results.xml"], "exact prior JUnit file")
                cases = list(ET.fromstring(z.read(z.namelist()[0])).iter("testcase"))
            names = {f"purchase-variants {w} solicitudes y ordenes seleccion vigente" for w in (320,412,768,1920)}
            require_browser(len(cases) == 4 and {c.attrib["name"] for c in cases} == names, "exact failed cases")
            for case in cases:
                failure = case.find("failure")
                require_browser(failure is not None and case.find("error") is None and case.find("skipped") is None and
                                "Expected value: 400" in (failure.text or "") and
                                "Received array: [403, 404]" in (failure.text or ""), "same failure before navigation")
    purchase_batch = True
    print("QA_PURCHASE_BROWSER_RECOVERY=PASS prior=46928534844 preserved_units=19 preserved_catalog_cases=20")
# Directed editor recovery: preserve unaffected evidence from the successful LIVE batch.
purchase_editor_base = "43ae183b908a080b313a7f197440e7d75c1f2409"
purchase_editor_files = {
    "frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.html",
    "frontend/src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts",
    "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.spec.ts",
    "frontend/src/app/features/ordenes-compra/qa-purchase-editor-recovery.spec.ts",
    ".github/qa/qa-ui01-purchase-editor/qa-purchase-editor.qa.ts",
    ".github/qa/qa-ui01-purchase-editor/playwright.qa-purchase-editor.config.ts",
    ".github/workflows/qa-ui01-purchase-editor.yml",
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_CERTIFICACION_LIVE_2026-12-02.md",
    "docs/evidencias/QA_UI_01_RECUPERACION_EDITORES_COMPRA_2026-12-02.md",
}
purchase_editor_batch = before == purchase_editor_base and set(changed) == purchase_editor_files
if ".github/workflows/qa-ui01-purchase-editor.yml" in changed and not purchase_editor_batch:
    raise SystemExit("Unexpected purchase editor changeset")
if purchase_editor_batch:
    def require_editor(ok, label):
        if not ok:
            raise SystemExit("QA_PURCHASE_EDITOR_BLOCKED: " + label)
    def editor_api(suffix):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))
    require_editor(os.environ["GITHUB_RUN_ATTEMPT"] == "1", "single coordinated attempt")
    require_editor(subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() == purchase_editor_base, "exact parent")
    require_editor(editor_api("branches/qa")["commit"]["sha"] == head, "current QA SHA")
    subprocess.check_call(["git", "diff", "--check", before, head])
    subprocess.check_call(["git", "diff", "--exit-code", before, head, "--", "backend", "scripts", ".agents", "AGENTS.md", "render.yaml", "frontend/package.json", "frontend/package-lock.json"])
    for run_id, sha, expected, count in (
        (46934000493,purchase_editor_base,{143650473420:"success",143650587853:"success",143651265364:"success"},3),
        (46931658184,"e4e66230e13da0253a19bffc6cc6f3ebbda5376f",{143641643467:"success",143641867851:"success",143643776959:"success"},13),
    ):
        prior=editor_api(f"actions/runs/{run_id}")
        require_editor(prior["head_sha"]==sha and prior["head_branch"]=="qa" and prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,"prior certified run")
        jobs=editor_api(f"actions/runs/{run_id}/jobs?per_page=100")
        actual={j["id"]:j["conclusion"] for j in jobs["jobs"]}
        require_editor(jobs["total_count"]==len(actual)==count and {k:v for k,v in actual.items() if v!="skipped"}==expected,"exact executed prior jobs")
    print("QA_PURCHASE_EDITOR_CAUSAL=PASS prior_live=46934000493 affected_regression_only=YES")
# Directed administration batch: preserve green causal evidence; require its own complete job.
administration_files = set(["frontend/src/app/features/auditoria/auditoria-list.component.ts","frontend/src/app/features/auditoria/auditoria-list.component.html","frontend/src/app/features/auditoria/auditoria-list.component.scss","frontend/src/app/features/auditoria/auditoria-list.component.spec.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.spec.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.html","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.spec.ts",".github/qa/qa-ui01-administration/qa-administration.qa.ts",".github/qa/qa-ui01-administration/playwright.qa-administration.config.ts",".github/workflows/qa-ui01-administration.yml","docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml"])
administration_batch = before == "03db9f09d26900cf167e561a3d7c7691c883256a" and set(changed) == administration_files
administration_retry_files=set([".github/qa/qa-ui01-administration/qa-administration.qa.ts",".github/workflows/qa-ui01-administration.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md"])
administration_retry=before=="bdc546c8ade0f0910fcaa3a15a5e71be2243cd5d" and set(changed)==administration_retry_files
if ".github/workflows/qa-ui01-administration.yml" in changed and not (administration_batch or administration_retry):
    raise SystemExit("Unexpected administration changeset")
if administration_batch:
    if os.environ["GITHUB_RUN_ATTEMPT"] != "1":
        raise SystemExit("Administration batch requires causal first attempt")
    def admin_api(suffix):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
    if admin_api("branches/qa")["commit"]["sha"] != head or subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip() != before:
        raise SystemExit("Administration QA HEAD or parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code","4de60d75ebd031f1f03fe0d3f9624c8f22be6308",before,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml",".github"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts",".agents","AGENTS.md","render.yaml","frontend/package.json","frontend/package-lock.json"])
    for run_id, expected in (
      (46963857170,{143762514147,143762676367,143762676631,143762677099,143762677406,143762677465,143762677477,143762677545,143762677675,143773828891}),
      (46963857094,{143759149079,143759339053,143762431721})):
        prior=admin_api(f"actions/runs/{run_id}")
        jobs=admin_api(f"actions/runs/{run_id}/jobs?per_page=100")
        if prior["head_sha"]!="4de60d75ebd031f1f03fe0d3f9624c8f22be6308" or prior["head_branch"]!="qa" or prior["status"]!="completed" or prior["conclusion"]!="success" or prior["run_attempt"]!=1 or jobs["total_count"]!=len(jobs["jobs"]) or {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}!=expected or any(j["conclusion"] not in ("success","skipped") for j in jobs["jobs"]):
            raise SystemExit("Missing approved causal administration predecessor")
    print("QA_ADMINISTRATION_CAUSAL=PASS")
if administration_retry:
    import hashlib, io, zipfile
    import xml.etree.ElementTree as ET
    def require_admin(ok,label):
        if not ok:
            raise SystemExit("QA_ADMINISTRATION_RETRY_BLOCKED: "+label)
    def prior_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    require_admin(os.environ["GITHUB_RUN_ATTEMPT"]=="1" and prior_api("branches/qa")["commit"]["sha"]==head and subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==before,"QA identity")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml"])
    prior=prior_api("actions/runs/46971936826")
    require_admin(prior["head_sha"]==before and prior["head_branch"]=="qa" and prior["status"]=="completed" and prior["conclusion"]=="failure" and prior["run_attempt"]==1,"prior SHA and run")
    jobs=prior_api("actions/runs/46971936826/jobs?per_page=100")
    actual={j["id"]:j for j in jobs["jobs"]}
    require_admin(jobs["total_count"]==len(actual)==15 and {i:j["conclusion"] for i,j in actual.items() if j["conclusion"]!="skipped"}=={143788742989:"success",143788935185:"failure",143791926793:"failure"},"exact prior jobs")
    steps={s["name"]:s["conclusion"] for s in actual[143788935185]["steps"]}
    require_admin(all(steps.get(k)=="success" for k in ("Scope y credenciales desechables","Preparar API y MySQL aislado","Preparar navegador y frontend local","Publicar evidencia individual de cierre")) and steps.get("Ejecutar tres recorridos de cierre administrativo")=="failure","units and preparation")
    artifact=prior_api("actions/artifacts/15656850436")
    digest="0df64f75bb70077f117db02a43d1dd8e4053ed44e49db6df5252d5de87dcbf45"
    require_admin(not artifact["expired"] and artifact["digest"]=="sha256:"+digest and artifact["workflow_run"]["id"]==46971936826 and artifact["workflow_run"]["head_sha"]==before and artifact["workflow_run"]["head_branch"]=="qa","artifact provenance")
    blob=subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/15656850436/zip"])
    require_admin(hashlib.sha256(blob).hexdigest()==digest,"artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=[n for n in z.namelist() if n.endswith(".xml")]
        require_admin(len(files)==1 and files[0].endswith("qa-administration-results.xml"),"JUnit file")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    passed={"administration periodos persistencia paginacion cierre","administration auditoria filtros paginacion detalle responsive"}
    failed="administration reportes recuperacion filtros y nueve exportaciones"
    require_admin(len(cases)==3 and {c.attrib["name"] for c in cases}==passed|{failed},"exact JUnit cases")
    for c in cases:
        require_admin(c.find("error") is None and c.find("skipped") is None,"no omitted cases")
        if c.attrib["name"] in passed:
            require_admin(c.find("failure") is None,"prior green case")
        else:
            f=c.find("failure")
            require_admin(f is not None and "No hay roles que coincidan con el filtro." in ET.tostring(f,encoding="unicode"),"exact prior failure")
    filename=".github/qa/qa-ui01-administration/qa-administration.qa.ts"
    boundary="test('administration reportes recuperacion filtros y nueve exportaciones'"
    old_text=subprocess.check_output(["git","show",before+":"+filename],text=True)
    new_text=Path(filename).read_text()
    require_admin(old_text.count(boundary)==new_text.count(boundary)==1 and old_text.split(boundary)[0]==new_text.split(boundary)[0],"unchanged green cases and shared helpers")
    print("QA_ADMINISTRATION_RETRY_CAUSAL=PASS preserved_units=20 preserved_e2e=2")
from qa_catalog_recovery import CATALOG_SOURCE, CATALOG_FAILED, CATALOG_RECOVERY_FILES, read_job_log, verify_failed_plan

# Exact recovery of the two failed catalogue profiles. No application changes.
catalog_retry_base = "d825f601ff178da703b8ba3bd41833bfe0ef2ce0"
catalog_retry_files = {"frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","docs/evidencias/QA_UI_01_RBAC_ADMINISTRATIVO_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_RBAC_CATALOGOS_RECUPERACION_2026-12-02.md"}
catalog_recovery = before == CATALOG_FAILED and set(changed) == CATALOG_RECOVERY_FILES
if before == CATALOG_FAILED and not catalog_recovery:
    raise SystemExit("Unexpected catalogue recovery changeset")
catalog_retry = (before == catalog_retry_base and set(changed) == catalog_retry_files) or catalog_recovery
if catalog_retry:
    if catalog_recovery:
        verify_failed_plan()
    def require_catalog(ok, label):
        if not ok:
            raise SystemExit("QA_CATALOG_RETRY_BLOCKED: " + label)
    def catalog_api(suffix):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
    require_catalog(os.environ["GITHUB_RUN_ATTEMPT"]=="1" and catalog_api("branches/qa")["commit"]["sha"]==head and subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==before,"QA identity and parent")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend/src","backend","scripts",".agents","AGENTS.md","render.yaml","frontend/package.json","frontend/package-lock.json","frontend/e2e/qa-responsive-setup.ts","frontend/playwright.qa-responsive.config.ts"])
    require_catalog(catalog_retry_base == CATALOG_SOURCE,"original evidence SHA")
    previous = catalog_api("actions/runs/47040932122")
    require_catalog(previous["head_sha"]==catalog_retry_base and previous["head_branch"]=="qa" and previous["status"]=="completed" and previous["conclusion"]=="failure" and previous["run_attempt"]==1,"previous failed run")
    jobs=catalog_api("actions/runs/47040932122/jobs?per_page=100")
    actual={j["id"]:j for j in jobs["jobs"]}
    expected={144028783238:"success",144028916292:"success",144028916309:"success",144028916310:"success",144028916319:"success",144028916416:"failure",144028916417:"success",144028916421:"success",144028916586:"success",144036855963:"failure"}
    require_catalog(jobs["total_count"]==len(actual) and {i:j["conclusion"] for i,j in actual.items() if j["conclusion"]!="skipped"}==expected,"exact preceding jobs")
    steps={s["name"]:s["conclusion"] for s in actual[144028916416]["steps"]}
    require_catalog(all(steps.get(k)=="success" for k in ("Scope y credenciales desechables","Preparar API y MySQL aislado","Preparar navegador y frontend local","Publicar únicamente matriz de rutas y resultados")) and steps.get("Ejecutar el barrido sin depender de Vercel")=="failure","preceding preparation and browser result")
    logs=read_job_log(144028916416)
    require_catalog(all(x in logs for x in ("106 passed","2 failed","QA-UI-01 RBAC individual de catálogos: CREAR","QA-UI-01 RBAC individual de catálogos: EDITAR","Test timeout of 240000ms exceeded.","Expected: \"Nombre: QAUI2-Modelo-EDITAR-","Received: \"Nombre: QAUI2-Modelo-EDITAR-")),"prior exact failures and 106 green cases")
    for aid, digest in ((15689460515,"ea45f4c015eb72b820d93b40d8013120c690b99ee66a5528d4b66af02768c30c"),(15688903017,"9d3077d84acf7ddd64247a753a469200d8f1d01668bb2731618c7a93c8098606"),(15688584297,"28fcf8a70af9c9628c30101744bad795ddf614381420e878ad38f12c82709d98"),(15688532289,"92b27554a247a79ae82f5a46767036e787aae24593c952dfd148a889706f237d")):
        a=catalog_api(f"actions/artifacts/{aid}")
        require_catalog(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==47040932122 and a["workflow_run"]["head_sha"]==catalog_retry_base and a["workflow_run"]["head_branch"]=="qa","preserved route artifact")
    admin=catalog_api("actions/runs/47040932004")
    require_catalog(admin["head_sha"]==catalog_retry_base and admin["head_branch"]=="qa" and admin["status"]=="completed" and admin["conclusion"]=="success" and admin["run_attempt"]==1,"admin RBAC causal")
    aj=catalog_api("actions/runs/47040932004/jobs?per_page=100")
    require_catalog(aj["total_count"]==3 and {j["id"]:j["conclusion"] for j in aj["jobs"]}=={144028782390:"success",144028888559:"success",144030301780:"success"},"admin jobs")
    aa=catalog_api("actions/artifacts/15687024127")
    require_catalog(not aa["expired"] and aa["digest"]=="sha256:abc89a16883a1fcb6fe3c27f635b6cb7ffd424d29d8b31556123b74e94f7c782" and aa["workflow_run"]["id"]==47040932004 and aa["workflow_run"]["head_sha"]==catalog_retry_base and aa["workflow_run"]["head_branch"]=="qa","admin artifact")
    file="frontend/e2e/qa-functional-interactions.qa.ts"
    prior=subprocess.check_output(["git","show",catalog_retry_base+":"+file],text=True)
    new=Path(file).read_text()
    start="for (const action of QA_CATALOG_ACTIONS) {"
    end="test('QA-UI-01 catálogos: autorización de todos los endpoints sin permiso ni sesión'"
    require_catalog(prior.count(start)==new.count(start)==prior.count(end)==new.count(end)==1 and prior.split(start)[0]==new.split(start)[0] and prior.split(end)[1]==new.split(end)[1],"unchanged independent cases and shared helpers")
    print("QA_CATALOG_RETRY_CAUSAL=PASS prior=47040932122 preserved=106 failed_profiles=2 admin=7")
# Exact supplier-editor batch: local proof plus proportional existing build and LIVE smoke.
supplier_forms_base = "44667d344d85aa47d544e49a2f3d6b19115b462e"
supplier_forms_files = set(["frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts",".github/qa/qa-ui01-supplier-forms/qa-supplier-forms.qa.ts",".github/qa/qa-ui01-supplier-forms/playwright.qa-supplier-forms.config.ts",".github/qa/qa-ui01-supplier-forms/verify.py",".github/workflows/qa-ui01-supplier-forms.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RBAC_DOCUMENTOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_FORMULARIOS_DOCUMENTOS_PROVEEDOR_2026-12-03.md"])
supplier_forms = before == supplier_forms_base and set(changed) == supplier_forms_files
lote15_listas = before == "25777ca9504050972ff52b072e80d93d8bef6671" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-equivalence/supplier-live.mjs",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote15-proveedores.py",".github/qa/qa-ui01-supplier-populated/qa-supplier-populated.qa.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-supplier-populated.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/listados-proveedor.spec.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts"])
if ".github/qa/qa-ui01-lote15-proveedores.py" in changed and not lote15_listas:
    raise SystemExit("Unexpected lote 15 list changeset")
if lote15_listas:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote15-proveedores.py", "plan"])
lote16_detalles = before == "7f7b3b47ade26fe2858e5eb495a33c94e216fbe8" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-equivalence/supplier-live.mjs",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote16-proveedores-detalles.py",".github/qa/qa-ui01-supplier-populated/qa-supplier-populated.qa.ts",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-supplier-populated.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/detalle-proveedor-consulta.spec.ts","frontend/src/app/features/compras/detalle-proveedor-consulta.ts","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts"])
if ".github/qa/qa-ui01-lote16-proveedores-detalles.py" in changed and not lote16_detalles:
    raise SystemExit("Unexpected lote 16 detail changeset")
if lote16_detalles:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote16-proveedores-detalles.py", "plan"])
lote17_ventas = before == "af29ffc2501981e52d66d429808ed1285b7b20af" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-equivalence/sales-lists-live.mjs",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote17-ventas-listas.py",".github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/cotizaciones/cotizaciones.components.ts","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts","frontend/src/app/features/ventas/devoluciones-cliente/devoluciones-cliente.components.ts","frontend/src/app/features/ventas/listados-comerciales.spec.ts"])
if ".github/qa/qa-ui01-lote17-ventas-listas.py" in changed and not lote17_ventas:
    raise SystemExit("Unexpected lote 17 sales changeset")
if lote17_ventas:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote17-ventas-listas.py", "plan"])
lote18_finanzas = before == "b6eee9efb01fca665b4de6dd7c69ca4a1ca663d2" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-equivalence/cxc-live.mjs",".github/qa/qa-ui01-equivalence/cxp-live.mjs",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote18-finanzas.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.spec.ts","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.spec.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts"])
if ".github/qa/qa-ui01-lote18-finanzas.py" in changed and not lote18_finanzas:
    raise SystemExit("Unexpected lote 18 finance changeset")
if lote18_finanzas:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote18-finanzas.py", "plan"])
lote19_operaciones = before == "427ea8366d8b510e379a213d003fbf116c3f1250" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote19-operaciones.py",".github/qa/qa-ui01-operaciones-listas/playwright.qa-operaciones-listas.config.ts",".github/qa/qa-ui01-operaciones-listas/qa-operaciones-listas.qa.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-operaciones-listas.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/compras-list.component.html","frontend/src/app/features/compras/compras-list.component.scss","frontend/src/app/features/compras/compras-list.component.ts","frontend/src/app/features/ventas/listados-operaciones.spec.ts","frontend/src/app/features/ventas/ventas-list.component.html","frontend/src/app/features/ventas/ventas-list.component.scss","frontend/src/app/features/ventas/ventas-list.component.ts"])
if ".github/qa/qa-ui01-lote19-operaciones.py" in changed and not lote19_operaciones:
    raise SystemExit("Unexpected lote 19 operation changeset")
if lote19_operaciones:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote19-operaciones.py", "plan"])
lote21_detalles = before == "fbed7a509579fd94151fd37695435c2d80011ea6" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/playwright.qa-operaciones-detalles.config.ts",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-operaciones-detalles.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/compra-detail.component.html","frontend/src/app/features/compras/compra-detail.component.scss","frontend/src/app/features/compras/compra-detail.component.ts","frontend/src/app/features/ventas/detalles-operaciones.spec.ts","frontend/src/app/features/ventas/venta-detail.component.html","frontend/src/app/features/ventas/venta-detail.component.scss","frontend/src/app/features/ventas/venta-detail.component.ts","frontend/src/app/shared/detalle-documental/detalle-operacion.ts"])
lote21_recovery = before == "4328be673a9ca1ae2a71850675f5b0d0ab1e6e0a" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/compra-detail.component.ts","frontend/src/app/features/ventas/venta-detail.component.ts"])
lote21_reader_recovery = before == "fa53fa7766f1b8ae5b34dd73e764e129c38b73f2" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"])
lote21_detalles = lote21_detalles or lote21_recovery or lote21_reader_recovery
if ".github/qa/qa-ui01-lote21-detalles.py" in changed and not lote21_detalles:
    raise SystemExit("QA_LOTE21_NO_GO: unexpected changeset")
if lote21_detalles:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote21-detalles.py", "plan"])
if supplier_forms:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-supplier-forms/verify.py"])
# Exact receipt correction batch: CI, smoke and new local profile cases only.
receipt_integral_base = "ecaf9eff3716bf8bbd3a8b8bfb56a2a3a0087c98"
receipt_integral_files = set(["frontend/src/app/features/recepciones-compra/recepcion-compra-detail.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/playwright.qa-receipt-integral.config.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-setup.ts",".github/qa/qa-ui01-receipt-integral/verify.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_DOCUMENTOS_POBLADOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md"])
receipt_integral = before == receipt_integral_base and set(changed) == receipt_integral_files
if before == receipt_integral_base and any(x in changed for x in ["frontend/src/app/features/recepciones-compra/recepcion-compra-detail.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts"]) and not receipt_integral:
    raise SystemExit("Unexpected receipt correction scope")
if receipt_integral:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify.py"])
receipt_recovery_base = "4c1d9c686a075e1a66c1580c661fdfe3c22210c2"
receipt_recovery_files = set(["backend/src/Application/Services/RecepcionCompraService.cs","backend/tests/Solqaryn.Tests/N23RecepcionCompraFechasUtcTests.cs",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-recovery.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","CHANGELOG_AI.md"])
receipt_recovery = before == receipt_recovery_base and set(changed) == receipt_recovery_files
if before == receipt_recovery_base and not receipt_recovery:
    raise SystemExit("Unexpected receipt UTC recovery scope")
if receipt_recovery:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-recovery.py"])
receipt_list_base = "843b653ca78ee8384a3f7c3178c89137ac6c206e"
receipt_list_files = set(["frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.ts","frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-list.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_list_retry_base = "0dac44639eecc2639c2412e614673b3c9bc94d97"
receipt_list_retry_files = set([".github/qa/qa-ui01-receipt-integral/verify-list.py",".github/qa/qa-ui01-cierre-plan.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_list_retry = before == receipt_list_retry_base and set(changed) == receipt_list_retry_files
receipt_list_pointer_base = "4cccde1811cabbe543d4836594054560ef3d056d"
receipt_list_pointer_files = set(["frontend/src/styles.scss",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-paginator.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_list_pointer_retry_base = "7d5de44244ba35b4a05778511fffdfe0a2cb96a9"
receipt_list_pointer_retry_files = receipt_list_pointer_files - {"frontend/src/styles.scss"}
receipt_list_pointer_retry = before == receipt_list_pointer_retry_base and set(changed) == receipt_list_pointer_retry_files
receipt_list_pointer = (before == receipt_list_pointer_base and set(changed) == receipt_list_pointer_files) or receipt_list_pointer_retry
receipt_list = (before == receipt_list_base and set(changed) == receipt_list_files) or receipt_list_retry or receipt_list_pointer
if before in (receipt_list_base, receipt_list_retry_base, receipt_list_pointer_base, receipt_list_pointer_retry_base) and not receipt_list:
    raise SystemExit("Unexpected receipt list coverage or retry scope")
if receipt_list_pointer:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-paginator.py"])
elif receipt_list:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-list.py"])
receipt_form_base = "dedca0af769348397e73c543cf3f6d24ace28e57"
receipt_form_files = set(["frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-form.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_form = before == receipt_form_base and set(changed) == receipt_form_files
if before == receipt_form_base and not receipt_form:
    raise SystemExit("Unexpected receipt form changeset")
if receipt_form:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-form.py"])
receipt_orders_base = "bebc7d77dbc007906b5c17fa798140a52fea63a7"
receipt_orders_files = set(["frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-all-orders.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_orders = before == receipt_orders_base and set(changed) == receipt_orders_files
if before == receipt_orders_base and not receipt_orders:
    raise SystemExit("Unexpected receipt order pagination changeset")
if receipt_orders:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-all-orders.py"])
receipt_form = receipt_form or receipt_orders
receipt_evaluation_base = "a971b395f9bfadb138d3b48532769d5d06dd765a"
receipt_evaluation_files = set(["frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-evaluation.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_evaluation_retry_base = "8f1b8ed9e3096f22d5a318f61c6dcd610f5265e6"
receipt_evaluation_retry_files = set([".github/workflows/qa-ui01-receipt-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-evaluation.py","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
receipt_evaluation_retry = before == receipt_evaluation_retry_base and set(changed) == receipt_evaluation_retry_files
receipt_evaluation = (before == receipt_evaluation_base and set(changed) == receipt_evaluation_files) or receipt_evaluation_retry
if before in (receipt_evaluation_base, receipt_evaluation_retry_base) and not receipt_evaluation:
    raise SystemExit("Unexpected evaluation changeset")
if receipt_evaluation:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-receipt-integral/verify-evaluation.py"])
lote14_listas = before == "4313c37a034a8432a7423b280b8f7811d1f7f8b2" and set(changed) == set(["frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.ts","frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.spec.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ci.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-equivalence/receipt-live.mjs",".github/qa/qa-ui01-equivalence/evaluation-live.mjs",".github/qa/qa-ui01-lote10-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",".github/qa/qa-ui01-lote14-listas.py"])
if ".github/qa/qa-ui01-lote14-listas.py" in changed and not lote14_listas:
    raise SystemExit("Unexpected lote 14 list changeset")
if lote14_listas:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote14-listas.py", "plan"])
    for source in (".github/qa/qa-ui01-lote10-live.mjs", ".github/qa/qa-ui01-equivalence/receipt-live.mjs", ".github/qa/qa-ui01-equivalence/evaluation-live.mjs"):
        subprocess.check_call(["node", "--check", source])
    subprocess.check_call(["bash", "-n", ".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh"])
receipt_integral = receipt_integral or receipt_recovery or receipt_list or receipt_form or receipt_evaluation or lote14_listas
# Exact sales-list batch: the local LIVE evaluation certificate is preserved.
sales_lists_base = "57ab4fd1b071c24ef80bbdba9f1fb2d45064cd78"
sales_lists_files = set(["frontend/src/app/features/cotizaciones/cotizaciones.components.ts","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts","frontend/src/app/features/ventas/devoluciones-cliente/devoluciones-cliente.components.ts","frontend/src/app/shared/detalle-documental/pagina-comercial.ts","frontend/src/app/features/ventas/listados-comerciales.spec.ts",".github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts",".github/qa/qa-ui01-sales-lists/playwright.qa-sales-lists.config.ts",".github/qa/qa-ui01-sales-lists/verify.py",".github/workflows/qa-ui01-sales-lists.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_EVALUACIONES_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md"])
sales_lists = before == sales_lists_base and set(changed) == sales_lists_files
if before == sales_lists_base and any(x in changed for x in ["frontend/src/app/features/cotizaciones/cotizaciones.components.ts","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts","frontend/src/app/features/ventas/devoluciones-cliente/devoluciones-cliente.components.ts","frontend/src/app/shared/detalle-documental/pagina-comercial.ts","frontend/src/app/features/ventas/listados-comerciales.spec.ts",".github/workflows/qa-ui01-sales-lists.yml"]) and not sales_lists:
    raise SystemExit("Unexpected sales list changeset")
if sales_lists:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-sales-lists/verify.py"])
# Exact financial batch; preserve the certified returns paging evidence.
cxp_base = "eb91bb8aab8cf698476335e531a8aa07ae3ddc6a"
cxp_files = set(["frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.spec.ts",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts",".github/qa/qa-ui01-cxp-integral/verify.py",".github/workflows/qa-ui01-cxp-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
cxp_integral = before == cxp_base and set(changed) == cxp_files
if before == cxp_base and any(x in changed for x in ["frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.spec.ts",".github/workflows/qa-ui01-cxp-integral.yml"]) and not cxp_integral:
    raise SystemExit("Unexpected accounts payable changeset")
if cxp_integral:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-cxp-integral/verify.py"])
# Only the exact CxP paginator repair can reuse the approved general gates.
cxp_retry_base = "0c0b7340334aa25ace51c811084db7c9b28b8e8a"
cxp_retry_files = set(["frontend/src/styles.scss",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts",".github/workflows/qa-ui01-cxp-integral.yml",".github/qa/qa-ui01-cxp-integral/verify-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
cxp_retry = before == cxp_retry_base and set(changed) == cxp_retry_files
if before == cxp_retry_base and any(x in changed for x in ["frontend/src/styles.scss",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts",".github/workflows/qa-ui01-cxp-integral.yml",".github/qa/qa-ui01-cxp-integral/verify-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml"]) and not cxp_retry:
    raise SystemExit("Unexpected CxP paginator repair")
if cxp_retry:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-cxp-integral/verify-retry.py"])
# Recover the actual browser assertion failure, without changing application trees.
cxp_browser_retry_base = "2e2eb71ed424d7eb1c2769493bf082e0ecfd2ac4"
cxp_browser_retry_files = set([".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/verify-browser-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-cxp-integral.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
cxp_browser_retry = before == cxp_browser_retry_base and set(changed) == cxp_browser_retry_files
if before == cxp_browser_retry_base and any(x in changed for x in [".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/verify-browser-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-cxp-integral.yml"]) and not cxp_browser_retry:
    raise SystemExit("Unexpected CxP browser recovery")
if cxp_browser_retry:
    subprocess.check_call(["python3", ".github/qa/qa-ui01-cxp-integral/verify-browser-retry.py"])
cxp_retry = cxp_retry or cxp_browser_retry
cxp_integral = cxp_integral or cxp_retry
# CxC-only application changes: normal CI and smoke plus a populated directed browser.
cxc_base = "46f88406ffd56d3d9c640d9055e750f53221e548"
cxc_files = set(["frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/playwright.qa-cxc-integral.config.ts",".github/qa/qa-ui01-cxc-integral/verify.py",".github/workflows/qa-ui01-cxc-integral.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","CHANGELOG_AI.md"])
cxc_integral = before == cxc_base and set(changed) == cxc_files
if before == cxc_base and any(x in changed for x in ("frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.spec.ts",".github/workflows/qa-ui01-cxc-integral.yml")) and not cxc_integral:
    raise SystemExit("Unexpected CxC changeset")
if cxc_integral:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-cxc-integral/verify.py"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-cxc-integral/verify.py"])
# CxC login recovery: unchanged application, preserve approved gates.
cxc_retry_base = "47f108fde424452d519d5fdee2c13460d61d578e"
cxc_retry_files = set([".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/workflows/qa-ui01-cxc-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
cxc_retry = before == cxc_retry_base and set(changed) == cxc_retry_files
if before == cxc_retry_base and any(x in changed for x in (".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/workflows/qa-ui01-cxc-integral.yml")) and not cxc_retry:
    raise SystemExit("Unexpected CxC login recovery")
# Exact recovery of the previous plan failure; do not change the browser case.
cxc_plan_retry_base = "d6472d82505a64be39b6772baafdd398e48e3818"
cxc_plan_retry_files = set([".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/qa/qa-ui01-cierre-plan.py","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
cxc_plan_retry = before == cxc_plan_retry_base and set(changed) == cxc_plan_retry_files
if before == cxc_plan_retry_base and any(x in changed for x in (".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/qa/qa-ui01-cierre-plan.py")) and not cxc_plan_retry:
    raise SystemExit("Unexpected CxC plan recovery")
cxc_retry = cxc_retry or cxc_plan_retry
if cxc_retry:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py"])
cxc_integral = cxc_integral or cxc_retry
# Exact recovery of the nine failed browser cases; unchanged application.
lote02_retry_base = "3d45f7262dbc232843d082f737e5b7bf847a82f7"
lote02_retry_files = {"frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md",".github/qa/qa-ui01-lote02-retry.py"}
lote02_plan_failed = "e56a39dfea1fd32207c5e5e84443a2d8082c6ed0"
lote02_plan_recovery_files = {".github/qa/qa-ui01-lote02-retry.py",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
lote02_retry = (before == lote02_retry_base and set(changed) == lote02_retry_files) or (before == lote02_plan_failed and set(changed) == lote02_plan_recovery_files)
if ".github/qa/qa-ui01-lote02-retry.py" in changed and not lote02_retry:
    raise SystemExit("Unexpected QA-UI-01 lote 02 recovery changeset")
if lote02_retry:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote02-retry.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote02-retry.py", "plan"])
# Lote 02: security fix and directed granular controls, preserving unrelated approvals.
lote02_granular_base = "0a1852c8d90c44d845d3c526285019570be32c46"
lote02_granular_files = {"backend/src/Application/Services/TipoClienteService.cs","backend/src/Application/Interfaces/ITipoClienteRepository.cs","backend/src/Infrastructure/Repositories/TipoClienteRepository.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.ts","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.html","frontend/src/app/features/clientes/clientes-list.component.ts","frontend/src/app/features/proveedores/proveedores-list.component.ts","frontend/e2e/qa-closure-reader.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md",".github/qa/qa-ui01-lote02-granular.py"}
lote02_granular = before == lote02_granular_base and set(changed) == lote02_granular_files
if ".github/qa/qa-ui01-lote02-granular.py" in changed and not lote02_granular:
    raise SystemExit("Unexpected lote 02 granular changeset")
if lote02_granular:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote02-granular.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote02-granular.py", "plan"])
# Recuperación de los dos perfiles fallidos sin tocar la aplicación.
lote02_granular_retry_base = "8004b793089d8e09cc466bc24a494afc28fbf6a2"
lote02_granular_retry_files = {"frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote02-granular-retry.py",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-schema-recovery.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
lote02_granular_retry = before == lote02_granular_retry_base and set(changed) == lote02_granular_retry_files
if ".github/qa/qa-ui01-lote02-granular-retry.py" in changed and not lote02_granular_retry:
    raise SystemExit("Unexpected lote 02 granular retry changeset")
if lote02_granular_retry:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote02-granular-retry.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote02-granular-retry.py", "plan"])
# QA-UI-01 lote 02: exact font-independent shell correction.
lote02_segmentacion_base = "eb7df5e1512f7dc5bcaafa45659a17c6001f7689"
lote02_segmentacion_files = set(["frontend/src/app/app.component.ts","frontend/src/app/app.component.scss",".github/qa/qa-ui01-lote02-segmentacion/browser.qa.ts",".github/qa/qa-ui01-lote02-segmentacion/verify.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md","docs/evidencias/QA_UI_01_CERTIFICACION_LOTE_02_2026-12-07.md"])
lote02_segmentacion = before == lote02_segmentacion_base and set(changed) == lote02_segmentacion_files
if before == lote02_segmentacion_base and any(x in changed for x in (
    ".github/qa/qa-ui01-lote02-segmentacion/browser.qa.ts",
    ".github/qa/qa-ui01-lote02-segmentacion/verify.py",
    ".github/workflows/qa-ci.yml")) and not lote02_segmentacion:
    raise SystemExit("Unexpected lote 02 shell recovery changeset")
if lote02_segmentacion:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote02-segmentacion/verify.py"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote02-segmentacion/verify.py","plan"])
# Lote 03: selectores dependientes de cuatro rutas, con CI, sweep y LIVE dirigidos.
lote03_base = "b3d63089b8075b3b73a62be198fea4be747be2fa"
lote03_files = set(["frontend/src/app/features/clientes/cliente-form.component.ts","frontend/src/app/features/clientes/cliente-form.component.html","frontend/src/app/features/clientes/cliente-form.component.scss","frontend/src/app/features/sucursales/sucursal-form.component.ts","frontend/src/app/features/sucursales/sucursal-form.component.html","frontend/src/app/features/sucursales/sucursal-form.component.scss","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote03-formularios.py",".github/qa/qa-ui01-lote03-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md"])
lote03_scope_recovery = "cb6f9528e4f6eb00772be5ced49ea3eeebb85ada"
lote03_scope_recovery_files = set([".github/qa/qa-ui01-lote03-formularios.py",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md"])
lote03_formularios = (before == lote03_base and set(changed) == lote03_files) or (before == lote03_scope_recovery and set(changed) == lote03_scope_recovery_files)
if before in (lote03_base,lote03_scope_recovery) and ".github/qa/qa-ui01-lote03-formularios.py" in changed and not lote03_formularios:
    raise SystemExit("Unexpected lote 03 changeset")
if lote03_formularios:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote03-formularios.py"])
    subprocess.check_call(["node","--check",".github/qa/qa-ui01-lote03-live.mjs"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote03-formularios.py","plan"])
# Lote 04: recuperación de editores de categorías y clasificaciones.
lote04_base = "cab57075fc65d7a4bfeb56172ad511b38040bf6b"
lote04_files = set(["frontend/src/app/features/categorias/categoria-form.component.ts","frontend/src/app/features/categorias/categoria-form.component.html","frontend/src/app/features/categorias/categoria-form.component.scss","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.ts","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.html","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.scss","backend/src/Application/Services/TipoClienteService.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md",".github/qa/qa-ui01-lote04-formularios.py",".github/qa/qa-ui01-lote04-live.mjs"])
lote04_retry_base = "8e0a4496f83333c75d861e779d86df6691d238dd"
lote04_retry_files = set(["backend/src/Application/Services/TipoClienteService.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md"])
lote04_hygiene_base = "72c5ea8958ef1aa7f35e5566a7b874c4024bbd90"
lote04_hygiene_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote04_log_base = "29fbd284759d9ae97099f0659a9f5638c041cb42"
lote04_retry = (before == lote04_retry_base and set(changed) == lote04_retry_files) or (before in (lote04_hygiene_base,lote04_log_base) and set(changed) == lote04_hygiene_files)
lote04_live_base = "e6d261df7cf684f9b6185de3890eb4876ab2e1f0"
lote04_live_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote04_empty_base = "5722cbd4c1735f34a36c8662ee9cdda750bb8207"
lote04_empty_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote04-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote04_empty_recovery = before == lote04_empty_base and set(changed) == lote04_empty_files
lote04_category_base = "f2567369fbf25d5784d2476131159eb476355019"
lote04_category_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote04-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote04_category_plan_failed = "d11be4d9d9ba4a5b94593c2909b406603c7db7de"
lote04_category_plan_repair_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote04-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_04_FORMULARIOS_2026-12-07.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote04_category_final = (before == lote04_category_base and set(changed) == lote04_category_files) or (before == lote04_category_plan_failed and set(changed) == lote04_category_plan_repair_files)
lote04_live_only = (before == lote04_live_base and set(changed) == lote04_live_files) or lote04_empty_recovery or lote04_category_final
lote04_formularios = (before == lote04_base and set(changed) == lote04_files) or lote04_retry or lote04_live_only
if (".github/qa/qa-ui01-lote04-formularios.py" in changed or ".github/qa/qa-ui01-lote04-live.mjs" in changed) and not lote04_formularios:
    raise SystemExit("Unexpected lote 04 changeset")
if lote04_formularios:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote04-formularios.py"])
    subprocess.check_call(["node","--check",".github/qa/qa-ui01-lote04-live.mjs"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote04-formularios.py","plan"])
lote05_base = "75b56c31391c22c90ce601d4b31464994fe926f1"
lote05_files = set(["frontend/src/app/features/proveedores/proveedor-form.component.ts","frontend/src/app/features/proveedores/proveedor-form.component.html","frontend/src/app/features/proveedores/proveedor-form.component.scss","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote05-formularios.py",".github/qa/qa-ui01-lote05-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_05_PROVEEDORES_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"])
lote05_formularios = before == lote05_base and set(changed) == lote05_files
if (".github/qa/qa-ui01-lote05-formularios.py" in changed or ".github/qa/qa-ui01-lote05-live.mjs" in changed) and not lote05_formularios:
    raise SystemExit("Unexpected lote 05 changeset")
if lote05_formularios:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote05-formularios.py"])
    subprocess.check_call(["node","--check",".github/qa/qa-ui01-lote05-live.mjs"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote05-formularios.py","plan"])
lote06_base = "aa38d28920ffe0d5fc98c5045b913cc2ce513bbd"
lote06_files = set(["frontend/src/app/features/almacenes/almacenes-list.component.ts","frontend/src/app/features/almacenes/almacenes-list.component.html","frontend/src/app/features/almacenes/almacen-form.component.ts","frontend/src/app/features/almacenes/almacen-form.component.html","frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.html","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.html","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote06-formularios.py",".github/qa/qa-ui01-lote06-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_06_ALMACENES_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"])
lote06_failed = "3a01ff29f969e2cdf6945f15066fe7c4fc519519"
lote06_repair_files = set(["frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts",".github/qa/qa-ui01-lote06-formularios.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-lote06-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_06_ALMACENES_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote06_recovery = before == lote06_failed and set(changed) == lote06_repair_files
lote06_formularios = (before == lote06_base and set(changed) == lote06_files) or lote06_recovery
if (".github/qa/qa-ui01-lote06-formularios.py" in changed or ".github/qa/qa-ui01-lote06-live.mjs" in changed) and not lote06_formularios:
    raise SystemExit("Unexpected lote 06 changeset")
if lote06_formularios:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote06-formularios.py"])
    subprocess.check_call(["node","--check",".github/qa/qa-ui01-lote06-live.mjs"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote06-formularios.py","plan"])
lote07_login_recovery = before == "833f03c5b55e26930552e35bf0e4a67a849a6f49" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote07-login-recovery.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_07_DESCUENTOS_IMPUESTOS_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/core/auth/login-concurrency.spec.ts","frontend/src/app/features/login/login.component.html","frontend/src/app/features/login/login.component.ts"])
if ".github/qa/qa-ui01-lote07-login-recovery.py" in changed and not lote07_login_recovery:
    raise SystemExit("Unexpected lote 07 login recovery changeset")
if lote07_login_recovery:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote07-login-recovery.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote07-login-recovery.py", "plan"])
lote07_comercial = before == "3ff9fe77c3f130cf5d9330120eabcedd2a66bc8c" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote07-comercial.py",".github/qa/qa-ui01-lote07-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_07_DESCUENTOS_IMPUESTOS_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/descuentos/descuentos-list.component.html","frontend/src/app/features/descuentos/descuentos-list.component.ts","frontend/src/app/features/impuestos/impuestos-list.component.html","frontend/src/app/features/impuestos/impuestos-list.component.ts"])
if (".github/qa/qa-ui01-lote07-comercial.py" in changed or ".github/qa/qa-ui01-lote07-live.mjs" in changed) and not lote07_comercial:
    raise SystemExit("Unexpected lote 07 comercial changeset")
if lote07_comercial:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote07-comercial.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote07-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote07-comercial.py", "plan"])
lote08_roles = before == "86b000861e35456a983a443163e6ba42cb55b283" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote08-live.mjs",".github/qa/qa-ui01-lote08-roles.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_08_ROLES_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/roles/rol-form.component.html","frontend/src/app/features/roles/rol-form.component.ts","frontend/src/app/features/roles/rol-validacion.ts","frontend/src/app/features/roles/roles-list.component.html","frontend/src/app/features/roles/roles-list.component.ts"])
lote08_roles_recovery = before == "9e7d8c4788dace2e5e617f69db07029d4c994f5b" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote08-roles.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_08_ROLES_2026-12-08.md"])
lote08_roles = lote08_roles or lote08_roles_recovery
if (".github/qa/qa-ui01-lote08-roles.py" in changed or ".github/qa/qa-ui01-lote08-live.mjs" in changed) and not lote08_roles:
    raise SystemExit("Unexpected lote 08 roles changeset")
if lote08_roles:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote08-roles.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote08-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote08-roles.py", "plan"])
lote09_admin = before == "1718f009326a450f9d49b84e92919547bb90a344" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote09-admin.py",".github/qa/qa-ui01-lote09-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_09_ADMINISTRACION_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/auditoria/auditoria-list.component.spec.ts","frontend/src/app/features/auditoria/auditoria-list.component.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.spec.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.spec.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.ts","frontend/src/app/shared/validacion/pagina-coherente.ts"])
if (".github/qa/qa-ui01-lote09-admin.py" in changed or ".github/qa/qa-ui01-lote09-live.mjs" in changed) and not lote09_admin:
    raise SystemExit("Unexpected lote 09 admin changeset")
if lote09_admin:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote09-admin.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote09-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote09-admin.py", "plan"])
lote10_scope_retry = before in ("16ebdc5ea53931432480ea5eda458a529411c2e6", "aeb246e4e9aa5c62bee1345735b7656e1f9d7ba5") and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
lote10_compile_retry = before == "832daf64b8b0172df9bda67628f7099b0217baf6" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","frontend/src/app/features/inventario/ajustes-list.component.ts"])
lote10_visual_retry = before == "388cdcdc5f1a9c97fdb67103bd11f02961865d7c" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","frontend/e2e/superficies-institucionales.spec.ts","frontend/e2e/galerias-restantes.spec.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml"])
lote10_visual_config_retry = before == "9c9641ed36f6b51dfd67668999ce2fd364aeb6f8" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md",".github/workflows/qa-ci.yml"])
if before == "9c9641ed36f6b51dfd67668999ce2fd364aeb6f8" and not lote10_visual_config_retry:
    raise SystemExit("Recuperación de definición visual fuera del changeset autorizado")
lote10_visual_retry = lote10_visual_retry or lote10_visual_config_retry
lote10_ciclo_documentos = before == "44836c4978efa340b76c5b21cd3576423585c1ac" and set(changed) == set(["frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/conteo-inventario-detail.component.ts","frontend/src/app/features/inventario/reserva-inventario-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "44836c4978efa340b76c5b21cd3576423585c1ac" and ".github/qa/qa-ui01-lote10-inventario.py" in changed and not lote10_ciclo_documentos:
    raise SystemExit("Changeset de ciclo documental de inventario no reconocido")
lote10_ajustes_existencias = before == "d8dddd4dbc457ef88613e46acc1a9194d6a0abdf" and set(changed) == set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/existencia-variante-form.component.ts","frontend/src/app/features/inventario/existencia-variante-form.component.spec.ts","frontend/src/app/features/inventario/ajuste-form.component.ts","frontend/src/app/features/inventario/ajuste-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "d8dddd4dbc457ef88613e46acc1a9194d6a0abdf" and ".github/qa/qa-ui01-lote10-inventario.py" in changed and not lote10_ajustes_existencias:
    raise SystemExit("Changeset de ajustes y existencias no reconocido")
lote10_formularios = before == "f484556cde12938fa5ed58b14eda71add45b4289" and set(changed) == set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/transferencia-form.component.ts","frontend/src/app/features/inventario/conteo-inventario-form.component.ts","frontend/src/app/features/inventario/reserva-inventario-form.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/modales-inventario.spec.ts","frontend/e2e/transferencias-inventario-form.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "f484556cde12938fa5ed58b14eda71add45b4289" and ".github/qa/qa-ui01-lote10-inventario.py" in changed and not lote10_formularios:
    raise SystemExit("Changeset de formularios de inventario no reconocido")
lote10_documentos = before == "deaaac224f235310bdec51ea645b33b4a8b1dae1" and set(changed) == set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/conteo-inventario-detail.component.ts","frontend/src/app/features/inventario/reserva-inventario-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "deaaac224f235310bdec51ea645b33b4a8b1dae1" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/qa/qa-ui01-lote10-live.mjs" in changed) and not lote10_documentos:
    raise SystemExit("Changeset de documentos de inventario no reconocido")
lote10_live_retry = before == "c17df7b4b715ddf61712d2a823db7e52ba923008" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"])
if before == "c17df7b4b715ddf61712d2a823db7e52ba923008" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/qa/qa-ui01-lote10-live.mjs" in changed) and not lote10_live_retry:
    raise SystemExit("Recuperación LIVE del lote 10 fuera del changeset autorizado")
lote10_residual = before == "09126ae2022ddb33a1e91800c496d41a3a2fd508" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts",".github/workflows/qa-ci.yml",".github/qa/qa-ui01-lote10-live.mjs"])
if before == "09126ae2022ddb33a1e91800c496d41a3a2fd508" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/qa/qa-ui01-lote10-live.mjs" in changed) and not lote10_residual:
    raise SystemExit("Changeset residual de inventario no reconocido")
if before == "388cdcdc5f1a9c97fdb67103bd11f02961865d7c" and not lote10_visual_retry:
    raise SystemExit("Recuperación visual del lote 10 fuera del changeset autorizado")
if before == "832daf64b8b0172df9bda67628f7099b0217baf6" and not lote10_compile_retry:
    raise SystemExit("Recuperación de compilación del lote 10 fuera del changeset autorizado")
if before in ("16ebdc5ea53931432480ea5eda458a529411c2e6", "aeb246e4e9aa5c62bee1345735b7656e1f9d7ba5") and not lote10_scope_retry:
    raise SystemExit("Recuperación del lote 10 fuera del changeset autorizado")
lote10_cycle_fixture = before == "3bca08297c89b2864b3ba51a441b1f8f3598bf9d" and set(changed) == set(["frontend/e2e/qa-route-fixtures.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
if before == "3bca08297c89b2864b3ba51a441b1f8f3598bf9d" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or "frontend/e2e/qa-route-fixtures.ts" in changed) and not lote10_cycle_fixture:
    raise SystemExit("Recuperación de existencia destino fuera del changeset autorizado")
lote10_receipt_ui = before == "60a45f452e5e9bc4f5f83c3ed84ec45e9b9c29e1" and set(changed) == set(["frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/transferencias-inventario-lifecycle.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
if before == "60a45f452e5e9bc4f5f83c3ed84ec45e9b9c29e1" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or "frontend/src/app/features/inventario/transferencia-detail.component.ts" in changed) and not lote10_receipt_ui:
    raise SystemExit("Recuperación de recepción de transferencia fuera del changeset autorizado")
lote10_filters_final = before == "b74e548b5140d37a4788745702412c44f6066f01" and set(changed) == set(["frontend/src/app/features/inventario/transferencias-list.component.ts","frontend/src/app/features/inventario/conteos-inventario-list.component.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "b74e548b5140d37a4788745702412c44f6066f01" and ".github/qa/qa-ui01-lote10-inventario.py" in changed and not lote10_filters_final:
    raise SystemExit("Cierre y continuidad de inventario fuera del changeset autorizado")
lote10_modal_final = before == "a69a7bfb3553556f5a9d1367a675478625aeb564" and set(changed) == set(["frontend/src/app/features/inventario/transferencia-form.component.ts","frontend/src/app/features/inventario/conteo-inventario-form.component.ts","frontend/src/app/features/inventario/reserva-inventario-form.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if before == "a69a7bfb3553556f5a9d1367a675478625aeb564" and ".github/qa/qa-ui01-lote10-inventario.py" in changed and not lote10_modal_final:
    raise SystemExit("Cierre de listados y modales de inventario fuera del changeset autorizado")
lote10_inventario = lote10_modal_final or lote10_filters_final or lote10_receipt_ui or lote10_cycle_fixture or lote10_scope_retry or lote10_compile_retry or lote10_visual_retry or lote10_residual or lote10_live_retry or lote10_documentos or lote10_formularios or lote10_ajustes_existencias or lote10_ciclo_documentos or set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/conteos-inventario-list.component.ts","frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/movimientos-list.component.html","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.spec.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.ts","frontend/src/app/features/inventario/transferencias-list.component.ts"]) and (before == "db72dffe4a5d7e57acdba994c8a1c9eadba97f12" or subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip() == "db72dffe4a5d7e57acdba994c8a1c9eadba97f12")
lote11_productos = before == "07fc82d5464fd0d7f7947c76c46c4ca4a2c4ba0a" and set(changed) == set(["frontend/src/app/features/productos/productos-list.component.ts","frontend/src/app/features/productos/productos-list.component.html","frontend/src/app/features/productos/productos-list.component.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote11_recuperacion = before == "ae3112ca953785f735dfdc5a8a5b0ea564f1c523" and set(changed) == set([".github/qa/qa-ui01-lote10-live.mjs","frontend/src/app/features/productos/productos-list.component.ts","frontend/e2e/superficies-institucionales.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
lote11_evidence_retry = before == "9157f32ad7aeeb9d81374a4e12f06575de85a8e8" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
if before == "9157f32ad7aeeb9d81374a4e12f06575de85a8e8" and (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/workflows/qa-ui01-cierre-unico.yml" in changed) and not lote11_evidence_retry:
    raise SystemExit("Recuperación de informes de productos fuera del changeset autorizado")
lote11_certificacion = (before == "51ee3034ff7dc878d9a78ce330e86c8d7ffc7730" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])) or (before == "c892c405a033f73c883462b200f67f47597c02b4" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md"]))
if before == "c892c405a033f73c883462b200f67f47597c02b4" and not lote11_certificacion:
    raise SystemExit("Reparación del cierre de Productos fuera del changeset exacto")
if before == "51ee3034ff7dc878d9a78ce330e86c8d7ffc7730" and any(x in changed for x in (".github/qa/qa-ui01-cierre-plan.py", ".github/qa/qa-ui01-lote10-inventario.py", "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md")) and not lote11_certificacion:
    raise SystemExit("Certificación Productos fuera de changeset exacto")
lote11_productos = lote11_productos or lote11_recuperacion or lote11_evidence_retry
if before in ("07fc82d5464fd0d7f7947c76c46c4ca4a2c4ba0a", "ae3112ca953785f735dfdc5a8a5b0ea564f1c523") and (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/qa/qa-ui01-lote10-live.mjs" in changed) and not lote11_productos:
    raise SystemExit("Cierre de inventario y continuidad de productos fuera del changeset autorizado")
# Registro causal de las dos rutas de formulario y continuidad del detalle.
lote11_form_cert_detail = before == "add6073fc8f787de36af302f86d012563eab74d6" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ci.yml","frontend/src/app/features/productos/producto-detail.component.ts","frontend/src/app/features/productos/producto-detail.component.html","frontend/e2e/qa-functional-interactions.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/productos/producto-detail.component.spec.ts"])
if lote11_form_cert_detail:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote11-formularios.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote11-formularios.py", "certify-forms"])
# Lote 12: conservar la regresion completa del parche de seguridad y cerrar los cuatro formularios directos.
lote12_topologia_live = before == "6d63d00303643d09eb7d4620423c13526a221ae9" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",".github/qa/qa-ui01-lote12-topologia.py"])
lote12_topologia_recovery = before == "a3cbe877bb7812e9ea47ba332268db942e6a68f3" and set(changed) == set(["frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.html","frontend/src/app/features/almacenes/topologia-form-contexto.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote12-topologia.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
lote12_topologia_live = lote12_topologia_live or lote12_topologia_recovery
if lote12_topologia_live:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote12-topologia.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote12-topologia.py", "plan"])
if ".github/qa/qa-ui01-lote12-topologia.py" in changed and not lote12_topologia_live:
    raise SystemExit("Changeset inesperado de topologia QA")
# Lote 13: equivalencia causal de CI y barrido; solo comprobacion LIVE de compras.
lote13_compras_live = before == "d9be8980b546c78ca09d2736a7aa8f2b35a22f8a" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",".github/qa/qa-ui01-lote13-compras.py"])
lote13_compras_live = lote13_compras_live or (before == "689cf6eb0aee338f595ad4ef31cdd28da46d05ee" and set(changed) == set(["frontend/api/backend-proxy.js","frontend/vercel.json","frontend/scripts/validate-environment-routing.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote13-compras.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]))
lote13_compras_geometry = before == "ccd2279ad6f34f645f1401100b0754b5306b3e84" and set(changed) == set(["frontend/src/app/features/ordenes-compra/ordenes-compra-shell.component.ts",".github/qa/qa-ui01-purchase-rbac/qa-purchase-rbac.qa.ts",".github/qa/qa-ui01-purchase-rbac/verify-lote13.py",".github/workflows/qa-ui01-purchase-rbac.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote13-compras.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"])
if lote13_compras_geometry:
    subprocess.check_call(["git", "diff", "--check", before, head])
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-purchase-rbac/verify-lote13.py", ".github/qa/qa-ui01-lote13-compras.py"])
if ".github/qa/qa-ui01-lote13-compras.py" in changed and not (lote13_compras_live or lote13_compras_geometry):
    raise SystemExit("Changeset inesperado de compras QA")
if lote13_compras_live:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote13-compras.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote13-compras.py", "plan"])
# Lote 11: recuperar el expediente local del detalle y comprobar solamente LIVE.
lote11_detail_live = before == "231fa3e87c605301ea2114c40023adea20598289" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
if lote11_detail_live:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote11-formularios.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote11-formularios.py", "detail-plan"])
# Lote 11: ambas rutas residuales, recuperando el expediente del último SHA aprobado.
lote11_residual_live = before == "bf2885fd8b48db58fcd2be7c3879cb467407bc0e" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
# Recuperación exclusiva tras confirmar los dos despliegues de QA.
lote11_residual_live = lote11_residual_live or (before == "4e10dbda1153a80a207f0080e0f09be009e8abe7" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]))
if lote11_residual_live:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote11-formularios.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote11-formularios.py", "residual-plan"])
    lote11_detail_live = True
# Lote 11: equivalencia local acreditada y dos formularios directos LIVE.
lote11_form_live = before == "c7a12c3727a80b9a1a00b3e5983c8a1351f1781a" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",".github/qa/qa-ui01-lote11-formularios.py"])
lote11_form_live = lote11_form_live or (before == "e205d13c2a74025c34e8467b76d17363843d3e4c" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]))
if lote11_form_live:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote11-formularios.py"])
    subprocess.check_call(["node", "--check", ".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote11-formularios.py", "plan"])
if (".github/qa/qa-ui01-lote10-inventario.py" in changed or ".github/qa/qa-ui01-lote10-live.mjs" in changed) and not (lote10_inventario or lote11_productos or lote11_certificacion or lote11_form_live or lote11_detail_live or lote12_topologia_live or lote13_compras_live or lote13_compras_geometry or lote14_listas or lote15_listas or lote16_detalles or lote17_ventas or lote18_finanzas or lote19_operaciones or lote21_detalles):
    raise SystemExit("Changeset inesperado del lote 10 de inventario")
if lote10_inventario or lote11_productos:
    subprocess.check_call(["python3","-m","py_compile",".github/qa/qa-ui01-lote10-inventario.py"])
    subprocess.check_call(["node","--check",".github/qa/qa-ui01-lote10-live.mjs"])
    subprocess.check_call(["python3",".github/qa/qa-ui01-lote10-inventario.py","plan"])
if lote11_certificacion:
    subprocess.check_call(["python3", "-m", "py_compile", ".github/qa/qa-ui01-lote10-inventario.py"])
    subprocess.check_call(["python3", ".github/qa/qa-ui01-lote10-inventario.py", "certify-productos"])
# Recuperacion exclusiva del formulario del lote 11.
lote11_form_base = "175969ab47759a382d158e8f42f43c53d0dcc770"
lote11_form_files = ["frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
lote11_form_plan_repair = before == "ecbc9a1897ca0416f453cff1f0c44db3f49c0951" and set(changed) == set([".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"])
lote11_form_retry = (before == lote11_form_base and set(changed) == set(lote11_form_files)) or lote11_form_plan_repair
if lote11_form_retry:
    def require_form(ok, label):
        if not ok:
            raise SystemExit("QA_LOTE11_FORM_BLOCKED: " + label)

    def form_api(suffix):
        return subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True)

    def form_log(job_id):
        import re
        # Capture the raw response privately; never echo terminal control sequences.
        raw = subprocess.check_output(
            ["gh", "api", "--allow-escape-sequences", "repos/solqaryn/Solqaryn/actions/jobs/" + str(job_id) + "/logs"],
            text=True, encoding="utf-8", timeout=90)
        return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", raw)

    if lote11_form_plan_repair:
        require_form(subprocess.check_output(["git", "rev-parse", before + "^"], text=True).strip() ==
                     lote11_form_base, "repair ancestry")
        cumulative = subprocess.check_output(["git", "diff", "--name-only", lote11_form_base, head], text=True).splitlines()
        require_form(set(cumulative) == set(lote11_form_files), "cumulative changeset")
        require_form(subprocess.check_output(["git", "diff", "--name-only", before, head, "--", "frontend", "backend", ".github/workflows"], text=True).strip() == "",
                     "application or workflow changed during plan repair")
        failed_plan = json.loads(form_api("actions/runs/48242722207"))
        require_form(failed_plan["head_sha"] == before and failed_plan["head_branch"] == "qa" and
                     failed_plan["status"] == "completed" and failed_plan["conclusion"] == "failure" and
                     failed_plan["run_attempt"] == 1, "repair predecessor run")
        failed_jobs = json.loads(form_api("actions/runs/48242722207/jobs?per_page=100"))
        require_form(failed_jobs["total_count"] == len(failed_jobs["jobs"]) and
                     {j["id"] for j in failed_jobs["jobs"] if j["conclusion"] == "failure"} == {148093514854, 148093678020} and
                     all(j["conclusion"] in ("failure", "skipped") for j in failed_jobs["jobs"]), "repair predecessor jobs")
        repair_log = form_log(148093514854)
        require_form("SOLQARYN PROJECT SCOPE GATE OK" in repair_log and
                     "the response contains terminal escape sequences" in repair_log and
                     "148083479908/logs" in repair_log, "repair predecessor cause")

    form_path = "frontend/e2e/qa-functional-interactions.qa.ts"
    form_title = "test('QA-UI-01 lote 11: alta y edición de producto con existencia persistida',"
    old_source = subprocess.check_output(["git", "show", lote11_form_base + ":" + form_path], text=True)
    new_source = Path(form_path).read_text(encoding="utf-8")
    require_form(old_source.count(form_title) == new_source.count(form_title) == 1, "test identity")
    require_form(old_source.split(form_title)[0] == new_source.split(form_title)[0], "previous cases changed")
    require_form(json.loads(form_api("branches/qa"))["commit"]["sha"] == head, "current head")
    prior = json.loads(form_api("actions/runs/48239680205"))
    require_form(prior["head_sha"] == lote11_form_base and prior["head_branch"] == "qa" and
                 prior["status"] == "completed" and prior["conclusion"] == "failure" and
                 prior["run_attempt"] == 1, "prior run")
    prior_jobs = json.loads(form_api("actions/runs/48239680205/jobs?per_page=100"))
    require_form(prior_jobs["total_count"] == len(prior_jobs["jobs"]), "complete job list")
    jobs = {j["id"]: j for j in prior_jobs["jobs"]}
    approved = {148083372092, 148083479960, 148083479986, 148083480146, 148083480312}
    failed_groups = {148083479908, 148083479964, 148083479976, 148083480003}
    require_form(all(jobs.get(i, {}).get("conclusion") == "success" for i in approved), "prior CI and smoke")
    require_form({i for i, j in jobs.items() if j["conclusion"] == "failure"} ==
                 failed_groups | {148092275684}, "unexpected failed job")
    require_form(all(j["status"] == "completed" for j in jobs.values()), "unfinished jobs")
    for job_id in sorted(failed_groups):
        require_form(jobs[job_id]["name"].startswith("sweep / Rutas y tema - "), "prior group identity")
        prior_log = form_log(job_id)
        require_form("148 passed (" in prior_log and "1 failed" in prior_log and
                     "Expected: 403" in prior_log and "Received: 400" in prior_log and
                     "5771 |" in prior_log and
                     "QA-UI-01 lote 11: alta y edición de producto con existencia persistida" in prior_log and
                     sum("✘" in line for line in prior_log.splitlines()) == 1,
                     "unexpected prior browser result " + str(job_id))
    print("QA_LOTE11_FORM_EQUIVALENCE=PASS prior=48239680205 cases=592 ci=YES smoke=YES")
# QA-FN-04 P3: exact backend-only changeset, verified by a required dedicated job.
p3_base = "1fd9fc3882f34564b488ffae2cac5f68ad381b74"
p3_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p3-backend.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "backend/src/Application/Interfaces/ICuentaContableRepository.cs",
    "backend/src/Application/Services/CuentaContableService.cs",
    "backend/src/Infrastructure/Repositories/CuentaContableRepository.cs",
}
p3_backend = before == p3_base and set(changed) == p3_files
if before == p3_base and ".github/workflows/qa-fn04-p3-backend.yml" in changed and not p3_backend:
    raise SystemExit("Unexpected QA-FN-04 P3 changeset")
if p3_backend:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p3_base:
        raise SystemExit("QA-FN-04 P3 unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    prior = "d6bbe554b27582f018a4329d5c17d0571c7dfa52"
    unchanged = ["frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"]
    subprocess.check_call(["git", "diff", "--exit-code", prior, head, "--", *unchanged])
    def p3_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p3_api("actions/runs/50968416970")
    if (old["head_sha"], old["head_branch"], old["status"]) != (prior, "qa", "completed"):
        raise SystemExit("QA-FN-04 P3 previous CI identity mismatch")
    approved = {157349157029, 157349157090, 157349156999, 157349157045, 157349157033}
    runs = p3_api("actions/runs/50968416970/jobs?per_page=100")
    if runs["total_count"] != len(runs["jobs"]) or not approved <= {
        j["id"] for j in runs["jobs"] if j["conclusion"] == "success"
    }:
        raise SystemExit("QA-FN-04 P3 missing frontend or sweeps evidence")
    infra = p3_api("actions/runs/50978861873")
    if (infra["head_sha"], infra["head_branch"], infra["status"], infra["conclusion"]) != (
        "70ff65fe06114ae3d34f63048c4a9638b23eb4e9", "qa", "completed", "success"
    ):
        raise SystemExit("QA-FN-04 P3 missing Hostinger QA evidence")
    print("QA_FN04_P3_CAUSAL=PASS frontend=50968416970 hostinger=50978861873")
# QA-FN-04 P4: exact backend-only changeset, verified by a required dedicated job.
p4_base = "3704a3d9bf1026386d0cc43cf18c8a711c408491"
p4_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p4-cruces-aislados.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "backend/src/Infrastructure/Services/AsientoContableWriter.cs",
}
p4_backend = before == p4_base and set(changed) == p4_files
if before == p4_base and ".github/workflows/qa-fn04-p4-cruces-aislados.yml" in changed and not p4_backend:
    raise SystemExit("Unexpected QA-FN-04 P4 changeset")
if p4_backend:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p4_base:
        raise SystemExit("QA-FN-04 P4 unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    prior = "d6bbe554b27582f018a4329d5c17d0571c7dfa52"
    unchanged = ["frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"]
    subprocess.check_call(["git", "diff", "--exit-code", prior, head, "--", *unchanged])
    def p4_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p4_api("actions/runs/50968416970")
    if (old["head_sha"], old["head_branch"], old["status"]) != (prior, "qa", "completed"):
        raise SystemExit("QA-FN-04 P4 previous CI identity mismatch")
    approved = {157349157029, 157349157090, 157349156999, 157349157045, 157349157033}
    runs = p4_api("actions/runs/50968416970/jobs?per_page=100")
    if runs["total_count"] != len(runs["jobs"]) or not approved <= {
        j["id"] for j in runs["jobs"] if j["conclusion"] == "success"
    }:
        raise SystemExit("QA-FN-04 P4 missing frontend or sweeps evidence")
    infra = p4_api("actions/runs/50978861873")
    if (infra["head_sha"], infra["head_branch"], infra["status"], infra["conclusion"]) != (
        "70ff65fe06114ae3d34f63048c4a9638b23eb4e9", "qa", "completed", "success"
    ):
        raise SystemExit("QA-FN-04 P4 missing Hostinger QA evidence")
    print("QA_FN04_P4_CAUSAL=PASS frontend=50968416970 hostinger=50978861873")
# QA-FN-04 P4 REV: exact backend-only changeset, verified by a required dedicated job.
p4_rev_base = "3b67147484f18e4b8b4037ea2f9820e39562a882"
p4_rev_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p4-reversion-unica.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "backend/src/API/Controllers/AsientosContablesController.cs",
    "backend/src/Application/DTOs/Contabilidad/AsientoContableDtos.cs",
    "backend/src/Infrastructure/Services/AsientoContableWriter.cs",
}
p4_rev_backend = before == p4_rev_base and set(changed) == p4_rev_files
if before == p4_rev_base and ".github/workflows/qa-fn04-p4-reversion-unica.yml" in changed and not p4_rev_backend:
    raise SystemExit("Unexpected QA-FN-04 P4 REV changeset")
if p4_rev_backend:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p4_rev_base:
        raise SystemExit("QA-FN-04 P4 REV unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    prior = "d6bbe554b27582f018a4329d5c17d0571c7dfa52"
    unchanged = ["frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"]
    subprocess.check_call(["git", "diff", "--exit-code", prior, head, "--", *unchanged])
    def p4_rev_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p4_rev_api("actions/runs/50968416970")
    if (old["head_sha"], old["head_branch"], old["status"]) != (prior, "qa", "completed"):
        raise SystemExit("QA-FN-04 P4 REV previous CI identity mismatch")
    approved = {157349157029, 157349157090, 157349156999, 157349157045, 157349157033}
    runs = p4_rev_api("actions/runs/50968416970/jobs?per_page=100")
    if runs["total_count"] != len(runs["jobs"]) or not approved <= {
        j["id"] for j in runs["jobs"] if j["conclusion"] == "success"
    }:
        raise SystemExit("QA-FN-04 P4 REV missing frontend or sweeps evidence")
    infra = p4_rev_api("actions/runs/50978861873")
    if (infra["head_sha"], infra["head_branch"], infra["status"], infra["conclusion"]) != (
        "70ff65fe06114ae3d34f63048c4a9638b23eb4e9", "qa", "completed", "success"
    ):
        raise SystemExit("QA-FN-04 P4 REV missing Hostinger QA evidence")
    print("QA_FN04_P4_REV_CAUSAL=PASS frontend=50968416970 hostinger=50978861873")
# QA-FN-04 P5 flujo: exact backend-only changeset, verified by a required dedicated job.
p5_flow_base = "70eebe11a3f7e63205fca4938053c9f698bf0379"
p5_flow_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p5-auxiliares-aislados.yml",
    ".github/workflows/qa-fn04-p5-flujo-backend.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "backend/src/Infrastructure/Services/EstadoFinancieroService.cs",
}
p5_flow_backend = before == p5_flow_base and set(changed) == p5_flow_files
if before == p5_flow_base and ".github/workflows/qa-fn04-p5-flujo-backend.yml" in changed and not p5_flow_backend:
    raise SystemExit("Unexpected QA-FN-04 P5 flujo changeset")
if p5_flow_backend:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p5_flow_base:
        raise SystemExit("QA-FN-04 P5 flujo unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    prior = "d6bbe554b27582f018a4329d5c17d0571c7dfa52"
    unchanged = ["frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"]
    subprocess.check_call(["git", "diff", "--exit-code", prior, head, "--", *unchanged])
    def p5_flow_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p5_flow_api("actions/runs/50968416970")
    if (old["head_sha"], old["head_branch"], old["status"]) != (prior, "qa", "completed"):
        raise SystemExit("QA-FN-04 P5 flujo previous CI identity mismatch")
    approved = {157349157029, 157349157090, 157349156999, 157349157045, 157349157033}
    runs = p5_flow_api("actions/runs/50968416970/jobs?per_page=100")
    if runs["total_count"] != len(runs["jobs"]) or not approved <= {
        j["id"] for j in runs["jobs"] if j["conclusion"] == "success"
    }:
        raise SystemExit("QA-FN-04 P5 flujo missing frontend or sweeps evidence")
    infra = p5_flow_api("actions/runs/50978861873")
    if (infra["head_sha"], infra["head_branch"], infra["status"], infra["conclusion"]) != (
        "70ff65fe06114ae3d34f63048c4a9638b23eb4e9", "qa", "completed", "success"
    ):
        raise SystemExit("QA-FN-04 P5 flujo missing Hostinger QA evidence")
    print("QA_FN04_P5_FLOW_CAUSAL=PASS frontend=50968416970 hostinger=50978861873")
# QA-FN-04 P6: cierre dirigido para el cambio exacto y sus dos superficies.
p6_profit_base = "4322deb39bd4d7f5936f8a7fd3fa4b830e1e2d5a"
p6_profit_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p6-rentabilidad.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    "CHANGELOG_AI.md",
    "backend/src/Infrastructure/Services/RentabilidadVentasService.cs",
    "backend/tests/Solqaryn.Tests/Infrastructure/Services/RentabilidadVentasServiceTests.cs",
    "frontend/src/app/features/rentabilidad/filtros/rentabilidad-filtros.component.spec.ts",
    "frontend/src/app/features/rentabilidad/filtros/rentabilidad-filtros.component.ts",
}
p6_profit = before == p6_profit_base and set(changed) == p6_profit_files
if p6_profit:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p6_profit_base:
        raise SystemExit("QA-FN-04 P6 unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    prior = "d6bbe554b27582f018a4329d5c17d0571c7dfa52"
    unchanged = ["frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"]
    scoped_front = {
        "frontend/src/app/features/rentabilidad/filtros/rentabilidad-filtros.component.spec.ts",
        "frontend/src/app/features/rentabilidad/filtros/rentabilidad-filtros.component.ts",
    }
    actual_front = set(subprocess.check_output(
        ["git", "diff", "--name-only", prior, head, "--", *unchanged], text=True).splitlines())
    if actual_front != scoped_front:
        raise SystemExit("QA-FN-04 P6 unexpected frontend or infrastructure delta")
    def p6_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p6_api("actions/runs/50968416970")
    if (old["head_sha"], old["head_branch"], old["status"]) != (prior, "qa", "completed"):
        raise SystemExit("QA-FN-04 P6 previous CI identity mismatch")
    approved = {157349157029, 157349157090, 157349156999, 157349157045, 157349157033}
    jobs = p6_api("actions/runs/50968416970/jobs?per_page=100")
    if jobs["total_count"] != len(jobs["jobs"]) or not approved <= {
        j["id"] for j in jobs["jobs"] if j["conclusion"] == "success"
    }:
        raise SystemExit("QA-FN-04 P6 missing approved sweeps")
    infra = p6_api("actions/runs/50978861873")
    if (infra["head_sha"], infra["head_branch"], infra["status"], infra["conclusion"]) != (
        "70ff65fe06114ae3d34f63048c4a9638b23eb4e9", "qa", "completed", "success"
    ):
        raise SystemExit("QA-FN-04 P6 missing Hostinger QA evidence")
# P6 retry: solo las comprobaciones que quedaron pendientes, sobre árbol aplicativo idéntico.
p6_retry_base = "08d66ab3af7debd0499c359411ddbba1f395ef19"
p6_retry_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-fn04-p6-browser-retry.yml",
    ".github/workflows/qa-fn04-p6-documentos-aislados.yml",
    ".github/workflows/qa-ui01-cierre-unico.yml",
}
p6_retry = before == p6_retry_base and set(changed) == p6_retry_files
if p6_retry:
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != p6_retry_base:
        raise SystemExit("QA-FN-04 P6 retry unexpected parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    app = "56adf296b7a44c84c39b23bc5dd9e8703f67db5d"
    subprocess.check_call(["git", "diff", "--exit-code", app, head, "--",
        "backend", "frontend", "scripts", "render.yaml", ".github/workflows/qa-responsive-audit.yml"])
    def p6_retry_api(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    old = p6_retry_api("actions/runs/51090493610")
    if (old["head_sha"], old["head_branch"], old["status"], old["run_attempt"]) != (app, "qa", "completed", 1):
        raise SystemExit("QA-FN-04 P6 retry previous CI identity mismatch")
    jobs = {j["id"]: j for j in p6_retry_api("actions/runs/51090493610/jobs?per_page=100")["jobs"]}
    for ident in (157758943622, 157759304921, 157759305107):
        if jobs[ident]["conclusion"] != "success":
            raise SystemExit("QA-FN-04 P6 retry previous job not approved")
    fifo = jobs[157759304792]
    steps = {s["name"]: s["conclusion"] for s in fifo["steps"]}
    for name in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
                 "Contratos existentes de rentabilidad","Pruebas backend no integradas","Conciliar importes en API y MySQL"):
        if steps.get(name) != "success":
            raise SystemExit("QA-FN-04 P6 retry previous FIFO evidence incomplete")
    if steps.get("Probar solo rentabilidad en Chromium") != "failure":
        raise SystemExit("QA-FN-04 P6 retry browser was not the isolated failure")
# Recuperación causal del barrido de homologación: sólo casos fallidos.
homologacion_base = "f87139b5f4a52a9db2d589b3a411a6b4889d9116"
homologacion_files = [".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-vercel-predeploy.yml","CHANGELOG_AI.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/styles.scss"]
homologacion_retry = before == homologacion_base and set(changed) == set(homologacion_files)
homologacion_matrix = []
homologacion_casos = {}
if before == homologacion_base and ".github/workflows/qa-responsive-audit.yml" in changed and not homologacion_retry:
    raise SystemExit("Unexpected homologation recovery scope")
if homologacion_retry:
    import re
    if subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip() != homologacion_base:
        raise SystemExit("Unexpected homologation recovery parent")
    subprocess.check_call(["git", "diff", "--check", before, head])
    subprocess.check_call(["git", "diff", "--exit-code", before, head, "--", "backend", "frontend/src/app", "frontend/package.json", "frontend/package-lock.json", "scripts", "render.yaml"])
    def hapi(path):
        return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True))
    prior = hapi("actions/runs/51828377005")
    if (prior["head_sha"], prior["head_branch"], prior["status"], prior["conclusion"], prior["run_attempt"]) != (homologacion_base, "qa", "completed", "failure", 1):
        raise SystemExit("Original sweep evidence unavailable")
    joblist = hapi("actions/runs/51828377005/jobs?per_page=100")
    if joblist["total_count"] != len(joblist["jobs"]):
        raise SystemExit("Incomplete evidence")
    jobs = {j["id"]: j for j in joblist["jobs"]}
    for jid in (160231357056, 160231357139, 160231357144, 160231357187):
        if jobs[jid]["conclusion"] != "success":
            raise SystemExit("Prior directed control not approved")
    variant = "QA-UI-01 lote 11: variantes directas, identidad y edición con existencia conservada"
    almacen = "QA-UI-01 funcional: almacén, confirmación, persistencia, filtros y cancelación"
    widths = {160232278515:"320,360,375,390",160232278457:"412,414,430,480",160232278506:"768,1024,1280,1440",160232278508:"1920,2048,2400,2560"}
    for jid, grupo in widths.items():
        job = jobs[jid]
        if job["name"] != "sweep / Rutas y tema - " + grupo or job["status"] != "completed":
            raise SystemExit("Original sweep job mismatch")
        if job["conclusion"] == "success":
            continue
        if job["conclusion"] != "failure" or [s["name"] for s in job["steps"] if s["conclusion"]=="failure"] != ["Ejecutar el barrido sin depender de Vercel"]:
            raise SystemExit("Unexpected original sweep failure")
        log = subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"], text=True)
        log = re.sub(r"\x1b\[[0-9;]*m", "", log)
        matches = list(re.finditer(r"\b(\d+) failed\s*\n(.*?)\b(\d+) passed \(", log, re.S))
        if len(matches) != 1:
            raise SystemExit("Unverifiable original sweep result")
        failed, report, passed = matches[0].groups()
        names = re.findall(r"e2e/qa-functional-interactions\.qa\.ts:\d+:\d+ › (.*?)\s*(?:\n|$)", report)
        if int(failed)+int(passed) != 153 or len(names) != int(failed) or not set(names) <= {variant, almacen} or len(names)!=len(set(names)):
            raise SystemExit("Unexpected failed cases or count")
        # Every viewport route traversal must already be green; only individual functional cases are recovered.
        for width in grupo.split(","):
            if not re.search(r"✓\s+\d+ e2e/responsive-global\.spec\.ts:\d+:\d+ › .*› "+width+r"x\d+ recorre todas las rutas reales", log):
                raise SystemExit("Viewport coverage not proved: "+width)
        homologacion_matrix.append(grupo)
        homologacion_casos[grupo] = names
    if not homologacion_matrix:
        raise SystemExit("No failed cases to recover")
    print("QA_HOMOLOGACION_RECUPERACION_EVIDENCIA=PASS")

# Configuración QA: recuperación causal de las únicas pruebas no aprobadas.
configuracion_base = "fa3e5612e504ee70ec4672b6c579c70a04c97e51"
configuracion_parent = "2fc1cb6cf13c4a505040f36aa743b3bc26ca2d2f"
configuracion_tests = ["backend/tests/Solqaryn.Tests/N61FEmpresaSecurityAuditTests.cs","backend/tests/Solqaryn.Tests/N61GTenantEmpresaRegressionTests.cs","backend/tests/Solqaryn.Tests/Priority3AuthorizationSurfaceTests.cs"]
configuracion_files = set([".github/qa/qa-configuracion-recuperacion/N61FEmpresaSecurityAuditTests.cs.txt",".github/qa/qa-configuracion-recuperacion/N61GTenantEmpresaRegressionTests.cs.txt",".github/qa/qa-configuracion-recuperacion/Priority3AuthorizationSurfaceTests.cs.txt",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-configuracion-recuperacion-dirigida.yml",".github/workflows/qa-live-certification.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-vercel-predeploy.yml","CHANGELOG_AI.md","backend/tests/Solqaryn.Tests/N61FEmpresaSecurityAuditTests.cs","backend/tests/Solqaryn.Tests/N61GTenantEmpresaRegressionTests.cs","backend/tests/Solqaryn.Tests/Priority3AuthorizationSurfaceTests.cs"])
configuracion_causal = before == configuracion_parent and set(changed) == configuracion_files
if before == configuracion_parent and not configuracion_causal:
    raise SystemExit("Unexpected QA configuration closure changes")
if configuracion_causal:
    import re
    def config_require(ok,label):
        if not ok:
            raise SystemExit("QA_CONFIGURATION_CAUSAL_BLOCKED: " + label)
    def config_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    def config_log(job):
        return re.sub(r"\x1b\[[0-9;]*m","",subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(job)+"/logs"],text=True))
    config_require(subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==configuracion_parent,"parent")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",configuracion_base,head,"--","backend/src","backend/tools","backend/ops","frontend","scripts","render.yaml","ops"])
    for path in configuracion_tests:
        overlay=".github/qa/qa-configuracion-recuperacion/"+Path(path).name+".txt"
        config_require(Path(path).read_bytes()==subprocess.check_output(["git","show",configuracion_parent+":"+overlay]),"test does not match reviewed overlay: "+path)
        if "Priority3Authorization" not in path:
            config_require(Path(path).read_bytes()==subprocess.check_output(["git","show","22721ee2cae4f57bdafafd6e5db7981d381f8416:"+overlay]),"audit test evidence not preserved")
    config_require(set(subprocess.check_output(["git","diff","--name-only",configuracion_base,head,"--","backend"],text=True).splitlines())==set(configuracion_tests),"backend differences")
    def config_run(runid,sha,conclusion):
        r=config_api(f"actions/runs/{runid}")
        config_require((r["head_branch"],r["head_sha"],r["status"],r["conclusion"],r["run_attempt"])==("qa",sha,"completed",conclusion,1),"run "+str(runid))
    config_run(51851575666,configuracion_base,"failure")
    for jid in (160305442803,160305577394,160305577441,160305577562):
        j=config_api(f"actions/jobs/{jid}")
        config_require(j["run_id"]==51851575666 and j["conclusion"]=="success","prior job "+str(jid))
    bad=config_api("actions/jobs/160305577535")
    config_require(bad["run_id"]==51851575666 and bad["conclusion"]=="failure" and len([s for s in bad["steps"] if s["conclusion"]=="failure"])==1 and "dotnet test" in [s["name"] for s in bad["steps"] if s["conclusion"]=="failure"][0],"backend original failure")
    original=config_log(160305577535)
    config_require(re.search(r"Failed!\s*- Failed:\s*5, Passed:\s*3068, Skipped:\s*0, Total:\s*3073",original)!=None,"original test count")
    names=re.findall(r"^.*?\sFailed (Solqaryn\.Tests\.[^\r\n]+?)\s+\[",original,re.M)
    expected_names=[
        "Solqaryn.Tests.N61FEmpresaSecurityAuditTests.CambiarEstadoAsync_AuditsTheExactStatePermission(targetState: True, expectedAction: Activar)",
        "Solqaryn.Tests.N61FEmpresaSecurityAuditTests.CambiarEstadoAsync_AuditsTheExactStatePermission(targetState: False, expectedAction: Desactivar)",
        "Solqaryn.Tests.N61FEmpresaSecurityAuditTests.CreateAsync_AuditsSuccessfulEmpresaMutation",
        "Solqaryn.Tests.N61GTenantEmpresaRegressionTests.Application_Service_Mutates_And_Audits",
        "Solqaryn.Tests.Priority3AuthorizationSurfaceTests.EveryControllerEndpointHasExplicitAuthorizationIntent"]
    config_require(sorted(names)==sorted(expected_names),"original failed cases")
    config_run(51852449779,"22721ee2cae4f57bdafafd6e5db7981d381f8416","failure")
    first=config_log(160308237861)
    config_require(re.search(r"Failed!\s*- Failed:\s*1, Passed:\s*37, Skipped:\s*0, Total:\s*38",first)!=None and "Unexpected anonymous endpoint outside the reviewed allowlist: Solqaryn.API.Controllers.TiendaDireccionController.EntradaPrivada" in first,"first recovery evidence")
    config_run(51852808087,"a74a1e3044dfb1bb6e6bd002c3d3ebc7f7fb3719","success")
    final=config_api("actions/jobs/160309382228")
    config_require(final["run_id"]==51852808087 and final["conclusion"]=="success","authorization recovery")
    config_require(re.search(r"Passed!\s*- Failed:\s*0, Passed:\s*10, Skipped:\s*0, Total:\s*10",config_log(160309382228))!=None,"authorization test count")
    # Causal recovery of the three historical isolated browser/API/MySQL controls.
    for rid,sha,jobname in (
        (51853880897,"2fc1cb6cf13c4a505040f36aa743b3bc26ca2d2f","Caja y movimiento idempotente"),
        (51853430362,"b1ccd5a14455534c20134b464ad110c3db103616","Correo empresa secuencia suscripción"),
        (51853430314,"b1ccd5a14455534c20134b464ad110c3db103616","Exportación de clientes")):
        config_run(rid,sha,"success")
        jobs=config_api(f"actions/runs/{rid}/jobs?per_page=100")
        config_require(jobs["total_count"]==len(jobs["jobs"]),"incomplete isolated controls")
        verified=[j for j in jobs["jobs"] if j["name"]==jobname]
        config_require(len(verified)==1 and verified[0]["conclusion"]=="success" and any(step["name"]=="Recorrido Chromium/API/MySQL real" and step["conclusion"]=="success" for step in verified[0]["steps"]),"isolated browser "+jobname)
        config_require(any(j["name"]=="required-closure" and j["conclusion"]=="success" for j in jobs["jobs"]),"isolated closure "+jobname)
    print("QA_CONFIGURATION_CAUSAL_EQUIVALENCE=PASS prior=51851575666 targeted=51852449779,51852808087")
# Corrección de identidad y presentación: preserva los controles históricos del SHA certificado.
favicon_base = "45f8093ae2cf70c4fb2d4d3327c80b583dba2b5d"
favicon_certified = "554cecae72c9a01fe556f78f15d82fe23a28b762"
favicon_files = {".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-favicon-dirigido.yml", ".github/workflows/qa-ui01-cierre-unico.yml", ".github/workflows/qa-vercel-predeploy.yml", "CHANGELOG_AI.md", "frontend/e2e/qa-configuracion-tarjetas-aislamiento.spec.ts", "frontend/public-qa/test/public-browser.cjs", "frontend/src/app/app-shell-entrada.spec.ts", "frontend/src/app/app.component.ts", "frontend/src/app/core/ui/identity-favicon.spec.ts", "frontend/src/app/core/ui/identity-favicon.ts", "frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts", "frontend/src/app/features/storefront/storefront-header.component.scss", "frontend/src/app/features/storefront/storefront-journey.public-qa.component.ts", "frontend/src/app/services/empresa-identidad.service.spec.ts", "frontend/src/app/services/empresa-identidad.service.ts", "frontend/src/main.public-qa.ts"}
favicon_recovery_base = "b1b610ca58bfcb967c24f453a824c511f876f2d4"
favicon_recovery_files = {'frontend/src/app/features/dashboard/dashboard.component.spec.ts', 'frontend/src/app/features/inventario/costeo-inventario.component.spec.ts', '.github/qa/qa-ui01-cierre-plan.py', '.github/workflows/qa-vercel-predeploy.yml', 'frontend/src/app/features/estados-financieros/estados-financieros.accessibility.spec.ts', 'frontend/src/app/features/reportes-inventario/valorizacion/valorizacion.component.spec.ts', 'frontend/src/app/features/ordenes-compra/qa-purchase-editor-recovery.spec.ts', 'frontend/src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts', 'CHANGELOG_AI.md', 'frontend/src/app/services/suscripcion-saas.service.spec.ts', '.github/workflows/qa-favicon-dirigido.yml'}
favicon_recovery = before == favicon_recovery_base and set(changed) == favicon_recovery_files
favicon_circle_base = "0f90cb47f4ab9acf98b55609edf8b831621c4516"
favicon_circle_files = {'frontend/src/app/features/storefront/storefront-header.component.ts', '.github/workflows/qa-favicon-dirigido.yml', 'frontend/src/app/core/ui/identity-favicon.spec.ts', 'frontend/src/app/core/ui/identity-favicon.ts', 'frontend/src/app/features/storefront/storefront-header.component.html', 'frontend/src/app/features/storefront/storefront-header.component.scss', 'frontend/public-qa/test/brand-home-browser.cjs', 'CHANGELOG_AI.md', 'frontend/e2e/qa-configuracion-tarjetas-aislamiento.spec.ts', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/public-qa/test/public-browser.cjs', '.github/workflows/qa-vercel-predeploy.yml'}
favicon_circle_repair_base = "6d1e815fef78eb81b3ac1a4a50a99b27a1767bc4"
favicon_circle_repair_files = {'.github/workflows/qa-vercel-predeploy.yml', '.github/qa/qa-ui01-cierre-plan.py', 'CHANGELOG_AI.md', '.github/workflows/qa-favicon-dirigido.yml'}
favicon_circle_repair = before == favicon_circle_repair_base and set(changed) == favicon_circle_repair_files
favicon_circle_theme_base = "f903d9dfd570b80421aecb4dfaa8982e29325575"
favicon_circle_theme_files = {'.github/workflows/qa-vercel-predeploy.yml', '.github/workflows/qa-favicon-dirigido.yml', 'frontend/src/app/features/storefront/storefront-header.component.scss', '.github/qa/qa-ui01-cierre-plan.py'}
favicon_circle_theme = before == favicon_circle_theme_base and set(changed) == favicon_circle_theme_files
favicon_fill_base = "51e0f49ff2208049c978ea8ebddefd8e2acd96f6"
favicon_fill_files = {'frontend/src/app/core/ui/identity-favicon.ts', 'frontend/public-qa/test/public-browser.cjs', 'CHANGELOG_AI.md', '.github/workflows/qa-favicon-dirigido.yml', '.github/workflows/qa-vercel-predeploy.yml', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/src/app/core/ui/identity-favicon.spec.ts'}
favicon_fill = before == favicon_fill_base and set(changed) == favicon_fill_files
favicon_circle = (before == favicon_circle_base and set(changed) == favicon_circle_files) or favicon_circle_repair or favicon_circle_theme or favicon_fill
favicon_causal = (before == favicon_base and set(changed) == favicon_files) or favicon_recovery or favicon_circle
if favicon_causal:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA favicon parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",favicon_certified,favicon_base,"--","frontend","backend","scripts","render.yaml"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml"])
    def favicon_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    if favicon_recovery:
        if subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip()!=favicon_base:
            raise SystemExit("QA favicon recovery chain mismatch")
        original=set(subprocess.check_output(["git","diff","--name-only",favicon_base,before],text=True).splitlines())
        if original!=favicon_files:
            raise SystemExit("QA favicon original scope mismatch")
        runtime_changes=subprocess.check_output(["git","diff","--name-only",before,head,"--","frontend"],text=True).splitlines()
        if not runtime_changes or any(not f.endswith(".spec.ts") for f in runtime_changes):
            raise SystemExit("QA favicon recovery changed runtime")
        run=favicon_api("actions/runs/51864012370")
        job=favicon_api("actions/jobs/160345463847")
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","failure",1,51864012370,"failure"):
            raise SystemExit("QA favicon recovery evidence mismatch")
        failed=[step["name"] for step in job["steps"] if step["conclusion"]=="failure"]
        if failed!=["Calidad, seguridad y revalidacion unitaria"]:
            raise SystemExit("QA favicon recovery unexpected failure")
        print("QA_FAVICON_UNIT_RECOVERY=PASS")
    if favicon_circle:
        if favicon_fill:
            for rid in (51866114257,51866114197):
                run=favicon_api("actions/runs/"+str(rid))
                if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",before,"completed","success",1):
                    raise SystemExit("QA artwork prior evidence mismatch")
            print("QA_FAVICON_ARTWORK_FILL=PASS prior=51866114257 predeploy=51866114197")
        if favicon_circle_theme:
            if subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip()!=favicon_circle_repair_base:
                raise SystemExit("QA circle theme chain mismatch")
            prev=set(subprocess.check_output(["git","diff","--name-only",favicon_circle_repair_base,before],text=True).splitlines())
            if prev!=favicon_circle_repair_files:
                raise SystemExit("QA circle theme predecessor scope mismatch")
            run=favicon_api("actions/runs/51865895643")
            job=favicon_api("actions/jobs/160351581603")
            if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","failure",1,51865895643,"failure"):
                raise SystemExit("QA circle theme prior failure mismatch")
            if [step["name"] for step in job["steps"] if step["conclusion"]=="failure"]!=["Calidad, seguridad y revalidacion unitaria"]:
                raise SystemExit("QA circle theme unexpected error")
        if favicon_circle_repair:
            if subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip()!=favicon_circle_base:
                raise SystemExit("QA circle recovery chain mismatch")
            original=set(subprocess.check_output(["git","diff","--name-only",favicon_circle_base,before],text=True).splitlines())
            if original!=favicon_circle_files:
                raise SystemExit("QA circle recovery scope mismatch")
            subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend","backend","scripts","render.yaml"])
            run=favicon_api("actions/runs/51865724388")
            if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",before,"completed","failure",1):
                raise SystemExit("QA circle prior scope failure mismatch")
        subprocess.check_call(["git","diff","--exit-code",favicon_certified,before,"--","backend","scripts","render.yaml",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
        for rid in (51864382404,51864382130):
            run=favicon_api("actions/runs/"+str(rid))
            if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",favicon_circle_base,"completed","success",1):
                raise SystemExit("QA circular refinement prior evidence mismatch")
        print("QA_FAVICON_CIRCLE_REFINEMENT=PASS prior=51864382404 predeploy=51864382130")
    for rid,sha in ((51854615547,favicon_certified),(51854615193,favicon_certified),(51859978565,"1b92b9ba6e504b449bd791e044696cd7dd903ea7")):
        run=favicon_api("actions/runs/"+str(rid))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",sha,"completed","success",1):
            raise SystemExit("QA favicon prior evidence mismatch")
    jobs=favicon_api("actions/runs/51854615547/jobs?per_page=100")
    expected={160315586605,160315586616,160315586650,160315586709,160326189899,160315395350,160315210253}
    if expected != {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success" and j["id"] in expected}:
        raise SystemExit("QA favicon prior coverage incomplete")
    print("QA_FAVICON_CAUSAL_EQUIVALENCE=PASS prior=51854615547 predeploy=51854615193 audit=51859978565")
ux05_parent = "0b2a4d0f951ad38c6a2b9e807c25b5e510d0a974"
ux05_certified = "457eb65eae8b15ca339987814bbfb93854b8ebc1"
ux05_files = {'frontend/public-qa/test/brand-cards-p4-browser.cjs', 'CHANGELOG_AI.md', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/src/app/features/configuracion/suscripcion-saas-card.component.spec.ts', 'frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts', '.github/workflows/qa-ui01-cierre-unico.yml', 'frontend/public-qa/test/public-browser.cjs', 'frontend/src/styles/_institutional-controls.scss', 'frontend/e2e/qa-ux05-actions.spec.ts', '.github/workflows/qa-vercel-predeploy.yml', '.github/workflows/qa-ux05-directed.yml'}
ux05_touch_parent = "18677b4cf2ade6d6214cf214c67488ebfc22f21f"
ux05_touch_files = {'frontend/src/app/core/ui/action-touch-feedback.spec.ts', 'frontend/e2e/qa-ux05-actions.spec.ts', 'frontend/public-qa/test/brand-cards-p4-browser.cjs', 'frontend/src/main.ts', 'frontend/src/styles/_institutional-controls.scss', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/src/app/core/ui/action-touch-feedback.ts', 'frontend/src/main.public-qa.ts', '.github/workflows/qa-vercel-predeploy.yml', '.github/workflows/qa-ux04-config-transiciones.yml', '.github/workflows/qa-ux05-directed.yml', 'CHANGELOG_AI.md'}
ux05_touch_retry = before == ux05_touch_parent and set(changed) == ux05_touch_files
ux05_motion_parent = "9ae611c6e7cfba4837f2c2f5d6fb5b3de4c61bdb"
ux05_motion_files = {'.github/workflows/qa-vercel-predeploy.yml', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/src/styles/_institutional-controls.scss', 'frontend/public-qa/test/brand-cards-p4-browser.cjs', 'frontend/e2e/qa-ux05-actions.spec.ts', '.github/workflows/qa-ux05-directed.yml', 'CHANGELOG_AI.md'}
ux05_motion_retry = before == ux05_motion_parent and set(changed) == ux05_motion_files
ux05_causal = (before == ux05_parent and set(changed) == ux05_files) or ux05_touch_retry or ux05_motion_retry
if ux05_causal:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA UX05 parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",ux05_certified,ux05_parent,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    if ux05_touch_retry or ux05_motion_retry:
        if subprocess.check_output(["git","rev-parse",ux05_touch_parent+"^"],text=True).strip()!=ux05_parent:
            raise SystemExit("QA UX05 recovery chain mismatch")
        origin=set(subprocess.check_output(["git","diff","--name-only",ux05_parent,ux05_touch_parent],text=True).splitlines())
        if origin!=ux05_files:
            raise SystemExit("QA UX05 original scope mismatch")
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51869791173"],text=True))
        job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160364190927"],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",ux05_touch_parent,"completed","failure",1,51869791173,"failure"):
            raise SystemExit("QA UX05 recovery evidence mismatch")
        failed=[step["name"] for step in job["steps"] if step["conclusion"]=="failure"]
        passed={step["name"] for step in job["steps"] if step["conclusion"]=="success"}
        if failed!=["Chromium de acciones, identidad, tarjetas y las tres direcciones"] or not {"Calidad, seguridad y revalidacion unitaria","Compilar y empaquetar ambos frontend","Alcance del ajuste exacto"}<=passed:
            raise SystemExit("QA UX05 unexpected failure or prior coverage")
        log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160364190927/logs"],text=True)
        if not all(x in log for x in ["QA_UX05_PUBLIC_ACTION=PASS","BRAND_P4_RESPONSIVE_CELLS 576","BRAND_P4_TOUCH_PASS","P3_JOURNEY_CHROMIUM=PASS","7 passed","1 failed","UX-05: pulsación táctil y cancelación sin activar el enlace","Expected: 0.985","Received: 1"]):
            raise SystemExit("QA UX05 prior Chromium evidence incomplete")
        prior_jobs=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51869791173/jobs?per_page=100"],text=True))
        if any(j["name"].startswith("sweep /") and j["conclusion"]!="skipped" for j in prior_jobs["jobs"]):
            raise SystemExit("QA UX05 unexpected previous sweep")
        print("QA_UX05_TOUCH_RECOVERY=PASS prior=51869791173 job=160364190927")
    if ux05_motion_retry:
        if subprocess.check_output(["git","rev-parse",before+"^"],text=True).strip()!=ux05_touch_parent:
            raise SystemExit("QA UX05 motion recovery chain mismatch")
        if set(subprocess.check_output(["git","diff","--name-only",ux05_touch_parent,before],text=True).splitlines())!=ux05_touch_files:
            raise SystemExit("QA UX05 touch scope mismatch")
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51871493640"],text=True))
        job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160369689242"],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","failure",1,51871493640,"failure"):
            raise SystemExit("QA UX05 motion prior evidence mismatch")
        failed=[step["name"] for step in job["steps"] if step["conclusion"]=="failure"]
        passed={step["name"] for step in job["steps"] if step["conclusion"]=="success"}
        if failed!=["Chromium de acciones, identidad, tarjetas y las tres direcciones"] or not {"Calidad, seguridad y revalidacion unitaria","Compilar y empaquetar ambos frontend","Alcance del ajuste exacto"}<=passed:
            raise SystemExit("QA UX05 motion prior coverage incomplete")
        log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160369689242/logs"],text=True)
        if not all(x in log for x in ["QA_UX05_TOUCH_UNIT=PASS","QA_UX05_PUBLIC_TOUCH=PASS","BRAND_P4_TOUCH_PASS","BRAND_P4_RESPONSIVE_CELLS 576","1 failed","Expected: 1","Received: 0.998284","expect(await scale(profile)).toBe(1)"]):
            raise SystemExit("QA UX05 reduced motion causal evidence incomplete")
        print("QA_UX05_MOTION_RECOVERY=PASS prior=51871493640 job=160369689242")

    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml"])
    for rid in (51867328519,51867328343):
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/"+str(rid)],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",ux05_certified,"completed","success",1):
            raise SystemExit("QA UX05 prior evidence mismatch")
    print("QA_UX05_CAUSAL_EQUIVALENCE=PASS prior=51867328519 predeploy=51867328343")
ux06_directed_parent = "3d384108552c15e746a5eea6879f7d0188f5cb77"
ux06_directed_files = {'frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.spec.ts', 'frontend/public-qa/test/public-journey-browser.cjs', 'frontend/src/app/features/cotizaciones/cotizaciones.components.ts', 'frontend/src/app/features/preparaciones-pedido-venta/preparacion-lote59-contrato.spec.ts', '.github/workflows/qa-ui01-cierre-unico.yml', '.github/qa/qa-ui01-cierre-plan.py', 'frontend/e2e/qa-ux06-confirmaciones.spec.ts', 'frontend/e2e/solicitudes-compra.spec.ts', 'frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts', 'frontend/src/app/features/preparaciones-pedido-venta/preparaciones-pedido-venta.component.ts', 'frontend/src/app/features/storefront/storefront-cuenta.component.scss', 'frontend/src/app/features/storefront/storefront-cuenta.component.spec.ts', '.github/workflows/qa-ux06-dirigido.yml', 'CHANGELOG_AI.md', 'frontend/src/app/features/storefront/storefront-cuenta.component.html', 'frontend/src/app/features/storefront/storefront-cuenta.component.ts', 'frontend/src/app/features/cotizaciones/cotizacion-detail-acciones.spec.ts'}
ux06_directed_initial = before==ux06_directed_parent and set(changed)==ux06_directed_files
ux06_recovery_parent = "4460feeb2906c31c2ce81e148fd0b5b09e7c583c"
ux06_recovery_files = {".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ux06-dirigido.yml","frontend/src/app/features/storefront/storefront-cuenta.component.ts","frontend/src/app/features/storefront/storefront-cuenta.component.spec.ts","CHANGELOG_AI.md"}
ux06_recovery = before==ux06_recovery_parent and set(changed)==ux06_recovery_files
ux06_platform_parent = "34eec7a106df30b7ab4175298d0e656429a5a1a9"
ux06_platform_files = {".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ux06-dirigido.yml","frontend/src/app/features/plataforma/plataforma.component.ts","frontend/src/app/features/plataforma/plataforma-ux06-confirmaciones.spec.ts","CHANGELOG_AI.md"}
ux06_platform = before==ux06_platform_parent and set(changed)==ux06_platform_files
ux06_directed = ux06_directed_initial or ux06_recovery or ux06_platform
ux06_final_parent = "aa2d4cbe2db906289c77ce3d5381383a1a0d3511"
ux06_final_files = {'.github/qa/qa-ui01-cierre-plan.py', 'docs/evidencias/QA_UX_06_OPERACIONES_2026-12-25.csv', 'docs/evidencias/QA_UX_06_TRAZABILIDAD_PRECIERRE_2026-12-25.md', 'docs/evidencias/QA_UX_06_CONTROLES_2026-12-25.csv', '.github/workflows/qa-ui01-cierre-unico.yml', '.github/workflows/qa-vercel-predeploy.yml', 'CHANGELOG_AI.md'}
ux06_final = before==ux06_final_parent and set(changed)==ux06_final_files
if ux06_directed_initial:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA UX06 parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code","783fb98d4725e58b66c31b8fdd697453b94248a3",before,"--","frontend","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops","frontend/package.json","frontend/package-lock.json"])
    for rid,sha in ((51872054918,"783fb98d4725e58b66c31b8fdd697453b94248a3"),(51872054532,"783fb98d4725e58b66c31b8fdd697453b94248a3"),(51877430570,before)):
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/"+str(rid)],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",sha,"completed","success",1):
            raise SystemExit("QA UX06 prior evidence mismatch")
    print("QA_UX06_DIRECTED_SCOPE=PASS prior=51872054918 predeploy=51872054532 G=51877430570")
if ux06_recovery:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA UX06 recovery parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops","frontend/package.json","frontend/package-lock.json",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51878662914"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160392754807"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","failure",1,51878662914,"failure"):
        raise SystemExit("QA UX06 recovery evidence mismatch")
    failed=[step["name"] for step in job["steps"] if step["conclusion"]=="failure"]
    passed={step["name"] for step in job["steps"] if step["conclusion"]=="success"}
    if failed!=["Chromium de aceptación, rechazo y aislamiento"] or not {"Alcance causal dirigido","Calidad y unitarias de confirmación","Ambos candidatos compilados"}<=passed:
        raise SystemExit("QA UX06 recovery evidence incomplete")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160392754807/logs"],text=True)
    if not all(x in log for x in ["QA_PUBLIC_PACKAGE=PASS","P3_BROWSER_MODE_PASS empresaa","P3_BROWSER_MODE_PASS empresab","waiting for getByRole('dialog', { name: 'Eliminar dirección guardada' }) to be visible"]):
        raise SystemExit("QA UX06 recovery failure not verified")
    print("QA_UX06_RECOVERY_SCOPE=PASS prior=51878662914 job=160392754807")
if ux06_platform:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA UX06 platform parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","scripts","render.yaml","ops","frontend/package.json","frontend/package-lock.json","frontend/src/app/features/storefront","frontend/public-qa",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51879211883"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160394499364"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","success",1,51879211883,"success"):
        raise SystemExit("QA UX06 previous causal evidence mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160394499364/logs"],text=True)
    if not all(x in log for x in ["QA_PUBLIC_PACKAGE=PASS","QA_UX06_PUBLIC_ADDRESS_CONFIRM=PASS","P3_BROWSER_MODE_PASS empresaa","P3_BROWSER_MODE_PASS empresab","1 passed"]):
        raise SystemExit("QA UX06 previous directed evidence incomplete")
    print("QA_UX06_PLATFORM_SCOPE=PASS prior=51879211883 job=160394499364")
if ux06_final:
    import csv
    import hashlib
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA UX06 final parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code","783fb98d4725e58b66c31b8fdd697453b94248a3",head,"--","backend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    for rid,sha in ((51880383233,before),(51880383023,before),(51879211883,"34eec7a106df30b7ab4175298d0e656429a5a1a9"),(51877430570,"3d384108552c15e746a5eea6879f7d0188f5cb77"),(51872054918,"783fb98d4725e58b66c31b8fdd697453b94248a3"),(51872054532,"783fb98d4725e58b66c31b8fdd697453b94248a3")):
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/"+str(rid)],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",sha,"completed","success",1):
            raise SystemExit("QA UX06 final prior evidence mismatch: "+str(rid))
    docs=Path("docs/evidencias")
    controls=docs/"QA_UX_06_CONTROLES_2026-12-25.csv"
    actions=docs/"QA_UX_06_OPERACIONES_2026-12-25.csv"
    for file,digest in ((controls,"5b160ecdd33f7fca1bd7d898482f981b61b05a8e20662e558234702bf9710616"),(actions,"5db2d80a494fb8602c87b7764e91b8f72b3250b353c00e5644bc2d4c629b35a6")):
        if hashlib.sha256(file.read_bytes()).hexdigest()!=digest:
            raise SystemExit("QA UX06 evidence digest mismatch")
    with controls.open(encoding="utf-8",newline="") as f:
        cr=list(csv.DictReader(f))
    with actions.open(encoding="utf-8",newline="") as f:
        ar=list(csv.DictReader(f))
    historic={i for r in cr for i in r["historicos_asociados"].split(" ; ") if i}
    if len(cr)!=1985 or len({r["id"] for r in cr})!=1985 or len(historic)!=1820 or "UXA-162-005" in historic or len(ar)!=293 or len({r["id_vigente"] for r in ar})!=293 or {r["id_vigente"] for r in ar}!={r["id"] for r in cr if r["candidato_HTTP"]=="SI"} or any(not r["clasificacion"] or not r["evidencia"] for r in ar):
        raise SystemExit("QA UX06 trace coverage incomplete")
    print("QA_UX06_FINAL_SCOPE=PASS controls=1985 actions=293 historic=1820 retired=1 prior=51880383233 identity=51880383023 recovery=51879211883 G=51877430570")
# GEO-01: catálogo nuevo y contrato de respaldo; CI completa más MySQL y Chromium dirigidos.
# La migración y la verificación desplegada del bloque completo se reservan para GEO-11.
geo01_parent = "a9410f9b6a9ab3fde392a9fe70aa4eb89ae74757"
geo01_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo01-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'ARCHITECTURE.md',
    'CHANGELOG_AI.md',
    'PROJECT_INDEX.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoGeograficoController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/CatalogoGeograficoDto.cs',
    'backend/src/Application/Interfaces/ICatalogoGeograficoService.cs',
    'backend/src/Domain/Entities/CatalogoGeografico.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226030000_QaCatalogoGeografico.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaCatalogoGeografico.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/CatalogoGeograficoConfiguration.cs',
    'backend/src/Infrastructure/Persistence/QaCatalogoGeograficoPhysicalContract.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'docs/adr/QA_GEO_01_CATALOGO_MAESTRO.md',
    'frontend/e2e/qa-geo01-catalogo.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.html',
    'frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.scss',
    'frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/services/catalogo-geografico.service.ts',
}
geo01_initial = before == geo01_parent and set(changed) == geo01_files
geo01_recovery_parent = "802e4a6369ebbf1374d046cf0bd19ecf3cf9ea01"
geo01_recovery_files = {".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo01-dirigido.yml", "docs/evidencias/QA_UX_06_ACTA_CIERRE_2026-12-25.md", "CHANGELOG_AI.md"}
geo01_recovery = before == geo01_recovery_parent and set(changed) == geo01_recovery_files
geo01_repair_parent = "73139dd56dfc79fde8d22655daa46041dacc227a"
geo01_repair_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo01-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'frontend/e2e/qa-geo01-catalogo.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.scss',
}
geo01_repair_initial = before == geo01_repair_parent and set(changed) == geo01_repair_files
geo01_whitespace_parent = "2b9f741eb8bf4249d1abe22c5623ca6267c351b9"
geo01_whitespace_files = {".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo01-dirigido.yml", "CHANGELOG_AI.md"}
geo01_whitespace = before == geo01_whitespace_parent and set(changed) == geo01_whitespace_files
geo01_repair = geo01_repair_initial or geo01_whitespace
if geo01_whitespace:
    prior_paths=set(subprocess.check_output(["git","diff","--name-only",geo01_repair_parent,before],text=True).splitlines())
    if prior_paths!=geo01_repair_files:
        raise SystemExit("QA GEO01 repair scope mismatch")
    r=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51889985913"],text=True))
    j=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160428917767"],text=True))
    if (r["head_branch"],r["head_sha"],r["status"],r["conclusion"],r["run_attempt"],j["run_id"],j["conclusion"])!=("qa",before,"completed","failure",1,51889985913,"failure"):
        raise SystemExit("QA GEO01 whitespace recovery mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160428917767/logs"],text=True)
    if "QA_GEO01_SECOND_CAUSAL_SCOPE=PASS" not in log or ".github/workflows/qa-geo01-dirigido.yml:183: new blank line at EOF." not in log:
        raise SystemExit("QA GEO01 whitespace cause not verified")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    print("QA_GEO01_WHITESPACE_RECOVERY=PASS original=51889985913")
geo01_targeted_parent = "31ef57f2127be6da3dd3e187614b1680ca369a63"
geo01_targeted_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo01-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoSqliteTests.cs',
    'frontend/e2e/qa-geo01-catalogo.spec.ts',
}
geo01_fixture_parent = "3fc12b6e790f762aa0e14ea98e3f531d1aebd0e0"
geo01_fixture_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo01-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoSqliteTests.cs',
}
geo01_fixture = before == geo01_fixture_parent and set(changed) == geo01_fixture_files
geo01_targeted = (before == geo01_targeted_parent and set(changed) == geo01_targeted_files) or geo01_fixture
geo01 = geo01_initial or geo01_recovery or geo01_repair or geo01_targeted
if geo01_targeted:
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51890230032"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"])!=("qa",geo01_targeted_parent,"completed","failure",1):
        raise SystemExit("QA GEO01 targeted predecessor mismatch")
    for jid,expected in ((160429687463,"success"),(160429854409,"success"),(160429854439,"failure"),(160429854357,"failure")):
        job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)],text=True))
        if (job["run_id"],job["status"],job["conclusion"])!=(51890230032,"completed",expected):
            raise SystemExit("QA GEO01 targeted evidence mismatch")
    def geo_log(jid):
        return subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
    if "QA_GEO01_MYSQL=PASS" not in geo_log(160429854409):
        raise SystemExit("QA GEO01 MySQL evidence missing")
    backendlog=geo_log(160429854439)
    if "Failed:    10, Passed:  3069" not in backendlog or backendlog.count("SQLite Error 1: 'no such function: ASCII'")!=10:
        raise SystemExit("QA GEO01 SQLite failures differ")
    browserlog=geo_log(160429854357)
    if "1 failed" not in browserlog or "2 passed" not in browserlog or "locator.selectOption: Test timeout" not in browserlog or "getByLabel('Catálogo', { exact: true })" not in browserlog:
        raise SystemExit("QA GEO01 Chromium failure differs")
    contextpath="backend/src/Infrastructure/Persistence/AppDbContext.cs"
    contextbefore=subprocess.check_output(["git","show",geo01_targeted_parent+":"+contextpath],text=True)
    only_sqlite='        // El mismo código ISO ASCII mayúsculo en el motor relacional de pruebas.\n        // No altera las expresiones ASCII() de MySQL, su migración ni la restricción.\n        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")\n            modelBuilder.Entity<Pais>().ToTable("Paises", t =>\n            {\n                t.HasCheckConstraint("CK_Paises_Iso2", "length(`IsoAlfa2`) = 2 AND `IsoAlfa2` GLOB \'[A-Z][A-Z]\'");\n                t.HasCheckConstraint("CK_Paises_Iso3", "length(`IsoAlfa3`) = 3 AND `IsoAlfa3` GLOB \'[A-Z][A-Z][A-Z]\'");\n            });\n'
    anchor="        // La autoridad pública de tienda y el contexto de lectura comercial"
    if contextbefore.count(anchor)!=1 or Path(contextpath).read_text()!=contextbefore.replace(anchor,only_sqlite+anchor):
        raise SystemExit("QA GEO01 MySQL runtime not equivalent")
    testpath="frontend/e2e/qa-geo01-catalogo.spec.ts"
    testbefore=subprocess.check_output(["git","show",geo01_targeted_parent+":"+testpath],text=True)
    if Path(testpath).read_text()!=testbefore.replace("modal.getByLabel('Catálogo',{exact:true}).selectOption(tipo)","modal.getByRole('combobox',{name:'Catálogo',exact:true}).selectOption(tipo)"):
        raise SystemExit("QA GEO01 browser correction not exact")
    subprocess.check_call(["git","diff","--exit-code",geo01_targeted_parent,head,"--","frontend/src","backend/ops","backend/src/Infrastructure.Migrations"])
    print("QA_GEO01_TARGETED_SCOPE=PASS mysql_prior=160429854409 backend_green=3069 sqlite_retry=10 chromium_tenants=2 chromium_retry=1")

if geo01_fixture:
    if set(subprocess.check_output(["git","diff","--name-only",geo01_targeted_parent,before],text=True).splitlines()) != geo01_targeted_files:
        raise SystemExit("QA GEO01 prior exact scope mismatch")
    r=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51890971494"],text=True))
    if (r["head_branch"],r["head_sha"],r["status"],r["conclusion"],r["run_attempt"]) != ("qa",before,"completed","failure",1):
        raise SystemExit("QA GEO01 fixture predecessor mismatch")
    for jid,expected in ((160432073372,"success"),(160432272178,"success"),(160432272190,"failure")):
        j=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)],text=True))
        if (j["run_id"],j["status"],j["conclusion"]) != (51890971494,"completed",expected):
            raise SystemExit("QA GEO01 fixture evidence mismatch")
    log=geo_log(160432272190)
    if "CHAR_LENGTH" not in log or not re.search(r"Failed:\s+1, Passed:\s+10",log) or "QA_GEO01_CHROMIUM=PASS" not in geo_log(160432272178):
        raise SystemExit("QA GEO01 fixture cause differs")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    print("QA_GEO01_FIXTURE_SCOPE=PASS original_sqlite=10 browser=3")

if geo01_repair:
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51888377687"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"])!=("qa",geo01_repair_parent,"completed","failure",1):
        raise SystemExit("QA GEO01 second recovery predecessor mismatch")
    for jid,expected in ((160423766561,"success"),(160423969380,"success"),(160423969609,"success"),
                         (160423967456,"failure"),(160423967463,"failure"),(160423969333,"failure"),(160423969352,"failure")):
        job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)],text=True))
        if (job["run_id"],job["status"],job["conclusion"])!=(51888377687,"completed",expected):
            raise SystemExit("QA GEO01 causal evidence mismatch: "+str(jid))
    scope_log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160423766561/logs"],text=True)
    if "QA_GEO01_SCOPE=PASS" not in scope_log or "QA_GEO01_DOC_SCOPE_RECOVERY=PASS" not in scope_log:
        raise SystemExit("QA GEO01 predecessor scope not verified")
    log_backend=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160423969333/logs"],text=True)
    if "QaGeo01CatalogoMySqlTests.cs(164,20): error CS1061" not in log_backend or "QaGeo01CatalogoMySqlTests.cs(177,42): error CS1061" not in log_backend:
        raise SystemExit("QA GEO01 compile failure not verified")
    log_browser=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160423967463/logs"],text=True)
    if "Error: acciones 320" not in log_browser or "3 failed" not in log_browser:
        raise SystemExit("QA GEO01 browser cause not verified")
    # No new application code except layout in the new catalog. No change to
    # backend runtime, dependencies, other routes, or prior approved unit tests.
    subprocess.check_call(["git","diff","--exit-code",geo01_repair_parent,head,"--","backend/src","backend/ops","frontend/src",
        ":!frontend/src/app/features/configuracion/catalogo-geografico-dialog.component.scss"])
    print("QA_GEO01_SECOND_CAUSAL_SCOPE=PASS frontend_prior=160423969380 backend_retry=160423969333 mysql_retry=160423967456 browser_retry=160423967463")

if geo01_recovery:
    prior_paths = set(subprocess.check_output(["git","diff","--name-only",geo01_parent,before],text=True).splitlines())
    if prior_paths != geo01_files:
        raise SystemExit("QA GEO01 original candidate scope mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    original=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51888072335"],text=True))
    if (original["head_branch"],original["head_sha"],original["status"],original["conclusion"],original["run_attempt"]) != ("qa",before,"completed","failure",1):
        raise SystemExit("QA GEO01 recovery original mismatch")
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160422782668"],text=True))
    if (job["run_id"],job["status"],job["conclusion"]) != (51888072335,"completed","failure"):
        raise SystemExit("QA GEO01 recovery job mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160422782668/logs"],text=True)
    if "retired identity token remains in tracked content: docs/evidencias/QA_UX_06_ACTA_CIERRE_2026-12-25.md" not in log:
        raise SystemExit("QA GEO01 original scope failure not verified")
    print("QA_GEO01_DOC_SCOPE_RECOVERY=PASS original=51888072335")
if ".github/workflows/qa-geo01-dirigido.yml" in changed and not geo01:
    raise SystemExit("QA GEO01 scope mismatch")
if geo01:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA GEO01 parent mismatch")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code","bc2f1976fc27f7dd695984c0857175b9bc5b7bbd",geo01_parent,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    for rid in (51881183774,51881183495):
        run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/"+str(rid)],text=True))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"])!=("qa","bc2f1976fc27f7dd695984c0857175b9bc5b7bbd","completed","success",1):
            raise SystemExit("QA GEO01 UX06 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    print("QA_GEO01_SCOPE=PASS isolated_schema_only prior_ux06=51881183774 predeploy=51881183495")
geo02_parent = "d4e3247fec14814628c0040cfefeb390a5116c1c"
geo02_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo02-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoTerritorialController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/GeoTerritorialDto.cs',
    'backend/src/Application/Interfaces/ICatalogoGeograficoService.Territorial.cs',
    'backend/src/Application/Interfaces/ICatalogoGeograficoService.cs',
    'backend/src/Domain/Entities/DivisionGeografica.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226040000_QaJerarquiaTerritorial.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaJerarquiaTerritorial.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/DivisionGeograficaConfiguration.cs',
    'backend/src/Infrastructure/Persistence/QaJerarquiaTerritorialPhysicalContract.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.Territorial.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'docs/adr/QA_GEO_02_JERARQUIA_TERRITORIAL.md',
    'frontend/e2e/qa-geo02-territorial.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-territorial-dialog.component.html',
    'frontend/src/app/features/configuracion/catalogo-territorial-dialog.component.scss',
    'frontend/src/app/features/configuracion/catalogo-territorial-dialog.component.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-territorial-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/services/catalogo-geografico.service.ts',
}
geo02_initial = before == geo02_parent and set(changed) == geo02_files
geo02_recovery_parent = "5a5a3cb830d130fdd2aa629c0c4bff7376c0de81"
geo02_recovery_files = {'.github/qa/qa-ui01-cierre-plan.py', 'CHANGELOG_AI.md', 'frontend/e2e/qa-geo02-territorial.spec.ts', 'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs', '.github/workflows/qa-geo02-dirigido.yml'}
geo02_recovery = before == geo02_recovery_parent and set(changed) == geo02_recovery_files
geo02_log_recovery_parent = "3111e423244079701fada71a9ceb7a9f42d82237"
geo02_log_recovery = before == geo02_log_recovery_parent and set(changed) == {".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo02-dirigido.yml","CHANGELOG_AI.md"}
geo02_physical_parent = "3617cdb83a53410bfb02edf4e11e877045ff209b"
geo02_physical_files = {'.github/workflows/qa-geo02-dirigido.yml', 'backend/src/Infrastructure/Persistence/QaJerarquiaTerritorialPhysicalContract.cs', 'frontend/src/app/services/catalogo-geografico.service.ts', 'CHANGELOG_AI.md', '.github/qa/qa-ui01-cierre-plan.py', '.github/workflows/qa-ux04-caja.yml', 'frontend/src/app/services/catalogo-geografico.service.spec.ts', 'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs', 'frontend/e2e/qa-geo02-territorial.spec.ts'}
geo02_physical_recovery = before == geo02_physical_parent and set(changed) == geo02_physical_files
geo02 = geo02_initial or geo02_recovery or geo02_log_recovery or geo02_physical_recovery
if ".github/workflows/qa-geo02-dirigido.yml" in changed and not geo02:
    raise SystemExit("QA GEO02 scope mismatch")
if geo02_initial:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA GEO02 parent mismatch")
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51891688669"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa","fd22f94a01f5ff4987f842829c4ae801d63f9b90","completed","success",1):
        raise SystemExit("QA GEO02 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","fd22f94a01f5ff4987f842829c4ae801d63f9b90",before,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO02_SCOPE=PASS isolated_schema_only predecessor=51891688669")
if geo02_recovery or geo02_log_recovery:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip() != before:
        raise SystemExit("QA GEO02 recovery parent mismatch")
    def geo02_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    if geo02_log_recovery:
        prior=geo02_api("actions/runs/51895098969")
        job=geo02_api("actions/jobs/160445304536")
        if (prior["head_branch"],prior["head_sha"],prior["status"],prior["conclusion"],prior["run_attempt"],job["run_id"],job["conclusion"]) != ("qa",before,"completed","failure",1,51895098969,"failure"):
            raise SystemExit("QA GEO02 log recovery prior mismatch")
        priorlog=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160445304536/logs"],text=True)
        if "the response contains terminal escape sequences" not in priorlog:
            raise SystemExit("QA GEO02 log recovery causal mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
        print("QA_GEO02_LOG_READ_RECOVERY=PASS")
    run=geo02_api("actions/runs/51893715557")
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",geo02_recovery_parent,"completed","failure",1):
        raise SystemExit("QA GEO02 original run mismatch")
    for jid,conclusion in ((160440887251,"success"),(160441128795,"failure"),(160441128854,"failure"),(160441128873,"failure")):
        job=geo02_api("actions/jobs/"+str(jid))
        if (job["run_id"],job["conclusion"]) != (51893715557,conclusion):
            raise SystemExit("QA GEO02 prior job mismatch")
    for jid in (160441128795,160441128873):
        log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
        if "error CS1061" not in log or "QaGeo01CatalogoMySqlTests.cs" not in log or "'AppDbContext' does not contain a definition for 'Empresas'" not in log:
            raise SystemExit("QA GEO02 compile failure evidence mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160441128854/logs"],text=True)
    if not all(v in log for v in ("18 passed","2 passed","1 failed","waiting for getByRole('button', { name: 'Abrir catálogo territorial' })")):
        raise SystemExit("QA GEO02 browser evidence mismatch")
    test_path="backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs"
    fixture_path="frontend/e2e/qa-geo02-territorial.spec.ts"
    original=subprocess.check_output(["git","show",geo02_recovery_parent+":"+test_path],text=True)
    if original.count("db.Empresas") != 2 or Path(test_path).read_text()!=original.replace("db.Empresas","db.Set<Empresa>()"):
        raise SystemExit("QA GEO02 C# fixture change differs")
    original=subprocess.check_output(["git","show",geo02_recovery_parent+":"+fixture_path],text=True)
    if Path(fixture_path).read_text()!=original.replace("await page.goto('/configuracion');","await page.goto('/plataforma/configuracion');",1):
        raise SystemExit("QA GEO02 browser fixture change differs")
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","frontend/src","frontend/package.json","frontend/package-lock.json","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    print("QA_GEO02_CAUSAL_RECOVERY=PASS prior_units=18 prior_browser=2 prior_nuget=PASS")
if geo02_physical_recovery:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip() != before:
        raise SystemExit("QA GEO02 physical recovery parent mismatch")
    def geo02_evidence(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    def geo02_log(jid):
        return subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
    def geo02_run(rid,sha,conclusion):
        run=geo02_evidence("actions/runs/"+str(rid))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa",sha,"completed",conclusion,1):
            raise SystemExit("QA GEO02 prior run mismatch: "+str(rid))
    def geo02_job(rid,jid,conclusion):
        job=geo02_evidence("actions/jobs/"+str(jid))
        if (job["run_id"],job["conclusion"]) != (rid,conclusion):
            raise SystemExit("QA GEO02 prior job mismatch: "+str(jid))
    geo02_run(51895236909,before,"failure")
    geo02_job(51895236909,160445757463,"success")
    geo02_job(51895236909,160445914854,"success")
    geo02_job(51895236909,160445914863,"failure")
    geo02_job(51895236909,160445914880,"failure")
    backend=geo02_log(160445914854)
    if "Passed:  3080" not in backend or "QA_GEO02_BACKEND_REGRESSION=PASS" not in backend:
        raise SystemExit("QA GEO02 backend evidence mismatch")
    mysql=geo02_log(160445914880)
    if mysql.count("GEO-02: colación de identidad incorrecta.") < 4 or "Failed:     4, Passed:     2" not in mysql:
        raise SystemExit("QA GEO02 physical failure evidence mismatch")
    browser=geo02_log(160445914863)
    if not all(v in browser for v in ("Expected: 2","Received: 1","expect(writes).toBe(2)","1 failed")):
        raise SystemExit("QA GEO02 browser causal mismatch")
    geo02_run(51893715557,geo02_recovery_parent,"failure")
    geo02_job(51893715557,160441128854,"failure")
    initial_browser=geo02_log(160441128854)
    if not all(v in initial_browser for v in ("18 passed","2 passed","1 failed")):
        raise SystemExit("QA GEO02 previous tenant green evidence mismatch")
    for rid,jid in [(51893715264,160440884673),(51893715198,160440885230),(51893715244,160440885020),(51893715197,160440885197),(51893715196,160440884949),(51893715210,160440884959),(51893715253,160440884951)]:
        geo02_run(rid,geo02_recovery_parent,"failure")
        geo02_job(rid,jid,"failure")
        log=geo02_log(jid)
        if "error CS1061" not in log or "QaGeo01CatalogoMySqlTests.cs" not in log:
            raise SystemExit("QA GEO02 native causal mismatch")
    # Reutilizar pruebas backend no-integración: único cambio runtime se limita
    # al método MySQL de adopción fresh, inexistente en SQLite; migración intacta.
    physical_path="backend/src/Infrastructure/Persistence/QaJerarquiaTerritorialPhysicalContract.cs"
    oldphysical=subprocess.check_output(["git","show",before+":"+physical_path],text=True)
    currentphysical=Path(physical_path).read_text()
    marker="    public static async Task AdoptarFreshAsync"
    if currentphysical.split(marker)[0] != oldphysical.split(marker)[0] or currentphysical.count("ALTER TABLE ") != 2 or "GetAppliedMigrationsAsync(ct)).Contains(MigrationId)" not in currentphysical:
        raise SystemExit("QA GEO02 physical verifier changed")
    apppath="frontend/src/app/services/catalogo-geografico.service.ts"
    oldapp=subprocess.check_output(["git","show",before+":"+apppath],text=True)
    if Path(apppath).read_text()!=oldapp.replace("/territorial/${tipo}/${activo","/territorial/${tipo}/${id}/${activo",1):
        raise SystemExit("QA GEO02 frontend service change mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src/Application","backend/src/Domain","backend/src/API","backend/src/Infrastructure.Migrations","frontend/package.json","frontend/package-lock.json","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO02_PHYSICAL_RECOVERY=PASS backend_prior=3080 mysql_prior_static=2 tenant_browser_prior=2")
geo03_parent = "231718c648de165fcbd5ee2df99d376cdb82acce"
geo03_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo03-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'ARCHITECTURE.md',
    'CHANGELOG_AI.md',
    'PROJECT_CONTEXT.md',
    'PROJECT_INDEX.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoTelefoniaController.cs',
    'backend/src/API/Controllers/TiendaCuentaController.Checkout.cs',
    'backend/src/API/Controllers/TiendaCuentaController.cs',
    'backend/src/API/Middleware/PublicStoreAddressBinding.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/ClienteDto.cs',
    'backend/src/Application/DTOs/CompraDto.cs',
    'backend/src/Application/DTOs/EmpresaConfiguracionDto.cs',
    'backend/src/Application/DTOs/EmpresaDto.cs',
    'backend/src/Application/DTOs/GeoTelefoniaDto.cs',
    'backend/src/Application/DTOs/PerfilDto.cs',
    'backend/src/Application/DTOs/ProveedorDto.cs',
    'backend/src/Application/DTOs/SucursalDto.cs',
    'backend/src/Application/DTOs/TiendaCuentaDto.cs',
    'backend/src/Application/DTOs/VentaDto.cs',
    'backend/src/Application/Interfaces/ICatalogoGeograficoService.Telefonia.cs',
    'backend/src/Application/Interfaces/IContactoTelefonicoService.cs',
    'backend/src/Application/Services/ClienteService.cs',
    'backend/src/Application/Services/CompraService.cs',
    'backend/src/Application/Services/ContactoTelefonicoCambio.cs',
    'backend/src/Application/Services/EmpresaConfiguracionService.cs',
    'backend/src/Application/Services/EmpresaService.cs',
    'backend/src/Application/Services/NormalizacionTelefonica.cs',
    'backend/src/Application/Services/PerfilService.cs',
    'backend/src/Application/Services/ProveedorService.cs',
    'backend/src/Application/Services/SucursalService.cs',
    'backend/src/Application/Services/TiendaBootstrapService.cs',
    'backend/src/Application/Services/VentaService.cs',
    'backend/src/Application/Services/WhatsAppSharePolicy.cs',
    'backend/src/Domain/Entities/Cliente.cs',
    'backend/src/Domain/Entities/ConfigEmpresa.cs',
    'backend/src/Domain/Entities/ConfiguracionWhatsAppEmpresa.cs',
    'backend/src/Domain/Entities/Empresa.cs',
    'backend/src/Domain/Entities/EmpresaConfiguracion.cs',
    'backend/src/Domain/Entities/Proveedor.cs',
    'backend/src/Domain/Entities/ReglaTelefonicaPais.cs',
    'backend/src/Domain/Entities/Sucursal.cs',
    'backend/src/Domain/Entities/TiendaCuentaCliente.cs',
    'backend/src/Domain/Entities/Usuario.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226044000_QaTelefoniaInternacional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaTelefoniaInternacional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/ReglaTelefonicaPaisConfiguration.cs',
    'backend/src/Infrastructure/Persistence/QaTelefoniaInternacionalPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/TelefonoContactoModel.cs',
    'backend/src/Infrastructure/Services/CargaMasivaArchivoHelper.cs',
    'backend/src/Infrastructure/Services/CargaMasivaService.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.Telefonia.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.cs',
    'backend/src/Infrastructure/Services/ContactoTelefonicoService.cs',
    'backend/tests/Solqaryn.Tests/Application/NormalizacionTelefonicaTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo03TelefoniaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'backend/tests/Solqaryn.Tests/QaCheckoutPedidoCobroIntegralMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/QaCheckoutPedidoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/WhatsAppSharePolicyTests.cs',
    'docs/adr/QA_GEO_03_TELEFONIA_INTERNACIONAL.md',
    'frontend/e2e/qa-geo03-telefonia.spec.ts',
    'frontend/public-qa/test/public-journey-api.test.js',
    'frontend/server/public-journey-api.js',
    'frontend/src/app/core/models/compra.model.ts',
    'frontend/src/app/core/models/empresa-configuracion.model.ts',
    'frontend/src/app/core/models/perfil.model.ts',
    'frontend/src/app/core/models/proveedor.model.ts',
    'frontend/src/app/core/models/sucursal.model.ts',
    'frontend/src/app/core/services/factura-whatsapp-handoff.contract.spec.ts',
    'frontend/src/app/core/services/whatsapp-share.service.spec.ts',
    'frontend/src/app/core/services/whatsapp-share.service.ts',
    'frontend/src/app/features/clientes/cliente-form.component.html',
    'frontend/src/app/features/clientes/cliente-form.component.ts',
    'frontend/src/app/features/compras/compra-form.component.html',
    'frontend/src/app/features/compras/compra-form.component.ts',
    'frontend/src/app/features/configuracion/catalogo-telefonia-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/configuracion/empresa-administracion-card.component.ts',
    'frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts',
    'frontend/src/app/features/facturas/factura-view.component.html',
    'frontend/src/app/features/facturas/factura-view.component.ts',
    'frontend/src/app/features/facturas/factura-view.ux04.spec.ts',
    'frontend/src/app/features/perfil/perfil.component.html',
    'frontend/src/app/features/perfil/perfil.component.ts',
    'frontend/src/app/features/proveedores/proveedor-form.component.html',
    'frontend/src/app/features/proveedores/proveedor-form.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.component.html',
    'frontend/src/app/features/storefront/storefront-checkout.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.rules.ts',
    'frontend/src/app/features/storefront/storefront-cuenta.component.html',
    'frontend/src/app/features/storefront/storefront-cuenta.component.ts',
    'frontend/src/app/features/storefront/storefront-header.component.ts',
    'frontend/src/app/features/storefront/storefront-transport.public-qa.ts',
    'frontend/src/app/features/storefront/storefront.component.ts',
    'frontend/src/app/features/storefront/storefront.models.ts',
    'frontend/src/app/features/sucursales/sucursal-form.component.html',
    'frontend/src/app/features/sucursales/sucursal-form.component.ts',
    'frontend/src/app/features/ventas/venta-form.component.html',
    'frontend/src/app/features/ventas/venta-form.component.ts',
    'frontend/src/app/services/catalogo-geografico.service.ts',
    'frontend/src/app/services/empresa-configuracion.service.ts',
    'frontend/src/app/shared/telefonia/telefono-regla-selector.component.ts',
    'frontend/src/app/shared/telefonia/telefono-reglas.spec.ts',
    'frontend/src/app/shared/telefonia/telefono-reglas.ts',
}
geo03_initial = before == geo03_parent and set(changed) == geo03_files
geo03_recovery_parent = "72f3ddf33df11708899136cefcac7eaf9fa26546"
geo03_recovery_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo03-dirigido.yml',
    '.github/workflows/qa-ux04-caja.yml',
    'CHANGELOG_AI.md',
    'backend/src/Application/Services/TiendaBootstrapService.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaTelefoniaInternacional.cs',
    'backend/src/Infrastructure/Persistence/QaTelefoniaInternacionalPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/TelefonoContactoModel.cs',
    'backend/src/Infrastructure/Services/ContactoTelefonicoService.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo03TelefoniaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/FacturaCompartirServiceTests.cs',
    'backend/tests/Solqaryn.Tests/Priority3AuthorizationSurfaceTests.cs',
    'frontend/scripts/validate-storefront-fase6.mjs',
}
geo03_recovery = before == geo03_recovery_parent and set(changed) == geo03_recovery_files
geo03_browser_recovery = before == "68191b33bb80861cab215efa197eb1db8b86f2e5" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo03-dirigido.yml", "frontend/e2e/qa-geo03-telefonia.spec.ts", "CHANGELOG_AI.md"}
geo03_confirmacion_recovery = before == "c2f82f77553fa33c6cf72586533b125c1fc80293" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo03-dirigido.yml", "frontend/e2e/qa-geo03-telefonia.spec.ts", "CHANGELOG_AI.md",
    "frontend/src/app/features/configuracion/catalogo-telefonia-dialog.component.ts", "frontend/src/app/features/configuracion/catalogo-telefonia-dialog.component.spec.ts"}
geo03 = geo03_initial or geo03_recovery or geo03_browser_recovery or geo03_confirmacion_recovery
if ".github/workflows/qa-geo03-dirigido.yml" in changed and not geo03:
    raise SystemExit("QA GEO03 scope mismatch")
if geo03_initial:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA GEO03 parent mismatch")
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51896126764"],text=True))
    if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"]) != ("qa","d210405dd9412e3b525c3fc8e5027187c5ffdb35","completed","success",1):
        raise SystemExit("QA GEO03 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","d210405dd9412e3b525c3fc8e5027187c5ffdb35",before,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO03_SCOPE=PASS isolated_schema_only predecessor=51896126764")
if geo03_recovery:
    if subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()!=before:
        raise SystemExit("QA GEO03 recovery parent mismatch")
    def geo03_api(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    def geo03_log(job):
        return subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(job)+"/logs"],text=True)
    for rid,sha in [(51899569864,before),(51899569413,before),(51899569364,before)]:
        run=geo03_api("actions/runs/"+str(rid))
        if (run["head_branch"],run["head_sha"],run["status"],run["conclusion"],run["run_attempt"])!=("qa",sha,"completed","failure",1):
            raise SystemExit("QA GEO03 prior run mismatch")
    for rid,jid,need in [
      (51899569864,160459757652,["Passed:  3093","Failed:     4","Unexpected anonymous endpoint","El teléfono de WhatsApp no tiene un formato válido.","Assert.Null() Failure"]),
      (51899569864,160459757750,["Passed:     3","Failed:     2","Esquema de respaldo pendiente de homologación","could not be translated"]),
      (51899569864,160459757493,["Passed:     8","Failed:     1","could not be translated"]),
      (51899569864,160459757630,["found 0 vulnerabilities","El bootstrap solo puede publicar el contacto de la empresa resuelta por el servidor"]),
      (51899569413,160459615766,["Passed:     1","Failed:     1","could not be translated"]),
      (51899569364,160459615776,["Field 'TelefonoPublico' doesn't have a default value","Passed:    22"])]:
        job=geo03_api("actions/jobs/"+str(jid))
        registro=geo03_log(jid)
        if job["run_id"]!=rid or job["conclusion"]!="failure" or not all(v in registro for v in need):
            raise SystemExit("QA GEO03 recovery evidence mismatch: "+str(jid))
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json","frontend/src","backend/src/API","backend/src/Domain","backend/ops","backend/src/Infrastructure.Migrations/Migrations/20261226044000_QaTelefoniaInternacional.cs"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO03_CAUSAL_SCOPE=PASS backend_green=3093 mysql_green=3 commerce_green=8 checkout_green=1 caja_unitarias=22")
if geo03_browser_recovery:
    def read03(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    def log03(jid):
        return subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
    for rid,result in [(51900376171,"failure"),(51900375620,"success"),(51900375598,"success")]:
        run=read03("actions/runs/"+str(rid))
        if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(before,"qa","completed",result):
            raise SystemExit("GEO03 browser recovery prior run mismatch")
    for jid in (160462363343,160462363390,160462363405):
        j=read03("actions/jobs/"+str(jid))
        if j["run_id"]!=51900376171 or j["conclusion"]!="success":raise SystemExit("GEO03 causal job mismatch")
    browser=read03("actions/jobs/160462363326")
    if browser["run_id"]!=51900376171 or browser["conclusion"]!="failure" or not any(x["name"]=="Calidad, seguridad, unitarias y paquete" and x["conclusion"]=="success" for x in browser["steps"]):
        raise SystemExit("GEO03 browser causal guard")
    log=log03(160462363326)
    if not all(v in log for v in ["2 passed","1 failed","locator.selectOption","getByLabel('País'","1547 passed"]):
        raise SystemExit("GEO03 browser error evidence mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend/src","frontend/scripts","frontend/package.json","frontend/package-lock.json","scripts","render.yaml","ops",".agents","AGENTS.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO03_BROWSER_CAUSAL_SCOPE=PASS frontend=1547 backend=58 mysql=2 commerce=2 empresas=2 caja=1")
if geo03_confirmacion_recovery:
    def read03(path):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    run=read03("actions/runs/51901039991")
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=(before,"qa","completed","failure"):
        raise SystemExit("GEO03 confirmación prior run mismatch")
    plan=read03("actions/jobs/160464340365")
    browser=read03("actions/jobs/160464482959")
    if plan["run_id"]!=51901039991 or plan["conclusion"]!="success" or browser["run_id"]!=51901039991 or browser["conclusion"]!="failure":
        raise SystemExit("GEO03 confirmación causal guard")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160464482959/logs"],text=True)
    if not all(v in log for v in ["1 failed","locator.click","app-alert__confirm","qa-geo03-telefonia.spec.ts:106:65"]):
        raise SystemExit("GEO03 confirmación evidence mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend/scripts","frontend/package.json","frontend/package-lock.json","scripts","render.yaml","ops",".agents","AGENTS.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO03_CONFIRMACION_CAUSAL_SCOPE=PASS previous_guard=PASS")



geo04_parent = "e0272525b93fa8eadcfe7038223b3a274b4f7b6f"
geo04_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo04-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'ARCHITECTURE.md',
    'CHANGELOG_AI.md',
    'PROJECT_CONTEXT.md',
    'PROJECT_INDEX.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoDocumentosController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/ClienteDto.cs',
    'backend/src/Application/DTOs/EmpresaConfiguracionDto.cs',
    'backend/src/Application/DTOs/EmpresaDto.cs',
    'backend/src/Application/DTOs/GeoDocumentoDto.cs',
    'backend/src/Application/DTOs/PerfilDto.cs',
    'backend/src/Application/DTOs/ProveedorDto.cs',
    'backend/src/Application/Interfaces/ICatalogoDocumentoPaisService.cs',
    'backend/src/Application/Interfaces/IDocumentoIdentidadService.cs',
    'backend/src/Application/Services/ClienteService.cs',
    'backend/src/Application/Services/CompraService.cs',
    'backend/src/Application/Services/EmpresaConfiguracionService.cs',
    'backend/src/Application/Services/EmpresaService.cs',
    'backend/src/Application/Services/FacturaProveedorService.cs',
    'backend/src/Application/Services/NormalizacionDocumentoPais.cs',
    'backend/src/Application/Services/PerfilService.cs',
    'backend/src/Application/Services/ProveedorService.cs',
    'backend/src/Application/Services/VentaService.PedidoFacturacion.cs',
    'backend/src/Application/Services/VentaService.cs',
    'backend/src/Domain/Entities/Cliente.cs',
    'backend/src/Domain/Entities/Empresa.cs',
    'backend/src/Domain/Entities/EmpresaConfiguracion.cs',
    'backend/src/Domain/Entities/PedidoVenta.cs',
    'backend/src/Domain/Entities/Proveedor.cs',
    'backend/src/Domain/Entities/TipoDocumentoPais.cs',
    'backend/src/Domain/Entities/Usuario.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226053000_QaDocumentosPais.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaDocumentosPais.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/DocumentoPaisConfiguration.cs',
    'backend/src/Infrastructure/Persistence/DocumentoContactoModel.cs',
    'backend/src/Infrastructure/Persistence/QaDocumentosPaisPhysicalContract.cs',
    'backend/src/Infrastructure/Services/CargaMasivaService.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.Documentos.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.cs',
    'backend/src/Infrastructure/Services/DocumentoClavesProvider.cs',
    'backend/src/Infrastructure/Services/DocumentoIdentidadService.cs',
    'backend/src/Infrastructure/Services/DocumentoPrivadoCrypto.cs',
    'backend/src/Infrastructure/Services/DocumentoProtegidoStorage.cs',
    'backend/src/Infrastructure/Services/DocumentoServiceRegistration.cs',
    'backend/src/Infrastructure/Services/EmpresaDocumentoIdentity.cs',
    'backend/src/Infrastructure/Services/UnitOfWork.cs',
    'backend/tests/Solqaryn.Tests/Application/DocumentoPrivadoCryptoTests.cs',
    'backend/tests/Solqaryn.Tests/Application/NormalizacionDocumentoPaisTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo04DocumentosMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'backend/tests/Solqaryn.Tests/HistorialComercialMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/QaCommercialOwnershipMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/QaFn03RecepcionKardexCosteadaMySqlTests.cs',
    'docs/adr/QA_GEO_04_DOCUMENTOS_IDENTIDAD.md',
    'frontend/e2e/qa-geo04-documentos.spec.ts',
    'frontend/src/app/core/models/cliente.model.ts',
    'frontend/src/app/core/models/empresa-configuracion.model.ts',
    'frontend/src/app/core/models/perfil.model.ts',
    'frontend/src/app/core/models/proveedor.model.ts',
    'frontend/src/app/features/clientes/cliente-form.component.html',
    'frontend/src/app/features/clientes/cliente-form.component.ts',
    'frontend/src/app/features/compras/compra-form.component.html',
    'frontend/src/app/features/configuracion/catalogo-documentos-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/configuracion/empresa-administracion-card.component.ts',
    'frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts',
    'frontend/src/app/features/perfil/perfil.component.html',
    'frontend/src/app/features/perfil/perfil.component.ts',
    'frontend/src/app/features/proveedores/proveedor-form.component.html',
    'frontend/src/app/features/proveedores/proveedor-form.component.ts',
    'frontend/src/app/features/ventas/venta-form.component.html',
    'frontend/src/app/services/empresa-configuracion.service.ts',
    'frontend/src/app/shared/documentos/documento-reglas.spec.ts',
    'frontend/src/app/shared/documentos/documento-reglas.ts',
    'frontend/src/app/shared/documentos/documento-selector.component.ts',
}
geo04_initial = before == geo04_parent and set(changed) == geo04_files
geo04_scope_recovery = before == "9df346744f8d695f5bb967abe5e860bdc8368396" and set(changed) == {
    "docs/adr/QA_GEO_04_DOCUMENTOS_IDENTIDAD.md",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo04-dirigido.yml"}
geo04_model_recovery = before == "6500afc997ef7549bb8226d71b153890dace3c5f" and set(changed) == {'.github/qa/qa-geo04-backend-failed.txt','.github/qa/qa-ui01-cierre-plan.py','.github/workflows/qa-geo04-dirigido.yml','.github/workflows/qa-ux04-caja.yml','backend/src/Infrastructure/Persistence/AppDbContext.cs','backend/tests/Solqaryn.Tests/QaCheckoutPedidoCobroIntegralMySqlTests.cs'}
geo04_browser_recovery = before == "ce6a565071985143a876407de1ae11992caba378" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo04-dirigido.yml","frontend/e2e/qa-geo04-documentos.spec.ts"}
geo04_evidence_recovery = before in ("66acf7ab4afe11bb8cc0f906c60055d171476363","18c7929a01fc9691257e1e6b12b0acf5834c8c39") and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo04-dirigido.yml"}
geo04 = geo04_initial or geo04_scope_recovery or geo04_model_recovery or geo04_browser_recovery or geo04_evidence_recovery
if ".github/workflows/qa-geo04-dirigido.yml" in changed and not geo04:
    raise SystemExit("GEO04 scope differs")
if geo04_initial:
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51901685997"],text=True))
    if (run["head_sha"],run["head_branch"],run["status"],run["conclusion"])!=("bf0b052bcae7072c5b28e7c78c957b5ad1716bbc","qa","completed","success"):
        raise SystemExit("QA GEO04 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","bf0b052bcae7072c5b28e7c78c957b5ad1716bbc",before,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO04_SCOPE=PASS isolated_schema_only predecessor=51901685997")
if geo04_scope_recovery:
    run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51904001178"],text=True))
    job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160473789608"],text=True))
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160473789608/logs"],text=True)
    if (run["head_sha"],run["head_branch"])!=(before,"qa") or job["run_id"]!=51904001178 or job["conclusion"]!="failure" or "QA_GEO_04_DOCUMENTOS_IDENTIDAD.md:8: trailing whitespace" not in log or "SOLQARYN PROJECT SCOPE GATE OK" not in log:
        raise SystemExit("GEO04 documentation whitespace recovery evidence mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    subprocess.check_call(["git","diff","--check","e0272525b93fa8eadcfe7038223b3a274b4f7b6f",head])
    print("QA_GEO04_SCOPE_RECOVERY=PASS; documentation only; all causal jobs still pending")
if geo04_model_recovery:
    import re
    def geo04_api(path): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    previous=geo04_api("actions/runs/51904105955")
    if (previous["head_sha"],previous["head_branch"],previous["status"],previous["conclusion"])!=(before,"qa","completed","failure"):
        raise SystemExit("GEO04 model prior run mismatch")
    for jid,count in [(160474250992,279),(160474251019,17),(160474251044,6)]:
        j=geo04_api("actions/jobs/"+str(jid))
        if j["run_id"]!=51904105955 or j["conclusion"]!="failure": raise SystemExit("GEO04 model prior job mismatch")
        log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
        if "The property 'EmpresaId' cannot be added to the type 'Cliente'" not in log or not re.search(r"Failed:\s+"+str(count)+r",",log):
            raise SystemExit("GEO04 model causal log mismatch")
        if jid==160474250992:
            failed=re.findall(r"^\S+Z\s+Failed (Solqaryn\.Tests\.[^\r\n]+?) \[[^\]\r\n]+\]$",log,re.M)
            expected=sorted(set(x.split("(")[0] for x in failed))
            manifest=Path(".github/qa/qa-geo04-backend-failed.txt").read_text().splitlines()
            if len(failed)!=279 or len(expected)!=269 or expected!=manifest or "Passed:  2830" not in log:
                raise SystemExit("GEO04 failed-method manifest mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend","backend/src/Application","backend/src/Domain","backend/src/API","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO04_MODEL_CAUSAL_SCOPE=PASS backend_previous_green=2830 backend_retry=279 mysql=6 commerce=17")
if geo04_browser_recovery:
    def api04(path):return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    geo04_prior_recovery=api04("actions/runs/51904699441")
    if (geo04_prior_recovery["head_sha"],geo04_prior_recovery["head_branch"],geo04_prior_recovery["status"],geo04_prior_recovery["conclusion"])!=(before,"qa","completed","failure"):
        raise SystemExit("GEO04 browser predecessor mismatch")
    for jid in [160476235726,160476235745]:
        job=api04("actions/jobs/"+str(jid))
        if job["run_id"]!=51904699441 or job["conclusion"]!="success":raise SystemExit("GEO04 backend o migración pendientes; recuperación puntual no autorizada")
    commerce=api04("actions/jobs/160476235610")
    if commerce["run_id"]!=51904699441 or commerce["conclusion"]!="failure":
        raise SystemExit("GEO04 evidencia comercial previa no coincide")
    commerce_log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160476235610/logs"],text=True)
    failing=[line for line in commerce_log.splitlines() if "  Failed Solqaryn.Tests." in line]
    if len(failing)!=6 or not all("QaFn03RecepcionKardexCosteadaMySqlTests.Recepciones_reales_valoran_salida_del_mismo_almacen" in line for line in failing) or not all(x in commerce_log for x in ["Failed:     6, Passed:    17, Skipped:     0, Total:    23","Authentication to host '127.0.0.1'","Access denied for user 'root'"]):
        raise SystemExit("GEO04 evidencia de seis fallos de credencial no coincide")
    print("QA_GEO04_PREVIOUS_COMMERCE_17=PASS six_costeo_fixture_authentication_retry")
    original=api04("actions/jobs/160474251096")
    if original["run_id"]!=51904105955 or original["conclusion"]!="failure" or not any(x["name"]=="Calidad, seguridad, unitarias y paquete" and x["conclusion"]=="success" for x in original["steps"]):
        raise SystemExit("GEO04 prior frontend quality mismatch")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160474251096/logs"],text=True)
    if not all(x in log for x in ["1552 passed","649.22 kB","3 failed","getByLabel('Tipo documental'","getByLabel('Operación'"]):
        raise SystemExit("GEO04 browser locator evidence mismatch")
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend/src","frontend/scripts","frontend/package.json","frontend/package-lock.json","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO04_BROWSER_CAUSAL_SCOPE=PASS previous_frontend_1552 previous_backend_mysql=PASS previous_commerce_17=PASS three_browser_six_costeo_cases_only")
def geo04_reconcile_final_evidence(before,head):
    def geo04_final_api(path):return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True))
    def geo04_final_log(jid):return subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/"+str(jid)+"/logs"],text=True)
    geo04_final_previous=geo04_final_api("actions/runs/51905582680")
    if (geo04_final_previous["head_sha"],geo04_final_previous["head_branch"],geo04_final_previous["status"],geo04_final_previous["conclusion"])!=("66acf7ab4afe11bb8cc0f906c60055d171476363","qa","completed","failure"):
        raise SystemExit("GEO04 final previous run mismatch")
    geo04_final_all=geo04_final_api("actions/runs/51905582680/jobs?per_page=100")
    if len(geo04_final_all["jobs"])!=geo04_final_all["total_count"]:
        raise SystemExit("GEO04 previous job list not complete")
    geo04_final_expected={160478799215,160478966449,160478966450}
    geo04_final_seen={j["id"] for j in geo04_final_all["jobs"] if j["conclusion"]=="success"}
    geo04_final_failures=[j for j in geo04_final_all["jobs"] if j["conclusion"]=="failure"]
    geo04_final_v10=[j for j in geo04_final_all["jobs"] if "v10" in j["name"].lower() or "respaldo fresco" in j["name"].lower()]
    # Show only job identity and conclusions, never secrets.
    print("GEO04 previous non-skipped:",[(j["id"],j["name"],j["conclusion"]) for j in geo04_final_all["jobs"] if j["conclusion"]!="skipped"])
    print("GEO04 historical V10 receipts:",[(j["id"],j["name"],j["conclusion"]) for j in geo04_final_v10])
    if geo04_final_expected!=geo04_final_seen or len(geo04_final_failures)!=1 or geo04_final_failures[0]["name"]!="verify-required-closure" or any(j["conclusion"] not in ("success","failure","skipped") for j in geo04_final_all["jobs"]):
        raise SystemExit("GEO04 previous run has unexpected executed jobs; no certification")
    if not geo04_final_v10 or any(j["conclusion"]!="skipped" for j in geo04_final_v10):
        raise SystemExit("GEO04 historical scope was not proven skipped; no certification")
    geo04_final_plan_log=geo04_final_log(160478799215)
    if "QA_GEO04_BROWSER_CAUSAL_SCOPE=PASS" not in geo04_final_plan_log or "one_shot={'id': 51904699441" not in geo04_final_plan_log:
        raise SystemExit("GEO04 final planner shadowed-variable evidence mismatch")
    geo04_final_close_log=geo04_final_log(geo04_final_failures[0]["id"])
    if "ONE_SHOT: true" not in geo04_final_close_log or "QA_GEO04_CLOSURE=PASS" not in geo04_final_close_log:
        raise SystemExit("GEO04 final closure cause mismatch")
    for jid,geo04_expected_patterns in [
        (160478966449,["Failed:     0, Passed:     6, Skipped:     0, Total:     6","QA_GEO04_COMMERCE=PASS"]),
        (160478966450,["3 passed","QA_GEO04_CHROMIUM=PASS"])]:
        geo04_final_job=geo04_final_api("actions/jobs/"+str(jid))
        if geo04_final_job["run_id"]!=51905582680 or geo04_final_job["conclusion"]!="success" or not all(x in geo04_final_log(jid) for x in geo04_expected_patterns):
            raise SystemExit("GEO04 final directed evidence mismatch")
    if before=="18c7929a01fc9691257e1e6b12b0acf5834c8c39":
        geo04_last_plan=geo04_final_api("actions/runs/51906538984")
        geo04_last_job=geo04_final_api("actions/jobs/160481805904")
        geo04_last_log=geo04_final_log(160481805904)
        if (geo04_last_plan["head_sha"],geo04_last_plan["head_branch"],geo04_last_plan["status"],geo04_last_plan["conclusion"])!=(before,"qa","completed","failure") or geo04_last_job["run_id"]!=51906538984 or geo04_last_job["conclusion"]!="failure" or not all(x in geo04_last_log for x in ["QA_GEO04_FINAL_CAUSAL_SCOPE=PASS","for gate, paths in patterns.items()","AttributeError: 'list' object has no attribute 'items'"]):
            raise SystemExit("GEO04 final planner namespace recovery mismatch")
        subprocess.check_call(["git","diff","--exit-code","66acf7ab4afe11bb8cc0f906c60055d171476363",before,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    # Exact prior recovery2 committed product and schema, initial frontend verified
    # by prior recovery3 plan. This new change is limited to closure orchestration.
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO04_FINAL_CAUSAL_SCOPE=PASS previous_backend_mysql_frontend=PASS previous_commerce23=PASS chromium3=PASS historical_v10=SKIPPED")
if geo04_evidence_recovery:
    geo04_reconcile_final_evidence(before,head)
# The GEO04 plan must NEVER select a historical live application or deploy.
if geo04 and (one or recovery or post_v10):
    raise SystemExit("GEO04 cannot select historical V10 or deployment")
geo05_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo05-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'ARCHITECTURE.md',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoMonedasController.cs',
    'backend/src/API/Controllers/CreditosClienteController.cs',
    'backend/src/API/Controllers/CuentaBancariaController.cs',
    'backend/src/API/Controllers/OrdenesCompraController.cs',
    'backend/src/API/Controllers/TiendaCuentaController.Checkout.cs',
    'backend/src/API/Controllers/TiendaCuentaController.cs',
    'backend/src/API/Filters/RequierePermisoAttribute.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/EmpresaConfiguracionDto.cs',
    'backend/src/Application/DTOs/GeoMonedaDto.cs',
    'backend/src/Application/DTOs/TiendaBootstrapDto.cs',
    'backend/src/Application/Interfaces/ICalculoService.cs',
    'backend/src/Application/Interfaces/ICatalogoMonedaService.cs',
    'backend/src/Application/Interfaces/IMonedaBaseService.cs',
    'backend/src/Application/Interfaces/IMonedaOperacionService.cs',
    'backend/src/Application/Interfaces/IUnitOfWork.cs',
    'backend/src/Application/Services/CalculoService.cs',
    'backend/src/Application/Services/CambioMonedaBase.cs',
    'backend/src/Application/Services/CheckoutTiendaService.cs',
    'backend/src/Application/Services/CreditoClienteService.cs',
    'backend/src/Application/Services/CuentaBancariaService.cs',
    'backend/src/Application/Services/EmpresaConfiguracionService.cs',
    'backend/src/Application/Services/FacturaProveedorService.cs',
    'backend/src/Application/Services/FacturaService.cs',
    'backend/src/Application/Services/NotaCreditoProveedorService.cs',
    'backend/src/Application/Services/OrdenCompraService.cs',
    'backend/src/Application/Services/PedidoVentaService.cs',
    'backend/src/Application/Services/PrecisionMonetaria.cs',
    'backend/src/Application/Services/PromocionPublicaService.cs',
    'backend/src/Application/Services/TiendaBootstrapService.cs',
    'backend/src/Application/Services/VentaService.PedidoFacturacion.cs',
    'backend/src/Application/Services/VentaService.cs',
    'backend/src/Domain/Entities/Bancos/CuentaBancaria.cs',
    'backend/src/Domain/Entities/ConfigEmpresa.cs',
    'backend/src/Domain/Entities/EmpresaConfiguracion.cs',
    'backend/src/Domain/Entities/MonedaEspecificacion.cs',
    'backend/src/Domain/Entities/PedidoVenta.cs',
    'backend/src/Domain/ValueObjects/FiscalCheckoutSnapshot.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226061500_QaMonedaBase.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaMonedaBase.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.Moneda.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/MonedaEspecificacionConfiguration.cs',
    'backend/src/Infrastructure/Persistence/MonedaBaseModel.cs',
    'backend/src/Infrastructure/Persistence/QaMonedaBasePhysicalContract.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.Monedas.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.cs',
    'backend/src/Infrastructure/Services/DependenciasMonedaBase.cs',
    'backend/src/Infrastructure/Services/MonedaBaseService.cs',
    'backend/src/Infrastructure/Services/UnitOfWork.cs',
    'backend/tests/Solqaryn.Tests/Application/CambioMonedaBaseTests.cs',
    'backend/tests/Solqaryn.Tests/Application/PrecisionMonetariaTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo04DocumentosMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo05MonedaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'backend/tests/Solqaryn.Tests/CalculoServiceTests.cs',
    'backend/tests/Solqaryn.Tests/PromocionPublicaServiceTests.cs',
    'docs/adr/QA_GEO_05_MONEDA_BASE.md',
    'frontend/e2e/qa-geo05-monedas.spec.ts',
    'frontend/scripts/validate-storefront-fase6.mjs',
    'frontend/src/app/core/models/empresa-configuracion.model.ts',
    'frontend/src/app/core/services/cuenta-bancaria.service.ts',
    'frontend/src/app/features/clientes/cliente-form.component.html',
    'frontend/src/app/features/clientes/cliente-form.component.ts',
    'frontend/src/app/features/clientes/credito-cliente.service.ts',
    'frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts',
    'frontend/src/app/features/compras/notas-credito-proveedor/nota-credito-proveedor-form.component.spec.ts',
    'frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts',
    'frontend/src/app/features/configuracion/catalogo-monedas-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.html',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.n43e.spec.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.spec.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.conciliacion.spec.ts',
    'frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts',
    'frontend/src/app/features/ordenes-compra/qa-purchase-editor-recovery.spec.ts',
    'frontend/src/app/features/storefront/moneda-publica.spec.ts',
    'frontend/src/app/features/storefront/moneda-publica.ts',
    'frontend/src/app/features/storefront/storefront-carrito.component.ts',
    'frontend/src/app/features/storefront/storefront-categoria.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.rules.ts',
    'frontend/src/app/features/storefront/storefront-cuenta.component.ts',
    'frontend/src/app/features/storefront/storefront-cuenta.service.ts',
    'frontend/src/app/features/storefront/storefront-header.component.ts',
    'frontend/src/app/features/storefront/storefront-producto.component.ts',
    'frontend/src/app/features/storefront/storefront-productos.component.ts',
    'frontend/src/app/features/storefront/storefront.component.ts',
    'frontend/src/app/features/storefront/storefront.models.ts',
    'frontend/src/app/services/empresa-configuracion.service.ts',
    'frontend/src/app/services/nota-credito-proveedor.service.ts',
    'frontend/src/app/services/orden-compra.service.ts',
    'frontend/src/app/shared/monedas/moneda-selector.component.ts',
}
geo05_initial = before == "5bf653ecf592e467d927f4568a905e531c1dde56" and set(changed) == geo05_files
geo05_scope_recovery = before == "23bc469f7375e90294ba7714b65db9b44c1e84b2" and set(changed) == {".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo05-dirigido.yml","backend/src/Infrastructure/Persistence/AppDbContext.Moneda.cs"}
geo05_contract_recovery = before == "fb6866c17138eeb3d94e79f3d97b6285f2942ccd" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo05-dirigido.yml",
    "backend/src/Application/Services/CreditoClienteService.cs",
    "backend/src/Infrastructure/Persistence/QaCatalogoGeograficoPhysicalContract.cs",
    "backend/tests/Solqaryn.Tests/N310CreditoClienteSecurityAuditTests.cs",
    "frontend/e2e/qa-geo05-monedas.spec.ts",
}
geo05_test_recovery = before == "31046579599db91e0ea2c756756caf1c54860667" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo05-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs",
    "backend/tests/Solqaryn.Tests/Application/QaGeo05MonedaMySqlTests.cs",
}
geo05 = geo05_initial or geo05_scope_recovery or geo05_contract_recovery or geo05_test_recovery
if ".github/workflows/qa-geo05-dirigido.yml" in changed and not geo05:
    raise SystemExit("GEO05 scope differs")
def geo05_validar_scope():
    geo05_run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51906694234"],text=True))
    if (geo05_run["head_sha"],geo05_run["head_branch"],geo05_run["status"],geo05_run["conclusion"])!=("935f18541500240515b75393ba7712b5f1555e7d","qa","completed","success"):
        raise SystemExit("QA GEO05 predecessor not certified")
    geo05_base="5bf653ecf592e467d927f4568a905e531c1dde56"
    if geo05_scope_recovery:
        geo05_failed=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51910112557"],text=True))
        geo05_job=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/jobs/160493203722"],text=True))
        geo05_log=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/160493203722/logs"],text=True)
        if (geo05_failed["head_sha"],geo05_failed["head_branch"],geo05_failed["conclusion"])!=(before,"qa","failure") or geo05_job["run_id"]!=51910112557 or geo05_job["conclusion"]!="failure" or "SOLQARYN PROJECT SCOPE GATE FAILED" not in geo05_log or "retired identity token remains in tracked content: backend/src/Infrastructure/Persistence/AppDbContext.Moneda.cs" not in geo05_log:
            raise SystemExit("GEO05 scope recovery evidence mismatch")
        geo05_path="backend/src/Infrastructure/Persistence/AppDbContext.Moneda.cs"
        geo05_old=subprocess.check_output(["git","show",before+":"+geo05_path],text=True).splitlines()
        geo05_new=subprocess.check_output(["git","show",head+":"+geo05_path],text=True).splitlines()
        geo05_deltas=[i for i,(a,b) in enumerate(zip(geo05_old,geo05_new)) if a!=b]
        if len(geo05_old)!=len(geo05_new) or len(geo05_deltas)!=1 or not geo05_old[geo05_deltas[0]].strip().startswith("// dependent rows and legacy operations") or geo05_new[geo05_deltas[0]].strip()!="// Filas dependientes y operaciones históricas que alteran importes o stock.":
            raise SystemExit("GEO05 recovery must change only a comment")
        subprocess.check_call(["git","diff","--check",geo05_base,head])
    if geo05_contract_recovery:
        geo05_prev=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51910290744"],text=True))
        if (geo05_prev["head_sha"],geo05_prev["head_branch"],geo05_prev["status"],geo05_prev["conclusion"])!=(before,"qa","completed","failure"):
            raise SystemExit("GEO05 contract recovery prior run mismatch")
        def geo05_jobrec(job_id,expected,required_patterns):
            geo05_j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
            geo05_l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}/logs"],text=True)
            if geo05_j["run_id"]!=51910290744 or geo05_j["conclusion"]!=expected or any(token not in geo05_l for token in required_patterns):
                raise SystemExit(f"GEO05 causal job evidence mismatch: {job_id}")
            return geo05_j,geo05_l
        geo05_jobrec(160493898344,"success",["Passed:  3118","QA_GEO05_BACKEND=PASS","CreditoClienteService.cs(57,57): warning CS8604","CreditoClienteService.cs(81,40): warning CS8604"])
        geo05_front,geo05_frontlog=geo05_jobrec(160493898409,"failure",["1556 passed","found 0 vulnerabilities","649.22 kB","GEO-05 plataforma: moneda versionada","2 failed","1 passed","option disabled","toBeDisabled() failed"])
        if not any(step["name"]=="Calidad, seguridad, unitarias y paquete" and step["conclusion"]=="success" for step in geo05_front["steps"]):
            raise SystemExit("GEO05 frontend quality evidence missing")
        geo05_jobrec(160493898405,"failure",["GEO-01: claves únicas incompletas.","Failed:     7, Passed:     0"])
        geo05_jobrec(160493898431,"failure",["GEO-01: claves únicas incompletas.","Failed:     6, Passed:     0"])
        geo05_jobrec(160493898367,"failure",["GEO-01: claves únicas incompletas.","Failed:    15, Passed:     0"])
        # La implementación frontend y su paquete son byte-idénticos; sólo
        # se enmienda la aserción del atributo nativo en dos recorridos.
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend/src","frontend/scripts","frontend/package.json","frontend/package-lock.json","frontend/public-qa","frontend/angular.json"])
        print("QA_GEO05_BACKEND_PREVIOUS=PASS 3118 casos; advertencias de credito -> prueba dirigida")
        print("QA_GEO05_FRONTEND_PREVIOUS=PASS 1556 unitarias, paquete, seguridad, plataforma 16 anchos")
        print("QA_GEO05_MYSQL_PREFLIGHT_RECOVERY=PASS")
    if geo05_test_recovery:
        geo05_prev3=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51911313733"],text=True))
        if (geo05_prev3["head_sha"],geo05_prev3["head_branch"],geo05_prev3["status"],geo05_prev3["conclusion"])!=(before,"qa","completed","failure"):
            raise SystemExit("GEO05 test recovery prior run mismatch")
        def geo05_test_job(job_id,expected,required_patterns):
            geo05_j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}"],text=True))
            geo05_l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{job_id}/logs"],text=True)
            if geo05_j["run_id"]!=51911313733 or geo05_j["conclusion"]!=expected or any(token not in geo05_l for token in required_patterns):
                raise SystemExit(f"GEO05 exact previous evidence mismatch: {job_id}")
            return geo05_l
        geo05_test_job(160497018300,"success",["QA_GEO05_BACKEND_PREVIOUS=PASS 3118 casos","QA_GEO05_FRONTEND_PREVIOUS=PASS 1556 unitarias","QA_GEO05_MYSQL_PREFLIGHT_RECOVERY=PASS","QA_COORDINATED_PLAN=PASS"])
        geo05_test_job(160497187138,"success",["QA_GEO05_FRONTEND_PREVIOUS_EVIDENCE=PASS","GEO-05 empresa 9","GEO-05 empresa 10","2 passed","QA_GEO05_CHROMIUM=PASS"])
        geo05_test_job(160497187171,"success",["0 Warning(s)","0 Error(s)","Passed:    38","QA_GEO05_BACKEND=PASS"])
        geo05_test_job(160497187145,"success",["Passed:    15","QA_GEO05_COMMERCE=PASS"])
        geo05_test_job(160497187180,"success",["Passed:     6","QA_GEO05_COSTEO=PASS"])
        geo05_test_job(160497187183,"failure",["Failed:     2, Passed:     5","Migracion_geografica_real_con_dos_paises_roles_concurrencia_y_respaldo_aislado","Esquema de respaldo pendiente de homologación.","GEO05_migracion_catalogo_moneda_y_seleccion_AB","No hay autoridad empresarial de escritura."])
        # Sólo dos archivos de pruebas de integración y sus gates; el producto,
        # manifiesto de respaldo, migración y verificadores son idénticos.
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend","scripts","ops","render.yaml"])
        print("QA_GEO05_NATIVE_PREVIOUS=PASS 5 migracion, 15 comercio, 6 costeo")
        print("QA_GEO05_BACKEND_FRONTEND_CHAIN=PASS 3118+38 backend, 1556 interfaz, 3 Chromium")
        print("QA_GEO05_MYSQL_TWO_CAUSAL=PASS")
    subprocess.check_call(["git","diff","--exit-code","935f18541500240515b75393ba7712b5f1555e7d",geo05_base,"--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO05_SCOPE=PASS isolated_schema_only predecessor=51906694234")
if geo05:
    if one or recovery or post_v10:
        raise SystemExit("GEO05 cannot select historical application or deployment")
    geo05_validar_scope()
geo06_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo06-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoTiposCambioController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/TipoCambioDtos.cs',
    'backend/src/Application/Interfaces/ICatalogoTipoCambioService.cs',
    'backend/src/Domain/Entities/ParTipoCambio.cs',
    'backend/src/Domain/Entities/TipoCambioReferencia.cs',
    'backend/src/Domain/ValueObjects/ConversionMonetaria.cs',
    'backend/src/Domain/ValueObjects/DecimalIntercambioFx.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226070500_QaTiposCambio.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaTiposCambio.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/Configurations/TipoCambioReferenciaConfiguration.cs',
    'backend/src/Infrastructure/Persistence/QaTiposCambioPhysicalContract.cs',
    'backend/src/Infrastructure/Services/CatalogoGeograficoService.TiposCambio.cs',
    'backend/src/Infrastructure/Services/CotizadorTipoCambioService.cs',
    'backend/tests/Solqaryn.Tests/Application/ConversionMonetariaTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo04DocumentosMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo05MonedaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo06TiposCambioMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'docs/adr/QA_GEO_06_TIPOS_CAMBIO.md',
    'frontend/e2e/qa-geo06-fx.spec.ts',
    'frontend/src/app/features/configuracion/catalogo-tipo-cambio-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/services/decimal-fx.ts',
    'frontend/src/app/services/tipo-cambio.service.spec.ts',
    'frontend/src/app/services/tipo-cambio.service.ts',
}
geo06_initial = before == "87423a6b93cf5cf2218de68b9201c604ef0cc1a3" and set(changed) == geo06_files
geo06_recovery1 = before == "4de64c07ecc0fe57a4cdd554e6110f28f1e417c5" and set(changed) == {
    ".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-geo06-dirigido.yml",
    "backend/src/Infrastructure/Services/CotizadorTipoCambioService.cs",
    "frontend/e2e/qa-geo06-fx.spec.ts",
}
geo06 = geo06_initial or geo06_recovery1
if ".github/workflows/qa-geo06-dirigido.yml" in changed and not geo06:
    raise SystemExit("GEO06 scope differs")
def geo06_validar_scope():
    geo06_run=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51912100889"],text=True))
    if (geo06_run["head_sha"],geo06_run["head_branch"],geo06_run["status"],geo06_run["conclusion"])!=("27e9891765763f65cbfade7ca096c03913692cc5","qa","completed","success"):
        raise SystemExit("GEO06 predecessor not certified")
    if geo06_recovery1:
        geo06_prev=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51913948133"],text=True))
        if (geo06_prev["head_sha"],geo06_prev["head_branch"],geo06_prev["status"],geo06_prev["conclusion"])!=(before,"qa","completed","failure"):
            raise SystemExit("GEO06 recovery predecessor mismatch")
        def geo06_rec_job(jid,expected,tokens):
            j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}"],text=True))
            l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}/logs"],text=True)
            if j["run_id"]!=51913948133 or j["conclusion"]!=expected or any(token not in l for token in tokens):
                raise SystemExit(f"GEO06 causal job evidence mismatch: {jid}")
            return j,l
        geo06_rec_job(160505395225,"success",["QA_GEO06_SCOPE=PASS","QA_COORDINATED_PLAN=PASS"])
        for jid in [160505529667,160505529672,160505529744,160505529747]:
            geo06_rec_job(jid,"failure",["CotizadorTipoCambioService.cs(55,31): error CS1931","The range variable 't' conflicts with a previous declaration of 't'"])
        j,l=geo06_rec_job(160505529653,"failure",["1559 passed","found 0 vulnerabilities","649.22 kB","GEO-06 plataforma: tasa exacta","2 failed","1 passed","Expected: 0","Received: 2"])
        if not any(step["name"]=="Calidad, seguridad, unitarias y paquete" and step["conclusion"]=="success" for step in j["steps"]):
            raise SystemExit("GEO06 previous frontend quality evidence missing")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend/src","frontend/scripts","frontend/package.json","frontend/package-lock.json","frontend/public-qa","frontend/angular.json"])
        print("QA_GEO06_FRONTEND_PREVIOUS=PASS 1559 unitarias, calidad, seguridad, paquete y plataforma 16 anchos")
        print("QA_GEO06_BACKEND_COMPILE_RECOVERY=PASS error CS1931; sin casos nativos ejecutados")
    subprocess.check_call(["git","diff","--exit-code","27e9891765763f65cbfade7ca096c03913692cc5","87423a6b93cf5cf2218de68b9201c604ef0cc1a3","--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    print("QA_GEO06_SCOPE=PASS isolated_schema_only predecessor=51912100889")
if geo06:
    if one or recovery or post_v10:
        raise SystemExit("GEO06 cannot select historical application or deployment")
    geo06_validar_scope()
geo07_files = {
    "docs/adr/QA_GEO_07_DIRECCIONES_LOGISTICA.md",
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo07-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoDireccionesController.cs',
    'backend/src/API/Controllers/TiendaCuentaController.Checkout.cs',
    'backend/src/API/Controllers/TiendaCuentaController.cs',
    'backend/src/API/Middleware/PublicStoreAddressBinding.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/ClienteDto.cs',
    'backend/src/Application/DTOs/CostoEnvioDto.cs',
    'backend/src/Application/DTOs/EmpresaConfiguracionDto.cs',
    'backend/src/Application/DTOs/EmpresaDto.cs',
    'backend/src/Application/DTOs/ProveedorDto.cs',
    'backend/src/Application/DTOs/SucursalDto.cs',
    'backend/src/Application/DTOs/TiendaCheckoutDto.cs',
    'backend/src/Application/DTOs/TiendaCuentaDto.cs',
    'backend/src/Application/Interfaces/IDireccionCatalogoLectura.cs',
    'backend/src/Application/Interfaces/IDireccionGeograficaService.cs',
    'backend/src/Application/Services/CheckoutTiendaService.cs',
    'backend/src/Application/Services/ClienteService.cs',
    'backend/src/Application/Services/CostoEnvioService.cs',
    'backend/src/Application/Services/DireccionGeograficaEdicion.cs',
    'backend/src/Application/Services/EmpresaConfiguracionService.cs',
    'backend/src/Application/Services/EmpresaService.cs',
    'backend/src/Application/Services/ProveedorService.cs',
    'backend/src/Application/Services/SucursalService.cs',
    'backend/src/Domain/Entities/Cliente.cs',
    'backend/src/Domain/Entities/CostoEnvio.cs',
    'backend/src/Domain/Entities/Empresa.cs',
    'backend/src/Domain/Entities/EmpresaConfiguracion.cs',
    'backend/src/Domain/Entities/IDireccionGeograficaPropietario.cs',
    'backend/src/Domain/Entities/Proveedor.cs',
    'backend/src/Domain/Entities/Sucursal.cs',
    'backend/src/Domain/Entities/TiendaCuentaCliente.cs',
    'backend/src/Domain/ValueObjects/CoberturaEnvioNormalizada.cs',
    'backend/src/Domain/ValueObjects/DireccionGeografica.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226073000_QaDireccionesLogistica.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaDireccionesLogistica.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.DireccionGeografica.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/DireccionNormalizadaModel.cs',
    'backend/src/Infrastructure/Persistence/QaDireccionesPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/QaJerarquiaTerritorialPhysicalContract.cs',
    'backend/src/Infrastructure/Repositories/CostoEnvioRepository.cs',
    'backend/src/Infrastructure/Services/DireccionCatalogoLectura.cs',
    'backend/src/Infrastructure/Services/DireccionGeograficaResolver.cs',
    'backend/tests/Solqaryn.Tests/Application/CoberturaEnvioNormalizadaTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo07DireccionesMySqlTests.cs',
    'frontend/e2e/qa-geo07-direcciones.spec.ts',
    'frontend/public-qa/test/public-journey-api.test.js',
    'frontend/server/public-journey-api.js',
    'frontend/src/app/core/models/cliente.model.ts',
    'frontend/src/app/core/models/costo-envio.model.ts',
    'frontend/src/app/core/models/empresa-configuracion.model.ts',
    'frontend/src/app/core/models/proveedor.model.ts',
    'frontend/src/app/core/models/sucursal.model.ts',
    'frontend/src/app/features/clientes/cliente-form.component.html',
    'frontend/src/app/features/clientes/cliente-form.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/configuracion/empresa-administracion-card.component.ts',
    'frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts',
    'frontend/src/app/features/costos-envio/costos-envio.component.html',
    'frontend/src/app/features/costos-envio/costos-envio.component.ts',
    'frontend/src/app/features/proveedores/proveedor-form.component.html',
    'frontend/src/app/features/proveedores/proveedor-form.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.component.html',
    'frontend/src/app/features/storefront/storefront-checkout.component.ts',
    'frontend/src/app/features/storefront/storefront-cuenta.component.html',
    'frontend/src/app/features/storefront/storefront-cuenta.component.ts',
    'frontend/src/app/features/storefront/storefront-transport.public-qa.ts',
    'frontend/src/app/features/storefront/storefront.models.ts',
    'frontend/src/app/features/sucursales/sucursal-form.component.html',
    'frontend/src/app/features/sucursales/sucursal-form.component.ts',
    'frontend/src/app/services/empresa-configuracion.service.ts',
    'frontend/src/app/shared/direcciones/direccion-selector.component.ts',
}

geo07_initial = before == "2becc1d686e244e3de63ca2af684c04feab0361d" and set(changed)==geo07_files
geo07_recovery1 = before == "1f1a5b0e6fc44e4b42e95364c70e920866f12572" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo07-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Priority3AuthorizationSurfaceTests.cs"
}
geo07_extra = before == "da956e77c351d9932d78bde89077413e1a11fdd9" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py", ".github/workflows/qa-geo07-dirigido.yml",
    "backend/tests/Solqaryn.Tests/QaCheckoutPedidoCobroIntegralMySqlTests.cs"
}
geo07 = geo07_initial or geo07_recovery1 or geo07_extra
if ".github/workflows/qa-geo07-dirigido.yml" in changed and not geo07:
    raise SystemExit("GEO07 scope differs")
if geo07:
    if one or recovery or post_v10:
        raise SystemExit("GEO07 cannot select historical application or deployment")
    prev_geo07=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51914402646"],text=True))
    if (prev_geo07["head_sha"],prev_geo07["head_branch"],prev_geo07["status"],prev_geo07["conclusion"])!=("27b932f01cce656e1ff50b96731c19a5d04b1018","qa","completed","success"):
        raise SystemExit("GEO07 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","27b932f01cce656e1ff50b96731c19a5d04b1018","2becc1d686e244e3de63ca2af684c04feab0361d","--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    if geo07_recovery1:
        anterior=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51916704688"],text=True))
        if (anterior["head_sha"],anterior["head_branch"],anterior["status"],anterior["conclusion"])!=("1f1a5b0e6fc44e4b42e95364c70e920866f12572","qa","completed","failure"):
            raise SystemExit("GEO07 recovery predecessor mismatch")
        def geo07_rec_job(jid,expected,tokens):
            j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}"],text=True))
            l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}/logs"],text=True)
            if j["run_id"]!=51916704688 or j["conclusion"]!=expected or any(token not in l for token in tokens):
                raise SystemExit(f"GEO07 causal job evidence mismatch: {jid}")
            return j,l
        geo07_rec_job(160514194390,"success",["QA_GEO07_SCOPE=PASS","QA_COORDINATED_PLAN=PASS"])
        geo07_rec_job(160514297066,"success",["Passed:     9","No changes have been made to the model since the last migration.","QA_GEO07_MYSQL=PASS"])
        geo07_rec_job(160514297105,"success",["Passed:     6","QA_GEO07_COSTEO=PASS"])
        geo07_rec_job(160514297108,"success",["Passed:    15","QA_GEO07_COMMERCE=PASS"])
        geo07_rec_job(160514297154,"success",["1559 passed","found 0 vulnerabilities","649.22 kB","3 passed","QA_GEO07_CHROMIUM=PASS"])
        geo07_rec_job(160514297147,"failure",["Build succeeded.","Passed:  3137","Failed:     1","Unexpected anonymous endpoint outside the reviewed allowlist: Solqaryn.API.Controllers.CatalogoDireccionesController.Publica"])
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
        print("QA_GEO07_PREVIOUS=PASS 3137 backend, 9 MySQL, 15 comercio, 6 costeo, 1559 frontend, 3 Chromium")
        print("QA_GEO07_AUTH_CAUSAL_ONLY=PASS sin cambio de código ejecutable ni datos")
    if geo07_extra:
        anterior=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51917993501"],text=True))
        if (anterior["head_sha"],anterior["head_branch"],anterior["status"],anterior["conclusion"])!=("da956e77c351d9932d78bde89077413e1a11fdd9","qa","completed","success"):
            raise SystemExit("GEO07 extra evidence predecessor mismatch")
        def geo07_extra_job(jid,tokens):
            j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}"],text=True))
            l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}/logs"],text=True)
            if j["run_id"]!=51917993501 or j["conclusion"]!="success" or any(token not in l for token in tokens):
                raise SystemExit(f"GEO07 extra predecessor evidence mismatch: {jid}")
        geo07_extra_job(160518293285,["QA_GEO07_PREVIOUS=PASS 3137 backend, 9 MySQL, 15 comercio, 6 costeo, 1559 frontend, 3 Chromium","QA_GEO07_AUTH_CAUSAL_ONLY=PASS","QA_GEO07_SCOPE=PASS","QA_COORDINATED_PLAN=PASS"])
        geo07_extra_job(160518515044,["Build succeeded.","0 Warning(s)","0 Error(s)","Passed:    19","QA_GEO07_AUTH_CAUSAL=PASS"])
        subprocess.check_call(["git","diff","--exit-code","1f1a5b0e6fc44e4b42e95364c70e920866f12572",head,"--","backend/src","backend/ops","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
        print("QA_GEO07_PREVIOUS_CHAIN=PASS 3137 backend, 19 autorizacion, 9 MySQL, 15 comercio, 6 costeo, 1559 frontend, 3 Chromium")
        print("QA_GEO07_EXTRA_ONLY=PASS nueva prueba integral normalizada sin cambios ejecutables")
    print("QA_GEO07_SCOPE=PASS isolated_schema_only predecessor=51914402646")
geo08_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo08-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/LocalizacionRegionalController.cs',
    'backend/src/API/Controllers/TenantContextController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/EmpresaConfiguracionDto.cs',
    'backend/src/Application/DTOs/FacturaDto.cs',
    'backend/src/Application/DTOs/LocalizacionRegionalDto.cs',
    'backend/src/Application/DTOs/TiendaBootstrapDto.cs',
    'backend/src/Application/Interfaces/ILocalizacionRegionalService.cs',
    'backend/src/Application/Services/EmpresaConfiguracionService.cs',
    'backend/src/Application/Services/FacturaMonedaFormato.cs',
    'backend/src/Application/Services/FacturaService.cs',
    'backend/src/Application/Services/TiendaBootstrapService.cs',
    'backend/src/Domain/Entities/ConfigEmpresa.cs',
    'backend/src/Domain/Entities/EmpresaConfiguracion.cs',
    'backend/src/Domain/Entities/ILocalizacionRegionalPropietario.cs',
    'backend/src/Domain/Entities/Usuario.cs',
    'backend/src/Domain/Entities/UsuarioEmpresa.cs',
    'backend/src/Domain/ValueObjects/LimitesDiaCivil.cs',
    'backend/src/Domain/ValueObjects/PresentacionRegional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226080500_QaLocalizacionRegional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaLocalizacionRegional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.LocalizacionRegional.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CalendarioEmpresa.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/LocalizacionRegionalModel.cs',
    'backend/src/Infrastructure/Persistence/QaLocalizacionRegionalPhysicalContract.cs',
    'backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs',
    'backend/src/Infrastructure/Repositories/TrazabilidadInventarioRepository.cs',
    'backend/src/Infrastructure/Services/CargaMasivaService.cs',
    'backend/src/Infrastructure/Services/EmpresaDocumentoIdentity.cs',
    'backend/src/Infrastructure/Services/LocalizacionRegionalService.cs',
    'backend/src/Infrastructure/Services/QuestPdfFacturaPerfilesService.cs',
    'backend/src/Infrastructure/Services/ReporteAdministrativoService.cs',
    'backend/tests/Solqaryn.Tests/Application/LimitesDiaCivilTests.cs',
    'backend/tests/Solqaryn.Tests/Application/PresentacionRegionalTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo08LocalizacionMySqlTests.cs',
    'docs/adr/QA_GEO_08_LOCALIZACION_REGIONAL.md',
    'frontend/e2e/qa-geo08-localizacion.spec.ts',
    'frontend/src/app/app.component.ts',
    'frontend/src/app/core/models/empresa-configuracion.model.ts',
    'frontend/src/app/features/asientos-contables/asientos-contables.component.html',
    'frontend/src/app/features/asientos-contables/asientos-contables.component.ts',
    'frontend/src/app/features/asientos-contables/evento-contable-panel.component.ts',
    'frontend/src/app/features/auditoria/auditoria-list.component.html',
    'frontend/src/app/features/auditoria/auditoria-list.component.ts',
    'frontend/src/app/features/caja/caja-flujo-shell.component.ts',
    'frontend/src/app/features/cargas-masivas/cargas-masivas.component.html',
    'frontend/src/app/features/cargas-masivas/cargas-masivas.component.ts',
    'frontend/src/app/features/categorias/categorias-list.component.ts',
    'frontend/src/app/features/clientes/cliente-form.component.html',
    'frontend/src/app/features/clientes/cliente-form.component.ts',
    'frontend/src/app/features/clientes/clientes-list.component.html',
    'frontend/src/app/features/clientes/clientes-list.component.ts',
    'frontend/src/app/features/compras/compra-detail.component.html',
    'frontend/src/app/features/compras/compra-detail.component.ts',
    'frontend/src/app/features/compras/compra-form.component.html',
    'frontend/src/app/features/compras/compra-form.component.ts',
    'frontend/src/app/features/compras/compras-list.component.html',
    'frontend/src/app/features/compras/compras-list.component.ts',
    'frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts',
    'frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts',
    'frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts',
    'frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/configuracion/email-empresarial-card.component.ts',
    'frontend/src/app/features/configuracion/empresa-administracion-card.component.ts',
    'frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts',
    'frontend/src/app/features/configuracion/respaldo-empresa-card.component.ts',
    'frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts',
    'frontend/src/app/features/costos-envio/costos-envio.component.html',
    'frontend/src/app/features/costos-envio/costos-envio.component.ts',
    'frontend/src/app/features/cotizaciones/cotizaciones.components.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.spec.ts',
    'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.ts',
    'frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts',
    'frontend/src/app/features/dashboard/dashboard.component.html',
    'frontend/src/app/features/dashboard/dashboard.component.ts',
    'frontend/src/app/features/descuentos/descuentos-list.component.html',
    'frontend/src/app/features/descuentos/descuentos-list.component.ts',
    'frontend/src/app/features/estados-financieros/estados-financieros.component.html',
    'frontend/src/app/features/estados-financieros/estados-financieros.component.ts',
    'frontend/src/app/features/facturas/factura-fiscal-emision.component.ts',
    'frontend/src/app/features/facturas/factura-pagos.component.html',
    'frontend/src/app/features/facturas/factura-pagos.component.ts',
    'frontend/src/app/features/facturas/factura-view.component.html',
    'frontend/src/app/features/facturas/factura-view.component.ts',
    'frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts',
    'frontend/src/app/features/finanzas/finanzas.component.html',
    'frontend/src/app/features/finanzas/finanzas.component.ts',
    'frontend/src/app/features/impuestos/impuestos-list.component.ts',
    'frontend/src/app/features/inventario/ajuste-detail.component.ts',
    'frontend/src/app/features/inventario/ajuste-form.component.ts',
    'frontend/src/app/features/inventario/ajustes-list.component.ts',
    'frontend/src/app/features/inventario/costeo-inventario.component.ts',
    'frontend/src/app/features/inventario/movimientos-list.component.html',
    'frontend/src/app/features/inventario/movimientos-list.component.ts',
    'frontend/src/app/features/inventario/reserva-inventario-detail.component.ts',
    'frontend/src/app/features/inventario/reserva-inventario-form.component.spec.ts',
    'frontend/src/app/features/inventario/reserva-inventario-form.component.ts',
    'frontend/src/app/features/inventario/reservas-inventario-list.component.ts',
    'frontend/src/app/features/inventario/transferencia-detail.component.ts',
    'frontend/src/app/features/metodos-pago/metodos-pago.component.ts',
    'frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts',
    'frontend/src/app/features/ordenes-compra/ordenes-compra-shell.component.ts',
    'frontend/src/app/features/ordenes-compra/qa-purchase-variant-selection.spec.ts',
    'frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts',
    'frontend/src/app/features/perfil/perfil.component.html',
    'frontend/src/app/features/perfil/perfil.component.ts',
    'frontend/src/app/features/periodos-contables/periodos-contables.component.ts',
    'frontend/src/app/features/productos/producto-combination-generator.component.html',
    'frontend/src/app/features/productos/producto-combination-generator.component.ts',
    'frontend/src/app/features/productos/producto-detail.component.html',
    'frontend/src/app/features/productos/producto-detail.component.ts',
    'frontend/src/app/features/productos/producto-variantes.component.html',
    'frontend/src/app/features/productos/producto-variantes.component.ts',
    'frontend/src/app/features/productos/productos-list.component.html',
    'frontend/src/app/features/productos/productos-list.component.ts',
    'frontend/src/app/features/productos/trazabilidad-variante-panel.component.ts',
    'frontend/src/app/features/proveedores/proveedores-list.component.html',
    'frontend/src/app/features/proveedores/proveedores-list.component.ts',
    'frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.ts',
    'frontend/src/app/features/rentabilidad/tabla/rentabilidad-resultados-tabla/rentabilidad-resultados-tabla.component.html',
    'frontend/src/app/features/rentabilidad/tabla/rentabilidad-resultados-tabla/rentabilidad-resultados-tabla.component.ts',
    'frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.html',
    'frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.ts',
    'frontend/src/app/features/reportes-compras/tabla/reportes-compras-tabla.component.html',
    'frontend/src/app/features/reportes-compras/tabla/reportes-compras-tabla.component.ts',
    'frontend/src/app/features/reportes-inventario/kardex/kardex.component.ts',
    'frontend/src/app/features/reportes-inventario/reconciliacion/reconciliacion.component.ts',
    'frontend/src/app/features/reportes-inventario/stock-health/stock-health.component.ts',
    'frontend/src/app/features/reportes-inventario/valorizacion/valorizacion.component.ts',
    'frontend/src/app/features/reportes-ventas/detalle/reporte-ventas-detalle.component.ts',
    'frontend/src/app/features/reportes-ventas/resumen/reporte-ventas-resumen.component.spec.ts',
    'frontend/src/app/features/reportes-ventas/resumen/reporte-ventas-resumen.component.ts',
    'frontend/src/app/features/roles/roles-list.component.ts',
    'frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.html',
    'frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts',
    'frontend/src/app/features/storefront/moneda-publica.spec.ts',
    'frontend/src/app/features/storefront/moneda-publica.ts',
    'frontend/src/app/features/storefront/storefront-checkout.component.ts',
    'frontend/src/app/features/storefront/storefront-checkout.rules.ts',
    'frontend/src/app/features/storefront/storefront-cuenta.component.html',
    'frontend/src/app/features/storefront/storefront-cuenta.component.ts',
    'frontend/src/app/features/storefront/storefront-identidad.service.ts',
    'frontend/src/app/features/storefront/storefront-pedido.component.ts',
    'frontend/src/app/features/storefront/storefront-producto.component.ts',
    'frontend/src/app/features/storefront/storefront-productos.component.html',
    'frontend/src/app/features/storefront/storefront-seo.service.ts',
    'frontend/src/app/features/storefront/storefront.models.ts',
    'frontend/src/app/features/tipo-clientes/tipo-clientes-list.component.ts',
    'frontend/src/app/features/usuarios/usuario-detail.component.html',
    'frontend/src/app/features/usuarios/usuario-detail.component.ts',
    'frontend/src/app/features/ventas/devoluciones-cliente/devoluciones-cliente.components.ts',
    'frontend/src/app/features/ventas/notas-credito-cliente/notas-credito-cliente.components.ts',
    'frontend/src/app/features/ventas/venta-detail.component.html',
    'frontend/src/app/features/ventas/venta-detail.component.ts',
    'frontend/src/app/features/ventas/venta-form.component.html',
    'frontend/src/app/features/ventas/venta-form.component.ts',
    'frontend/src/app/features/ventas/ventas-list.component.html',
    'frontend/src/app/features/ventas/ventas-list.component.ts',
    'frontend/src/app/services/empresa-configuracion.service.ts',
    'frontend/src/app/services/empresa-identidad.service.ts',
    'frontend/src/app/shared/consulta-registro/consulta-registro.ts',
    'frontend/src/app/shared/historial-comercial/historial-comercial-dialog.component.ts',
    'frontend/src/app/shared/localizacion/formato-regional.pipes.ts',
    'frontend/src/app/shared/localizacion/formato-regional.service.ts',
    'frontend/src/app/shared/localizacion/formato-regional.spec.ts',
    'frontend/src/app/shared/localizacion/formato-regional.ts',
    'frontend/src/app/shared/localizacion/localizacion-personal-card.component.ts',
    'frontend/src/app/shared/localizacion/localizacion-selector.component.ts',
    'frontend/src/app/shared/localizacion/localizacion.model.ts',
}
geo08_initial = before == "8b4879139154932d1d085aa1eba5915ec5b0e46b" and set(changed)==geo08_files
geo08_recovery_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo08-dirigido.yml',
    'CHANGELOG_AI.md',
    'backend/src/Application/Services/TiendaBootstrapService.cs',
    'backend/tests/Solqaryn.Tests/TiendaBootstrapServiceTests.cs',
}
geo08_recovery1 = before == "891a1b7577369289e4f96dbb84c625708551134c" and set(changed)==geo08_recovery_files
geo08 = geo08_initial or geo08_recovery1
if ".github/workflows/qa-geo08-dirigido.yml" in changed and not geo08:
    raise SystemExit("GEO08 scope differs")
if geo08:
    if one or recovery or post_v10:
        raise SystemExit("GEO08 cannot select historical application or deployment")
    prev_geo08=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51918348546"],text=True))
    if (prev_geo08["head_sha"],prev_geo08["head_branch"],prev_geo08["status"],prev_geo08["conclusion"])!=("40492caf444ef9fbba353760f4675469e0122236","qa","completed","success"):
        raise SystemExit("GEO08 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","40492caf444ef9fbba353760f4675469e0122236","8b4879139154932d1d085aa1eba5915ec5b0e46b","--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    if geo08_recovery1:
        anterior=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51921849591"],text=True))
        if (anterior["head_sha"],anterior["head_branch"],anterior["status"],anterior["conclusion"])!=("891a1b7577369289e4f96dbb84c625708551134c","qa","completed","failure"):
            raise SystemExit("GEO08 recovery predecessor mismatch")
        def geo08_job(jid,expected,tokens):
            j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}"],text=True))
            l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}/logs"],text=True)
            import re
            l=re.sub(r"\x1b\[[0-9;]*m","",l)
            if j["run_id"]!=51921849591 or j["head_sha"]!="891a1b7577369289e4f96dbb84c625708551134c" or j["conclusion"]!=expected or any(t not in l for t in tokens):
                raise SystemExit(f"GEO08 causal job evidence mismatch: {jid}")
        geo08_job(160530729945,"success",["QA_GEO08_SCOPE=PASS","QA_COORDINATED_PLAN=PASS changes=180"])
        geo08_job(160531103285,"success",["1562 passed","found 0 vulnerabilities","647.86 kB","3 passed","QA_GEO08_CHROMIUM=PASS"])
        geo08_job(160531103201,"success",["Passed:     6","QA_GEO08_COSTEO=PASS"])
        geo08_job(160531103208,"success",["No changes have been made to the model since the last migration.","QA_GEO08_MYSQL=PASS"])
        geo08_job(160531103255,"success",["QA_GEO08_COMMERCE=PASS"])
        geo08_job(160531103243,"failure",["Build succeeded.","0 Warning(s)","0 Error(s)","Passed:  3153","Failed:     1","Contacto_exige_propietario_y_respeta_borrado_en_la_misma_empresa","exactly 4 times, but was 6 times"])
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend","backend/src/Infrastructure.Migrations","backend/src/Infrastructure/Persistence","backend/ops","backend/src/Domain"])
        print("QA_GEO08_PREVIOUS=PASS 3153 backend, frontend1562, Chromium3, costeo6, MySQL y comercio aprobados")
        print("QA_GEO08_BOOTSTRAP_CAUSAL_ONLY=PASS sin cambios en esquema ni datos, revalidación dirigida de bootstrap")
    print("QA_GEO08_SCOPE=PASS isolated_schema_only predecessor=51918348546")
geo09_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo09-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/ops/tenant-backup-manifest.qa.json',
    'backend/src/API/Controllers/CatalogoFiscalRegionalController.cs',
    'backend/src/API/Controllers/FacturacionFiscalController.cs',
    'backend/src/API/Program.cs',
    'backend/src/Application/DTOs/CalculoDto.cs',
    'backend/src/Application/DTOs/FacturaDto.cs',
    'backend/src/Application/DTOs/ImpuestoDto.cs',
    'backend/src/Application/DTOs/PerfilFiscalRegionalDto.cs',
    'backend/src/Application/Interfaces/IPerfilFiscalRegionalService.cs',
    'backend/src/Application/Services/CalculoService.cs',
    'backend/src/Application/Services/CheckoutTiendaService.cs',
    'backend/src/Application/Services/CompraService.cs',
    'backend/src/Application/Services/FacturaService.cs',
    'backend/src/Application/Services/ImpuestoService.cs',
    'backend/src/Application/Services/VentaService.PedidoFacturacion.cs',
    'backend/src/Application/Services/VentaService.cs',
    'backend/src/Domain/Entities/Compra.cs',
    'backend/src/Domain/Entities/ConfigEmpresa.cs',
    'backend/src/Domain/Entities/Factura.cs',
    'backend/src/Domain/Entities/Impuesto.cs',
    'backend/src/Domain/Entities/PerfilFiscalRegional.cs',
    'backend/src/Domain/Entities/Venta.cs',
    'backend/src/Domain/ValueObjects/FiscalCheckoutSnapshot.cs',
    'backend/src/Infrastructure.Migrations/Migrations/20261226085500_QaPerfilesFiscalesRegionales.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.QaFiscalRegional.cs',
    'backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.FiscalRegional.cs',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs',
    'backend/src/Infrastructure/Persistence/FiscalRegionalModel.cs',
    'backend/src/Infrastructure/Persistence/QaFiscalRegionalPhysicalContract.cs',
    'backend/src/Infrastructure/Services/FiscalInternoService.cs',
    'backend/src/Infrastructure/Services/PerfilFiscalRegionalService.cs',
    'backend/src/Infrastructure/Services/SecuenciaDocumentoService.cs',
    'backend/src/Infrastructure/Services/SeedFiscalService.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo08LocalizacionMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo09FiscalRegionalMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/SeedFiscalMySqlIntegrationTests.cs',
    'backend/tests/Solqaryn.Tests/SeedFiscalServiceTests.cs',
    'docs/adr/QA_GEO_09_PERFILES_FISCALES_REGIONALES.md',
    'frontend/e2e/qa-geo09-fiscal.spec.ts',
    'frontend/src/app/core/models/factura.model.ts',
    'frontend/src/app/core/models/impuesto.model.ts',
    'frontend/src/app/features/configuracion/catalogo-fiscal-regional-dialog.component.ts',
    'frontend/src/app/features/configuracion/configuracion.component.html',
    'frontend/src/app/features/configuracion/configuracion.component.ts',
    'frontend/src/app/features/facturas/factura-view.component.html',
    'frontend/src/app/features/impuestos/impuesto-form.component.html',
    'frontend/src/app/features/impuestos/impuesto-form.component.ts',
    'frontend/src/app/services/impuesto.service.ts',
}
geo09_initial = before == "32f837da98b9d599fcc745f718ace193dee31e47" and set(changed)==geo09_files
geo09_recovery_files = {
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo09-dirigido.yml',
    'CHANGELOG_AI.md',
    'backend/src/Infrastructure/Persistence/AppDbContext.cs',
    'backend/src/Infrastructure/Persistence/FiscalRegionalModel.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo01CatalogoSqliteTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo02JerarquiaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo04DocumentosMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo05MonedaMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo06TiposCambioMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/QaGeo07DireccionesMySqlTests.cs',
    'backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs',
    'frontend/e2e/modales-costos-envio.spec.ts',
}
geo09_recovery1 = before == "87cefa261b3d77d38d316a8ea9aec57fb2c98863" and set(changed)==geo09_recovery_files
geo09 = geo09_initial or geo09_recovery1
if ".github/workflows/qa-geo09-dirigido.yml" in changed and not geo09:
    raise SystemExit("GEO09 scope differs")
if geo09:
    if one or recovery or post_v10:
        raise SystemExit("GEO09 cannot select historical application or deployment")
    prior_geo09=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51922948453"],text=True))
    if (prior_geo09["head_sha"],prior_geo09["head_branch"],prior_geo09["status"],prior_geo09["conclusion"])!=("bf80a436ab18479c0bef051b3e75829f13ee2395","qa","completed","success"):
        raise SystemExit("GEO09 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","bf80a436ab18479c0bef051b3e75829f13ee2395","32f837da98b9d599fcc745f718ace193dee31e47","--","backend","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","frontend/package.json","frontend/package-lock.json"])
    subprocess.check_call(["git","diff","--check",before,head])
    if geo09_recovery1:
        anterior=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51927100445"],text=True))
        if (anterior["head_sha"],anterior["head_branch"],anterior["status"],anterior["conclusion"])!=("87cefa261b3d77d38d316a8ea9aec57fb2c98863","qa","completed","failure"):
            raise SystemExit("GEO09 recovery predecessor mismatch")
        def geo09_job(jid,expected,tokens):
            j=json.loads(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}"],text=True))
            l=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/solqaryn/Solqaryn/actions/jobs/{jid}/logs"],text=True)
            l=re.sub(r"\x1b\[[0-9;]*m","",l)
            if j["run_id"]!=51927100445 or j["head_sha"]!="87cefa261b3d77d38d316a8ea9aec57fb2c98863" or j["conclusion"]!=expected or any(t not in l for t in tokens):
                raise SystemExit(f"GEO09 causal job evidence mismatch: {jid}")
        geo09_job(160547479898,"success",["QA_GEO09_SCOPE=PASS","QA_COORDINATED_PLAN=PASS changes=55"])
        geo09_job(160547701442,"failure",["Build succeeded.","0 Warning(s)","0 Error(s)","Passed:  3142","Failed:    12","AUTOINCREMENT is only allowed on an INTEGER PRIMARY KEY","Expected: 174","Actual:   178"])
        geo09_job(160547701475,"success",["1562 passed","found 0 vulnerabilities","647.86 kB","3 passed","QA_GEO09_CHROMIUM=PASS"])
        geo09_job(160547701467,"failure",["Failed:     5", "Passed:     8", "Expected: 174", "Actual:   178"])
        geo09_job(160547701396,"success",["Passed:    16", "QA_GEO09_COMMERCE=PASS"])
        geo09_job(160547701463,"success",["Passed:     6", "QA_GEO09_COSTEO=PASS"])
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","frontend/src","frontend/public-qa","frontend/package.json","frontend/package-lock.json"])
        print("QA_GEO09_PREVIOUS=PASS frontend 1562, Chromium 3/16, costeo and other successful jobs preserved; only causal recovery gates run")
    print("QA_GEO09_SCOPE=PASS isolated_schema_only predecessor=51922948453")
# GEO10: ensayo de SQL exacto sin cambios de producto o despliegue.
geo10_files = {
    '.github/qa/qa-geo10-mysql-cli.py',
    '.github/qa/qa-geo10-unresolved.sql',
    '.github/qa/qa-ui01-cierre-plan.py',
    '.github/workflows/qa-geo10-dirigido.yml',
    '.github/workflows/qa-ui01-cierre-unico.yml',
    'CHANGELOG_AI.md',
    'backend/tests/Solqaryn.Tests/Application/QaGeo10MigracionLocalizacionMySqlTests.cs',
    'docs/adr/ADR_QA_GEO_10_MIGRACION_LOCALIZACION.md',
 }
geo10_initial = before == "ccb7f233cde89e3e6017147bf17ba0418ef0c70e" and set(changed)==geo10_files
geo10_recovery1 = before == "5bdd1204939ffd7a324a7f70a8981f972273ba82" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-geo10-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10MigracionLocalizacionMySqlTests.cs",
    "CHANGELOG_AI.md",
}
geo10_recovery2 = before == "1c6957a1e8db62225095beb4301eb7426bf61cc3" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/qa/qa-geo10-mysql-cli.py",
    ".github/workflows/qa-geo10-dirigido.yml",
    "CHANGELOG_AI.md",
}
geo10_recovery3 = before == "1641eeff7ff81ed05c308dea6a2c17a0c61f8e4b" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-geo10-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10MigracionLocalizacionMySqlTests.cs",
    "CHANGELOG_AI.md",
}
geo10_recovery4 = before == "ef97cb76b4d08dae8ae60693f53f1e2341880ad0" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/qa/qa-geo10-unresolved.sql",
    ".github/workflows/qa-geo10-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10MigracionLocalizacionMySqlTests.cs",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10BaselineFixture.cs",
    "CHANGELOG_AI.md",
}
geo10_recovery5 = before == "0f91a71ed9277b419e1a5ccea4e398e63b63396e" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-geo10-dirigido.yml",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10MigracionLocalizacionMySqlTests.cs",
    "backend/tests/Solqaryn.Tests/Application/QaGeo10BaselineFixture.cs",
    "CHANGELOG_AI.md",
}
geo10_recovery6 = before == "ed7d0f35d03dc25d2ccf661bbc37fd13c02cdc02" and set(changed)=={
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/qa/qa-geo10-mysql-cli.py",
    ".github/workflows/qa-geo10-dirigido.yml",
    "CHANGELOG_AI.md",
}
geo10 = geo10_initial or geo10_recovery1 or geo10_recovery2 or geo10_recovery3 or geo10_recovery4 or geo10_recovery5 or geo10_recovery6
if ".github/workflows/qa-geo10-dirigido.yml" in changed and not geo10:
    raise SystemExit("GEO10 scope differs")
if geo10:
    if one or recovery or post_v10:
        raise SystemExit("GEO10 cannot select historical application or deployment")
    prior_geo10=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51928352994"],text=True))
    if (prior_geo10["head_sha"],prior_geo10["head_branch"],prior_geo10["status"],prior_geo10["conclusion"])!=("a96704a843e3cf906552b202ebda4efa7392c570","qa","completed","success"):
        raise SystemExit("GEO10 predecessor not certified")
    subprocess.check_call(["git","diff","--exit-code","a96704a843e3cf906552b202ebda4efa7392c570",before,"--","backend/src","backend/ops","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend","scripts","render.yaml","ops",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--check",before,head])
    if geo10_recovery1:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51930003057"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("5bdd1204939ffd7a324a7f70a8981f972273ba82","qa","completed","failure"):
            raise SystemExit("GEO10 recovery predecessor mismatch")
    if geo10_recovery2:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51930212780"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("1c6957a1e8db62225095beb4301eb7426bf61cc3","qa","completed","failure"):
            raise SystemExit("GEO10 delimiter recovery predecessor mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend"])
    if geo10_recovery3:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51930815711"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("1641eeff7ff81ed05c308dea6a2c17a0c61f8e4b","qa","completed","failure"):
            raise SystemExit("GEO10 fixture recovery predecessor mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend",".github/qa/qa-geo10-mysql-cli.py",".github/qa/qa-geo10-unresolved.sql"])
    if geo10_recovery4:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51931287911"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("ef97cb76b4d08dae8ae60693f53f1e2341880ad0","qa","completed","failure"):
            raise SystemExit("GEO10 historical fixture recovery predecessor mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend",".github/qa/qa-geo10-mysql-cli.py"])
    if geo10_recovery5:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51931933304"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("0f91a71ed9277b419e1a5ccea4e398e63b63396e","qa","completed","failure"):
            raise SystemExit("GEO10 historical fixture contract mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend/src","backend/ops","frontend",".github/qa/qa-geo10-mysql-cli.py",".github/qa/qa-geo10-unresolved.sql"])
    if geo10_recovery6:
        interrupted=json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/runs/51932512127"],text=True))
        if (interrupted["head_sha"],interrupted["head_branch"],interrupted["status"],interrupted["conclusion"])!=("ed7d0f35d03dc25d2ccf661bbc37fd13c02cdc02","qa","completed","failure"):
            raise SystemExit("GEO10 SQL framing recovery predecessor mismatch")
        subprocess.check_call(["git","diff","--exit-code",before,head,"--","backend","frontend",".github/qa/qa-geo10-unresolved.sql"])
    print("QA_GEO10_SCOPE=PASS exact_test_only predecessor=51928352994")
with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
    out.write("geo10=" + ("true" if geo10 else "false") + "\n")
    out.write("geo09=" + ("true" if geo09 else "false") + "\n")
    out.write("geo08=" + ("true" if geo08 else "false") + "\n")
    out.write("geo07=" + ("true" if geo07 else "false") + "\n")
    out.write("geo06=" + ("true" if geo06 else "false") + "\n")
    out.write("geo05=" + ("true" if geo05 else "false") + "\n")
    out.write("geo04=" + ("true" if geo04 else "false") + "\n")
    out.write("geo03=" + ("true" if geo03 else "false") + "\n")
    out.write("geo02=" + ("true" if geo02 else "false") + "\n")
    out.write("geo01=" + ("true" if geo01 else "false") + "\n")
    out.write("geo01_repair=" + ("true" if geo01_repair else "false") + "\n")
    out.write("geo01_fixture=" + ("true" if geo01_fixture else "false") + "\n")
    out.write("geo01_targeted=" + ("true" if geo01_targeted else "false") + "\n")
    out.write("ux06_final=" + ("true" if ux06_final else "false") + "\n")
    out.write("ux06_directed=" + ("true" if ux06_directed else "false") + "\n")
    out.write("ux05_causal=" + ("true" if ux05_causal else "false") + "\n")
    out.write("favicon_causal=" + ("true" if favicon_causal else "false") + "\n")
    out.write("configuracion_causal=" + ("true" if configuracion_causal else "false") + "\n")
    out.write("homologacion_retry=" + ("true" if homologacion_retry else "false") + "\n")
    out.write("homologacion_matrix=" + json.dumps(homologacion_matrix) + "\n")
    out.write("homologacion_casos=" + json.dumps(homologacion_casos, ensure_ascii=False) + "\n")
    out.write("p6_retry=" + ("true" if p6_retry else "false") + "\n")
    out.write("p6_profit=" + ("true" if p6_profit else "false") + "\n")
    out.write("p5_flow_backend=" + ("true" if p5_flow_backend else "false") + "\n")
    out.write("p4_rev_backend=" + ("true" if p4_rev_backend else "false") + "\n")
    out.write("p4_backend=" + ("true" if p4_backend else "false") + "\n")
    out.write("p3_backend=" + ("true" if p3_backend else "false") + "\n")
    out.write("lote13_compras_geometry=" + ("true" if lote13_compras_geometry else "false") + "\n")
    out.write("lote13_compras_live=" + ("true" if lote13_compras_live else "false") + "\n")
    out.write("lote12_topologia_recovery=" + ("true" if lote12_topologia_recovery else "false") + "\n")
    out.write("lote12_topologia_live=" + ("true" if lote12_topologia_live else "false") + "\n")
    out.write("lote11_detail_live=" + ("true" if lote11_detail_live else "false") + "\n")
    out.write("lote11_residual_live=" + ("true" if lote11_residual_live else "false") + "\n")
    out.write("lote11_form_live=" + ("true" if lote11_form_live else "false") + "\n")
    out.write("lote11_form_retry=" + ("true" if lote11_form_retry else "false") + "\n")
    out.write("lote11_certificacion=" + ("true" if lote11_certificacion else "false") + "\n")
    out.write("lote11_evidence_retry=" + ("true" if lote11_evidence_retry else "false") + "\n")
    out.write("lote11_productos=" + ("true" if lote11_productos else "false") + "\n")
    out.write("lote10_inventario=" + ("true" if lote10_inventario else "false") + "\n")
    out.write("lote10_visual_retry=" + ("true" if lote10_visual_retry else "false") + "\n")
    out.write("lote10_live_retry=" + ("true" if lote10_live_retry else "false") + "\n")
    out.write("lote09_admin=" + ("true" if lote09_admin else "false") + "\n")
    out.write("lote08_roles=" + ("true" if lote08_roles else "false") + "\n")
    out.write("lote07_comercial=" + ("true" if lote07_comercial else "false") + "\n")
    out.write("lote07_login_recovery=" + ("true" if lote07_login_recovery else "false") + "\n")
    out.write("lote06_recovery=" + ("true" if lote06_recovery else "false") + "\n")
    out.write("lote06_formularios=" + ("true" if lote06_formularios else "false") + "\n")
    out.write("lote05_formularios=" + ("true" if lote05_formularios else "false") + "\n")
    out.write("lote04_formularios=" + ("true" if lote04_formularios else "false") + "\n")
    out.write("lote04_retry=" + ("true" if lote04_retry else "false") + "\n")
    out.write("lote04_live_only=" + ("true" if lote04_live_only else "false") + "\n")
    out.write("lote04_empty_recovery=" + ("true" if lote04_empty_recovery else "false") + "\n")
    out.write("lote04_category_final=" + ("true" if lote04_category_final else "false") + "\n")
    out.write("lote03_formularios=" + ("true" if lote03_formularios else "false") + "\n")
    out.write("lote02_segmentacion=" + ("true" if lote02_segmentacion else "false") + "\n")
    out.write("lote02_granular_retry=" + ("true" if lote02_granular_retry else "false") + "\n")
    out.write("lote02_granular=" + ("true" if lote02_granular else "false") + "\n")
    out.write("lote02_retry=" + ("true" if lote02_retry else "false") + "\n")
    for gate, paths in patterns.items():
        required = False if (geo10 or geo09 or geo08 or geo07 or geo06 or geo05 or geo04 or geo03 or geo02 or geo01_repair or geo01_targeted) else (gate == "ci") if geo01 else (gate == "sweep") if ux06_final else False if ux06_directed else (gate == "sweep") if ux05_causal else False if favicon_causal else (gate in ("sweep","smoke")) if configuracion_causal else (gate == "sweep") if homologacion_retry else (gate == "smoke") if fn06_p2 else False if identity_fixtures else (gate == "smoke") if (identity_hostinger_smoke or identity_admin_qa_smoke) else False if (p6_retry or p6_profit or p5_flow_backend or p4_rev_backend or p4_backend or p3_backend or lote13_compras_live or lote13_compras_geometry) else (gate == "sweep") if lote12_topologia_recovery else False if lote12_topologia_live else (gate == "sweep") if lote11_form_retry else False if (lote10_live_retry or lote11_evidence_retry or lote11_certificacion or lote11_form_live or lote11_detail_live) else (gate in ("ci","sweep","smoke")) if (lote10_inventario or lote11_productos) else (gate in ("ci", "smoke")) if lote09_admin else False if lote04_live_only else (gate in ("ci","sweep","smoke")) if (lote03_formularios or lote04_formularios or lote05_formularios or lote06_formularios or lote07_login_recovery or lote07_comercial or lote08_roles) else (gate == "ci") if lote02_segmentacion else (gate == "sweep") if lote02_granular_retry else (gate in ("ci", "sweep", "smoke")) if lote02_granular else (gate == "sweep") if lote02_retry else False if (cxp_retry or cxc_retry) else (gate in ("ci","smoke")) if (supplier_forms or receipt_integral or sales_lists or cxp_integral or cxc_integral or lote15_listas or lote16_detalles or lote17_ventas or lote18_finanzas or lote19_operaciones or lote21_detalles) else ((gate == "sweep") if catalog_retry else (not (recovery or post_v10 or product_retry or consumer_batch or purchase_batch or purchase_editor_batch or administration_batch or administration_retry) and (one or any(fnmatch.fnmatchcase(p, pattern) for p in changed for pattern in paths))))
        out.write(gate + "=" + ("true" if required else "false") + "\n")
    out.write("one_shot=" + ("true" if one or recovery else "false") + "\n")
    out.write("recovery=" + ("true" if recovery else "false") + "\n")
    out.write("post_v10=" + ("true" if post_v10 else "false") + "\n")
    out.write("product_retry=" + ("true" if product_retry else "false") + "\n")
    out.write("consumer_batch=" + ("true" if consumer_batch else "false") + "\n")
    out.write("purchase_batch=" + ("true" if purchase_batch else "false") + "\n")
    out.write("purchase_browser_retry=" + ("true" if purchase_browser_retry else "false") + "\n")
    out.write("purchase_editor_batch=" + ("true" if purchase_editor_batch else "false") + "\n")
    out.write("administration_batch=" + ("true" if administration_batch or administration_retry or lote09_admin else "false") + "\n")
    out.write("administration_retry=" + ("true" if administration_retry else "false") + "\n")
    out.write("catalog_retry=" + ("true" if catalog_retry else "false") + "\n")
    out.write("supplier_forms=" + ("true" if supplier_forms else "false") + "\n")
    out.write("lote14_listas=" + ("true" if lote14_listas else "false") + "\n")
    out.write("lote15_listas=" + ("true" if lote15_listas else "false") + "\n")
    out.write("lote16_detalles=" + ("true" if lote16_detalles else "false") + "\n")
    out.write("lote17_ventas=" + ("true" if lote17_ventas else "false") + "\n")
    out.write("lote18_finanzas=" + ("true" if lote18_finanzas else "false") + "\n")
    out.write("lote19_operaciones=" + ("true" if lote19_operaciones else "false") + "\n")
    out.write("lote21_detalles=" + ("true" if lote21_detalles else "false") + "\n")
    out.write("receipt_integral=" + ("true" if receipt_integral else "false") + "\n")
    out.write("receipt_list=" + ("true" if receipt_list else "false") + "\n")
    out.write("receipt_form=" + ("true" if receipt_form else "false") + "\n")
    out.write("receipt_evaluation=" + ("true" if receipt_evaluation else "false") + "\n")
    out.write("sales_lists=" + ("true" if sales_lists else "false") + "\n")
    out.write("cxp_integral=" + ("true" if cxp_integral else "false") + "\n")
    out.write("cxc_integral=" + ("true" if cxc_integral else "false") + "\n")
    out.write("cxc_retry=" + ("true" if cxc_retry else "false") + "\n")
    out.write("cxp_retry=" + ("true" if cxp_retry else "false") + "\n")
    out.write("cxp_browser_retry=" + ("true" if cxp_browser_retry else "false") + "\n")
    out.write("catalog_live_probe=" + ("true" if catalog_recovery else "false") + "\n")
    out.write("equivalent_sha=" + (POST_V10_BASE if post_v10 else "") + "\n")
print("QA_COORDINATED_PLAN=PASS changes=" + str(len(changed)) + " one_shot=" + str(one or recovery))
