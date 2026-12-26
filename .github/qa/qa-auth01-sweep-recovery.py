"""Require exact cases from failed AUTH01 sweep, without marking untouched routes."""
import json, os, pathlib, re, xml.etree.ElementTree as ET
assert os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa"
assert os.environ.get("GITHUB_WORKFLOW") == "QA - AUTH01 recuperación granular del barrido"
assert os.environ.get("PHASE7_API_URL") == "http://127.0.0.1:5005"
widths=os.environ["QA_RESPONSIVE_WIDTHS"].split(",")
expected=json.loads(os.environ["QA_AUTH01_RECOVERY_ROUTES"])
tests=[
"QA-UI-01 estados internos: listado local, rechazo y recuperación /impuestos",
"QA-UI-01 punto 2: clientes poblados, paginación, orden y CSV completo",
"QA-UI-01 estados internos: listado reconciliado /cuentas-por-cobrar",
"QA-UI-01 cierre formularios: altas y ediciones con MySQL /clientes",
"QA-UI-01 lote 05 límites y validación de proveedor",
]
cases=list(ET.parse("test-results/qa-auth01-recovery.xml").iter("testcase"))
assert len(cases)==len(tests)+len(widths), "Unexpected recovered tests"
names=[x.attrib["name"] for x in cases]
for t in tests:
    assert names.count(t)==1,t
for w in widths:
    assert sum(re.fullmatch(r"(?:Responsive global — route sweep y regression gate(?: › | ))?"+re.escape(w)+r"x[0-9]+ recorre todas las rutas reales",n) is not None for n in names)==1,w
assert all(x.find(k) is None for x in cases for k in ("failure","error","skipped"))
files=list(pathlib.Path("test-results").rglob("qa-route-audit.json"))
assert len(files)==len(widths)
seen=set()
total=0
for file in files:
    evidence=json.loads(file.read_text())
    width=str(evidence["width"])
    assert width in widths and width not in seen
    seen.add(width)
    assert evidence["sha"]==os.environ["GITHUB_SHA"]
    routes=evidence["resultados"]
    assert sorted(x["ruta"] for x in routes)==sorted(expected[width])
    assert all(x["estado"]=="PASS" and x.get("interfaz") for x in routes)
    total+=len(routes)
assert seen==set(widths)
print(f"QA_AUTH01_SWEEP_RECOVERY=PASS testcases={len(cases)} widths={len(widths)} exact_routes={total}")
