import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import os
import re
import subprocess
import urllib.error
import urllib.request
from decimal import Decimal

assert os.environ.get("CI") == "true"
assert os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
assert os.environ.get("GITHUB_REF") == "refs/heads/qa"
assert os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
assert os.environ.get("SOLQARYN_FN01_P3_DIRECTA_LOCAL_FIXTURE") == "1"
assert os.environ.get("PHASE7_API_URL") == "http://127.0.0.1:5005"
assert os.environ.get("ConnectionStrings__DefaultConnection") == "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;"
container = os.environ["P3_MYSQL_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,), method=None):
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(
        r"/inventario/movimientos\?productoId=[1-9][0-9]*", path
    ) or re.fullmatch(
        r"/trazabilidad-inventario/partidas\?productoVarianteId=[1-9][0-9]*&almacenId=[1-9][0-9]*", path
    ) or re.fullmatch(r"/(?:ordenes-compra|recepciones-compra|facturas-proveedor|compras)\?[a-zA-Z0-9=&]+", path) or re.fullmatch(r"/recepciones-compra/[0-9]+/detalles/[0-9]+/identificador\?tipo=lote&codigo=[a-zA-Z0-9-]+",path), "Ruta local no autorizada para la prueba"
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if tenant:
        headers["X-Empresa-Id"] = str(tenant)
    if payload is not None and path in {"/ordenes-compra", "/recepciones-compra", "/devoluciones-proveedor"}:
        assert type(tenant) is int and tenant > 0
        run_id = os.environ["GITHUB_RUN_ID"]
        assert re.fullmatch(r"[0-9]+", run_id)
        label = re.sub(r"[^a-zA-Z0-9_-]", "", stage)
        assert label and len(label) < 60
        headers["Idempotency-Key"] = f"qa-fn01-{run_id}-{tenant}-{path[1:]}-{label}"
    raw = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        raw = json.dumps(payload).encode()
    req = urllib.request.Request("http://127.0.0.1:5005" + path, raw, headers=headers, method=method)
    try:
        with opener.open(req, timeout=45) as reply:
            status, body = reply.status, reply.read(1500000)
    except urllib.error.HTTPError as exc:
        status, body = exc.code, exc.read(200000)
    parsed = json.loads(body, parse_float=Decimal) if body else {}
    if status not in codes:
        detail = str(parsed.get("message") or parsed.get("detail") or parsed.get("title") or "")
        detail = re.sub(r"[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ,.()-]", "", detail)[:220] if stage != "LOGIN" else ""
        fields = ",".join(sorted(str(k) for k in (parsed.get("errors") or {}) if re.fullmatch(r"[a-zA-Z0-9_.\[\]]+", str(k))))
        raise RuntimeError(f"{stage} unexpected HTTP {status}: {detail} campos={fields[:180]}")
    if status < 300:
        assert parsed.get("success") is True, stage
    print(f"QA_FN01_P3_FIXTURE_STAGE={stage} http={status}", flush=True)
    return parsed.get("data")

def sql(statement):
    process = subprocess.run(["docker", "exec", "-i", "-e", "MYSQL_PWD=qa-local-fixture-only", container,
        "mysql", "--protocol=tcp", "-h", "127.0.0.1", "-u", "root", "--batch", "--skip-column-names",
        "solqaryn_qa_route_audit"], input=statement, text=True, capture_output=True, timeout=40)
    if process.returncode:
        safe = re.sub(r"[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 .,_()-]", "", process.stderr)[:300]
        raise RuntimeError("SQL fixture/readback: " + safe)
    return process.stdout.strip()

def integer(value):
    assert type(value) is int and value > 0
    return value

def number(query):
    value = sql(query)
    assert re.fullmatch(r"[0-9]+", value), value
    return int(value)

assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);") == "solqaryn_qa_route_audit\troot"

# Las dos empresas y sus membresías se provisionan en el MySQL local.
# Ninguna asignación, partida, reserva, factura o movimiento se siembra directamente.
run = os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]+", run)
tag = "FN13D" + run
def empresa(suffix):
    name=tag+suffix
    sql(f"""START TRANSACTION;
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion)
VALUES ('{name}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tenant=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT u.Id,@tenant,u.RolId,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
FROM Usuarios u WHERE u.NombreUsuario='e2e_admin' AND u.Activo=1;
COMMIT;""")
    return number(f"SELECT Id FROM Empresas WHERE Nombre='{name}';")
A,B=empresa("A"),empresa("B")
assert A != B and A > 0 and B > 0
token = request("/auth/login","LOGIN",{"nombreUsuario":"e2e_admin","password":os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]
def seed(tenant, mark):
    data = sql(f"""START TRANSACTION;
    UPDATE Empresas SET Rtn=CONCAT('08011999',LPAD({tenant},6,'0')),Direccion='Dirección QA aislada' WHERE Id={tenant};
    INSERT INTO ConfigEmpresas (EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'HNL','America/Tegucigalpa','{{}}','{{}}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
    ON DUPLICATE KEY UPDATE Moneda='HNL';
    INSERT INTO TipoClientes (EmpresaId,Codigo,Nombre,NombreNormalizado,ColorHex,EsSistema,Activo,Eliminado,Orden,EsPredeterminado,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'{mark}','{mark}','{mark}','#FFFFFF',0,1,0,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @tipo=LAST_INSERT_ID();
    INSERT INTO Clientes (EmpresaId,TipoClienteId,Nombre,Activo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@tipo,'{mark}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @cliente=LAST_INSERT_ID();
    INSERT INTO Categorias (EmpresaId,Nombre,Activa,Eliminada,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'{mark}',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @cat=LAST_INSERT_ID();
    INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'{mark}','{mark}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @s=LAST_INSERT_ID();
    INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion)
    VALUES (@s,'{mark}','{mark}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @w=LAST_INSERT_ID();
    INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@cat,'{mark}','','',1,0,100,160,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @p=LAST_INSERT_ID();
    INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@p,'{mark}',0,1,100,160,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @v=LAST_INSERT_ID();
    INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@v,@w,0,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @instante=UTC_TIMESTAMP(6);
    UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@instante WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
    INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},NULL,2,@instante,'QA P3 FIFO',@instante,@instante);
    COMMIT;
    SELECT @cliente,@p,@v,@w;""").split("\t")
    assert len(data) == 4 and all(v.isdigit() and int(v) > 0 for v in data), "Fixture incompleto"
    return tuple(map(int, data))
def api(tenant, path, label, payload=None, codes=(200,), method=None):
    return request(path,label,payload,token,tenant,codes,method)
def ids(s, length):
    xs=s.split("\t")
    assert len(xs)==length and all(re.fullmatch(r"[1-9][0-9]*",x) for x in xs), s
    return tuple(map(int,xs))
def stock(t,v,w,physical,reserved):
    assert sql(f"SELECT StockFisico,StockReservado FROM ExistenciasVariante WHERE EmpresaId={t} AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId IS NULL;")==f"{physical}\t{reserved}"


def good(value, expected, label):
    assert value == expected, f"{label}: esperado={expected!r}; actual={value!r}"

def state(doc, name, numeric):
    s=doc["estado"]
    assert s==numeric or str(s).casefold()==name.casefold(), f"Estado esperado {name}, recibido {s}"

def prov(t,s):
    return integer(api(t,"/proveedores","PROV_"+s,{"nombre":"Proveedor "+tag+s},(200,201))["id"])

_,p,v,w=seed(A,tag+"DIR")
supplier=prov(A,"DIR")
payment=api(A,"/metodos-pago","METODO",{"codigo":"D"+run[-8:],"nombre":"Contado documental QA",
    "tipo":"Efectivo","activo":True},(201,))
location=api(A,"/ubicaciones-almacen","UBICACION",{"almacenId":w,"codigo":"DIRBIN","nombre":"Casillero QA","tipo":"Bin"},(201,))
ui=integer(location["id"])
vals={"proveedorId":supplier,"proveedorNombre":"Proveedor "+tag+"DIR","metodoPago":payment["codigo"],"estadoPago":"Pendiente"}
def draft(label,cantidad,precio):
    details={"productoId":p,"productoVarianteId":v,"almacenId":w,"ubicacionAlmacenId":ui,"cantidad":cantidad}
    calc=api(A,"/compras/calcular","VISTA_"+label,{"proveedorId":supplier,"detalles":[dict(details,precioUnitario=precio)]})
    r=api(A,"/compras","BORRADOR_"+label,dict(vals,documentoReferencia=tag+label,detalles=[dict(details,costoUnitario=precio)]),(200,201))
    i=integer(r["id"])
    d=api(A,f"/compras/{i}","RELECTURA_"+label)
    good(d["estado"],"Borrador","estado de compra directa")
    good(d["estadoPago"],"Pendiente","sin pago")
    good(d["metodoPago"],payment["nombre"],"método persistido")
    good(d["proveedorId"],supplier,"proveedor persistido")
    good(tuple(d[k] for k in ("subtotal","descuento","impuesto","total")),
         tuple(calc[k] for k in ("subtotal","totalDescuento","totalImpuesto","total")),"vista previa vs total persistido")
    line=d["detalles"][0]
    good((line["almacenId"],line["ubicacionAlmacenId"]),(w,ui),"almacén y ubicación persistidos")
    good(line["cantidad"]*line["costoUnitario"],line["subtotal"],"cantidad por costo unitario persistido")
    good(number(f"SELECT COUNT(*) FROM Compras WHERE Id={i} AND EmpresaId={A} AND MetodoPagoId={payment['id']} AND Eliminado=0;"),1,"lectura MySQL")
    return i

exact=draft("DOS_DECIMALES",2,10.13)
path=f"/compras/{exact}"
base_line={"productoId":p,"productoVarianteId":v,"almacenId":w,"ubicacionAlmacenId":ui,"cantidad":2}
before=api(A,path,"RELECTURA_ANTES")
good(before["total"],Decimal("20.26"),"dos unidades a L10.13")
for i,bad in enumerate((10.125,0.004)):
    proposal=dict(vals,documentoReferencia=tag+"PREC",detalles=[dict(base_line,costoUnitario=bad)])
    api(A,"/compras/calcular","RECHAZA_CALCULO_"+str(i),
        {"proveedorId":supplier,"detalles":[dict(base_line,precioUnitario=bad)]},(400,422))
    api(A,"/compras","RECHAZA_CREACION_"+str(i),proposal,(400,422))
    api(A,path,"RECHAZA_EDICION_"+str(i),proposal,(400,422),method="PUT")
after=api(A,path,"RELECTURA_DESPUES")
good(after,before,"edición inválida conserva todos los datos")
good(number(f"SELECT COUNT(*) FROM Compras WHERE EmpresaId={A};"),1,"altas inválidas no crean documentos")
stock(A,v,w,0,0)
print("QA_FN01_P3_COMPRA_DIRECTA_PRECISION=PASS",flush=True)
