"""QA-only real event accounting, with isolated prerequisites and confirmed source."""
import json
import pathlib
import sys
from qa_v9_transport import request_open
from qa_ui01_live_identity import git
from qa_catalog_recovery import GUARDS, api, equivalent, identity
from pathlib import Path
import time
import os
import re
import secrets
import signal
import subprocess
import urllib.error
import urllib.request

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def stopped(*_):
    raise RuntimeError("QA probe interrupted")
signal.signal(signal.SIGTERM, stopped)
signal.signal(signal.SIGINT, stopped)
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn" and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "QA scope required")
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 20 evento contable positivo","Exact QA caller")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(all(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_PASSWORD")), "QA DB connection missing")
require(os.environ["DB_HOST"] == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ["DB_PORT"] == "14402", "QA database binding mismatch")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    require(result.returncode==0,"SQL stage failed: "+stage)
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")
run = os.environ["GITHUB_RUN_ID"]
require(run.isdigit() and 1 <= len(run) <= 14, "Invalid run identity")
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote20-event-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b=prefix+"A",prefix+"B"
    return a,b,f"('{a}','{b}')"
def revoke():
    if not journal.exists(): return
    a,b,names=identities(journal.read_text())
    sql(f"""START TRANSACTION;
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId SET u.Activo=0 WHERE u.NombreUsuario IN {names} AND r.Nombre=u.NombreUsuario AND e.Nombre=u.NombreUsuario;
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId SET ue.Activa=0 WHERE u.NombreUsuario IN {names} AND e.Nombre=u.NombreUsuario;
DELETE rp FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_UI01_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="4cc97cf7f014c96ab9714c9538989f5544b1487f"
APPROVED="fc8bb8f67298054ef1c9e705aaca3855bb8ccbae"
FILES=[".github/qa/qa-lote20-event-run.py",".github/qa/qa-lote20-event-live.mjs",".github/workflows/qa-lote20-event-live.yml","CHANGELOG_AI.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact residual delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APPROVED,head,("backend","frontend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    pair=tuple(identity(head))
    require(pair[1]==head,"Exact frontend SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    return pair
def stable(head):
    last=None
    n=0
    for attempt in range(60):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3: return pair
        except Exception as exc:
            last,n=None,0
            print("QA_LOTE20_EVENT_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
prior=api("actions/runs/48945877121")
require(prior["head_sha"]==APPROVED and prior["head_branch"]=="qa" and prior["event"]=="push" and prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,"Prior residual success")
jobs={j["id"]:j for j in api("actions/runs/48945877121/jobs?per_page=100")["jobs"]}
steps={s["name"]:s["conclusion"] for s in jobs[150541468684]["steps"]}
require(jobs[150541468684]["conclusion"]=="success" and steps.get("Operaciones persistidas aisladas y fotografia autenticada LIVE")=="success" and steps.get("Revocacion independiente de empresas y usuarios de prueba")=="success","Prior residual and revocation")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="120" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';","V11")=="1","Exact V11 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE20_EVENT_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","FINANZAS.VER","FINANZAS.CREAR","COMPRAS.VER"))
write_grants=perms(("COMPRAS.CONFIRMAR",))
require(len(set(read_grants+write_grants))==len(read_grants+write_grants),"Unique grants")
passwords=[secrets.token_urlsafe(36),secrets.token_urlsafe(36)]
def bcrypt(name,password):
    r=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(r.returncode==0,"BCrypt generation failed")
    h=r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(a,passwords[0]),bcrypt(b,passwords[1])]
journal.write_text(prefix)
try:
    statements=["START TRANSACTION;"]
    for suffix,name,h in (("a",a,hashes[0]),("b",b,hashes[1])):
        statements += [
          f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{name}',1,UTC_TIMESTAMP(),UTC_TIMESTAMP());",
          f"SET @e{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{name}','{name.upper()}','Fixture temporal CI QA',0,0,1,@e{suffix},1,0,UTC_TIMESTAMP());",
          f"SET @r{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{h}',@r{suffix},1,0,0,UTC_TIMESTAMP());",
          f"SET @u{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{suffix},@r{suffix},1,UTC_TIMESTAMP(),UTC_TIMESTAMP());"]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in read_grants+write_grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_EPHEMERAL_IDENTITIES=PASS",flush=True)

    tables=("CuentasContables","ConfiguracionesContables","AsientosContables","AsientoDetalles",
            "Compras","CompraDetalles","Productos","ProductoVariantes","Proveedores","MetodosPago",
            "MovimientosFinancieros","MovimientosInventario")
    for table in tables:
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Nonempty fixture")
    key="QEV"+secrets.token_hex(8)
    require(re.fullmatch(r"QEV[a-f0-9]{16}",key) is not None,"Invalid document number")
    require(sql(f"SELECT COUNT(*) FROM Compras WHERE NumeroCompra='{key}';","document collision")=="0","Fixture collision")
    # Ownership requires BOTH the physical tenant and a unique successful
    # creation audit generated by the authorized service. Never seed that audit.
    def fixture_http(method, path, expected, label, body=None, token=None, tenant=None):
        require(path in ("/auth/login", "/cuentas-contables") or
                re.fullmatch(r"/(?:tenant-context|cuentas-contables)/[1-9][0-9]*", path),
                "Fixture HTTP path")
        require((token is None and tenant is None and path=="/auth/login" and method=="POST") or
                (isinstance(token,str) and token and tenant in (ea,eb) and
                 ((method=="GET" and path!="/auth/login") or (method=="POST" and path=="/cuentas-contables"))),
                "Fixture HTTP authority")
        headers={"Accept":"application/json"}
        if token is not None:
            headers.update({"Authorization":"Bearer "+token,"X-Empresa-Id":str(tenant)})
        if body is not None:
            headers["Content-Type"]="application/json"
        req=urllib.request.Request("https://solqarynqa-nu.vercel.app/api"+path,
            data=None if body is None else json.dumps(body).encode("utf-8"), headers=headers, method=method)
        try:
            with request_open(req,95 if path=="/auth/login" else 45) as response:
                require(response.headers.get("X-Solqaryn-Environment")=="QA","Fixture response environment "+label)
                require(response.status==expected,"Fixture HTTP status "+label)
                payload=json.loads(response.read())
        except urllib.error.HTTPError as exc:
            try:
                status=exc.code
                qa=exc.headers.get("X-Solqaryn-Environment")=="QA"
            finally:
                exc.close()
            require(qa and status==expected,"Fixture HTTP "+label+" status="+str(status))
            return None
        except Exception:
            raise RuntimeError("Fixture HTTP response or transport failed: "+label) from None
        require(expected<400 and payload.get("success") is True and payload.get("data") is not None,
                "Fixture response envelope "+label)
        return payload["data"]

    def create_owned_accounts(label, name, password, tenant, user, role):
        auth=fixture_http("POST","/auth/login",200,label+" login",
                          {"nombreUsuario":name,"password":password})
        token=auth.get("token")
        require(isinstance(token,str) and token and auth.get("nombreUsuario","").lower()==name.lower(),
                "Fixture login identity "+label)
        def get(path,expected=200):
            return fixture_http("GET",path,expected,label+" read",token=token,tenant=tenant)
        membership=get("/tenant-context/"+str(tenant))
        require(membership.get("empresaId")==tenant and membership.get("usuarioId")==user and
                membership.get("rolId")==role and membership.get("esAdministrador") is False,
                "Fixture membership "+label)
        require(get("/cuentas-contables")==[],"Fixture account list initially empty "+label)
        ids=[]
        for code,tipo in (("QA-EVENT-DEBE",1),("QA-EVENT-HABER",2)):
            data={"codigo":code,"nombre":code,"tipo":tipo,"aceptaMovimientos":True,
                  "activa":True,"cuentaPadreId":None}
            account=fixture_http("POST","/cuentas-contables",201,label+" create "+code,
                                 data,token,tenant)
            ident=account.get("id")
            require(type(ident) is int and ident>0 and account.get("codigo")==code and
                    account.get("tipo")==tipo and account.get("activa") is True and
                    account.get("aceptaMovimientos") is True and account.get("cuentaPadreId") is None,
                    "Fixture created account "+label)
            persisted=get("/cuentas-contables/"+str(ident))
            require(persisted.get("id")==ident and persisted.get("codigo")==code,
                    "Fixture account HTTP readback "+label)
            require(sql(f"SELECT COUNT(*) FROM CuentasContables WHERE Id={ident} AND EmpresaId={tenant} AND Codigo='{code}' AND Tipo={tipo} AND CuentaPadreId IS NULL AND AceptaMovimientos=1 AND Activa=1;","account physical owner")=="1",
                    "Fixture account physical owner "+label)
            evidence=f"Entidad='CuentaContable' AND ReferenciaId={ident} AND Modulo='Finanzas' AND Accion='Crear' AND Motivo='Titularidad contable de creacion confirmada' AND Resultado='Exito'"
            require(sql("SELECT COUNT(*) FROM RegistrosAuditoria WHERE "+evidence+";","account audit uniqueness")=="1" and
                    sql("SELECT COUNT(*) FROM RegistrosAuditoria WHERE "+evidence+f" AND EmpresaId={tenant} AND UsuarioId={user} AND AmbitoAutoridad=1 AND OrigenAutorizacion=1;","account audit authority")=="1",
                    "Fixture account audit authority "+label)
            ids.append(ident)
        own=get("/cuentas-contables")
        require(isinstance(own,list) and len(own)==2 and {x.get("id") for x in own}==set(ids),
                "Fixture account list after API creation "+label)
        return ids,token

    require(scope()==head and approved(head)==pair,"Changed deployment before fixture account creation")
    (ad,ah),token_a=create_owned_accounts("A",a,passwords[0],ea,ua,ra)
    (bd,bh),token_b=create_owned_accounts("B",b,passwords[1],eb,ub,rb)
    require(len({ad,ah,bd,bh})==4,"Distinct accounting identities")
    for label,token,tenant,foreign_ids in (("A",token_a,ea,(bd,bh)),("B",token_b,eb,(ad,ah))):
        for foreign in foreign_ids:
            fixture_http("GET","/cuentas-contables/"+str(foreign),404,label+" foreign account",token=token,tenant=tenant)
    del token_a,token_b
    print("QA_LOTE20_EVENT_OWNERSHIP=PASS",flush=True)

    # Only the configuration and the draft prerequisites are seeded. The HTTP
    # API creates the actual accounts and their genuine ownership evidence.
    statements=["START TRANSACTION;"]
    for e,u,n,debit,credit in ((ea,ua,a,ad,ah),(eb,ub,b,bd,bh)):
        statements += [f"INSERT INTO ConfiguracionesContables (EmpresaId,Evento,CuentaDebeId,CuentaHaberId,Activo,Descripcion,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({e},2,{debit},{credit},1,'Fixture QA Compra',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{u},'{n}');"]
    statements += [
        f"INSERT INTO Proveedores (EmpresaId,Nombre,Activo,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({ea},'{a}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{ua},'{a}');",
        "SET @supplier=LAST_INSERT_ID();",
        f"INSERT INTO MetodosPago (EmpresaId,Codigo,Nombre,Tipo,Activo,RequiereReferencia,RequiereBanco,PermiteCambio,Orden,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({ea},'EFECTIVO','Efectivo','Efectivo',1,0,0,0,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{ua},'{a}');",
        "SET @method=LAST_INSERT_ID();",
        f"INSERT INTO Productos (EmpresaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({ea},'{a}','','',1,0,15.25,20,0,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{ua},'{a}');",
        "SET @product=LAST_INSERT_ID();",
        f"INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({ea},@product,'{key}',0,0,15.25,20,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{ua},'{a}');",
        "SET @variant=LAST_INSERT_ID();",
        f"INSERT INTO Compras (EmpresaId,NumeroCompra,Fecha,ProveedorId,ProveedorNombre,DocumentoReferencia,Estado,EstadoPago,MetodoPago,MetodoPagoId,Subtotal,Descuento,Impuesto,Total,Eliminado,Notas,FechaCreacion,FechaActualizacion,CreadoPorUsuarioId,CreadoPorNombreUsuario) VALUES ({ea},'{key}',UTC_TIMESTAMP(6),@supplier,'{a}','{key}','Borrador','Pendiente','Efectivo',@method,15.25,0,0,15.25,0,'Fixture QA evento contable',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),{ua},'{a}');",
        "SET @purchase=LAST_INSERT_ID();",
        f"INSERT INTO CompraDetalles (EmpresaId,CompraId,ProductoId,ProductoVarianteId,Cantidad,CostoUnitario,Subtotal,ProductoNombreSnapshot,ProductoMarcaSnapshot,ProductoModeloSnapshot,ProductoSkuSnapshot) VALUES ({ea},@purchase,@product,@variant,1,15.25,15.25,'{a}','','','{key}');",
        "COMMIT;","SELECT @purchase,@product,@variant;"]
    values=sql("\n".join(statements),"isolated event prerequisites").split("\t")
    require(len(values)==3 and all(v.isdigit() and int(v)>0 for v in values),"Fixture IDs")
    pid,product,variant=map(int,values)
    require(sql(f"SELECT COUNT(*) FROM Compras WHERE Id={pid} AND EmpresaId={ea} AND Estado='Borrador' AND NumeroCompra='{key}' AND FechaConfirmacion IS NULL AND Total=15.25;","draft readback")=="1","Exact own draft")
    require(sql(f"SELECT COUNT(*) FROM ConfiguracionesContables WHERE ((EmpresaId={ea} AND CuentaDebeId={ad} AND CuentaHaberId={ah}) OR (EmpresaId={eb} AND CuentaDebeId={bd} AND CuentaHaberId={bh})) AND Evento=2 AND Activo=1;","configuration readback")=="2","Exact own configurations")
    require(sql(f"SELECT COUNT(*) FROM AsientosContables WHERE EmpresaId IN ({ea},{eb});","empty ledger")=="0","No seeded ledger")
    print("QA_LOTE20_EVENT_FIXTURES=PASS",flush=True)
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},
          "source":{"id":pid,"number":key,"debit":ad,"credit":ah,"foreignDebit":bd,"foreignCredit":bh}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote20-event-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE20_EVENT_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):
                print(line,flush=True)
        ok=child.returncode==0 and "QA_LOTE20_EVENT_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE20_EVENT_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "accounts_a":(f"SELECT COUNT(*) FROM CuentasContables WHERE EmpresaId={ea} AND Id IN ({ad},{ah});","2"),
        "accounts_b":(f"SELECT COUNT(*) FROM CuentasContables WHERE EmpresaId={eb} AND Id IN ({bd},{bh});","2"),
        "confirmed_source":(f"SELECT COUNT(*) FROM Compras WHERE Id={pid} AND EmpresaId={ea} AND Estado='Confirmada' AND ConfirmadoPorUsuarioId={ua} AND FechaConfirmacion IS NOT NULL AND Total=15.25;","1"),
        "stock_product":(f"SELECT COUNT(*) FROM Productos WHERE Id={product} AND EmpresaId={ea} AND Cantidad=1;","1"),
        "stock_variant":(f"SELECT COUNT(*) FROM ProductoVariantes WHERE Id={variant} AND EmpresaId={ea} AND Cantidad=1;","1"),
        "source_kardex":(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={ea} AND CompraId={pid} AND ProductoId={product} AND ProductoVarianteId={variant} AND Cantidad=1;","1"),
        "source_financial":(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE EmpresaId={ea} AND CompraId={pid} AND Monto=15.25;","1"),
        "one_entry":(f"SELECT COUNT(*) FROM AsientosContables WHERE EmpresaId={ea};","1"),
        "exact_origin":(f"SELECT COUNT(*) FROM AsientosContables WHERE EmpresaId={ea} AND Numero='EVT-2-{pid}' AND DocumentoOrigenId={pid} AND TipoDocumentoOrigen='Compra';","1"),
        "two_lines":(f"SELECT COUNT(*) FROM AsientoDetalles WHERE EmpresaId={ea};","2"),
        "debit":(f"SELECT COUNT(*) FROM AsientoDetalles d JOIN AsientosContables e ON e.Id=d.AsientoContableId AND e.EmpresaId=d.EmpresaId WHERE d.EmpresaId={ea} AND e.DocumentoOrigenId={pid} AND d.CuentaContableId={ad} AND d.Debe=15.25 AND d.Haber=0;","1"),
        "credit":(f"SELECT COUNT(*) FROM AsientoDetalles d JOIN AsientosContables e ON e.Id=d.AsientoContableId AND e.EmpresaId=d.EmpresaId WHERE d.EmpresaId={ea} AND e.DocumentoOrigenId={pid} AND d.CuentaContableId={ah} AND d.Debe=0 AND d.Haber=15.25;","1")}
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    foreign_clean=all(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={eb};","foreign "+table)=="0" for table in ("Compras","CompraDetalles","AsientosContables","AsientoDetalles","MovimientosInventario","MovimientosFinancieros"))
    result={"sha":head,"environment":"QA","identity":list(pair),"live":ok,"database":results,"foreignClean":foreign_clean,"fixtureNames":[a,b],"existingTenantsTargeted":0}
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote20-event-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require(result["live"] and result["foreignClean"] and all(result["database"].values()),"Positive event or physical reconciliation failed")
print("QA_LOTE20_EVENT_DATABASE=PASS",flush=True)
print("QA_LOTE20_EVENT_REQUIRED=PASS",flush=True)
