"""Read-only V9 delta validation; all historical V4 fingerprints remain in force."""
import pathlib
import re

SPECS = {
    "AlmacenesGalerias": ("Almacenes", "AlmacenId", "Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId", "a.Id", "s.EmpresaId", "a.Eliminado=0 AND s.Eliminado=0"),
    "UbicacionesAlmacenGalerias": ("UbicacionesAlmacen", "UbicacionAlmacenId", "UbicacionesAlmacen u JOIN Almacenes a ON a.Id=u.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId", "u.Id", "s.EmpresaId", "u.Eliminado=0 AND a.Eliminado=0 AND s.Eliminado=0"),
    "ProveedoresGalerias": ("Proveedores", "ProveedorId", "Proveedores p", "p.Id", "p.EmpresaId", "1=1"),
}
TABLES_SQL = "(" + ",".join("'"+t+"'" for t in SPECS) + ")"
MARKER = "20261129200500_QaRegistroGaleriaV9"

def expected_triggers():
    # Derive trigger bodies from immutable, applied V9 C# DDL.
    source = pathlib.Path("backend/src/Infrastructure/Persistence/QaRegistroGaleriaSchema.cs").read_text()
    template = re.search(r"CREATE TRIGGER TR_\{c\.Tabla\}_Owner_\{sufijo\} BEFORE \{evento\} ON \{c\.Tabla\}\s+FOR EACH ROW\s+(BEGIN.*?)\s+\"\"\"\);", source, re.S)
    immutable = re.search(r"var inmutable = actualizar \? \$\"\"\"\s+(.*?)\s+\"\"\" : \"\";", source, re.S)
    if not template or not immutable:
        raise RuntimeError("Immutable V9 trigger template not recognized")
    result = {}
    for table, (_, col, relation, key, owner, valid) in SPECS.items():
        for suffix, event in (("BI", "INSERT"), ("BU", "UPDATE")):
            body = template.group(1).replace("{inmutable}", immutable.group(1) if suffix == "BU" else "")
            for tag, value in (("Columna",col),("Empresa",owner),("DesdePropietario",relation),("IdPadre",key),("Vigencia",valid)):
                body = body.replace("{c."+tag+"}",value)
            if "{" in body:
                raise RuntimeError("Unresolved V9 trigger body")
            result["TR_"+table+"_Owner_"+suffix] = (table,event,body)
    for name, table, body in re.findall(r"CREATE TRIGGER (TR_\w+_GaleriasOwner_BU) BEFORE UPDATE ON (\w+)\s+FOR EACH ROW\s+(BEGIN.*?)\s+\"\"\"\);",source,re.S):
        result[name] = (table,"UPDATE",body)
    if len(result) != 9:
        raise RuntimeError("Immutable V9 trigger count mismatch")
    return result

def verify(query, scalar, require, marker, v8_reference, table_reference, restored_definer_sha256=None):
    expected = expected_triggers()
    trigger_names = "(" + ",".join("'"+n+"'" for n in expected) + ")"
    found_tables = query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN "+TABLES_SQL+" ORDER BY TABLE_NAME")
    found_triggers = query("SELECT TRIGGER_NAME FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND (TRIGGER_NAME IN "+trigger_names+" OR EVENT_OBJECT_TABLE IN "+TABLES_SQL+") ORDER BY TRIGGER_NAME")
    if marker == "0":
        require(not found_tables and not found_triggers, "Unrecorded V9 objects")
        print("QA_REGISTRO_V9_SCHEMA=PENDING")
        return
    require(marker=="1" and found_tables==sorted(SPECS) and found_triggers==sorted(expected),"V9 object set mismatch")
    require(v8_reference.startswith("YES:") and table_reference.startswith("InnoDB:"),"Missing canonical V8 reference")
    for t,(parent,col,_,_,_,_) in SPECS.items():
        require(query(f"SELECT CONCAT(ENGINE,':',TABLE_COLLATION) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' AND TABLE_TYPE='BASE TABLE'")==[table_reference],"V9 table engine/collation "+t)
        require(query(f"SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY COLUMN_NAME")==sorted(["EmpresaId:int:NO",col+":int:NO","Version:varchar(32):NO","ImagenesJson:longtext:NO","PendientesRetiroJson:longtext:NO"]),"V9 column mismatch "+t)
        indexes=query(f"SELECT CONCAT(INDEX_NAME,':',SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE,':',INDEX_TYPE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{t}' ORDER BY INDEX_NAME,SEQ_IN_INDEX")
        require(indexes==sorted([f"PRIMARY:1:EmpresaId:0:BTREE",f"PRIMARY:2:{col}:0:BTREE",f"UX_{t}_Registro:1:{col}:0:BTREE"]),"V9 index mismatch "+t)
        fk_expected=[f"FK_{t}_Empresa:1:EmpresaId:Empresas:Id:RESTRICT:RESTRICT",f"FK_{t}_Registro:1:{col}:{parent}:Id:RESTRICT:RESTRICT"]
        if parent=="Proveedores":
            fk_expected += [f"FK_{t}_Owner:1:EmpresaId:Proveedores:EmpresaId:RESTRICT:RESTRICT",f"FK_{t}_Owner:2:{col}:Proveedores:Id:RESTRICT:RESTRICT"]
        actual=query(f"SELECT CONCAT(k.CONSTRAINT_NAME,':',k.ORDINAL_POSITION,':',k.COLUMN_NAME,':',k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE,':',r.UPDATE_RULE) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='{t}' AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION")
        require(actual==sorted(fk_expected),"V9 FK mismatch "+t)
        checks=query(f"SELECT CONCAT(t.CONSTRAINT_NAME,':',t.ENFORCED,':',c.CHECK_CLAUSE) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='{t}' AND t.CONSTRAINT_TYPE='CHECK'")
        require(checks==[f"CK_{t}_Estado:"+v8_reference],"V9 CHECK mismatch "+t)
    normalize=lambda x: " ".join(x.split())
    definer_predicate = "DEFINER=CURRENT_USER()"
    if restored_definer_sha256 is not None:
        require(re.fullmatch(r"[0-9a-f]{64}", restored_definer_sha256) is not None,
                "Invalid restored source definer fingerprint")
        definer_predicate = "SHA2(DEFINER,256)='"+restored_definer_sha256+"'"
    for name,(table,event,body) in expected.items():
        actual=query(f"SELECT HEX(ACTION_STATEMENT) FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME='{name}' AND EVENT_OBJECT_TABLE='{table}' AND EVENT_MANIPULATION='{event}' AND ACTION_TIMING='BEFORE' AND {definer_predicate}")
        require(len(actual)==1 and normalize(bytes.fromhex(actual[0]).decode("utf-8"))==normalize(body),"V9 trigger body mismatch "+name)
    # Check physical owner identity, not soft-delete status or whether galleries are empty.
    require(scalar("SELECT COUNT(*) FROM AlmacenesGalerias g LEFT JOIN Almacenes a ON a.Id=g.AlmacenId LEFT JOIN Sucursales s ON s.Id=a.SucursalId WHERE s.Id IS NULL OR NOT (s.EmpresaId <=> g.EmpresaId)")=="0","V9 almacenes owner drift")
    require(scalar("SELECT COUNT(*) FROM UbicacionesAlmacenGalerias g LEFT JOIN UbicacionesAlmacen u ON u.Id=g.UbicacionAlmacenId LEFT JOIN Almacenes a ON a.Id=u.AlmacenId LEFT JOIN Sucursales s ON s.Id=a.SucursalId WHERE s.Id IS NULL OR NOT (s.EmpresaId <=> g.EmpresaId)")=="0","V9 ubicaciones owner drift")
    require(scalar("SELECT COUNT(*) FROM ProveedoresGalerias g LEFT JOIN Proveedores p ON p.Id=g.ProveedorId WHERE p.Id IS NULL OR NOT (p.EmpresaId <=> g.EmpresaId)")=="0","V9 proveedores owner drift")
    print("QA_REGISTRO_V9_SCHEMA=PASS tables=3 triggers=9 owner_drift=0")
