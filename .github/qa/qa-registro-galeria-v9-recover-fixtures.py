"""One-shot recovery of the exact failed V9 synthetic fixtures; no new gallery tests."""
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
import http.client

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
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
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

from qa_v9_recovery_contract import PREFIX, KINDS, BEFORE, AFTER, guard, validate_snapshot
from qa_v9_transport import opener, request_open

raw_sql=sql
def sql(statement, stage):
    return raw_sql("SET SESSION TRANSACTION READ ONLY;\n"+statement,stage)

proxy="https://solqarynqa-nu.vercel.app/api"
backend="https://solqaryn.onrender.com"

def bcrypt(name, password):
    r = subprocess.run(["htpasswd","-niBC","12",name], input=password+"\n", text=True,capture_output=True,timeout=20)
    require(r.returncode == 0, "BCrypt generation failed")
    h = r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}", h) is not None, "Invalid BCrypt")
    return h
def wait_ready(base, label, budget=180):
    # Only idempotent health GETs may be retried. Never retry mutations.
    deadline = time.monotonic() + budget
    attempts = 0
    while time.monotonic() < deadline:
        attempts += 1
        status = "transport"
        try:
            req = urllib.request.Request(base + "/health/ready", headers={"Accept":"application/json"}, method="GET")
            try:
                response = opener.open(req, timeout=min(45, max(1, deadline-time.monotonic())))
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status = response.status
                if status == 200:
                    if base == proxy:
                        require(response.headers.get("X-Solqaryn-Environment") == "QA", label+": wrong proxy environment")
                    payload = json.load(response)
                    require(payload.get("status") == "ready" and payload.get("database") == "connected", label+": unexpected readiness payload")
                    print(label+"=PASS", flush=True)
                    return
                require(status in (502, 503, 504), f"{label}: unexpected HTTP {status}")
        except (urllib.error.URLError, TimeoutError):
            pass
        print(f"{label}_READINESS_RETRY attempt={attempts} status={status}",flush=True)
        remaining = deadline-time.monotonic()
        if remaining > 0:
            time.sleep(min(8,remaining))
    raise RuntimeError(f"{label}: readiness budget exhausted")
def call(path, label, expected=200, token=None, tenant=None, body=None, method=None, base=proxy, form=False, idem=None):
    headers = {"Accept":"application/json"}
    if token: headers["Authorization"] = "Bearer " + token
    if tenant: headers["X-Empresa-Id"] = str(tenant)
    if idem is not None: headers["Idempotency-Key"] = idem
    encoded = None
    if body is not None and form:
        # Mirror Angular FormData exactly; Vercel can parse urlencoded bodies
        # into objects which the proxy serializes as JSON under the old MIME.
        boundary = "qa-fn05-" + secrets.token_hex(24)
        chunks = []
        for key, value in body.items():
            require(re.fullmatch(r"[A-Za-z0-9_.\[\]]+", key) is not None, "Invalid form field")
            chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode("utf-8"))
        encoded = b"".join(chunks) + f"--{boundary}--\r\n".encode("ascii")
        headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
    elif body is not None:
        headers["Content-Type"] = "application/json"
        encoded = json.dumps(body).encode()
    req = urllib.request.Request(base+path, data=encoded, headers=headers, method=method)
    try:
        r = request_open(req, timeout=40)
    except urllib.error.HTTPError as error:
        r = error
    with r:
        statuses = (expected,) if isinstance(expected,int) else expected
        if r.status not in statuses:
            # Report status and validation field names only. No response values,
            # request data, tokens, credentials, SQL or user content in logs.
            diagnostic = {}
            try:
                diagnostic = json.loads(r.read(65536))
            except (ValueError, UnicodeError):
                pass
            fields = diagnostic.get("errors", {}) if isinstance(diagnostic, dict) else {}
            if isinstance(fields, dict):
                known = {"nombre","marca","modelo","tipoinventario","cantidad","costo","precio","umbralstockbajo","categoriaid","variantes","tipoclienteid","documento","identidadortn","direccion","moneda","zonahoraria","impuestosjson","emisionjson","version"}
                safe_fields = sorted(k for k in fields if isinstance(k,str) and k.lower() in known)
                print(f"{label}_VALIDATION_FIELDS={','.join(safe_fields)};TOTAL={len(fields)}",flush=True)
            raise RuntimeError(f"{label}: expected HTTP {statuses}, got {r.status}")
        if base == proxy:
            require(r.headers.get("X-Solqaryn-Environment") == "QA", label+": wrong proxy environment")
        data = json.load(r) if r.status in (200, 201) else None
    print(label+"=PASS", flush=True)
    return data

def data(j):
    require(isinstance(j,dict) and j.get("success") is True, "Missing success envelope")
    return j.get("data")

def gallery_write(route, label, token, tenant, version, order, files=(), expected=200, base=proxy):
    boundary = "qa-gallery-" + secrets.token_hex(16)
    body = []
    for name,value in [("Version",version), *[("Orden",x) for x in order]]:
        body.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    for i,content in enumerate(files):
        body.append(f'--{boundary}\r\nContent-Disposition: form-data; name="Archivos"; filename="qa-{i}.png"\r\nContent-Type: image/png\r\n\r\n'.encode()+content+b"\r\n")
    raw = b"".join(body) + f"--{boundary}--\r\n".encode()
    headers = {"Accept":"application/json","Content-Type":"multipart/form-data; boundary="+boundary}
    if token: headers["Authorization"]="Bearer "+token
    if tenant: headers["X-Empresa-Id"]=str(tenant)
    request=urllib.request.Request(base+route,data=raw,headers=headers,method="PUT")
    try:
        response=request_open(request,timeout=50)
    except urllib.error.HTTPError as error:
        response=error
    with response:
        statuses=(expected,) if isinstance(expected,int) else expected
        if response.status not in statuses:
            category="unclassified"
            try:
                diagnostic=json.loads(response.read(65536))
                if isinstance(diagnostic,dict):
                    message=str(diagnostic.get("message") or diagnostic.get("detail") or diagnostic.get("title") or "").lower()
                    errors=diagnostic.get("errors")
                    if isinstance(errors,dict):
                        category="model_binding_validation"
                    elif "almacenamiento privado" in message:
                        category="private_provider"
                    elif "galería cambió" in message:
                        category="version_conflict"
                    elif "fotograf" in message or "imagen" in message:
                        category="image_business_rule"
            except (ValueError,UnicodeError):
                pass
            print("QA_V9_API_WRITE_DIAGNOSTIC="+category,flush=True)
        require(response.status in statuses,f"{label}: expected HTTP {statuses}, got {response.status}")
        if base==proxy:
            require(response.headers.get("X-Solqaryn-Environment")=="QA",label+": wrong proxy environment")
        value=data(json.load(response)) if response.status==200 else None
    print("QA_V9_API_"+label+"=PASS",flush=True)
    return value

def gallery_read(route,label,token=None,tenant=None,expected=200,base=proxy):
    response=call(route,"QA_V9_API_"+label,expected,token=token,tenant=tenant,base=base)
    return data(response) if expected==200 else None


def image_ids(g):
    require(isinstance(g,dict) and set(g)=={"version","imagenes","retirosPendientes"},"Private gallery DTO mismatch")
    require(isinstance(g["version"],str) and (g["version"]=="" or re.fullmatch(r"[0-9a-f]{32}",g["version"])),"Version mismatch")
    require(type(g["retirosPendientes"]) is int and g["retirosPendientes"]>=0,"Invalid retirement count")
    images=g["imagenes"]
    require(isinstance(images,list) and len(images)<=5 and all(set(x)=={"id","portada"} for x in images),"Private image DTO mismatch")
    ids=[i["id"] for i in images]
    require(all(isinstance(i,str) and re.fullmatch(r"[0-9a-f]{32}",i) for i in ids) and len(set(ids))==len(ids),"Invalid image IDs")
    require([i["portada"] for i in images]==[i==0 for i in range(len(ids))],"Cover mismatch")
    return ids

SPECS={
    "almacenes": ("AlmacenesGalerias","AlmacenId","AlmacenGaleria"),
    "ubicaciones-almacen": ("UbicacionesAlmacenGalerias","UbicacionAlmacenId","UbicacionAlmacenGaleria"),
    "proveedores": ("ProveedoresGalerias","ProveedorId","ProveedorGaleria"),
}
def persisted(kind,eid,sid,g):
    table,col,_=SPECS[kind]
    ids=image_ids(g)
    version=g["version"]
    require(re.fullmatch(r"[0-9a-f]{32}",version),"Persisted version missing")
    row=sql(f"SELECT Version,ImagenesJson,PendientesRetiroJson FROM {table} WHERE EmpresaId={eid} AND {col}={sid};","persisted gallery").split("\t")
    require(len(row)==3 and row[0]==version,"Gallery ownership/version mismatch")
    stored=json.loads(row[1])
    require([x["Id"] for x in stored]==ids and len(json.loads(row[2]))==g["retirosPendientes"],"Stored order or retirement mismatch")
    require(all(set(x)=={"Id","ContentType"} and x["ContentType"] in ("image/png","image/jpeg","image/webp") for x in stored),"Unexpected stored fields")
    print("QA_V9_API_PERSISTENCE=PASS",flush=True)
    return stored

def download(route,ident,token,tenant,label,expected=200,base=proxy):
    require(re.fullmatch(r"[0-9a-f]{32}",ident),"Invalid image ID")
    headers={"Accept":"image/*"}
    if token: headers["Authorization"]="Bearer "+token
    if tenant: headers["X-Empresa-Id"]=str(tenant)
    try:
        response=request_open(urllib.request.Request(base+route+"/imagenes/"+ident,headers=headers),timeout=60)
    except urllib.error.HTTPError as error:
        response=error
    with response:
        statuses=(expected,) if isinstance(expected,int) else expected
        require(response.status in statuses,f"{label}: unexpected HTTP {response.status}")
        if base==proxy: require(response.headers.get("X-Solqaryn-Environment")=="QA","Wrong proxy")
        if response.status==200:
            require("no-store" in response.headers.get("Cache-Control","").lower(),"Cacheable private image")
            require(response.headers.get("X-Content-Type-Options","").lower()=="nosniff","Missing nosniff")
            mime=response.headers.get_content_type()
            blob=response.read(4*1024*1024+1)
            valid=(mime=="image/png" and blob.startswith(b"\x89PNG\r\n\x1a\n")) or (mime=="image/jpeg" and blob.startswith(b"\xff\xd8")) or (mime=="image/webp" and blob.startswith(b"RIFF") and blob[8:12]==b"WEBP")
            require(valid and 0<len(blob)<=4*1024*1024,"Invalid private bytes")
    print("QA_V9_API_"+label+"=PASS",flush=True)


# No raw Cloudinary calls. All four removals go through the deployed, audited
# application service. Only the temporary synthetic parents and permissions
# necessary for that service are restored; the original accounts stay revoked.
TABLES={
    "sucursales":("Sucursales x JOIN Empresas e ON e.Id=x.EmpresaId","CONCAT(x.Activa,':',x.Eliminado)","SucursalesGalerias","SucursalId"),
    "almacenes":("Almacenes x JOIN Sucursales s ON s.Id=x.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId","CONCAT(x.Activo,':',x.Eliminado)","AlmacenesGalerias","AlmacenId"),
    "ubicaciones-almacen":("UbicacionesAlmacen x JOIN Almacenes a ON a.Id=x.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId","CONCAT(x.Activa,':',x.Eliminado)","UbicacionesAlmacenGalerias","UbicacionAlmacenId"),
    "proveedores":("Proveedores x JOIN Empresas e ON e.Id=x.EmpresaId","CAST(x.Activo AS CHAR)","ProveedoresGalerias","ProveedorId"),
}
GRANTS={
    "A":("UBICACIONESALMACEN.ELIMINARLOGICO","SUCURSALES.ELIMINARLOGICO"),
    "B":("ALMACENES.VER","ALMACENES.EDITAR","ALMACENES.ELIMINARLOGICO"),
}
JOURNAL=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-v9-recovery-journal.json"
def integer(value):
    require(str(value).isdigit() and int(value)>0,"Invalid positive identity")
    return int(value)
def count(statement,stage):
    n=sql(statement,stage)
    require(n.isdigit(),"Invalid count "+stage)
    return int(n)
def company(side):
    require(side in ("A","B"),"Invalid side")
    return integer(sql(f"SELECT Id FROM Empresas WHERE BINARY Nombre='{PREFIX}{side}';","exact synthetic company"))
def selector(side,kind,eid,rid=None):
    require(side in ("A","B") and kind in KINDS and type(eid) is int and eid>0,"Invalid synthetic selector")
    condition=f"e.Id={eid} AND BINARY e.Nombre='{PREFIX}{side}' AND BINARY x.Nombre='{PREFIX}-{side}-{kind}'"
    if rid is not None:
        require(type(rid) is int and rid>0,"Invalid record selector")
        condition+=f" AND x.Id={rid}"
    return condition
def snapshot(side):
    eid=company(side)
    records={}
    for kind in KINDS:
        relation,flag,table,col=TABLES[kind]
        require(count(f"SELECT COUNT(*) FROM {relation} WHERE e.Id={eid};","synthetic record universe")==1,"Unexpected records in synthetic tenant")
        where=selector(side,kind,eid)
        row=sql(f"SELECT x.Id,{flag},COALESCE(JSON_LENGTH(g.ImagenesJson),0),COALESCE(JSON_LENGTH(g.PendientesRetiroJson),0) FROM {relation} LEFT JOIN {table} g ON g.{col}=x.Id AND g.EmpresaId=e.Id WHERE {where};","synthetic record snapshot").split("\t")
        require(len(row)==4 and row[2].isdigit() and row[3].isdigit(),"Unexpected snapshot shape")
        rid=integer(row[0])
        # Detect corrupt metadata under a different tenant even if the left join
        # would hide it. The V9 unique physical key is also independently certified.
        require(count(f"SELECT COUNT(*) FROM {table} WHERE {col}={rid} AND EmpresaId<>{eid};","foreign metadata")==0,"Foreign gallery owner")
        records[kind]=(rid,row[1],int(row[2]),int(row[3]))
    return eid,records
def old_names(side):
    return (PREFIX+"A",) if side=="A" else (PREFIX+"B",PREFIX+"O")
def recovery_name(side):
    require(side in GRANTS,"Invalid recovery side")
    return PREFIX+"R"+side
def quoted(names):
    require(all(re.fullmatch(r"[A-Za-z0-9.]+",x) for x in names),"Invalid fixed name")
    return "("+",".join("'"+n+"'" for n in names)+")"
def company_where(side,eid):
    return f"Id={eid} AND BINARY Nombre='{PREFIX}{side}'"
def authority_conditions(side,eid,finished=False):
    n=recovery_name(side)
    old=quoted(old_names(side))
    allowed=quoted((*old_names(side),n)) if finished else old
    oldcount=len(old_names(side))
    return [
      f"(SELECT COUNT(*) FROM Empresas WHERE {company_where(side,eid)} AND Activa=0)=1",
      f"(SELECT COUNT(*) FROM Roles WHERE EmpresaId={eid} AND BINARY Nombre IN {old} AND Activo=0)={oldcount}",
      f"(SELECT COUNT(*) FROM Usuarios u JOIN Roles r ON r.Id=u.RolId WHERE r.EmpresaId={eid} AND BINARY u.NombreUsuario IN {old} AND BINARY r.Nombre=u.NombreUsuario AND u.Activo=0)={oldcount}",
      f"(SELECT COUNT(*) FROM Roles WHERE EmpresaId={eid} AND BINARY Nombre NOT IN {allowed})=0",
      f"(SELECT COUNT(*) FROM Roles WHERE EmpresaId={eid} AND Activo=1)=0",
      f"(SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eid} AND Activa=1)=0",
      f"(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Roles r ON r.Id=ue.RolId WHERE ue.EmpresaId={eid} AND (BINARY u.NombreUsuario NOT IN {allowed} OR r.EmpresaId<>{eid} OR r.EmpresaId IS NULL OR BINARY r.Nombre<>u.NombreUsuario))=0",
      f"(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.EmpresaId={eid})=0",
      f"(SELECT COUNT(*) FROM Usuarios u JOIN Roles r ON r.Id=u.RolId WHERE r.EmpresaId={eid} AND u.Activo=1)=0",
      f"(SELECT COUNT(*) FROM UsuarioRolesPlataforma ur JOIN Usuarios u ON u.Id=ur.UsuarioId WHERE BINARY u.NombreUsuario IN {allowed} AND ur.Activa=1)=0",
    ] + ([] if finished else [
      f"(SELECT COUNT(*) FROM Roles WHERE BINARY Nombre='{n}')=0",
      f"(SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{n}')=0",
    ])
def assert_authority(side,eid,finished=False):
    for cond in authority_conditions(side,eid,finished):
        require(sql("SELECT IF("+cond+",1,0);","historical authority boundary")=="1","Historical authority boundary mismatch")
def read_media(eid,rid):
    row=sql(f"SELECT Version,ImagenesJson,PendientesRetiroJson FROM AlmacenesGalerias WHERE EmpresaId={eid} AND AlmacenId={rid};","exact B gallery").split("\t")
    require(len(row)==3 and re.fullmatch(r"[0-9a-f]{32}",row[0]),"Missing exact historical gallery")
    photos=json.loads(row[1]); pending=json.loads(row[2])
    require(isinstance(photos,list) and len(photos)==4 and pending==[],"Unexpected historical gallery content")
    require(all(isinstance(x,dict) and set(x)=={"Id","ContentType"} and re.fullmatch(r"[0-9a-f]{32}",x["Id"]) and x["ContentType"] in ("image/png","image/jpeg","image/webp") for x in photos),"Invalid historical gallery metadata")
    require(len({x["Id"] for x in photos})==4,"Duplicate historical photo")
    return row[0],photos

def tx(statements,stage):
    # Each SQL session has a private temporary sentinel table. A false guard
    # collides with primary key 0. mysql batch without --force stops and rolls
    # back on that error. No persistent schema changes or cross-tenant DDL.
    raw_sql("CREATE TEMPORARY TABLE qa_v9_recovery_guard (n INT PRIMARY KEY) ENGINE=InnoDB;\n"
            "INSERT INTO qa_v9_recovery_guard VALUES(0);\nSTART TRANSACTION;\n"+
            "\n".join(statements)+"\nCOMMIT;",stage)
def parent(side,eid,ids):
    kind="almacenes" if side=="A" else "sucursales"
    relation,flag,_,_=TABLES[kind]
    where=selector(side,kind,eid,ids[kind])
    active="Activo" if side=="A" else "Activa"
    return relation,flag,where,active
def preflight():
    info={}
    for side in ("A","B"):
        eid,records=snapshot(side)
        validate_snapshot(side,records)
        assert_authority(side,eid)
        info[side]={"empresa":eid,"ids":{kind:records[kind][0] for kind in KINDS}}
    require(info["A"]["empresa"]!=info["B"]["empresa"],"A/B owner collision")
    read_media(info["B"]["empresa"],info["B"]["ids"]["almacenes"])
    print("QA_V9_RECOVERY_EXACT_PRECONDITIONS=PASS",flush=True)
    return info
def checkpoint(state):
    temp=JOURNAL.with_suffix(".tmp")
    fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(fd,"w") as out:
        json.dump(state,out)
    os.replace(temp,JOURNAL)
def activate(side,info,password):
    eid=info["empresa"]; ids=info["ids"]; name=recovery_name(side)
    h=bcrypt(name,password)
    relation,flag,where,active=parent(side,eid,ids)
    codes=quoted(GRANTS[side])
    parts=[f"SELECT Id FROM Empresas WHERE {company_where(side,eid)} FOR UPDATE;"]
    parts.extend(guard(c) for c in authority_conditions(side,eid))
    parts.append(guard(f"(SELECT COUNT(*) FROM {relation} WHERE {where} AND {flag}='0:1')=1"))
    # Only the one previously deleted ancestor is temporarily made visible.
    # The original audit timestamps and actor metadata are not rewritten.
    parts.extend([f"UPDATE {relation} SET x.{active}=1,x.Eliminado=0,x.FechaActualizacion=x.FechaActualizacion WHERE {where} AND {flag}='0:1';",guard("ROW_COUNT()=1"),
      f"UPDATE Empresas SET Activa=1,FechaActualizacion=FechaActualizacion WHERE {company_where(side,eid)} AND Activa=0;",guard("ROW_COUNT()=1"),
      f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{name}','{name.upper()}','Fixture recovery V9 exact historical scope',0,0,1,{eid},1,0,UTC_TIMESTAMP(6));",
      "SET @recovery_role=LAST_INSERT_ID();",guard("@recovery_role>0"),
      f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{h}',@recovery_role,1,0,0,UTC_TIMESTAMP(6));",
      "SET @recovery_user=LAST_INSERT_ID();",guard("@recovery_user>0"),
      f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@recovery_user,{eid},@recovery_role,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",guard("ROW_COUNT()=1"),
      f"INSERT INTO RolPermisos (RolId,PermisoId) SELECT @recovery_role,Id FROM Permisos WHERE Codigo IN {codes} AND Ambito=1 AND Activo=1 AND Eliminado=0;",guard(f"ROW_COUNT()={len(GRANTS[side])}"),
      guard(f"(SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eid} AND Activa=1)=1")])
    tx(parts,"activate exact synthetic recovery scope")
    print("QA_V9_RECOVERY_"+side+"_TEMPORARY_SCOPE=PASS",flush=True)
def restore_parent(side,info):
    eid=info["empresa"]; ids=info["ids"]
    relation,flag,where,active=parent(side,eid,ids)
    tx([guard(f"(SELECT COUNT(*) FROM {relation} WHERE {where} AND {flag} IN ('1:0','0:1'))=1"),
        f"UPDATE {relation} SET x.{active}=0,x.Eliminado=1,x.FechaActualizacion=x.FechaActualizacion WHERE {where} AND {flag}='1:0';",
        guard(f"(SELECT COUNT(*) FROM {relation} WHERE {where} AND {flag}='0:1')=1")],"restore exact synthetic parent")
def close_side(side,info):
    eid=info["empresa"]; name=recovery_name(side)
    # Revoke authority first in a separate transaction, so a failed parent
    # restoration cannot roll back the security closure.
    tx([guard(f"(SELECT COUNT(*) FROM Empresas WHERE {company_where(side,eid)})=1"),
        guard(f"(SELECT COUNT(*) FROM Roles WHERE BINARY Nombre='{name}' AND (EmpresaId IS NULL OR EmpresaId<>{eid}))=0"),
        guard(f"(SELECT COUNT(*) FROM Usuarios u LEFT JOIN Roles r ON r.Id=u.RolId WHERE BINARY u.NombreUsuario='{name}' AND (r.EmpresaId IS NULL OR r.EmpresaId<>{eid} OR BINARY r.Nombre<>'{name}'))=0"),
        f"UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId SET u.Activo=0 WHERE BINARY u.NombreUsuario='{name}' AND BINARY r.Nombre='{name}' AND r.EmpresaId={eid};",
        f"UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Roles r ON r.Id=ue.RolId SET ue.Activa=0 WHERE ue.EmpresaId={eid} AND BINARY u.NombreUsuario='{name}' AND BINARY r.Nombre='{name}' AND r.EmpresaId={eid};",
        f"DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE BINARY r.Nombre='{name}' AND r.EmpresaId={eid};",
        f"UPDATE Roles SET Activo=0 WHERE BINARY Nombre='{name}' AND EmpresaId={eid};",
        f"UPDATE Empresas SET Activa=0,FechaActualizacion=FechaActualizacion WHERE {company_where(side,eid)};",
        guard(f"(SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eid} AND Activa=1)=0")],"close exact synthetic recovery authority")
    restore_parent(side,info)
    assert_authority(side,eid,finished=True)
    print("QA_V9_RECOVERY_"+side+"_AUTHORITY_CLOSED=PASS",flush=True)
def delete_record(side,kind,info,token):
    eid=info["empresa"]; rid=info["ids"][kind]
    relation,flag,_,_=TABLES[kind]; where=selector(side,kind,eid,rid)
    require(sql(f"SELECT {flag} FROM {relation} WHERE {where};","exact deletion target")=="1:0","Target state drift")
    entity={"sucursales":"Sucursal","almacenes":"Almacen","ubicaciones-almacen":"UbicacionAlmacen"}[kind]
    audit=f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={eid} AND ReferenciaId={rid} AND Entidad='{entity}' AND Resultado='Exito';"
    before=count(audit,"deletion audit before")
    check=f"SELECT COUNT(*) FROM {relation} WHERE {where} AND {flag}='0:1';"
    try:
        data(call(f"/{kind}/{rid}","QA_V9_RECOVERY_"+side+"_"+kind.upper().replace("-","_")+"_DELETE",200,token=token,tenant=eid,method="DELETE",base=backend))
    except (urllib.error.URLError,ConnectionResetError,TimeoutError,http.client.RemoteDisconnected):
        require(count(check,"uncertain delete readback")==1,"Uncertain DELETE not replayed")
    require(count(check,"logical deletion")==1,"Logical deletion not confirmed")
    require(count(audit,"deletion audit after")>before,"Deletion audit missing")
def recover_side(side,info):
    eid=info["empresa"]; ids=info["ids"]; name=recovery_name(side)
    password="Qa!7"+secrets.token_urlsafe(32)
    activate(side,info,password)
    token=data(call("/auth/login","QA_V9_RECOVERY_"+side+"_LOGIN",200,body={"nombreUsuario":name,"password":password},base=backend)).get("token")
    require(isinstance(token,str) and len(token)>20,"Recovery JWT missing")
    if side=="A":
        delete_record(side,"ubicaciones-almacen",info,token)
        restore_parent(side,info)
        delete_record(side,"sucursales",info,token)
    else:
        rid=ids["almacenes"]
        version,photos=read_media(eid,rid)
        route=f"/almacenes/{rid}/galeria/empresas/{eid}"
        state=gallery_read(route,"RECOVERY_B_READ",token,eid,base=backend)
        photo_ids=[x["Id"] for x in photos]
        require(state["version"]==version and image_ids(state)==photo_ids and state["retirosPendientes"]==0,"Historical B gallery differs from SQL")
        persisted("almacenes",eid,rid,state)
        audit=f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={eid} AND ReferenciaId={rid} AND Entidad='AlmacenGaleria' AND Resultado='Exito';"
        before=count(audit,"gallery recovery audit before")
        # No upload, no raw destroy, no retry of an uncertain PUT.
        try:
            cleared=gallery_write(route,"RECOVERY_B_CLEAR_FOUR",token,eid,version,[],base=backend)
        except (urllib.error.URLError,ConnectionResetError,TimeoutError,http.client.RemoteDisconnected):
            cleared=gallery_read(route,"RECOVERY_B_UNCERTAIN_READBACK",token,eid,base=backend)
        require(image_ids(cleared)==[] and cleared["retirosPendientes"]==0 and cleared["version"]!=version,"Four provider retirements not confirmed")
        persisted("almacenes",eid,rid,cleared)
        require(count(audit,"gallery recovery audit after")>before,"Gallery recovery audit missing")
        for photo in photos:
            download(route,photo["Id"],token,eid,"RECOVERY_B_REMOVED_IMAGE",404,base=backend)
        print("QA_V9_RECOVERY_FOUR_PRIVATE_PHOTOS_RETIRED=PASS",flush=True)
        delete_record(side,"almacenes",info,token)
    print("QA_V9_RECOVERY_"+side+"_TARGETS_CLOSED=PASS",flush=True)
def load_journal():
    state=json.loads(JOURNAL.read_text())
    require(set(state)=={"info","started"} and set(state["info"])=={"A","B"} and isinstance(state["started"],list) and state["started"] in ([],["A"],["A","B"]),"Invalid recovery journal")
    for side,info in state["info"].items():
        eid,records=snapshot(side)
        require(info=={"empresa":eid,"ids":{kind:records[kind][0] for kind in KINDS}},"Journal identity differs from exact synthetic records")
    return state
def verify_finished():
    for side in ("A","B"):
        eid,records=snapshot(side)
        validate_snapshot(side,records,finished=True)
        assert_authority(side,eid,finished=True)
    print("QA_V9_RECOVERY_ALL_EIGHT_FIXTURES_CLOSED=PASS",flush=True)
    print("QA_V9_RECOVERY_LIVE_CERTIFICATE=PASS",flush=True)

import sys
require(sys.argv[1:] in (["recover"],["close"],["verify"]),"Explicit one-shot recovery operation required")
mode=sys.argv[1]
if mode=="recover":
    require(not JOURNAL.exists(),"Existing journal; no replay of recovery")
    wait_ready(backend,"QA_V9_RECOVERY_RENDER_READY")
    info=preflight()
    state={"info":info,"started":[]}
    checkpoint(state)
    for side in ("A","B"):
        state["started"].append(side)
        checkpoint(state)
        try:
            recover_side(side,info[side])
        finally:
            close_side(side,info[side])
    verify_finished()
elif mode=="close":
    if JOURNAL.exists():
        state=load_journal()
        failures=0
        for side in state["started"]:
            try:
                close_side(side,state["info"][side])
            except Exception as exc:
                failures+=1
                print("QA_V9_RECOVERY_EMERGENCY_CLOSE_FAILED_"+side+"="+type(exc).__name__,flush=True)
        require(failures==0,"Recovery authority closure requires manual reconciliation")
    print("QA_V9_RECOVERY_FINAL_AUTHORITY_CHECK=PASS",flush=True)
else:
    verify_finished()
