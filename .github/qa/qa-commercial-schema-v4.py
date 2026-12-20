"""Read-only exact V4 QA schema certification; preserve V1/V2/V3 and Oracle baseline."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys

def canonical_supplier_checks(local_mode, migration_source, contract_source, cliente_checks=None):
    """Materialize only the approved checks in a loopback disposable schema."""
    checks = {}
    for name, start in (
        ("CK_MovimientosInventario_OrigenTipado_Exclusivo_N06", "ExclusividadOrigen"),
        ("CK_MovInv_DevolucionProveedor_Origen", None),
        ("CK_TransicionTraza_Origen", None),
    ):
        if start:
            require(migration_source.count("CHECK ({QaDevolucionProveedorPhysicalContract.ExclusividadOrigen})") == 1,
                    "Supplier origin source interpolation mismatch")
            values = re.findall(r'public const string ExclusividadOrigen = """(.*?)""";', contract_source, re.S)
        else:
            values = re.findall(r"ADD CONSTRAINT `" + name + r"` CHECK \((.*?)\);", migration_source, re.S)
        require(len(values) == 1 and values[0].strip().isascii() and ";" not in values[0],
                "Supplier CHECK source mismatch: " + name)
        checks[name] = values[0].strip()

    if cliente_checks:
        checks.update(cliente_checks)
    password = os.environ.get("LOCAL_MYSQL_PASSWORD", "") if local_mode else "solqaryn-ci-qa-v8-reference-only"
    require(password == ("solqaryn-ci-qa-disposable-only" if local_mode else "solqaryn-ci-qa-v8-reference-only"),
            "Supplier disposable reference credential mismatch")
    local_env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "MYSQL_PWD": password, "LANG": "C.UTF-8"}
    local_args = ["mysql", "--protocol=TCP", "--ssl-mode=DISABLED", "--connect-timeout=12",
                  "-h", "127.0.0.1", "-P", "3306", "-u", "root", "--batch", "--raw",
                  "--skip-column-names", "--default-character-set=utf8mb4"]
    def local_query(sql):
        result = subprocess.run(local_args, input=sql, text=True, capture_output=True, env=local_env, timeout=30)
        require(result.returncode == 0, "Disposable supplier reference failed")
        return result.stdout.splitlines()

    version_rows = local_query("SELECT VERSION(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);")
    require(len(version_rows) == 1 and re.fullmatch(r"8\.4\.11(?:-[^\t]+)?\troot", version_rows[0]) is not None,
            "Supplier disposable identity/version mismatch")
    scratch = "qa_supplier_check_reference"
    local_query(f"CREATE DATABASE {scratch} CHARACTER SET utf8mb4;")
    try:
        numeric = ("DevolucionProveedorId", "CompraId", "VentaId", "ConsumoInsumoId", "AjusteInventarioId",
                   "TransferenciaInventarioId", "RecepcionCompraId", "ReferenciaId", "Causa", "EmpresaId",
                   "AlmacenId", "ProductoVarianteId", "StockAnterior", "StockNuevo", "Cantidad")
        columns = ",".join(f"`{column}` int NULL" for column in numeric)
        columns += ",ReferenciaTipo varchar(150),Tipo varchar(30),CorrelationId varchar(150)"
        if cliente_checks:
            columns += ",DevolucionClienteId int NULL"
        third = "CK_TransicionTraza_Origen"
        mov_checks = ",".join(f"CONSTRAINT `{nombre}` CHECK ({sql})" for nombre,sql in checks.items() if nombre != third)
        # The approved migration literals are ASCII; reproduce the metadata
        # using the same local-only canonical reference.
        local_query(f"SET NAMES latin1; USE {scratch}; CREATE TABLE MovimientosInventario ({columns}, {mov_checks});"
                    "CREATE TABLE TransicionesTrazabilidadComercial (Cantidad int, DetalleOrigenId int, Etapa int, "
                    "MovimientoInventarioId int, DetalleSalidaOriginalId int, DetalleReservaId int, "
                    f"CONSTRAINT `{third}` CHECK ({checks[third]}));")
        rows = local_query(f"SELECT CONCAT(CONSTRAINT_NAME,':',HEX(CHECK_CLAUSE)) FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS "
                           f"WHERE CONSTRAINT_SCHEMA='{scratch}' ORDER BY CONSTRAINT_NAME;")
        require(len(rows) == len(checks) and all(re.fullmatch(r"[A-Za-z0-9_]+:(?:[0-9A-F]{2})+", row) for row in rows),
                "Supplier CHECK canonical reference incomplete")
        expected = dict(row.split(":", 1) for row in rows)
        if cliente_checks:
            # The P2 ALTER rebuilds pre-existing movement CHECK metadata. Canonicalize
            # the immutable supplier CHECK independently with MySQL's observed
            # target charset; do not
            # accept interchangeable collations or arbitrary changes to the clause.
            supplier = "CK_MovInv_DevolucionProveedor_Origen"
            rebuilt = "CK_QaReference_SupplierRebuild"
            supplier_columns = columns.removesuffix(",DevolucionClienteId int NULL")
            local_query(f"SET NAMES utf8mb4; USE {scratch}; "
                        f"CREATE TABLE SupplierCheckRebuild ({supplier_columns}, "
                        f"CONSTRAINT `{rebuilt}` CHECK ({checks[supplier]}));")
            reference = local_query("SELECT HEX(c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t "
                                    "JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON t.CONSTRAINT_SCHEMA=c.CONSTRAINT_SCHEMA "
                                    "AND t.CONSTRAINT_NAME=c.CONSTRAINT_NAME "
                                    f"WHERE t.TABLE_SCHEMA='{scratch}' AND t.TABLE_NAME='SupplierCheckRebuild' "
                                    f"AND t.CONSTRAINT_NAME='{rebuilt}' AND t.CONSTRAINT_TYPE='CHECK' AND t.ENFORCED='YES';")
            original = bytes.fromhex(expected[supplier]).decode("ascii")
            require(len(reference)==1
                    and original.count(r"_latin1\'Salida\'")==1 and original.count(r"_latin1\'Entrada\'")==1,
                    "Supplier CHECK rebuild reference not independently established")
            converted = original.replace(r"_latin1\'Salida\'", r"_utf8mb4\'Salida\'").replace(r"_latin1\'Entrada\'", r"_utf8mb4\'Entrada\'")
            require(bytes.fromhex(reference[0]).decode("ascii")==converted,
                    "Supplier CHECK rebuild changed more than the two charset introducers")
            expected[supplier] = reference[0]
        return expected
    finally:
        local_query(f"DROP DATABASE {scratch};")


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

def canonical_cost_center_expression(local_mode):
    """Canonicalize the immutable expression on the existing loopback fixture.

    Live QA credentials are never passed to this connection. The source database
    remains read-only; the scratch schema exists only in the runner container.
    """
    migration = pathlib.Path("backend/src/Infrastructure.Migrations/Migrations/20261201124500_QaCentroCostoOwnershipV10.cs").read_text()
    expression = "IF(Eliminado = 0, CONCAT(IF(EmpresaId IS NULL, 'LEGACY', CONCAT('E:', EmpresaId)), ':', UPPER(TRIM(Codigo))), NULL)"
    require("MODIFY COLUMN CodigoActivoUnico varchar(64) GENERATED ALWAYS AS (" + expression + ") STORED," in migration,
            "Cost-center immutable migration expression changed")
    password = os.environ.get("LOCAL_MYSQL_PASSWORD", "") if local_mode else "solqaryn-ci-qa-v8-reference-only"
    require(password == ("solqaryn-ci-qa-disposable-only" if local_mode else "solqaryn-ci-qa-v8-reference-only"),
            "Disposable reference credential mismatch")
    local_env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "MYSQL_PWD": password, "LANG": "C.UTF-8"}
    local_args = ["mysql", "--protocol=TCP", "--ssl-mode=DISABLED", "--connect-timeout=12",
                  "-h", "127.0.0.1", "-P", "3306", "-u", "root", "--batch", "--raw",
                  "--skip-column-names", "--default-character-set=utf8mb4"]
    def local_query(sql):
        result = subprocess.run(local_args, input=sql, text=True, capture_output=True, env=local_env, timeout=30)
        require(result.returncode == 0, "Disposable cost-center reference failed")
        return result.stdout.splitlines()
    version_rows = local_query("SELECT VERSION(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);")
    require(len(version_rows) == 1 and re.fullmatch(r"8\.4\.11(?:-[^\t]+)?\troot", version_rows[0]) is not None,
            "Disposable reference identity/version mismatch")
    # CREATE without IF NOT EXISTS must succeed before cleanup is authorized.
    local_query("CREATE DATABASE qa_cost_center_reference CHARACTER SET utf8mb4;")
    try:
        local_query("USE qa_cost_center_reference; CREATE TABLE CentrosCosto (EmpresaId int NULL, Eliminado tinyint(1) NOT NULL, Codigo varchar(30) NOT NULL, CodigoActivoUnico varchar(64) GENERATED ALWAYS AS (" + expression + ") STORED) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;")
        rows = local_query("SELECT HEX(GENERATION_EXPRESSION) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='qa_cost_center_reference' AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME='CodigoActivoUnico' AND EXTRA='STORED GENERATED';")
        require(len(rows) == 1 and re.fullmatch(r"(?:[0-9A-F]{2})+", rows[0]) is not None,
                "Invalid disposable cost-center reference")
        return rows[0]
    finally:
        local_query("DROP DATABASE qa_cost_center_reference;")


COST_CENTER_MIGRATION = "20261201124500_QaCentroCostoOwnershipV10"
COST_CENTER_INDEXES = ("IX_CentrosCosto_EmpresaId", "IX_CentrosCosto_EmpresaId_SucursalId")
COST_CENTER_FKS = ("FK_CentrosCosto_Empresas_EmpresaId", "FK_CentrosCosto_SucursalOwner")


def cost_center_history(previous, applied, predecessor):
    require(applied in ("0", "1"), "Unexpected cost-center migration marker")
    require(applied == "0" or predecessor == "1", "Cost-center predecessor missing")
    return previous + int(applied)


def verify_cost_center_schema(query, scalar, applied, reference):
    """Check the already-applied ownership delta using read-only queries only."""
    require(applied in ("0", "1"), "Unexpected cost-center migration marker")
    columns = query("SELECT /*cost-center:columns*/ CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME IN ('EmpresaId','CodigoActivoUnico') ORDER BY COLUMN_NAME")
    indexes = query("SELECT /*cost-center:indexes*/ CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',COALESCE(CAST(SUB_PART AS CHAR),'FULL'),':',IS_VISIBLE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND INDEX_NAME IN ('IX_CentrosCosto_EmpresaId','IX_CentrosCosto_EmpresaId_SucursalId') ORDER BY INDEX_NAME,SEQ_IN_INDEX")
    foreign_keys = query("SELECT /*cost-center:fks*/ CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE,':',IF(k.REFERENCED_TABLE_SCHEMA=DATABASE(),'LOCAL','FOREIGN')) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='CentrosCosto' AND k.CONSTRAINT_NAME IN ('FK_CentrosCosto_Empresas_EmpresaId','FK_CentrosCosto_SucursalOwner') ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION")
    if applied == "0":
        require(not any(row.startswith("EmpresaId:") for row in columns) and not indexes and not foreign_keys,
                "Unrecorded cost-center ownership objects")
        return
    require(columns == ["CodigoActivoUnico:varchar(64):YES:STORED GENERATED", "EmpresaId:int:YES:"],
            "Cost-center ownership columns mismatch")
    require(indexes == [
        "IX_CentrosCosto_EmpresaId:1:EmpresaId:1:BTREE:FULL:YES",
        "IX_CentrosCosto_EmpresaId_SucursalId:1:EmpresaId:1:BTREE:FULL:YES",
        "IX_CentrosCosto_EmpresaId_SucursalId:2:SucursalId:1:BTREE:FULL:YES",
    ], "Cost-center ownership indexes mismatch")
    require([row.replace(":NO ACTION", ":RESTRICT") for row in foreign_keys] == [
        "FK_CentrosCosto_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT:LOCAL",
        "FK_CentrosCosto_SucursalOwner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT:LOCAL",
        "FK_CentrosCosto_SucursalOwner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT:LOCAL",
    ], "Cost-center ownership foreign keys mismatch")
    require(isinstance(reference, str) and re.fullmatch(r"(?:[0-9A-F]{2})+", reference) is not None,
            "Missing independently canonicalized cost-center expression")
    require(query("SELECT /*cost-center:expression*/ HEX(GENERATION_EXPRESSION) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND COLUMN_NAME='CodigoActivoUnico' AND EXTRA='STORED GENERATED'") == [reference],
            "Cost-center generated expression mismatch")
    require(query("SELECT /*cost-center:unique*/ CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',COALESCE(CAST(SUB_PART AS CHAR),'FULL'),':',IS_VISIBLE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CentrosCosto' AND INDEX_NAME='UX_CentrosCosto_Codigo_Activo' ORDER BY SEQ_IN_INDEX") == ["1:CodigoActivoUnico:0:BTREE:FULL:YES"],
            "Cost-center active-code unique index mismatch")
    require(scalar("SELECT /*cost-center:values*/ COUNT(*) FROM CentrosCosto WHERE NOT(CodigoActivoUnico <=> IF(Eliminado=0,CONCAT(IF(EmpresaId IS NULL,'LEGACY',CONCAT('E:',EmpresaId)),':',UPPER(TRIM(Codigo))),NULL))") == "0", "Cost-center generated values mismatch")
    require(scalar("SELECT /*cost-center:owners*/ COUNT(*) FROM CentrosCosto c LEFT JOIN Empresas e ON e.Id=c.EmpresaId WHERE c.EmpresaId IS NOT NULL AND e.Id IS NULL") == "0", "Cost-center orphan company")
    require(scalar("SELECT /*cost-center:branches*/ COUNT(*) FROM CentrosCosto c LEFT JOIN Sucursales s ON s.Id=c.SucursalId AND s.EmpresaId=c.EmpresaId WHERE c.EmpresaId IS NOT NULL AND c.SucursalId IS NOT NULL AND s.Id IS NULL") == "0", "Cost-center cross-company branch")
    # Unassigned legacy rows are preserved, never assigned from user membership.
    require(scalar("SELECT /*cost-center:deterministic*/ COUNT(*) FROM CentrosCosto c JOIN Sucursales s ON s.Id=c.SucursalId WHERE c.Tipo=1 AND s.EmpresaId IS NOT NULL AND NOT(c.EmpresaId <=> s.EmpresaId)") == "0", "Cost-center deterministic owner mismatch")


def self_test_cost_center_schema():
    import copy
    reference = "independently canonicalized expression".encode().hex().upper()
    valid = {
        "columns": ["CodigoActivoUnico:varchar(64):YES:STORED GENERATED", "EmpresaId:int:YES:"],
        "indexes": ["IX_CentrosCosto_EmpresaId:1:EmpresaId:1:BTREE:FULL:YES", "IX_CentrosCosto_EmpresaId_SucursalId:1:EmpresaId:1:BTREE:FULL:YES", "IX_CentrosCosto_EmpresaId_SucursalId:2:SucursalId:1:BTREE:FULL:YES"],
        "fks": ["FK_CentrosCosto_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT:LOCAL", "FK_CentrosCosto_SucursalOwner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT:LOCAL", "FK_CentrosCosto_SucursalOwner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT:LOCAL"],
        "expression": [reference], "unique": ["1:CodigoActivoUnico:0:BTREE:FULL:YES"],
        "values": ["0"], "owners": ["0"], "branches": ["0"], "deterministic": ["0"],
    }
    cases = 0
    def check(data, applied="1", expected=True, canonical=reference):
        nonlocal cases
        def read(sql):
            require(sql.startswith("SELECT "), "Non-read-only statement")
            tag = re.search(r"/\*cost-center:([a-z]+)\*/", sql)
            require(tag is not None, "Unmapped metadata query")
            return data[tag.group(1)]
        def one(sql):
            rows = read(sql)
            require(len(rows) == 1, "Expected one metadata row")
            return rows[0]
        try:
            verify_cost_center_schema(read, one, applied, canonical)
        except RuntimeError:
            require(not expected, "Valid cost-center metadata rejected")
        else:
            require(expected, "Corrupt cost-center metadata accepted")
        cases += 1
    check(valid)
    check({"columns": [valid["columns"][0]], "indexes": [], "fks": []}, "0")
    check(valid, "0", False)
    check(valid, "2", False)
    for key in valid:
        data = copy.deepcopy(valid); data[key] = []; check(data, expected=False)
    for key in ("values", "owners", "branches", "deterministic"):
        data = copy.deepcopy(valid); data[key] = ["1"]; check(data, expected=False)
    for key, before, after in (
        ("columns", "EmpresaId:int:YES:", "EmpresaId:int:NO:"),
        ("columns", "STORED GENERATED", "VIRTUAL GENERATED"),
        ("indexes", ":FULL:", ":3:"), ("indexes", ":1:BTREE", ":0:BTREE"),
        ("indexes", ":FULL:YES", ":FULL:NO"),
        ("fks", ":RESTRICT:RESTRICT:", ":CASCADE:RESTRICT:"),
        ("fks", ":LOCAL", ":FOREIGN"),
        ("unique", ":0:BTREE", ":1:BTREE"), ("unique", ":FULL:", ":20:"),
    ):
        data = copy.deepcopy(valid); data[key] = [row.replace(before, after) for row in data[key]]
        check(data, expected=False)
    data = copy.deepcopy(valid); data["fks"].reverse(); check(data, expected=False)
    data = copy.deepcopy(valid); data["indexes"].append(data["indexes"][0]); check(data, expected=False)
    data = copy.deepcopy(valid); data["expression"] = ["00"]; check(data, expected=False)
    for canonical in ("", "not-hex", "0", "00"):
        check(valid, expected=False, canonical=canonical)
    data = copy.deepcopy(valid); data["fks"] = [row.replace(":RESTRICT:", ":NO ACTION:") for row in data["fks"]]
    check(data)
    require(cost_center_history(118, "1", "1") == 119, "Applied history regression")
    require(cost_center_history(118, "0", "1") == 118, "Pre-migration history regression")
    for marker, predecessor in (("2", "1"), ("1", "0"), ("-1", "1"), ("", "1")):
        try:
            cost_center_history(118, marker, predecessor)
        except RuntimeError:
            cases += 1
        else:
            raise RuntimeError("Invalid history accepted")
    print(f"QA_COST_CENTER_SCHEMA_SELF_TEST=PASS cases={cases + 2}")



COSTEO_MIGRATION = "20261214140000_QaCosteoOwnership"
COSTEO_TABLE = "PoliticasCosteoInventario"
COSTEO_FK = "FK_QACT_PoliticasCosteoInventario_Empresa"
COSTEO_INDEXES = ("IX_PoliticasCosteo_EmpresaId_Vigencia", "UX_PoliticasCosteo_EmpresaId_Vigente", "UX_QACT_PoliticasCosteoInventario_OwnerId")


def costeo_history(previous, applied, predecessor):
    require(applied in ("0", "1"), "Unexpected costeo V13 marker")
    require(applied == "0" or predecessor == "1", "Costeo V13 predecessor missing")
    return previous + int(applied)


def unwrap_outer(text):
    while text.startswith("(") and text.endswith(")"):
        depth = 0
        encloses_all = True
        for i, c in enumerate(text):
            depth += (c == "(") - (c == ")")
            if depth == 0 and i < len(text) - 1:
                encloses_all = False
                break
        if not encloses_all or depth != 0:
            break
        text = text[1:-1]
    return text


def normalize_costeo_check(value):
    # Preserve boolean grouping. Remove only redundant wrapping of known atoms.
    value = re.sub(r"[\s`]", "", value).lower()
    for atom in ("empresaidisnull", "empresaidisnotnull", "empresaconfiguracionidisnull", "empresaconfiguracionidisnotnull"):
        value = value.replace("(" + atom + ")", atom)
    return unwrap_outer(value)


def verify_costeo_schema(query, scalar, applied):
    require(applied in ("0", "1"), "Unexpected costeo V13 marker")
    columns = query("SELECT /*costeo:columns*/ CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND COLUMN_NAME IN ('EmpresaConfiguracionId','EmpresaId','EmpresaVigenteId') ORDER BY COLUMN_NAME")
    indexes = query("SELECT /*costeo:indexes*/ CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',COALESCE(CAST(SUB_PART AS CHAR),'FULL'),':',IS_VISIBLE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND INDEX_NAME IN ('IX_PoliticasCosteo_EmpresaId_Vigencia','UX_PoliticasCosteo_EmpresaId_Vigente','UX_QACT_PoliticasCosteoInventario_OwnerId') ORDER BY INDEX_NAME,SEQ_IN_INDEX")
    fks = query("SELECT /*costeo:fks*/ CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE,':',IF(k.REFERENCED_TABLE_SCHEMA=DATABASE(),'LOCAL','FOREIGN')) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='PoliticasCosteoInventario' AND k.CONSTRAINT_NAME='FK_QACT_PoliticasCosteoInventario_Empresa' ORDER BY k.ORDINAL_POSITION")
    checks = query("SELECT /*costeo:checks*/ CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='PoliticasCosteoInventario' AND t.CONSTRAINT_TYPE='CHECK' AND t.CONSTRAINT_NAME='CK_PoliticasCosteo_Ambito'")
    if applied == "0":
        require(not any(row.startswith(("EmpresaId:", "EmpresaVigenteId:")) for row in columns) and not indexes and not fks and not checks,
                "Unrecorded costeo V13 objects")
        return
    require(columns == ["EmpresaConfiguracionId:int:YES:", "EmpresaId:int:YES:", "EmpresaVigenteId:int:YES:STORED GENERATED"], "Costeo V13 columns mismatch")
    require(indexes == [
        "IX_PoliticasCosteo_EmpresaId_Vigencia:1:EmpresaId:1:BTREE:FULL:YES",
        "IX_PoliticasCosteo_EmpresaId_Vigencia:2:VigenteDesdeUtc:1:BTREE:FULL:YES",
        "UX_PoliticasCosteo_EmpresaId_Vigente:1:EmpresaVigenteId:0:BTREE:FULL:YES",
        "UX_QACT_PoliticasCosteoInventario_OwnerId:1:EmpresaId:0:BTREE:FULL:YES",
        "UX_QACT_PoliticasCosteoInventario_OwnerId:2:Id:0:BTREE:FULL:YES",
    ], "Costeo V13 indexes mismatch")
    require([x.replace(":NO ACTION", ":RESTRICT") for x in fks] ==
            ["FK_QACT_PoliticasCosteoInventario_Empresa:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT:LOCAL"], "Costeo V13 FK mismatch")
    require(len(checks)==1 and checks[0].startswith("YES:"), "Costeo V13 enforced CHECK missing")
    require(normalize_costeo_check(checks[0][4:]) in (
        "(empresaidisnullandempresaconfiguracionidisnotnull)or(empresaidisnotnullandempresaconfiguracionidisnull)",
        "empresaidisnullandempresaconfiguracionidisnotnullorempresaidisnotnullandempresaconfiguracionidisnull"),
        "Costeo V13 CHECK expression mismatch")
    expression=scalar("SELECT /*costeo:expression*/ GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND COLUMN_NAME='EmpresaVigenteId' AND EXTRA='STORED GENERATED'")
    require(unwrap_outer(re.sub(r"[\s`]", "", expression).lower()).replace("(vigentehastautcisnull)", "vigentehastautcisnull") ==
            "casewhenvigentehastautcisnullthenempresaidelsenullend", "Costeo V13 generated expression mismatch")
    require(scalar("SELECT /*costeo:values*/ COUNT(*) FROM PoliticasCosteoInventario WHERE NOT(EmpresaVigenteId <=> CASE WHEN VigenteHastaUtc IS NULL THEN EmpresaId ELSE NULL END)")=="0", "Costeo V13 generated values mismatch")
    require(scalar("SELECT /*costeo:owners*/ COUNT(*) FROM PoliticasCosteoInventario p LEFT JOIN Empresas e ON e.Id=p.EmpresaId WHERE p.EmpresaId IS NOT NULL AND e.Id IS NULL")=="0", "Costeo V13 orphan owner")
    require(scalar("SELECT /*costeo:scope*/ COUNT(*) FROM PoliticasCosteoInventario WHERE (EmpresaId IS NULL AND EmpresaConfiguracionId IS NULL) OR (EmpresaId IS NOT NULL AND EmpresaConfiguracionId IS NOT NULL)")=="0", "Costeo V13 owner scope mismatch")


def self_test_costeo_schema():
    valid = {
        "columns": ["EmpresaConfiguracionId:int:YES:", "EmpresaId:int:YES:", "EmpresaVigenteId:int:YES:STORED GENERATED"],
        "indexes": ["IX_PoliticasCosteo_EmpresaId_Vigencia:1:EmpresaId:1:BTREE:FULL:YES", "IX_PoliticasCosteo_EmpresaId_Vigencia:2:VigenteDesdeUtc:1:BTREE:FULL:YES", "UX_PoliticasCosteo_EmpresaId_Vigente:1:EmpresaVigenteId:0:BTREE:FULL:YES", "UX_QACT_PoliticasCosteoInventario_OwnerId:1:EmpresaId:0:BTREE:FULL:YES", "UX_QACT_PoliticasCosteoInventario_OwnerId:2:Id:0:BTREE:FULL:YES"],
        "fks": ["FK_QACT_PoliticasCosteoInventario_Empresa:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT:LOCAL"],
        "checks": ["YES:(((EmpresaId IS NULL) AND (EmpresaConfiguracionId IS NOT NULL)) OR ((EmpresaId IS NOT NULL) AND (EmpresaConfiguracionId IS NULL)))"],
        "expression": ["case when (VigenteHastaUtc is null) then EmpresaId else NULL end"],
        "values": ["0"], "owners": ["0"], "scope": ["0"],
    }
    cases=0
    def check(data, applied="1", expected=True):
        nonlocal cases
        def read(sql):
            require(sql.startswith("SELECT "), "Non-read-only statement")
            tag=re.search(r"/\*costeo:([a-z]+)\*/",sql)
            require(tag is not None, "Unmapped costeo metadata query")
            return data[tag.group(1)]
        def one(sql):
            rows=read(sql)
            require(len(rows)==1,"Expected one costeo metadata row")
            return rows[0]
        try:
            verify_costeo_schema(read,one,applied)
        except RuntimeError:
            require(not expected, "Valid costeo metadata rejected")
        else:
            require(expected, "Corrupt costeo metadata accepted")
        cases+=1
    check(valid)
    check({"columns":["EmpresaConfiguracionId:int:NO:"],"indexes":[],"fks":[],"checks":[]},"0")
    check(valid,"0",False)
    for key in valid:
        check(dict(valid,**{key:[]}),expected=False)
    for key in ("values","owners","scope"):
        check(dict(valid,**{key:["1"]}),expected=False)
    check(dict(valid,checks=["YES:(EmpresaId IS NULL AND (EmpresaConfiguracionId IS NOT NULL OR EmpresaId IS NOT NULL) AND EmpresaConfiguracionId IS NULL)"]),expected=False)
    check(dict(valid,expression=["case when (VigenteHastaUtc is not null) then EmpresaId else NULL end"]),expected=False)
    check(dict(valid,fks=[valid["fks"][0].replace(":LOCAL",":FOREIGN")]),expected=False)
    require(costeo_history(121,"1","1")==122 and costeo_history(121,"0","1")==121,"Costeo V13 history regression")
    for marker, predecessor in (("1","0"),("2","1")):
        try: costeo_history(121,marker,predecessor)
        except RuntimeError: cases+=1
        else: raise RuntimeError("Invalid costeo history accepted")
    print(f"QA_COSTEO_V13_SCHEMA_SELF_TEST=PASS cases={cases+2}")


if sys.argv[1:] == ["--self-test"]:
    self_test_cost_center_schema()
    self_test_costeo_schema()
    sys.exit(0)

from qa_v9_schema import verify as verify_v9, MARKER as V9_MARKER


self_test_cost_center_schema()
self_test_costeo_schema()
require(os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn", "Repository identity mismatch")
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa", "QA only")
require(len(sys.argv) == 2 and sys.argv[1] in ("--live", "--local"), "Explicit read-only target required")
live = sys.argv[1] == "--live"
if live:
    require(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com" and
            os.environ.get("DB_PORT") == "14402" and os.environ.get("DB_NAME") == "solqaryn_qa" and
            os.environ.get("DB_USER") == "solqaryn_qa_user", "QA binding mismatch")
    host, port, user, database = (os.environ[k] for k in ("DB_HOST", "DB_PORT", "DB_USER", "DB_NAME"))
    password = os.environ["DB_PASSWORD"]
    tls = ["--ssl-mode=REQUIRED"]
else:
    host, port, user, database = "127.0.0.1", "3306", "root", "solqaryn_qa_restore_ephemeral"
    password = os.environ["LOCAL_MYSQL_PASSWORD"]
    tls = []
require(bool(password), "Missing database authentication")
args = ["mysql", "--protocol=TCP", "--connect-timeout=12", "--init-command=SET SESSION TRANSACTION READ ONLY", *tls,
        "-h", host, "-P", port, "-u", user, "--batch", "--raw", "--skip-column-names", database]
env = dict(os.environ, MYSQL_PWD=password)
def query(sql):
    r = subprocess.run(args, input=sql, text=True, capture_output=True, env=env, timeout=60)
    require(r.returncode == 0, "Read-only metadata query failed")
    return r.stdout.splitlines()
def scalar(sql):
    rows = query(sql)
    require(len(rows) == 1, "Expected one metadata row")
    return rows[0]
require(scalar("SELECT DATABASE()") == database, "Database identity mismatch")
require(scalar("SELECT SUBSTRING_INDEX(CURRENT_USER(),'@',1)") == user, "Database user mismatch")
version = scalar("SELECT VERSION()")
require(version.startswith("8.4.11" if live else "8.4."), "MySQL patch mismatch")

# The immutable C# migration contract is the authority; parse only its literal
# descriptors, not arbitrary SQL or external configuration.
source = pathlib.Path("backend/src/Infrastructure/Persistence/QaCommercialOwnershipV1.cs").read_text()
tables = re.findall(r'new\(typeof\(\w+\), "([A-Za-z0-9_]+)"\)', source)
natural = re.findall(r'new\("([A-Za-z0-9_]+)", "([A-Za-z0-9_]+)", "([A-Za-z0-9_]+)"\)', source)
pattern = r'new\("([A-Za-z0-9_]+)", new\[\] \{ ([^}]+) \}, "([A-Za-z0-9_]+)", new\[\] \{ ([^}]+) \}, "([A-Za-z0-9_]+)", "([A-Za-z0-9_]+)", (true|false)\)'
edges = [(ch, re.findall(r'"(\w+)"', cols), par, re.findall(r'"(\w+)"', pcols), ix, fk, cascade == "true")
         for ch, cols, par, pcols, ix, fk, cascade in re.findall(pattern, source)]
require(len(tables) == len(set(tables)) == 27 and len(edges) == 48 and len(natural) == 15, "Migration manifest mismatch")
marker = "20261126170000_QaCommercialOwnershipV1"
require(scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{marker}'") == "1", "Ownership migration not recorded")
v2_source = pathlib.Path("backend/src/Infrastructure/Persistence/QaCommercialOwnershipV2.cs").read_text()
v2_tables = re.findall(r'new\(typeof\(\w+\), "([A-Za-z0-9_]+)"\)', v2_source)
v2_edges = [(ch, re.findall(r'"(\w+)"', cols), par, re.findall(r'"(\w+)"', pcols), ix, fk, cascade == "true")
            for ch, cols, par, pcols, ix, fk, cascade in re.findall(pattern, v2_source)]
v2_unique = {(t, ix): re.findall(r'"(\w+)"', cols) for t, ix, cols in re.findall(r'new\("(\w+)", "(\w+)", new\[\] \{ ([^}]+) \}\)', v2_source)}
require(len(v2_tables) == 4 and len(v2_edges) == 5 and len(v2_unique) == 3, "V2 manifest mismatch")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261126211000_QaCommercialOwnershipV2'") == "1", "V2 migration not recorded")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261126223000_QaCommercialOwnershipV3'") == "1", "V3 migration not recorded")
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128150000_QaCommercialOwnershipV4'") == "1", "V4 migration not recorded")
v5_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128163400_QaCotizacionEstadoV5'")
require(v5_marker in ("0", "1"), "Unexpected V5 marker")
checkout_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6'")
require(checkout_marker in ("0", "1") and (checkout_marker == "0" or v5_marker == "1"), "Unexpected checkout migration marker")
payment_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128211500_QaFacturaPagoIdempotenciaV7'")
require(payment_marker in ("0", "1") and (payment_marker == "0" or checkout_marker == "1"), "Unexpected V7 marker")
v8_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261129152000_QaSucursalGaleriaV8'")
require(v8_marker in ("0","1") and (v8_marker=="0" or payment_marker=="1"),"Unexpected V8 marker")
v9_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{V9_MARKER}'")
require(v9_marker in ("0","1") and (v9_marker=="0" or v8_marker=="1"),"Unexpected V9 marker")
history = 113 + int(v5_marker) + int(checkout_marker) + int(payment_marker) + int(v8_marker) + int(v9_marker)
cost_center_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{COST_CENTER_MIGRATION}'")
history = cost_center_history(history, cost_center_marker, v9_marker)
accounting_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11'")
require(accounting_marker in ("0","1") and (accounting_marker=="0" or cost_center_marker=="1"), "Unexpected V11 marker or missing V10 predecessor")
history += int(accounting_marker)
bulk_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'")
require(bulk_marker in ("0","1") and (bulk_marker=="0" or accounting_marker=="1"), "Unexpected V12 marker or missing V11 predecessor")
history += int(bulk_marker)
costeo_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{COSTEO_MIGRATION}'")
history = costeo_history(history, costeo_marker, bulk_marker)
costeo_source = pathlib.Path("backend/src/Infrastructure/Persistence/QaCosteoOwnership.cs").read_text()
require(f'MigrationId = "{COSTEO_MIGRATION}"' in costeo_source and all(name in costeo_source for name in (*COSTEO_INDEXES, COSTEO_FK, "CK_PoliticasCosteo_Ambito")), "Costeo V13 source manifest mismatch")
verify_costeo_schema(query, scalar, costeo_marker)
print("QA_COSTEO_V13_SCHEMA=" + ("PASS" if costeo_marker == "1" else "PENDING"))
if bulk_marker=="0":
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CargasMasivas' AND COLUMN_NAME IN ('EmpresaId','EmpresaUnicidad')")=="0", "Unrecorded V12 columns")
# Exact descriptors are pinned to the applied migration, not inferred from the live schema.
v11_source = pathlib.Path("backend/src/Infrastructure/Persistence/QaAccountingOwnershipV11.cs").read_text()
v11_tables = re.findall(r'new\(typeof\(\w+\), "([A-Za-z0-9_]+)"\)', v11_source)
v11_natural = {(t,ix): re.findall(r'"(\w+)"',cols) for t,ix,cols in re.findall(r'new\("(\w+)", "(\w+)", new\[\] \{ ([^}]+) \}\)',v11_source)}
v11_edges = [(ch,re.findall(r'"(\w+)"',cols),par,re.findall(r'"(\w+)"',pcols),ix,fk,cascade=="true") for ch,cols,par,pcols,ix,fk,cascade in re.findall(pattern,v11_source)]
require(v11_tables==["CuentasContables","PeriodosContables","AsientosContables","AsientoDetalles","ConfiguracionesContables"], "V11 table manifest mismatch")
require(v11_natural=={
    ("CuentasContables","UX_CuentasContables_Codigo"):["Codigo"],
    ("PeriodosContables","UX_PeriodosContables_Rango"):["FechaInicio","FechaFin"],
    ("AsientosContables","UX_AsientosContables_Numero"):["Numero"],
    ("ConfiguracionesContables","UX_ConfiguracionesContables_Evento"):["Evento"]
}, "V11 key manifest mismatch")
require(v11_edges==[
    ("CuentasContables",["EmpresaId","CuentaPadreId"],"CuentasContables",["EmpresaId","Id"],"IX_QAC11_01","FK_QAC11_01",False),
    ("AsientoDetalles",["EmpresaId","AsientoContableId"],"AsientosContables",["EmpresaId","Id"],"IX_QAC11_02","FK_QAC11_02",True),
    ("AsientoDetalles",["EmpresaId","CuentaContableId"],"CuentasContables",["EmpresaId","Id"],"IX_QAC11_03","FK_QAC11_03",False),
    ("ConfiguracionesContables",["EmpresaId","CuentaDebeId"],"CuentasContables",["EmpresaId","Id"],"IX_QAC11_04","FK_QAC11_04",False),
    ("ConfiguracionesContables",["EmpresaId","CuentaHaberId"],"CuentasContables",["EmpresaId","Id"],"IX_QAC11_05","FK_QAC11_05",False)
], "V11 relation manifest mismatch")
if accounting_marker=="0":
    for t in v11_tables:
        require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME IN ('EmpresaId','EmpresaUnicidad')")=="0", "Unrecorded V11 columns")

cost_center_reference = canonical_cost_center_expression(not live) if cost_center_marker == "1" else ""
verify_cost_center_schema(query, scalar, cost_center_marker, cost_center_reference)
print("QA_COST_CENTER_SCHEMA=" + ("PASS" if cost_center_marker == "1" else "PENDING"))
# Accept only the exact certified V8 delta. No live DDL; reference CHECK is
# canonicalized by a separate disposable MySQL server in the runner.
v8_tables = query("SELECT CONCAT(ENGINE,':',TABLE_COLLATION) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias' AND TABLE_TYPE='BASE TABLE'")
v8_owner_index = query("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Sucursales' AND INDEX_NAME='UX_Sucursales_EmpresaId_Id' ORDER BY SEQ_IN_INDEX")
if v8_marker == "1":
    reference = os.environ.get("QA_V8_REFERENCE_CHECK","")
    require(reference.startswith("YES:") and bool(os.environ.get("QA_V8_REFERENCE_TABLE")),"Missing independently canonicalized V8 reference")
    require(v8_tables == [os.environ["QA_V8_REFERENCE_TABLE"]],"V8 table engine/collation mismatch")
    require(v8_owner_index == ["1:EmpresaId:0","2:Id:0"],"V8 owner index mismatch")
    require(query("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias' ORDER BY COLUMN_NAME") == ["EmpresaId:int:NO","ImagenesJson:longtext:NO","PendientesRetiroJson:longtext:NO","SucursalId:int:NO","Version:varchar(32):NO"],"V8 columns mismatch")
    require(query("SELECT CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SucursalesGalerias' ORDER BY INDEX_NAME,SEQ_IN_INDEX") == ["IX_SucursalesGalerias_SucursalId:1:SucursalId:1:BTREE","PRIMARY:1:EmpresaId:0:BTREE","PRIMARY:2:SucursalId:0:BTREE"],"V8 indexes mismatch")
    actual_fks = query("SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='SucursalesGalerias' AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION")
    # MySQL treats an omitted UPDATE rule (NO ACTION) as RESTRICT.
    actual_fks = [x.removesuffix(":NO ACTION")+":RESTRICT" if x.endswith(":NO ACTION") else x for x in actual_fks]
    require(sorted(actual_fks)==sorted(["FK_SucursalesGalerias_Empresas_EmpresaId:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT","FK_SucursalesGalerias_Owner:1:EmpresaId:Sucursales:EmpresaId:RESTRICT:RESTRICT","FK_SucursalesGalerias_Owner:2:SucursalId:Sucursales:Id:RESTRICT:RESTRICT","FK_SucursalesGalerias_Sucursales_SucursalId:1:SucursalId:Sucursales:Id:RESTRICT:RESTRICT"]),"V8 foreign keys mismatch")
    require(query("SELECT CONCAT(t.CONSTRAINT_NAME,':',t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='SucursalesGalerias' AND t.CONSTRAINT_TYPE='CHECK'") == ["CK_SucursalesGalerias_Estado:"+reference],"V8 CHECK mismatch")
    require(scalar("SELECT COUNT(*) FROM SucursalesGalerias g LEFT JOIN Sucursales s ON s.Id=g.SucursalId AND s.EmpresaId=g.EmpresaId LEFT JOIN Empresas e ON e.Id=g.EmpresaId WHERE s.Id IS NULL OR e.Id IS NULL")=="0","V8 orphan gallery")
else:
    require(not v8_tables and not v8_owner_index,"Unrecorded V8 schema objects")
print("QA_SUCURSAL_V8_SCHEMA="+("PASS" if v8_marker=="1" else "PENDING"))
# A dump preserves source trigger definers; the loopback user is root.
# The live path always retains the original CURRENT_USER() requirement.
restored_definer = None
if not live and v9_marker == "1":
    restored_definer = os.environ.get("QA_V9_RESTORED_DEFINER_SHA256", "")
    require(password == "solqaryn-ci-qa-disposable-only" and
            re.fullmatch(r"[0-9a-f]{64}", restored_definer) is not None,
            "Missing authenticated source definer fingerprint for V9 restore")
verify_v9(query,scalar,require,v9_marker,os.environ.get("QA_V8_REFERENCE_CHECK",""),os.environ.get("QA_V8_REFERENCE_TABLE",""),restored_definer_sha256=restored_definer)
payment_cols = query("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud') ORDER BY COLUMN_NAME")
payment_idx = query("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia' ORDER BY SEQ_IN_INDEX")
payment_check = query("SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='FacturaPagos' AND t.CONSTRAINT_NAME='CK_FacturaPagos_Idempotencia_Atomica'")
if payment_marker == "1":
    require(payment_cols == ["ClaveIdempotenciaHash:varchar(64):YES", "HuellaSolicitud:varchar(64):YES"], "V7 columns mismatch")
    require(payment_idx == ["1:FacturaId:0", "2:ClaveIdempotenciaHash:0"], "V7 unique index mismatch")
    normalize_v7 = lambda v: re.sub(r"[\s`()]", "", v).lower()
    require(len(payment_check)==1 and normalize_v7(payment_check[0]) == normalize_v7("YES:((`ClaveIdempotenciaHash` IS NULL AND `HuellaSolicitud` IS NULL) OR (`ClaveIdempotenciaHash` IS NOT NULL AND `HuellaSolicitud` IS NOT NULL AND CHAR_LENGTH(`ClaveIdempotenciaHash`) = 64 AND CHAR_LENGTH(`HuellaSolicitud`) = 64))"), "V7 check mismatch")
else:
    require(not payment_cols and not payment_idx and not payment_check, "Unrecorded V7 schema changes")
print("QA_FACTURA_PAGO_SCHEMA=" + ("PASS" if payment_marker == "1" else "PENDING"))
checkout_columns = query("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PedidosVenta' AND COLUMN_NAME IN ('CostoEnvio','MonedaCheckout','TarifaEnvioCheckout','EntregaCheckoutJson')")
checkout_checks = query("SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='PedidosVenta' AND t.CONSTRAINT_NAME='CK_PedidosVenta_Checkout_Atomico'")
if checkout_marker == "1":
    require(set(checkout_columns)=={"CostoEnvio:decimal(18,2):YES","MonedaCheckout:varchar(3):YES","TarifaEnvioCheckout:varchar(120):YES","EntregaCheckoutJson:longtext:YES"},"Checkout columns differ")
    require(len(checkout_checks)==1,"Checkout constraint missing")
    normalize_checkout=lambda x: re.sub(r"[\s\x60()]","",x).lower()
    require(normalize_checkout(checkout_checks[0])==normalize_checkout("YES:((CostoEnvio IS NULL AND MonedaCheckout IS NULL AND TarifaEnvioCheckout IS NULL AND EntregaCheckoutJson IS NULL) OR (CostoEnvio IS NOT NULL AND CostoEnvio >= 0 AND MonedaCheckout IS NOT NULL AND CHAR_LENGTH(MonedaCheckout) = 3 AND TarifaEnvioCheckout IS NOT NULL AND EntregaCheckoutJson IS NOT NULL AND CotizacionId IS NULL))"),"Checkout constraint differs")
else:
    require(not checkout_columns and not checkout_checks,"Unrecorded checkout schema")
print("QA_CHECKOUT_SCHEMA="+("PASS" if checkout_marker=="1" else "PENDING"))

# P3 extends only two tables; verify the exact approved DDL shape before excluding
# that independently verified delta from the existing immutable baseline hashes.
p3_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261218151000_QaTrazabilidadComercial'")
require(p3_marker in ("0","1") and (p3_marker=="0" or costeo_marker=="1"), "Unexpected P3 marker or predecessor")
history += int(p3_marker)
supplier_migration = "20261218174500_QaDevolucionProveedorKardex"
supplier_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{supplier_migration}'")
require(supplier_marker in ("0", "1") and (supplier_marker == "0" or p3_marker == "1"),
        "Supplier-return marker or predecessor mismatch")
history += int(supplier_marker)
cliente_migration = "20261219153000_QaDevolucionClienteReingreso"
cliente_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{cliente_migration}'")
require(cliente_marker in ("0","1") and (cliente_marker=="0" or supplier_marker=="1"),
        "Customer-return marker or predecessor mismatch")
history += int(cliente_marker)
cliente_tabla = "ReingresosFisicosDevolucionCliente"
cliente_col = query("SELECT CONCAT(COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND COLUMN_NAME='DevolucionClienteId'")
cliente_ledger = query(f"SELECT ENGINE FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{cliente_tabla}'")
require((cliente_col,cliente_ledger) == ((["int:YES:"],["InnoDB"]) if cliente_marker=="1" else ([],[])),
        "Unrecorded or incomplete customer-return schema delta")
supplier_col = query("SELECT CONCAT(COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND COLUMN_NAME='DevolucionProveedorId'")
supplier_idx = query("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',COALESCE(CAST(SUB_PART AS CHAR),'FULL'),':',IS_VISIBLE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND INDEX_NAME='UX_MovInv_DevolucionProveedor_Correlacion' ORDER BY SEQ_IN_INDEX")
supplier_fk = query("SELECT CONCAT(k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE,':',IF(k.REFERENCED_TABLE_SCHEMA=DATABASE(),'LOCAL','FOREIGN')) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='MovimientosInventario' AND k.CONSTRAINT_NAME='FK_MovInv_DevolucionesProveedor_Origen' ORDER BY k.ORDINAL_POSITION")
if supplier_marker == "1":
    require(supplier_col == ["int:YES:"] and supplier_idx == ["1:DevolucionProveedorId:0:BTREE:FULL:YES", "2:CorrelationId:0:BTREE:FULL:YES"],
            "Supplier-return column/index mismatch")
    require([row.replace(":NO ACTION", ":RESTRICT") for row in supplier_fk] == ["1:DevolucionProveedorId:DevolucionesProveedor:Id:RESTRICT:RESTRICT:LOCAL"],
            "Supplier-return FK mismatch")
    supplier_source = pathlib.Path(f"backend/src/Infrastructure.Migrations/Migrations/{supplier_migration}.cs").read_text()
    supplier_contract = pathlib.Path("backend/src/Infrastructure/Persistence/QaDevolucionProveedorPhysicalContract.cs").read_text()
    cliente_checks = None
    if cliente_marker == "1":
        cliente_source = pathlib.Path(f"backend/src/Infrastructure.Migrations/Migrations/{cliente_migration}.cs").read_text()
        cliente_contract = pathlib.Path("backend/src/Infrastructure/Persistence/QaDevolucionClientePhysicalContract.cs").read_text()
        original = re.findall(r'public const string ExclusividadOrigen = """(.*?)""";', supplier_contract, re.S)
        origen = re.findall(r'public const string OrigenCliente = """(.*?)""";', cliente_contract, re.S)
        trans = re.findall(r"ADD CONSTRAINT `CK_TransicionTraza_Origen` CHECK \(([^;]+)\);", cliente_source)
        require(len(original)==len(origen)==len(trans)==1 and all(s.isascii() and ";" not in s for s in original+origen+trans),
                "Customer-return CHECK source mismatch")
        cliente_checks = {
            "CK_MovimientosInventario_OrigenTipado_Exclusivo_N06":
                f"(DevolucionClienteId IS NULL AND ({original[0]})) OR (DevolucionClienteId IS NOT NULL AND ({origen[0]}))",
            "CK_TransicionTraza_Origen": trans[0],
            "CK_MovInv_DevolucionCliente_Origen": origen[0],
        }
    expected_supplier = canonical_supplier_checks(not live, supplier_source, supplier_contract, cliente_checks)
    for table, name in (("MovimientosInventario", "CK_MovimientosInventario_OrigenTipado_Exclusivo_N06"),
                        ("MovimientosInventario", "CK_MovInv_DevolucionProveedor_Origen"),
                        ("TransicionesTrazabilidadComercial", "CK_TransicionTraza_Origen")):
        actual = query(f"SELECT HEX(c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON t.CONSTRAINT_SCHEMA=c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME=c.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='{table}' AND t.CONSTRAINT_NAME='{name}' AND t.CONSTRAINT_TYPE='CHECK' AND t.ENFORCED='YES'")
        require(actual == [expected_supplier[name]], "Supplier-return enumerated CHECK mismatch: " + name)
    print("QA_FN01_SUPPLIER_PHYSICAL_EXACT=PASS column=1 index=1 fk=1 checks=3")
    if cliente_marker == "1":
        actual_cliente = scalar("SELECT HEX(c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON t.CONSTRAINT_SCHEMA=c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME=c.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='MovimientosInventario' AND t.CONSTRAINT_NAME='CK_MovInv_DevolucionCliente_Origen' AND t.ENFORCED='YES'")
        require(actual_cliente == expected_supplier["CK_MovInv_DevolucionCliente_Origen"], "Customer-return movement CHECK mismatch")
        cliente_idx = query("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',COALESCE(CAST(SUB_PART AS CHAR),'FULL'),':',IS_VISIBLE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND INDEX_NAME='UX_MovInv_DevolucionCliente_Correlacion' ORDER BY SEQ_IN_INDEX")
        require(cliente_idx==["1:DevolucionClienteId:0:BTREE:FULL:YES","2:CorrelationId:0:BTREE:FULL:YES"],"Customer-return movement index mismatch")
        cliente_fk = query("SELECT CONCAT(k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='MovimientosInventario' AND k.CONSTRAINT_NAME='FK_MovInv_DevolucionesCliente_Origen' AND k.REFERENCED_TABLE_SCHEMA=DATABASE()")
        require(cliente_fk==["DevolucionClienteId:DevolucionesCliente:Id:RESTRICT"],"Customer-return movement FK mismatch")
        body = re.search(rf"CREATE TABLE `{cliente_tabla}` \(\n(.+?)\n\s*\) ENGINE=InnoDB", cliente_source, re.S)
        require(body is not None, "Customer-return ledger missing from migration source")
        body = body.group(1)
        expected_cols = sorted(n+":"+ty+":"+("YES" if nullable=="NULL" else "NO")+":"+("auto_increment" if extra else "")
            for n,ty,nullable,extra in re.findall(r"^\s*`([A-Za-z0-9_]+)` (int|tinyint\(1\)|decimal\(18,4\)) (NOT NULL|NULL)( AUTO_INCREMENT)?,?\s*$",body,re.M))
        require(len(expected_cols)==16,"Customer-return ledger column manifest incomplete")
        actual_cols = query(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{cliente_tabla}'")
        require(sorted(actual_cols)==expected_cols,"Customer-return ledger column mismatch")
        def cols(expr):
            return ",".join(re.findall(r"`([A-Za-z0-9_]+)`",expr))
        ledger_fk = sorted(":".join((name,cols(src),dest,cols(target),"RESTRICT"))
            for name,src,dest,target in re.findall(r"CONSTRAINT `([^`]+)` FOREIGN KEY \(([^)]+)\) REFERENCES `([^`]+)` \(([^)]+)\) ON DELETE RESTRICT",body))
        actual_fk = query(f"""SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),
            ':',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE)
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
          WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='{cliente_tabla}' AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
          GROUP BY k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE""")
        require(len(ledger_fk)==11 and sorted(actual_fk)==ledger_fk, "Customer-return ledger FK mismatch")
        ledger_checks = sorted(name+":"+re.sub(r"[`\s()]","",sql).lower()
            for name, sql in re.findall(r"^\s*CONSTRAINT `([^`]+)` CHECK \((.+)\),?\s*$",body,re.M))
        actual_checks = query(f"""SELECT CONCAT(t.CONSTRAINT_NAME,':',c.CHECK_CLAUSE)
            FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
            ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
            WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='{cliente_tabla}' AND t.ENFORCED='YES' AND t.CONSTRAINT_TYPE='CHECK'""")
        require(len(ledger_checks)==3 and sorted(re.sub(r"[`\s()]","",s).lower() for s in actual_checks)
            == sorted(s.lower() for s in ledger_checks), "Customer-return ledger CHECK mismatch")
        ledger_keys = query(f"""SELECT CONCAT(INDEX_NAME,':',NON_UNIQUE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX))
          FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{cliente_tabla}'
          GROUP BY INDEX_NAME,NON_UNIQUE""")
        require({s for s in ledger_keys if ":0:" in s}==
            {"PRIMARY:0:Id","UX_ReingresosCliente_TramoEntrada:0:DevolucionDetalleId,AsignacionCostoSalidaId,MovimientoEntradaId",
             "UX_ReingresosCliente_CapaReingreso:0:CapaCostoReingresoId"} and
            "IX_ReingresosCliente_SalidaActiva:1:EmpresaId,MovimientoSalidaId,MovimientoReversionId" in ledger_keys,
            "Customer-return ledger indexes mismatch")
        print("QA_FN02_CUSTOMER_PHYSICAL_EXACT=PASS movement-origin=1 ledger=1 fks=11 checks=3")
else:
    require(not supplier_col and not supplier_idx and not supplier_fk and
            scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND CONSTRAINT_NAME='CK_MovInv_DevolucionProveedor_Origen'") == "0",
            "Unrecorded supplier-return physical delta")

p3_names = ("PartidasTrazabilidadComercial", "TransicionesTrazabilidadComercial")
p3_table_set = "','".join(p3_names)
p3_tables = query(f"SELECT CONCAT(TABLE_NAME,':',ENGINE) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('{p3_table_set}') ORDER BY TABLE_NAME")
require(p3_tables == ([n+":InnoDB" for n in p3_names] if p3_marker=="1" else []), "P3 tables or engine mismatch")
if p3_marker == "1":
    with open("backend/src/Infrastructure.Migrations/Migrations/20261218151000_QaTrazabilidadComercial.cs", encoding="utf-8") as migration:
        p3_source = migration.read()
    def p3_cols(sql_cols):
        return ",".join(re.findall(r"`([A-Za-z0-9_]+)`",sql_cols))
    def p3_check_norm(text):
        return re.sub(r"[`\s()]", "", text).lower()
    for table in p3_names:
        table_sql = re.search(rf"CREATE TABLE `{table}` \(\n(.+?)\n\s*\) ENGINE=InnoDB", p3_source, re.S)
        require(table_sql is not None, "P3 table absent from approved migration source")
        body = table_sql.group(1)
        expected_cols = []
        for n,ty,nullable,extra in re.findall(r"^\s*`([A-Za-z0-9_]+)` (int|datetime\(6\)|varchar\(150\)) (NOT NULL|NULL)( AUTO_INCREMENT)?,?\s*$",body,re.M):
            expected_cols.append(n+":"+ty+":"+("YES" if nullable=="NULL" else "NO")+":"+("auto_increment" if extra else ""))
        require(len(expected_cols)>=15,"P3 source column manifest incomplete")
        actual_cols=query(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}' ORDER BY ORDINAL_POSITION")
        require(sorted(actual_cols)==sorted(expected_cols),"P3 column topology mismatch in "+table)
        expected_keys={"PRIMARY":"0:Id"}
        for unique,name,cols in re.findall(r"^\s*(UNIQUE )?KEY `([^`]+)` \(([^)]+)\),?\s*$",body,re.M):
            expected_keys[name]=("0:" if unique else "1:")+p3_cols(cols)
        actual_keys=query(f"""SELECT CONCAT(INDEX_NAME,':',NON_UNIQUE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX))
          FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}'
          GROUP BY INDEX_NAME,NON_UNIQUE ORDER BY INDEX_NAME""")
        require(sorted(actual_keys)==sorted(k+":"+v for k,v in expected_keys.items()),"P3 key topology mismatch in "+table)
        expected_fk=[]
        for n,cols,target,targetcols in re.findall(r"CONSTRAINT `([^`]+)` FOREIGN KEY \(([^)]+)\) REFERENCES `([^`]+)` \(([^)]+)\) ON DELETE RESTRICT",body):
            expected_fk.append(":".join((n,p3_cols(cols),target,p3_cols(targetcols),"RESTRICT")))
        require(len(expected_fk)==(7 if table==p3_names[0] else 2),"P3 FK source mismatch")
        actual_fk=query(f"""SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),
          ':',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE)
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
          WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='{table}' AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
          GROUP BY k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE""")
        require(sorted(actual_fk)==sorted(expected_fk),"P3 FK topology mismatch in "+table)
        expected_checks=re.findall(r"^\s*CONSTRAINT `([^`]+)` CHECK \((.+)\)\s*$",body,re.M)
        require(len(expected_checks)==1,"P3 check source mismatch")
        actual_checks=query(f"""SELECT CONCAT(t.CONSTRAINT_NAME,':',c.CHECK_CLAUSE)
          FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
            ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
          WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='{table}' AND t.ENFORCED='YES'
            AND t.CONSTRAINT_TYPE='CHECK'""")
        # With FN01 recorded the replacement is verified byte-for-byte above.
        if supplier_marker == "0" or table != "TransicionesTrazabilidadComercial":
            require(len(actual_checks)==1 and
                    p3_check_norm(actual_checks[0])==p3_check_norm(":".join(expected_checks[0])),
                    "P3 check mismatch in "+table)
    print("QA_P3_SCHEMA_EXACT=PASS tables=2 fks=9 checks=2")


# QA-FN-02 P3: validate the credit ledger before admitting its history row.
credit_migration = "20261219213000_QaNotaCreditoClienteCxC"
credit_marker = scalar(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{credit_migration}'")
require(credit_marker in ("0","1"), "Invalid credit-note history marker")
credit_tables = ("AplicacionesNotasCreditoCliente", "EmisionesNotasCreditoCliente")
credit_table_sql = "','".join(credit_tables)
credit_legacy_keys = {
    ("NotasCreditoCliente","AK_NotasCliente_Factura_Id"): "FacturaId,Id",
    ("DevolucionesCliente","AK_DevolCli_Venta_Id"): "VentaId,Id",
}
actual_credit_tables = query(f"SELECT CONCAT(TABLE_NAME,':',ENGINE) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('{credit_table_sql}') ORDER BY TABLE_NAME")
credit_total = query("SELECT CONCAT(COLUMN_TYPE,':',IS_NULLABLE,':',COALESCE(COLUMN_DEFAULT,'<NULL>'),':',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Facturas' AND COLUMN_NAME='TotalCreditoAplicado'")
for (table, key), col_list in credit_legacy_keys.items():
    got = query(f"""SELECT CONCAT(NON_UNIQUE,':',INDEX_TYPE,':',IS_VISIBLE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX))
      FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}' AND INDEX_NAME='{key}'
      GROUP BY NON_UNIQUE,INDEX_TYPE,IS_VISIBLE""")
    require(got == (["0:BTREE:YES:"+col_list] if credit_marker=="1" else []), "Credit-note legacy key mismatch: "+key)
if credit_marker == "0":
    require(not actual_credit_tables and not credit_total, "Unrecorded credit-note schema delta")
else:
    require(cliente_marker == "1", "Credit-note marker without predecessor")
    require(actual_credit_tables == [n+":InnoDB" for n in credit_tables] and credit_total == ["decimal(18,2):NO:0.00:"], "Credit-note tables or projection mismatch")
    src = pathlib.Path("backend/src/Infrastructure.Migrations/Migrations/"+credit_migration+".cs").read_text()
    for table, counts in zip(credit_tables, ((11,2,2),(13,5,2))):
        body = re.search(rf"CREATE TABLE {table} \(\n(.+?)\n\s*\) ENGINE=InnoDB",src,re.S)
        require(body is not None, "Credit-note table missing from migration: "+table)
        body = body.group(1)
        expected_cols = sorted(n+":"+ty+":"+("YES" if nullable=="NULL" else "NO")+":"+("auto_increment" if extra else "")+ ":<NULL>"
            for n,ty,nullable,extra in re.findall(r"^\s*(\w+) (int|varchar\(\d+\)|decimal\(18,2\)|datetime\(6\)) (NOT NULL|NULL)( AUTO_INCREMENT)?,?\s*$",body,re.M))
        actual_cols = query(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE,':',EXTRA,':',COALESCE(COLUMN_DEFAULT,'<NULL>')) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}'")
        require(len(expected_cols)==counts[0] and sorted(actual_cols)==expected_cols,"Credit-note columns mismatch: "+table)
        compact = lambda txt: re.sub(r"\s","",txt)
        expected_fk = sorted(":".join((name,compact(cols),parent,compact(target),"RESTRICT","RESTRICT"))
            for name,cols,parent,target in re.findall(r"CONSTRAINT (\w+) FOREIGN KEY \(([^)]+)\) REFERENCES (\w+)\(([^)]+)\) ON DELETE RESTRICT",body))
        actual_fk = query(f"""SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',
          k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE,':',r.UPDATE_RULE)
          FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
          ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
          WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='{table}' AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
          GROUP BY k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE,r.UPDATE_RULE""")
        require(len(expected_fk)==counts[1] and sorted(r.replace(":NO ACTION",":RESTRICT") for r in actual_fk)==expected_fk, "Credit-note FK mismatch: "+table)
        norm = lambda txt: re.sub(r"[\s()]","",txt.replace(chr(96),"")).lower()
        expected_checks = sorted(name.lower()+":"+norm(rule) for name,rule in re.findall(r"CONSTRAINT (CK_\w+) CHECK \((.*?)\)(?=,\s*CONSTRAINT|\s*$)",body,re.S))
        actual_checks = query(f"""SELECT CONCAT(t.CONSTRAINT_NAME,':',c.CHECK_CLAUSE)
          FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
          ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
          WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='{table}' AND t.ENFORCED='YES' AND t.CONSTRAINT_TYPE='CHECK'""")
        require(len(expected_checks)==counts[2] and sorted(norm(x) for x in actual_checks)==expected_checks, "Credit-note CHECK mismatch: "+table)
        expected_indexes = {"PRIMARY:0:BTREE:YES:Id"}
        expected_indexes |= {f"{name}:{0 if un else 1}:BTREE:YES:{compact(cols)}"
            for un,name,cols in re.findall(r"^\s*(UNIQUE )?KEY (\w+) \(([^)]+)\)",body,re.M)}
        actual_indexes = set(query(f"""SELECT CONCAT(INDEX_NAME,':',NON_UNIQUE,':',INDEX_TYPE,':',IS_VISIBLE,':',
           GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) FROM INFORMATION_SCHEMA.STATISTICS
           WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}' AND SUB_PART IS NULL
           GROUP BY INDEX_NAME,NON_UNIQUE,INDEX_TYPE,IS_VISIBLE"""))
        require(expected_indexes <= actual_indexes and {x for x in actual_indexes if ":0:" in x} == {x for x in expected_indexes if ":0:" in x}, "Credit-note index mismatch: "+table)
    history += 1
    print("QA_FN02_CREDIT_SCHEMA_EXACT=PASS ledger_tables=2 fks=7 checks=4 legacy_keys=2 projection=1")

# Match only the approved Treasury migration; never accept a larger history
# counter or exclude physical deltas which have not been verified.
treasury_marker = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261220154434_QaTesoreriaP5'")
require(treasury_marker in ("0","1") and (treasury_marker=="0" or credit_marker=="1"), "Invalid Treasury marker or predecessor")
treasury_path, = pathlib.Path("backend/src/Infrastructure.Migrations/Migrations").glob("20261220154434_QaTesoreriaP5.cs")
treasury_ddl = treasury_path.read_text().split("protected override void Up(",1)[1].split("protected override void Down(",1)[0]
treasury_cols = {(t,c): typ for c,t,typ in re.findall(r'AddColumn<\w+>\(\s*name: "(\w+)",\s*table: "(\w+)",\s*type: "([^"]+)",\s*(?:maxLength: 64,\s*)?nullable: true\)',treasury_ddl)}
treasury_ix = {(t,n):(c,"0" if unique else "1") for n,t,c,unique in re.findall(r'CreateIndex\(\s*name: "(\w+)",\s*table: "(\w+)",\s*column: "(\w+)"(,\s*unique: true)?\)',treasury_ddl)}
treasury_fk = {(t,n):(c,pt,pc) for n,t,c,pt,pc in re.findall(r'AddForeignKey\(\s*name: "([\w~]+)",\s*table: "(\w+)",\s*column: "(\w+)",\s*principalTable: "(\w+)",\s*principalColumn: "(\w+)",\s*onDelete: ReferentialAction.Restrict\)',treasury_ddl)}
require((len(treasury_cols),len(treasury_ix),len(treasury_fk))==(8,8,7)
    and {t for t,_ in treasury_cols}=={"Cajas","CajaMovimientos","MovimientosFinancieros"}
    and {(t,c) for (t,_),(c,_) in treasury_ix.items()} == set(treasury_cols), "Treasury manifest mismatch")
treasury_where = "TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('Cajas','CajaMovimientos','MovimientosFinancieros')"
def treasury_selected(rows, keys):
    return {row for row in rows if tuple(row.split("|")[:2]) in keys}
def treasury_compare(rows, expected, keys, label):
    require(treasury_selected(rows, keys)==(expected if treasury_marker=="1" else set()), label)
treasury_compare(query(f"""SELECT CONCAT(TABLE_NAME,'|',COLUMN_NAME,'|',COLUMN_TYPE,'|',IS_NULLABLE,'|',
    COALESCE(COLUMN_DEFAULT,'<NULL>'),'|',EXTRA) FROM INFORMATION_SCHEMA.COLUMNS WHERE {treasury_where}"""),
    {f"{t}|{c}|{typ}|YES|<NULL>|" for (t,c),typ in treasury_cols.items()},treasury_cols,"Treasury column mismatch")
treasury_compare(query(f"""SELECT CONCAT(TABLE_NAME,'|',INDEX_NAME,'|',COLUMN_NAME,'|',NON_UNIQUE,'|',INDEX_TYPE,
    '|',IS_VISIBLE,'|',SEQ_IN_INDEX,'|',COALESCE(SUB_PART,'<NULL>')) FROM INFORMATION_SCHEMA.STATISTICS WHERE {treasury_where}"""),
    {f"{t}|{n}|{c}|{un}|BTREE|YES|1|<NULL>" for (t,n),(c,un) in treasury_ix.items()},treasury_ix,"Treasury index mismatch")
treasury_compare(query("""SELECT CONCAT(k.TABLE_NAME,'|',k.CONSTRAINT_NAME,'|',k.COLUMN_NAME,'|',
    k.REFERENCED_TABLE_NAME,'|',k.REFERENCED_COLUMN_NAME,'|',k.ORDINAL_POSITION,'|',
    IF(r.DELETE_RULE='NO ACTION','RESTRICT',r.DELETE_RULE),'|',IF(r.UPDATE_RULE='NO ACTION','RESTRICT',r.UPDATE_RULE))
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
    ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
    AND k.TABLE_NAME IN ('Cajas','CajaMovimientos','MovimientosFinancieros')"""),
    {f"{t}|{n}|{c}|{pt}|{pc}|1|RESTRICT|RESTRICT" for (t,n),(c,pt,pc) in treasury_fk.items()},treasury_fk,"Treasury FK mismatch")
history += int(treasury_marker)
if treasury_marker == "1":
    print("QA_FN02_P5_TREASURY_SCHEMA_EXACT=PASS columns=8 indexes=8 fks=7")

observed_history = scalar("SELECT COUNT(*) FROM __EFMigrationsHistory")
require(observed_history == str(history), f"Unexpected migration history: expected {history}, observed {observed_history}")
quote_check = scalar("SELECT CONCAT(t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='Cotizaciones' AND t.CONSTRAINT_NAME='CK_Cotizaciones_Estado' AND t.CONSTRAINT_TYPE='CHECK'")
normalized_check = re.sub(r"[\s`()]", "", quote_check).lower()
require(normalized_check == ("yes:estadoin1,2,3,4,5" if v5_marker == "1" else "yes:estadoin0,1,2,3,4"), "Quote constraint and migration marker disagree")
if v5_marker == "1":
    require(scalar("SELECT COUNT(*) FROM Cotizaciones WHERE Estado IS NULL OR Estado NOT IN (1,2,3,4,5)") == "0", "Invalid persisted quote states")
print("QA_ERP_COTIZACION_CHECK=" + ("PASS_V5" if v5_marker == "1" else "PENDING_V5"))
v3 = json.loads(pathlib.Path(".github/qa/qa-commercial-v3-ef-manifest.json").read_text())
v3_tables = v3["tableNames"]
v3_edges = v3["edges"] + [v3["gallery"]]
v3_natural = {(k["table"], k["index"]): k["cols"] for k in v3["keys"]}
require(len(set(v3_tables)) == 29 and len(v3_edges) == 52 and len(v3_natural) == 12 and len(v3["triggers"]) == 10 and len(v3["extra"]) == 3, "V3 manifest mismatch")
require(not set(v3_tables).intersection(tables + v2_tables), "Overlapping ownership manifests")
v4 = json.loads(pathlib.Path(".github/qa/qa-commercial-v4-ef-manifest.json").read_text())
v4_tables = v4["tableNames"]
v4_edges = v4["edges"]
v4_unique = {(k["table"], k["index"]): k["cols"] for k in v4["keys"]}
require(len(v4_tables) == len(set(v4_tables)) == 8 and len(v4_edges) == 17 and len(v4_unique) == 2, "V4 manifest mismatch")
require(not set(v4_tables).intersection(tables + v2_tables + v3_tables), "Overlapping V4 ownership manifests")
v4_source = pathlib.Path("backend/src/Infrastructure/Persistence/QaCommercialOwnershipV4.cs").read_text()
require(re.findall(r'new\(typeof\(\w+\), "([A-Za-z0-9_]+)"\)', v4_source) == v4_tables, "V4 source table mismatch")
require([dict(child=ch, cc=re.findall(r'"(\w+)"', cols), parent=par, pp=re.findall(r'"(\w+)"', pcols), ix=ix, fk=fk, cascade=cascade=="true") for ch, cols, par, pcols, ix, fk, cascade in re.findall(pattern, v4_source)] == v4_edges, "V4 source relation mismatch")
require({(t, ix): re.findall(r'"(\w+)"', cols) for t, ix, cols in re.findall(r'new\("(\w+)", "(\w+)", new\[\] \{ ([^}]+) \}\)', v4_source)} == v4_unique, "V4 source key mismatch")
tables += v2_tables
edges += v2_edges
require(scalar("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId IN ('20261006111818_OracleBaseline','20261125212000_CategoriasGalerias')") == "2", "Baseline marker missing")

def digest(rows):
    return hashlib.sha256(("\n".join(rows) + "\n").encode()).hexdigest()
expected_tables = "36b725a682b43d744509c8fd27a6ae54b6017d1c46e1301ee796f86f760e7489"
expected_fks = "79f67fec9b5761f66cf93dbbcab3a7e7cfd769e132019e720e51d0317ef93b3c"
expected_indexes = "3f91e8d03e2700329472bb3ee678c0f3d680495217d4cb4da48291351b3b90ec"
base_tables = query("SELECT CONCAT(TABLE_NAME,'|',ENGINE,'|',COALESCE(TABLE_COLLATION,'')) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME NOT IN ('CategoriasGalerias','SucursalesGalerias','AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias','PartidasTrazabilidadComercial','TransicionesTrazabilidadComercial','ReingresosFisicosDevolucionCliente','AplicacionesNotasCreditoCliente','EmisionesNotasCreditoCliente') ORDER BY TABLE_NAME")
require(digest(base_tables) == expected_tables, "Baseline table topology changed")
new_fks = {(t, "FK_QACT_"+t+"_Empresa") for t in tables} | {(e[0], e[5]) for e in edges}
new_indexes = {(t, "UX_QACT_"+t+"_OwnerId") for t in tables} | {(e[0], e[4]) for e in edges} | {("ProductoVariantes","UX_QACT_Variante_Owner_Product_Id")}
new_indexes |= {("DashboardKpiConfiguraciones","IX_DashboardKpiConfiguraciones_UsuarioId"), ("DashboardKpiConfiguraciones","IX_DashboardKpiConfiguraciones_RolId")}
natural_indexes = {(t, ix): col for t, col, ix in natural}
new_fks |= {(t, "FK_QAC3_"+t+"_Empresa") for t in v3_tables} | {(e["child"], e["fk"]) for e in v3_edges}
new_indexes |= {(t, "UX_QAC3_"+t+"_OwnerId") for t in v3_tables} | {(e["child"], e["ix"]) for e in v3_edges} | {(k["table"], k["index"]) for k in v3["extra"]}
new_fks |= {(t, "FK_QACT_"+t+"_Empresa") for t in v4_tables} | {(e["child"], e["fk"]) for e in v4_edges}
new_indexes |= {(t, "UX_QACT_"+t+"_OwnerId") for t in v4_tables} | {(e["child"], e["ix"]) for e in v4_edges}
if payment_marker == "1":
    new_indexes.add(("FacturaPagos", "UX_FacturaPagos_Factura_ClaveIdempotencia"))
if v8_marker == "1":
    new_indexes.add(("Sucursales","UX_Sucursales_EmpresaId_Id"))
# Exclude only the physically verified delta; unknown topology still fails.
if cost_center_marker == "1":
    new_fks |= {("CentrosCosto", name) for name in COST_CENTER_FKS}
    new_indexes |= {("CentrosCosto", name) for name in COST_CENTER_INDEXES}
if accounting_marker=="1":
    require(not set(v11_tables).intersection(tables+v3_tables+v4_tables), "V11 ownership overlap")
    new_fks |= {(t,"FK_QACT_"+t+"_Empresa") for t in v11_tables} | {(e[0],e[5]) for e in v11_edges}
    new_indexes |= {(t,"UX_QACT_"+t+"_OwnerId") for t in v11_tables} | {(e[0],e[4]) for e in v11_edges}
if bulk_marker=="1":
    require("CargasMasivas" not in tables+v3_tables+v4_tables+v11_tables, "V12 ownership overlap")
    new_fks.add(("CargasMasivas","FK_QACT_CargasMasivas_Empresa"))
    new_indexes.add(("CargasMasivas","UX_QACT_CargasMasivas_OwnerId"))
if costeo_marker=="1":
    require(COSTEO_TABLE not in tables+v3_tables+v4_tables+v11_tables, "Costeo V13 ownership overlap")
    new_fks.add((COSTEO_TABLE,COSTEO_FK))
    new_indexes |= {(COSTEO_TABLE,name) for name in COSTEO_INDEXES}
if supplier_marker == "1":
    new_fks.add(("MovimientosInventario", "FK_MovInv_DevolucionesProveedor_Origen"))
    new_indexes.add(("MovimientosInventario", "UX_MovInv_DevolucionProveedor_Correlacion"))
if cliente_marker == "1":
    new_fks.add(("MovimientosInventario", "FK_MovInv_DevolucionesCliente_Origen"))
    new_indexes.add(("MovimientosInventario", "UX_MovInv_DevolucionCliente_Correlacion"))
if credit_marker == "1":
    new_indexes.update(credit_legacy_keys)
if treasury_marker == "1":
    new_fks.update(treasury_fk)
    new_indexes.update(treasury_ix)
fk_rows = query("SELECT CONCAT(TABLE_NAME,'|',CONSTRAINT_NAME,'|',REFERENCED_TABLE_NAME,'|',UNIQUE_CONSTRAINT_NAME) FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME NOT IN ('CategoriasGalerias','SucursalesGalerias','AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias','PartidasTrazabilidadComercial','TransicionesTrazabilidadComercial','ReingresosFisicosDevolucionCliente','AplicacionesNotasCreditoCliente','EmisionesNotasCreditoCliente') ORDER BY TABLE_NAME,CONSTRAINT_NAME")
filtered_fks = [r for r in fk_rows if tuple(r.split("|")[:2]) not in new_fks]
require(digest(filtered_fks) == expected_fks, "Unapproved FK topology delta")
idx_rows = query("SELECT CONCAT(TABLE_NAME,'|',INDEX_NAME,'|',SEQ_IN_INDEX,'|',COALESCE(COLUMN_NAME,''),'|',NON_UNIQUE,'|',INDEX_TYPE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME NOT IN ('CategoriasGalerias','SucursalesGalerias','AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias','PartidasTrazabilidadComercial','TransicionesTrazabilidadComercial','ReingresosFisicosDevolucionCliente','AplicacionesNotasCreditoCliente','EmisionesNotasCreditoCliente') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX")
normalized = []
for row in idx_rows:
    t, ix, ordinal, col, nonunique, kind = row.split("|")
    if (t, ix) in new_indexes:
        continue
    if bulk_marker=="1" and (t,ix)==("CargasMasivas","IX_CargasMasivas_Tipo_HashArchivo"):
        require(nonunique=="0" and kind=="BTREE", "V12 uniqueness mismatch")
        if ordinal=="1":
            require(col=="EmpresaUnicidad", "V12 scope prefix mismatch")
            continue
        require(ordinal in ("2","3") and col==["Tipo","HashArchivo"][int(ordinal)-2], "V12 natural key mismatch")
        ordinal=str(int(ordinal)-1)
    if accounting_marker=="1" and (t,ix) in v11_natural:
        require(nonunique=="0", "V11 uniqueness mismatch")
        if ordinal=="1":
            require(col=="EmpresaUnicidad", "V11 scope prefix mismatch")
            continue
        key_cols=v11_natural[(t,ix)]
        require(2<=int(ordinal)<=len(key_cols)+1 and col==key_cols[int(ordinal)-2], "V11 natural key mismatch")
        ordinal=str(int(ordinal)-1)
    if (t, ix) in v2_unique:
        require(nonunique == "0", "V2 uniqueness mismatch")
        if ordinal == "1":
            require(col == "EmpresaId", "V2 uniqueness prefix mismatch")
            continue
        require(2 <= int(ordinal) <= len(v2_unique[(t, ix)])+1 and col == v2_unique[(t, ix)][int(ordinal)-2], "V2 key mismatch")
        ordinal = str(int(ordinal)-1)
    if (t, ix) in v4_unique:
        require(nonunique == "0", "V4 uniqueness mismatch")
        if ordinal == "1":
            require(col == "EmpresaId", "V4 scope prefix mismatch")
            continue
        key_cols = v4_unique[(t, ix)]
        require(2 <= int(ordinal) <= len(key_cols)+1 and col == key_cols[int(ordinal)-2], "V4 key mismatch")
        ordinal = str(int(ordinal)-1)
    if (t, ix) in v3_natural:
        require(nonunique == "0", "V3 uniqueness mismatch")
        if ordinal == "1":
            require(col == "EmpresaUnicidad", "V3 scope prefix mismatch")
            continue
        key_cols = v3_natural[(t, ix)]
        require(2 <= int(ordinal) <= len(key_cols)+1 and col == key_cols[int(ordinal)-2], "V3 natural key mismatch")
        ordinal = str(int(ordinal)-1)
    if (t, ix) in natural_indexes:
        if ordinal == "1":
            require(col == "EmpresaUnicidad" and nonunique == "0", "Scoped uniqueness prefix mismatch")
            continue
        require(ordinal == "2" and col == natural_indexes[(t, ix)] and nonunique == "0", "Scoped uniqueness key mismatch")
        ordinal = "1"
    normalized.append("|".join((t, ix, ordinal, col, nonunique, kind)))
require(digest(normalized) == expected_indexes, "Unapproved index topology delta")

def index(t, ix, cols, unique):
    result = query(f"SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND INDEX_NAME='{ix}' ORDER BY SEQ_IN_INDEX")
    require(result == [f"{i+1}:{col}:{0 if unique else 1}" for i,col in enumerate(cols)], "Index mismatch: "+t+"."+ix)
def fk(t, name, cols, parent, pcols, rule):
    result = query(f"SELECT CONCAT(k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='{t}' AND k.CONSTRAINT_NAME='{name}' ORDER BY k.ORDINAL_POSITION")
    require(result == [f"{i+1}:{col}:{parent}:{pcols[i]}:{rule}" for i,col in enumerate(cols)], "FK mismatch: "+t+"."+name)
for table in tables:
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}' AND COLUMN_NAME='EmpresaId' AND DATA_TYPE='int' AND IS_NULLABLE='YES'") == "1", "Owner column mismatch: "+table)
    index(table, "UX_QACT_"+table+"_OwnerId", ["EmpresaId","Id"], True)
    fk(table, "FK_QACT_"+table+"_Empresa", ["EmpresaId"], "Empresas", ["Id"], "RESTRICT")
index("ProductoVariantes","UX_QACT_Variante_Owner_Product_Id", ["EmpresaId","ProductoId","Id"], True)
for ch, cols, par, pcols, ix, name, cascade in edges:
    index(ch, ix, cols, False)
    fk(ch, name, cols, par, pcols, "CASCADE" if cascade else "RESTRICT")
for table,col,ix in natural:
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}' AND COLUMN_NAME='EmpresaUnicidad' AND DATA_TYPE='int' AND IS_NULLABLE='NO' AND EXTRA LIKE '%STORED GENERATED%' AND LOWER(REPLACE(REPLACE(GENERATION_EXPRESSION,'`',''),' ',''))='coalesce(empresaid,0)'") == "1", "Generated tenant key missing")
    index(table,ix,["EmpresaUnicidad",col],True)

for (table,ix),columns in v2_unique.items():
    index(table,ix,["EmpresaId", *columns],True)
index("DashboardKpiConfiguraciones","IX_DashboardKpiConfiguraciones_UsuarioId",["UsuarioId"],False)
index("DashboardKpiConfiguraciones","IX_DashboardKpiConfiguraciones_RolId",["RolId"],False)
# Verify every V3 constraint explicitly after normalizing the full prior topology.
for t in v3_tables:
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME='EmpresaId' AND DATA_TYPE='int' AND IS_NULLABLE='YES'") == "1", "V3 owner mismatch: "+t)
    index(t,"UX_QAC3_"+t+"_OwnerId",["EmpresaId","Id"],True)
    fk(t,"FK_QAC3_"+t+"_Empresa",["EmpresaId"],"Empresas",["Id"],"RESTRICT")
for e in v3_edges:
    index(e["child"],e["ix"],e["cc"],False)
    fk(e["child"],e["fk"],e["cc"],e["parent"],e["pp"],"CASCADE" if e["cascade"] else "RESTRICT")
for k in v3["extra"]:
    index(k["table"],k["index"],k["cols"],True)
for (t,ix),columns in v3_natural.items():
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME='EmpresaUnicidad' AND DATA_TYPE='int' AND IS_NULLABLE='NO' AND EXTRA LIKE '%STORED GENERATED%' AND LOWER(REPLACE(REPLACE(GENERATION_EXPRESSION,CHAR(96),''),' ',''))='coalesce(empresaid,0)'") == "1", "V3 scope column missing: "+t)
    index(t,ix,["EmpresaUnicidad",*columns],True)
for t in v3["triggers"]:
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME='{t['name']}' AND EVENT_OBJECT_TABLE='{t['table']}' AND EVENT_MANIPULATION='{t['action']}' AND ACTION_TIMING='BEFORE'") == "1", "V3 trigger missing: "+t["name"])
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME LIKE 'TR_QAC3_%'") == "10", "V3 trigger set mismatch")
require(query("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CategoriasGalerias' ORDER BY COLUMN_NAME") == ["CategoriaId:int:NO","CategoriaVerificadaId:int:YES","EmpresaId:int:NO","ImagenesJson:longtext:NO","Version:varchar(32):NO"], "V3 gallery columns mismatch")
require(sorted(query("SELECT CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CategoriasGalerias'")) == sorted(["IX_CategoriasGalerias_CategoriaId:1:CategoriaId:1","IX_QAC3_Galeria_Verificada:1:EmpresaId:1","IX_QAC3_Galeria_Verificada:2:CategoriaVerificadaId:1","PRIMARY:1:EmpresaId:0","PRIMARY:2:CategoriaId:0"]), "V3 gallery indexes mismatch")
require(sorted(query("SELECT CONCAT(k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='CategoriasGalerias'")) == sorted(["CategoriaId:Categorias:Id:RESTRICT","EmpresaId:Empresas:Id:RESTRICT","EmpresaId:Categorias:EmpresaId:RESTRICT","CategoriaVerificadaId:Categorias:Id:RESTRICT"]), "V3 gallery FKs mismatch")
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('TR_MovimientosInventario_N06_OrigenTipado_BI','TR_MovimientosInventario_N06_OrigenTipado_BU')") == "2", "inventario triggers missing")
require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='MovimientosInventario' AND CONSTRAINT_TYPE='CHECK' AND CONSTRAINT_NAME='CK_MovimientosInventario_OrigenTipado_Exclusivo_N06'") == "1", "inventario CHECK missing")
for t in v4_tables:
    require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME='EmpresaId' AND DATA_TYPE='int' AND IS_NULLABLE='YES'") == "1", "V4 owner mismatch: "+t)
    index(t,"UX_QACT_"+t+"_OwnerId",["EmpresaId","Id"],True)
    fk(t,"FK_QACT_"+t+"_Empresa",["EmpresaId"],"Empresas",["Id"],"RESTRICT")
for e in v4_edges:
    index(e["child"],e["ix"],e["cc"],False)
    fk(e["child"],e["fk"],e["cc"],e["parent"],e["pp"],"CASCADE" if e["cascade"] else "RESTRICT")
for (t,ix),cols in v4_unique.items():
    index(t,ix,["EmpresaId",*cols],True)
if accounting_marker=="1":
    for t in v11_tables:
        require(scalar(f"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME='EmpresaId' AND COLUMN_TYPE='int' AND IS_NULLABLE='YES'")=="1", "V11 owner column mismatch: "+t)
        index(t,"UX_QACT_"+t+"_OwnerId",["EmpresaId","Id"],True)
        fk(t,"FK_QACT_"+t+"_Empresa",["EmpresaId"],"Empresas",["Id"],"RESTRICT")
        require(scalar(f"SELECT COUNT(*) FROM {t} x LEFT JOIN Empresas e ON e.Id=x.EmpresaId WHERE x.EmpresaId IS NOT NULL AND e.Id IS NULL")=="0", "V11 orphan company: "+t)
    for (t,ix),cols in v11_natural.items():
        expression=scalar(f"SELECT GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND COLUMN_NAME='EmpresaUnicidad' AND COLUMN_TYPE='int' AND IS_NULLABLE='NO' AND EXTRA='STORED GENERATED'")
        require(re.sub(r"[\s`]", "", expression).lower()=="coalesce(empresaid,0)", "V11 generated expression mismatch")
        require(scalar(f"SELECT COUNT(*) FROM {t} WHERE NOT(EmpresaUnicidad <=> COALESCE(EmpresaId,0))")=="0", "V11 generated values mismatch")
        index(t,ix,["EmpresaUnicidad",*cols],True)
    for child,cols,parent,pcols,ix,name,cascade in v11_edges:
        index(child,ix,cols,False)
        fk(child,name,cols,parent,pcols,"CASCADE" if cascade else "RESTRICT")
        rule=scalar(f"SELECT UPDATE_RULE FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='{child}' AND CONSTRAINT_NAME='{name}'")
        require(rule in ("RESTRICT","NO ACTION"), "V11 FK update rule mismatch")
    print("QA_ACCOUNTING_V11_SCHEMA=PASS tables=5 keys=4 relations=5")
else:
    print("QA_ACCOUNTING_V11_SCHEMA=PENDING")
if bulk_marker=="1":
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CargasMasivas' AND COLUMN_NAME='EmpresaId' AND COLUMN_TYPE='int' AND IS_NULLABLE='YES'")=="1", "V12 owner column mismatch")
    expression=scalar("SELECT GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CargasMasivas' AND COLUMN_NAME='EmpresaUnicidad' AND COLUMN_TYPE='int' AND IS_NULLABLE='NO' AND EXTRA='STORED GENERATED'")
    require(re.sub(r"[\s`]", "", expression).lower()=="coalesce(empresaid,0)", "V12 generated expression mismatch")
    index("CargasMasivas","UX_QACT_CargasMasivas_OwnerId",["EmpresaId","Id"],True)
    index("CargasMasivas","IX_CargasMasivas_Tipo_HashArchivo",["EmpresaUnicidad","Tipo","HashArchivo"],True)
    fk("CargasMasivas","FK_QACT_CargasMasivas_Empresa",["EmpresaId"],"Empresas",["Id"],"RESTRICT")
    require(scalar("SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='CargasMasivas' AND k.CONSTRAINT_NAME='FK_QACT_CargasMasivas_Empresa' AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.UPDATE_RULE IN ('RESTRICT','NO ACTION')")=="1", "V12 FK scope or update rule mismatch")
    require(scalar("SELECT COUNT(*) FROM CargasMasivas WHERE NOT(EmpresaUnicidad <=> COALESCE(EmpresaId,0))")=="0", "V12 generated values mismatch")
    require(scalar("SELECT COUNT(*) FROM CargasMasivas c LEFT JOIN Empresas e ON e.Id=c.EmpresaId WHERE c.EmpresaId IS NOT NULL AND e.Id IS NULL")=="0", "V12 orphan company")
    require(scalar("SELECT COUNT(*) FROM CargaMasivaErrores e LEFT JOIN CargasMasivas c ON c.Id=e.CargaMasivaId WHERE c.Id IS NULL")=="0", "V12 orphan error rows")
    print("QA_BULK_V12_SCHEMA=PASS tables=1 keys=1")
else:
    print("QA_BULK_V12_SCHEMA=PENDING")
print(f"QA_COMMERCIAL_V4_SCHEMA_EXACT=PASS v1_v2_tables=31 v3_owner_tables=29 gallery=1 v3_edges=52 v3_natural_keys=12 v3_triggers=10 v4_owner_tables=8 v4_edges=17 v4_keys=2 history={history} baseline_preserved=YES")
print("QA_DATABASE_WRITES=0")
