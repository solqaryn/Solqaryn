"""QA V9 deployed API and private Cloudinary; isolated synthetic tenants only."""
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
import ssl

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
from decimal import Decimal
prefix = "qag9" + secrets.token_hex(5)
print("QA_V9_API_FIXTURE_PREFIX="+prefix,flush=True)
a,b,operator,platform = (prefix+x for x in ("A","B","O","P"))
fixture_names=(a,b,operator)
names="("+",".join("'"+x+"'" for x in fixture_names)+")"
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","fixture collision")=="0","Fixture collision")
def grant(code):
    require(re.fullmatch(r"[A-Z.]+",code) is not None,"Unexpected grant")
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","shipping grant")
    require(value.isdigit(),"Missing unique active shipping permission")
    return int(value)
modules=("SUCURSALES","ALMACENES","UBICACIONESALMACEN","PROVEEDORES")
grants=tuple(grant(m+"."+action) for m in modules for action in ("VER","CREAR","EDITAR","ELIMINARLOGICO"))
read_grants=tuple(grant(m+".VER") for m in modules)
def new_password():
    return "Qa!7" + secrets.token_urlsafe(32)
passwords = {n: new_password() for n in (a,b,operator,platform)}
def bcrypt(name, password):
    r = subprocess.run(["htpasswd","-niBC","12",name], input=password+"\n", text=True,capture_output=True,timeout=20)
    require(r.returncode == 0, "BCrypt generation failed")
    h = r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}", h) is not None, "Invalid BCrypt")
    return h
hashes = {n: bcrypt(n, p) for n, p in passwords.items()}

proxy = "https://solqarynqa-nu.vercel.app/api"
backend = "https://solqaryn.onrender.com"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
class ConnectBeforeSend(http.client.HTTPSConnection):
    # Retry only TCP/TLS setup; no application request has been sent yet.
    # Never retry a response failure or a mutation whose outcome is uncertain.
    def connect(self):
        for attempt in range(1, 4):
            try:
                super().connect()
                return
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, TimeoutError, ssl.SSLEOFError):
                self.close()
                if attempt == 3:
                    raise
                print(f"QA_V9_API_TLS_CONNECT_RETRY={attempt}", flush=True)
                time.sleep(2 ** attempt)

class ConnectHandler(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(ConnectBeforeSend, req, context=self._context)

opener = urllib.request.build_opener(NoRedirect(), ConnectHandler())

def request_open(req, timeout):
    # Pace the real QA probe. A successful HTTP response, including a rejection,
    # is never retried. Safe read transport failures may be attempted again.
    # Writes use only the pre-send connect recovery above.
    attempts = 3 if req.get_method() == "GET" else 1
    for attempt in range(1, attempts + 1):
        time.sleep(0.25)
        try:
            return opener.open(req, timeout=timeout)
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, ConnectionResetError, TimeoutError, http.client.RemoteDisconnected):
            if attempt == attempts:
                raise
            print(f"QA_V9_API_READ_TRANSPORT_RETRY={attempt}", flush=True)
            time.sleep(2 ** attempt)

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

def login(name, password, label, expected=200):
    j = call("/auth/login",label,expected=expected,body={"nombreUsuario":name,"password":password})
    if expected == 200:
        token = data(j).get("token")
        require(isinstance(token,str) and len(token)>20, "JWT missing")
        return token
    return None




def png(rgb):
    def chunk(kind, payload):
        return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload) & 0xffffffff)
    row = b"\x00" + bytes(rgb) * 32
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB",32,32,8,2,0,0,0))
            + chunk(b"IDAT", zlib.compress(row * 32)) + chunk(b"IEND",b""))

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

def unsigned_probe(kind,eid,sid,photo):
    # Existing documented QA cloud; no auth headers or provider credentials.
    ident=photo["Id"]
    require(re.fullmatch(r"[0-9a-f]{32}",ident),"Invalid private ID")
    ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[photo["ContentType"]]
    locator=f"solqaryn_qa/solqaryn/empresas/{eid}/{kind}/{sid}/galeria/{ident}.{ext}"
    for delivery in ("authenticated","upload"):
        try:
            response=request_open(urllib.request.Request(f"https://res.cloudinary.com/riyrzmob/image/{delivery}/{locator}",headers={"Accept":"image/*","Cache-Control":"no-cache"}),timeout=35)
        except urllib.error.HTTPError as error:
            response=error
        with response:
            require(response.status in (401,403,404),f"Unsigned CDN delivery: unexpected HTTP {response.status}")
    print("QA_V9_API_UNSIGNED_CDN_DENIED=PASS",flush=True)


# All names are generated locally. The only write authority is the exact QA
# database and the already deployed QA routes; no raw provider destroy calls.
KINDS=("almacenes","ubicaciones-almacen","proveedores")
# ALMACENES_AB=PASS in the exact failed run; keep its evidence and do not upload again.
TEST_KINDS=("ubicaciones-almacen","proveedores")
def owner_query(kind,eid,name,rid=None):
    require(kind in (*KINDS,"sucursales") and type(eid) is int and eid>0,"Invalid fixture scope")
    require(re.fullmatch(r"qag9[0-9a-f]{10}-[AB]-(sucursales|almacenes|ubicaciones-almacen|proveedores)",name),"Invalid fixture name")
    if kind=="sucursales":
        relation="Sucursales x"; scope=f"x.EmpresaId={eid}"
    elif kind=="almacenes":
        relation="Almacenes x JOIN Sucursales s ON s.Id=x.SucursalId"; scope=f"s.EmpresaId={eid}"
    elif kind=="ubicaciones-almacen":
        relation="UbicacionesAlmacen x JOIN Almacenes a ON a.Id=x.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId"; scope=f"s.EmpresaId={eid}"
    else:
        relation="Proveedores x"; scope=f"x.EmpresaId={eid}"
    clause=f"{scope} AND x.Nombre='{name}'"
    if rid is not None:
        require(type(rid) is int and rid>0,"Invalid fixture record")
        clause+=f" AND x.Id={rid}"
    return relation,clause
def fixture_ids(kind,eid,name):
    relation,clause=owner_query(kind,eid,name)
    ids=sql(f"SELECT x.Id FROM {relation} WHERE {clause};","fixture identity").splitlines()
    require(len(ids)<=1 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture identity ambiguous")
    return [int(x) for x in ids]
def fixture_name(side,kind):
    return prefix+"-"+side+"-"+kind
def create_record(kind,token,eid,side,body):
    name=fixture_name(side,kind)
    require(not fixture_ids(kind,eid,name),"Synthetic fixture already exists")
    value=data(call("/"+kind,"QA_V9_API_CREATE_"+side+"_"+kind.upper().replace("-","_"),201,
                    token=token,tenant=eid,body=dict(body,nombre=name),method="POST"))
    rid=value.get("id")
    require(type(rid) is int and rid>0 and fixture_ids(kind,eid,name)==[rid],"Created fixture owner mismatch")
    return rid
def route_for(kind,rid,eid):
    require(kind in KINDS and type(rid) is int and rid>0 and type(eid) is int and eid>0,"Invalid gallery route")
    return f"/{kind}/{rid}/galeria/empresas/{eid}"
def label(kind,side,operation):
    return kind.upper().replace("-","_")+"_"+side+"_"+operation

created=False
identities=[]
try:
    wait_ready(backend,"QA_V9_API_RENDER_READY")
    wait_ready(proxy,"QA_V9_API_PROXY_READY")
    # All identities are synthetic and unique; no existing role or permission is changed.
    statements=["START TRANSACTION;"]
    for suffix,n in (("a",a),("b",b)):
        statements.extend([f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{n}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",f"SET @e{suffix}=LAST_INSERT_ID();"])
    for suffix,n,company,admin in (("a",a,"a",1),("b",b,"b",1),("o",operator,"b",0)):
        statements.extend([f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{n}','{n.upper()}','Fixture QA V9 galerias',0,{admin},1,@e{company},1,0,UTC_TIMESTAMP(6));",f"SET @r{suffix}=LAST_INSERT_ID();",f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{n}','{n}','{hashes[n]}',@r{suffix},1,0,0,UTC_TIMESTAMP(6));",f"SET @u{suffix}=LAST_INSERT_ID();",f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{company},@r{suffix},1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"])
        if admin:
            statements.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{suffix},{p});" for p in grants)
        else:
            statements.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{suffix},{p});" for p in read_grants)
    statements.extend(["COMMIT;","SELECT @ea,@eb,@ua,@ub,@uo,@ra,@rb,@ro;"])
    created=True
    ids=sql("\n".join(statements),"create gallery fixtures").split("\t")
    require(len(ids)==8 and all(x.isdigit() and int(x)>0 for x in ids),"Missing fixture ids")
    ea,eb,ua,ub,uo,ra,rb,ro=map(int,ids)
    require(ea!=eb and len({ua,ub,uo})==3 and len({ra,rb,ro})==3,"Fixture identity collision")
    for eid,n in ((ea,a),(eb,b)):
        require(sql(f"SELECT COUNT(*) FROM Empresas WHERE Id={eid} AND Nombre='{n}' AND Activa=1;","fixture owner")=="1","Unexpected fixture company")
        require(sql(f"SELECT COUNT(*) FROM Sucursales WHERE EmpresaId={eid};","fixture empty")=="0","Nonempty fixture")
    ta=login(a,passwords[a],"QA_V9_API_LOGIN_A")
    tb=login(b,passwords[b],"QA_V9_API_LOGIN_B")
    to=login(operator,passwords[operator],"QA_V9_API_LOGIN_OPERATOR")


    identities=[(ta,ea,"A"),(tb,eb,"B")]
    current={}
    for token,eid,side in identities:
        sid=create_record("sucursales",token,eid,side,{"empresaId":eid,"codigo":prefix+side,"zonaHoraria":"America/Tegucigalpa"})
        aid=create_record("almacenes",token,eid,side,{"sucursalId":sid,"codigo":prefix+side+"A","tipo":"Bodega"})
        uid=create_record("ubicaciones-almacen",token,eid,side,{"almacenId":aid,"codigo":prefix+side+"U","tipo":"Estante"})
        pid=create_record("proveedores",token,eid,side,{})
        for kind,rid in zip(KINDS,(aid,uid,pid)):
            route=route_for(kind,rid,eid)
            current[(kind,side)]=(rid,route)
            initial=gallery_read(route,label(kind,side,"EMPTY"),token,eid)
            require(initial["version"]=="" and image_ids(initial)==[] and initial["retirosPendientes"]==0,"Fixture gallery not empty")
    denial=(400,403,404,409,413,422)
    for kind in TEST_KINDS:
        arid,aroute=current[(kind,"A")]
        brid,broute=current[(kind,"B")]
        require(arid!=brid,"A/B fixture identity collision")
        gallery_read(aroute,label(kind,"A","ANONYMOUS"),expected=401)
        gallery_read(broute,label(kind,"B","READONLY_ALLOWED"),to,eb)
        gallery_read(aroute,label(kind,"B","READONLY_FOREIGN_DENIED"),to,eb,403)
        gallery_read(broute,label(kind,"A","FOREIGN_SELECTOR_DENIED"),ta,eb,403)
        gallery_write(broute,label(kind,"B","READONLY_WRITE_DENIED"),to,eb,"",[],expected=403)
        snapshots={}
        for token,eid,side in identities:
            rid,route=current[(kind,side)]
            other="B" if side=="A" else "A"
            foreign_rid,foreign_route=current[(kind,other)]
            gallery_read(foreign_route,label(kind,side,"FOREIGN_READ"),token,eid,(403,404))
            gallery_write(foreign_route,label(kind,side,"FOREIGN_WRITE"),token,eid,"",[],expected=(403,404))
            mismatch=route_for(kind,foreign_rid,eid)
            gallery_read(mismatch,label(kind,side,"FOREIGN_ID"),token,eid,404)
            gallery_write(mismatch,label(kind,side,"FOREIGN_ID_WRITE"),token,eid,"",[],expected=404)
            gallery_write(route,label(kind,side,"SIX_DENIED"),token,eid,"",["n:"+str(i) for i in range(6)],[png((20,40,60))]*6,expected=denial)
            gallery_write(route,label(kind,side,"INVALID_BYTES_DENIED"),token,eid,"",["n:0"],[b"not a png"],expected=denial)
            require(image_ids(gallery_read(route,label(kind,side,"REJECTED_INTACT"),token,eid))==[],"Rejected upload mutated gallery")
            photos=[png((i*31,45,180 if side=="A" else 90)) for i in range(5)]
            uploaded=gallery_write(route,label(kind,side,"UPLOAD_FIVE"),token,eid,"",["n:"+str(i) for i in range(5)],photos)
            ids=image_ids(uploaded)
            require(len(ids)==5 and uploaded["retirosPendientes"]==0,"Five private photos not confirmed")
            stored=persisted(kind,eid,rid,uploaded)
            require(gallery_read(route,label(kind,side,"READBACK"),token,eid)==uploaded,"Upload readback mismatch")
            for photo in stored:
                download(route,photo["Id"],token,eid,label(kind,side,"PRIVATE_BYTES"))
                unsigned_probe(kind,eid,rid,photo)
            download(route,ids[0],None,None,label(kind,side,"ANONYMOUS_IMAGE"),401)
            download(route,ids[0],token,eid,label(kind,side,"DIRECT_API_BYTES"),base=backend)
            ordered=gallery_write(route,label(kind,side,"REORDER"),token,eid,uploaded["version"],["e:"+i for i in reversed(ids)])
            require(image_ids(ordered)==list(reversed(ids)) and ordered["version"]!=uploaded["version"],"Order/cover mismatch")
            persisted(kind,eid,rid,ordered)
            gallery_write(route,label(kind,side,"STALE_VERSION"),token,eid,uploaded["version"],["e:"+i for i in ids],expected=denial)
            gallery_write(route,label(kind,side,"DUPLICATE_REFERENCE"),token,eid,ordered["version"],["e:"+ids[0]]*2,expected=denial)
            require(gallery_read(route,label(kind,side,"ORDER_INTACT"),token,eid)==ordered,"Rejected write changed order")
            snapshots[side]=ordered
        require(not set(image_ids(snapshots["A"])).intersection(image_ids(snapshots["B"])),"Shared image IDs")
        for token,eid,side in identities:
            rid,route=current[(kind,side)]
            own=snapshots[side]
            other="B" if side=="A" else "A"
            foreign=snapshots[other]
            _,foreign_route=current[(kind,other)]
            foreign_id=image_ids(foreign)[0]
            download(foreign_route,foreign_id,token,eid,label(kind,side,"FOREIGN_IMAGE"),(403,404))
            download(route,foreign_id,token,eid,label(kind,side,"FOREIGN_IMAGE_OWN_ROUTE"),404)
            gallery_write(route,label(kind,side,"FOREIGN_REFERENCE_DENIED"),token,eid,own["version"],["e:"+foreign_id],expected=denial)
            require(gallery_read(route,label(kind,side,"CROSS_INTACT"),token,eid)==own,"Foreign reference changed gallery")
            removed_id=image_ids(own)[0]
            retained=image_ids(own)[1:]
            removed=gallery_write(route,label(kind,side,"REMOVE_ONE"),token,eid,own["version"],["e:"+i for i in retained])
            require(image_ids(removed)==retained and removed["retirosPendientes"]==0,"Provider retirement not confirmed")
            persisted(kind,eid,rid,removed)
            download(route,removed_id,token,eid,label(kind,side,"REMOVED_IMAGE"),404)
            entity=SPECS[kind][2]
            require(int(sql(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={eid} AND ReferenciaId={rid} AND Entidad='{entity}' AND Resultado='Exito';","gallery audit"))>=3,"Strict gallery audit missing")
        print("QA_V9_API_"+kind.upper().replace("-","_")+"_AB=PASS",flush=True)
finally:
    try:
        cleanup_failures=0
        # Discover only exact names inside our newly allocated synthetic tenants.
        # This also handles a create whose HTTP result became uncertain.
        for token,eid,side in identities:
            for kind in ("proveedores","ubicaciones-almacen","almacenes","sucursales"):
                try:
                    name=fixture_name(side,kind)
                    ids=fixture_ids(kind,eid,name)
                    if not ids: continue
                    rid=ids[0]
                    relation,clause=owner_query(kind,eid,name,rid)
                    require(sql(f"SELECT COUNT(*) FROM {relation} WHERE {clause};","cleanup owner")=="1","Fixture ownership changed")
                    if kind in KINDS:
                        route=route_for(kind,rid,eid)
                        # Cleanup is an independent, authenticated operation on Render.
                        # Never replay an uncertain proxy mutation blindly.
                        state=gallery_read(route,label(kind,side,"CLEANUP_READ"),token,eid,base=backend)
                        if image_ids(state) or state["retirosPendientes"]:
                            cleared=gallery_write(route,label(kind,side,"CLEANUP_EMPTY"),token,eid,state["version"],[],base=backend)
                            require(image_ids(cleared)==[] and cleared["retirosPendientes"]==0,"Provider cleanup incomplete")
                            persisted(kind,eid,rid,cleared)
                    state="x.Activo=0" if kind=="proveedores" else ("x.Activo=0 AND x.Eliminado=1" if kind=="almacenes" else "x.Activa=0 AND x.Eliminado=1")
                    readback=f"SELECT COUNT(*) FROM {relation} WHERE {clause} AND {state};"
                    # An uncertain DELETE can only be accepted after exact SQL readback.
                    # No retry if the state cannot be confirmed.
                    try:
                        call(f"/{kind}/{rid}",label(kind,side,"CLEANUP_DELETE"),200,token=token,tenant=eid,method="DELETE",base=backend)
                    except (urllib.error.URLError, ConnectionResetError, TimeoutError, http.client.RemoteDisconnected):
                        require(sql(readback,"uncertain cleanup readback")=="1","Uncertain fixture deletion; no retry")
                        print("QA_V9_API_CLEANUP_DELETE_READBACK=PASS",flush=True)
                    require(sql(readback,"cleanup readback")=="1","Fixture still active")
                except Exception as exc:
                    cleanup_failures+=1
                    # Never disclose arbitrary exception content or response bodies.
                    print("QA_V9_API_FIXTURE_RECONCILIATION_REQUIRED_"+kind.upper().replace("-","_")+"_"+side+" error_class="+type(exc).__name__,flush=True)
                    # Stop deleting ancestors of any record whose cleanup is uncertain.
                    # Keep its ownership chain available for separately authorized recovery.
                    break
        require(cleanup_failures==0,"One or more V9 fixtures require reconciliation")
    finally:
        if created:
            sql(f"""START TRANSACTION;
UPDATE Usuarios SET Activo=0 WHERE NombreUsuario IN {names};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id SET ue.Activa=0 WHERE u.NombreUsuario IN {names};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names};
UPDATE Roles SET Activo=0 WHERE Nombre IN {names};
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke gallery fixtures")
            require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1);""","gallery cleanup readback")=="0","Fixture authority not revoked")
            print("QA_V9_API_FIXTURES_REVOKED=PASS",flush=True)
print("QA_V9_API_REMAINING_TYPES_AND_NEW_FIXTURES=PASS",flush=True)
