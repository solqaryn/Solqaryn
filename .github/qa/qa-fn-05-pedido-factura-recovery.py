"""Recuperacion de evidencia del run 46188526476, sin recrear documentos."""
import struct
import zlib
import json
import csv
import io
import tempfile
import pathlib
import zipfile
import xml.etree.ElementTree as ET
import datetime
import time
import os
import re
import secrets
import signal
import subprocess
import urllib.error
import urllib.parse
import urllib.request

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def stopped(*_):
    raise RuntimeError("QA probe interrupted")
signal.signal(signal.SIGTERM, stopped)
signal.signal(signal.SIGINT, stopped)
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa", "QA scope required")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT") == "14402" and bool(os.environ.get("DB_PASSWORD")), "QA database binding mismatch")
require(os.environ["DB_PORT"].isdigit(), "Invalid port")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    query=statement.strip().rstrip(";").strip()
    require(query.upper().startswith("SELECT ") and ";" not in query,"Recovery accepts one SELECT only")
    result = subprocess.run(args,input="START TRANSACTION READ ONLY;\n"+query+";\nROLLBACK;\n",text=True,capture_output=True,env=env,timeout=45)
    if result.returncode != 0:
        # Do not print raw SQL, error text or connection details.
        diagnostic = re.search(r"ERROR ([0-9]{4})(?: \(([A-Z0-9]{5})\))?", result.stderr)
        code = diagnostic.group(1) if diagnostic else "unknown"
        state = diagnostic.group(2) if diagnostic and diagnostic.group(2) else "unknown"
        raise RuntimeError(f"SQL stage failed: {stage}; MySQL code={code}; SQLSTATE={state}")
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")
expected_sha = os.environ.get("EXPECTED_DEPLOYED_SHA", "")
require(re.fullmatch(r"[0-9a-f]{40}", expected_sha) is not None, "Expected deployment SHA required")
# The caller must independently verify this SHA via Render deploy metadata
# before and after the run. This is not a server-reported revision.
print("EXPECTED_RENDER_SHA=" + expected_sha, flush=True)
print("RENDER_SHA_REQUIRES_EXTERNAL_ATTESTATION", flush=True)


require(expected_sha == "0a44f4ec66a9db97609203b8f5896e5697e3dc04", "Unexpected deployed SHA")

from qa10_pedido_factura_persistencia import verificar_persistencia
require(os.environ.get("QA10_RECOVERY_RUN")=="46188526476","Exact recovery run required")
first="2026-11-28 20:51:58"
last="2026-11-28 20:53:52"

def check(query,stage,want="1"):
    require(sql(query,stage)==want,stage+" mismatch")
    print("QA10_SQL_PASS="+stage,flush=True)

# Verify the physical columns used by all assertions, including enum types.
required={
    "PedidosVenta":"Id EmpresaId Estado CotizacionId ClienteId CostoEnvio EntregaCheckoutJson Observaciones",
    "PedidoVentaDetalles":"PedidoVentaId EmpresaId ProductoId ProductoVarianteId Cantidad PrecioUnitario",
    "Cotizaciones":"Id EmpresaId ClienteId Estado Observaciones ConvertidaPorUsuarioId",
    "Ventas":"Id EmpresaId ClienteId CreadoPorUsuarioId Total Estado EstadoPago",
    "Facturas":"Id EmpresaId VentaId GeneradaPorUsuarioId Total SaldoPendiente TotalPagado Estado Moneda Referencia",
    "FacturaDetalles":"FacturaId ProductoId ProductoVarianteId Cantidad PrecioUnitario TotalLinea",
    "ReservasInventario":"Id PedidoVentaId VentaId Estado",
    "ReservaInventarioDetalles":"ReservaInventarioId ProductoVarianteId AlmacenId CantidadReservada CantidadConsumida",
    "ExistenciasVariante":"EmpresaId ProductoVarianteId AlmacenId StockFisico StockReservado",
    "Productos":"Id EmpresaId Cantidad",
    "ProductoVariantes":"Id ProductoId EmpresaId Cantidad",
    "MovimientosInventario":"VentaId ProductoId ProductoVarianteId AlmacenId Tipo Cantidad StockAnterior StockNuevo",
    "MovimientosFinancieros":"VentaId Estado Monto",
    "FacturaPagos":"FacturaId",
    "Empresas":"Id Nombre Activa FechaCreacion",
    "Roles":"Id EmpresaId Nombre Descripcion Activo",
    "Usuarios":"Id NombreUsuario RolId Activo",
    "UsuarioEmpresas":"UsuarioId EmpresaId Activa",
    "RolPermisos":"RolId"
}
tables=",".join("'"+t+"'" for t in required)
rows=sql(f"SELECT TABLE_NAME,COLUMN_NAME,DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ({tables});","physical schema").splitlines()
actual={(t,k):typ for t,k,typ in (row.split("\t") for row in rows)}
missing=sorted(f"{t}.{k}" for t,keys in required.items() for k in keys.split() if (t,k) not in actual)
require(not missing,"Missing required columns: "+",".join(missing))
for t,k in (("Ventas","Estado"),("Ventas","EstadoPago"),("Facturas","Estado"),("MovimientosInventario","Tipo"),("MovimientosFinancieros","Estado")):
    require(actual[t,k] in ("varchar","char","enum","text"),"Unexpected textual enum mapping: "+t+"."+k)
for t,k in (("PedidosVenta","Estado"),("Cotizaciones","Estado"),("ReservasInventario","Estado")):
    require(actual[t,k] in ("tinyint","smallint","mediumint","int","bigint"),"Unexpected numeric enum mapping: "+t+"."+k)
print("QA10_PHYSICAL_SCHEMA=PASS",flush=True)
check("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6';","V6 applied")

# Correlate the retained documents using the exact prior UTC run window,
# paired fixture identities, original quote marker and authenticated actor.
raw=sql(f"""SELECT a.Id,b.Id,a.Nombre,ua.Id,ub.Id
FROM Empresas a
JOIN Empresas b ON b.Nombre=CONCAT(LEFT(a.Nombre,14),'B')
JOIN Roles ra ON ra.EmpresaId=a.Id AND ra.Nombre=a.Nombre AND ra.Descripcion='Fixture QA punto 10'
JOIN Roles rb ON rb.EmpresaId=b.Id AND rb.Nombre=b.Nombre AND rb.Descripcion='Fixture QA punto 10'
JOIN Usuarios ua ON ua.RolId=ra.Id AND ua.NombreUsuario=a.Nombre
JOIN Usuarios ub ON ub.RolId=rb.Id AND ub.NombreUsuario=b.Nombre
WHERE REGEXP_LIKE(a.Nombre,'^qa10[0-9a-f]{{10}}A$','c')
AND a.FechaCreacion BETWEEN '{first}' AND '{last}'
AND b.FechaCreacion BETWEEN '{first}' AND '{last}';""","exact previous fixture").splitlines()
require(len(raw)==1,"Previous run fixture is absent or ambiguous")
fields=raw[0].split("\t")
require(len(fields)==5 and re.fullmatch(r"qa10[0-9a-f]{10}A",fields[2]) is not None,"Unexpected fixture identity")
require(all(x.isdigit() and int(x)>0 for x in (fields[0],fields[1],fields[3],fields[4])),"Invalid fixture IDs")
ea,eb,ua,ub=map(int,(fields[0],fields[1],fields[3],fields[4]))
require(ea!=eb and ua!=ub,"Fixture collision")
a=fields[2]
prefix=a[:-1]
b=prefix+"B"
names="('"+a+"','"+b+"')"
raw=sql(f"""SELECT p.Id,q.Id,p.ClienteId,d.ProductoId,d.ProductoVarianteId,r.VentaId,f.Id,rd.AlmacenId
FROM PedidosVenta p
JOIN Cotizaciones q ON q.Id=p.CotizacionId AND q.EmpresaId=p.EmpresaId AND q.ClienteId=p.ClienteId
JOIN PedidoVentaDetalles d ON d.PedidoVentaId=p.Id AND d.EmpresaId=p.EmpresaId
JOIN ReservasInventario r ON r.PedidoVentaId=p.Id
JOIN ReservaInventarioDetalles rd ON rd.ReservaInventarioId=r.Id AND rd.ProductoVarianteId=d.ProductoVarianteId
JOIN Ventas v ON v.Id=r.VentaId AND v.EmpresaId=p.EmpresaId AND v.ClienteId=p.ClienteId
JOIN Facturas f ON f.VentaId=v.Id AND f.EmpresaId=v.EmpresaId
WHERE p.EmpresaId={ea} AND q.Observaciones='Fixture QA punto 10 {prefix}'
AND p.Observaciones=q.Observaciones AND q.ConvertidaPorUsuarioId={ua}
AND v.CreadoPorUsuarioId={ua} AND f.GeneradaPorUsuarioId={ua};""","exact previous document chain").splitlines()
require(len(raw)==1,"Previous run document chain is absent or ambiguous")
fields=raw[0].split("\t")
require(len(fields)==8 and all(x.isdigit() and int(x)>0 for x in fields),"Invalid persisted identities")
oid,qid,client,product,variant,vid,fid,warehouse=map(int,fields)
print(f"QA10_PREVIOUS_RUN_CHAIN=PASS run=46188526476 order={oid} sale={vid} invoice={fid}",flush=True)
# Evaluate every independent assertion, reporting all failures in one run.
checks=[]
def collect(query,stage,want="1"):
    checks.append((query,stage,want))
verificar_persistencia(collect,ea,eb,oid,qid,client,vid,fid,product,variant,warehouse)
collect(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1);""","revocacion de accesos","0")
# Preserve fail-closed semantics, but diagnose every check rather than stopping
# at the first SQL error. No raw database values except aggregate counts.
errors=[]
for query,stage,want in checks:
    try:
        observed=sql(query,stage)
        if observed!=want:
            safe_observed=observed if observed.isdigit() else "non-numeric"
            raise RuntimeError(f"{stage}: expected count {want}, observed {safe_observed}")
        print("QA10_SQL_PASS="+stage,flush=True)
    except RuntimeError as exc:
        errors.append(stage)
        print("QA10_SQL_FAIL="+str(exc),flush=True)
require(not errors,"Physical recovery failed for "+str(len(errors))+" of "+str(len(checks))+" checks: "+", ".join(errors))
print(f"QA10_PHYSICAL_CHECKS=PASS count={len(checks)}",flush=True)
print(f"QA10_AIVEN_CONVERSION_RECOVERY=PASS run=46188526476 order={oid} sale={vid} invoice={fid} total=200 reserve=2 stock=6 payments=0",flush=True)
print("QA10_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS",flush=True)
print("QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS",flush=True)
