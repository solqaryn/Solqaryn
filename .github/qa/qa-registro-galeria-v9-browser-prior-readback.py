"""Read-only reconciliation of the exact failed QA V9 fixture run."""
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
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "QA scope required")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT") == "14402" and bool(os.environ.get("DB_PASSWORD")), "QA database binding mismatch")
require(os.environ["DB_PORT"].isdigit(), "Invalid port")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--init-command=SET SESSION TRANSACTION READ ONLY","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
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


require(expected_sha == "6e7930ada1815a6d863cade7a5b5519743da5748", "Unexpected deployed SHA")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261129152000_QaSucursalGaleriaV8';","V8 marker")=="1","V8 missing")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261129200500_QaRegistroGaleriaV9';","V9 marker")=="1","V9 missing")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","migration count")=="118","Unexpected migration history")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","table count")=="142","Unexpected table count")

# Exact synthetic prefixes emitted by runs 46348438252 and 46349305165.
prefixes=("qag9858d139a98","qag98fa3e3db6e","qag981c805c110")
def reconcile(prefix):
    names="('"+prefix+"A','"+prefix+"B','"+prefix+"O')"
    require(sql(f"SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=0;","prior companies revoked")=="2","Prior companies not revoked")
    require(sql(f"SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=0;","prior users revoked")=="3","Prior users not revoked")
    require(sql(f"SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=0;","prior roles revoked")=="3","Prior roles not revoked")
    require(sql(f"SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Empresas e ON e.Id=ue.EmpresaId WHERE e.Nombre IN {names} AND ue.Activa=1;","prior memberships revoked")=="0","Prior membership still active")
    require(sql(f"SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names};","prior permissions revoked")=="0","Prior permission still present")
    print("QA_V9_PRIOR_AUTHORITY_REVOKED=PASS",flush=True)
    specs={
     "sucursales": ("Sucursales x JOIN Empresas e ON e.Id=x.EmpresaId", "x.Activa=0 AND x.Eliminado=1", None, None),
     "almacenes": ("Almacenes x JOIN Sucursales s ON s.Id=x.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId", "x.Activo=0 AND x.Eliminado=1", "AlmacenesGalerias","AlmacenId"),
     "ubicaciones-almacen": ("UbicacionesAlmacen x JOIN Almacenes a ON a.Id=x.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId", "x.Activa=0 AND x.Eliminado=1", "UbicacionesAlmacenGalerias","UbicacionAlmacenId"),
     "proveedores": ("Proveedores x JOIN Empresas e ON e.Id=x.EmpresaId", "x.Activo=0", "ProveedoresGalerias","ProveedorId")
    }
    unresolved=0
    for side in ("A","B"):
        for kind,(relation,deleted,table,col) in specs.items():
            selector=f"e.Nombre='{prefix}{side}' AND x.Nombre='{prefix}-{side}-{kind}'"
            require(sql(f"SELECT COUNT(*) FROM {relation} WHERE {selector};","prior fixture identity")=="1","Prior fixture identity mismatch")
            inactive=sql(f"SELECT COUNT(*) FROM {relation} WHERE {selector} AND {deleted};","prior fixture state")
            require(inactive in ("0","1"),"Unexpected prior state")
            photos,pending=0,0
            if table:
                data=sql(f"SELECT COALESCE(SUM(JSON_LENGTH(g.ImagenesJson)),0),COALESCE(SUM(JSON_LENGTH(g.PendientesRetiroJson)),0) FROM {relation} LEFT JOIN {table} g ON g.{col}=x.Id AND g.EmpresaId=e.Id WHERE {selector};","prior fixture media").split("\t")
                require(len(data)==2 and all(x.isdigit() for x in data),"Invalid prior media readback")
                photos,pending=map(int,data)
            print(f"QA_V9_PRIOR_{kind.upper().replace('-','_')}_{side} inactive={inactive} photos={photos} pending={pending}",flush=True)
            if inactive!="1" or photos or pending:
                unresolved+=1
    return unresolved
unresolved=sum(reconcile(prefix) for prefix in prefixes)
print(f"QA_V9_PRIOR_FIXTURES_UNRESOLVED={unresolved}",flush=True)
# This readback has no mutations. Do not reactivate revoked tenants or users,
# delete raw provider objects, or hide unfinished reconciliation.
if unresolved:
    raise RuntimeError("Prior synthetic fixture reconciliation remains necessary")
print("QA_V9_PRIOR_FIXTURES_RECONCILED=PASS",flush=True)
