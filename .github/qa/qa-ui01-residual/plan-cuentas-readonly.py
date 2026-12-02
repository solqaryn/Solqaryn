"""Aggregate accounting ownership evidence, read-only against authorized QA.
A creator's memberships are evidence candidates, not ownership assignments.
No record IDs, account codes, names, balances, credentials or SQL dumps in logs.
"""
import json
import os
import re
import subprocess

def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and
        os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1",
        "QA one-shot scope")
require(os.environ.get("DB_HOST")=="solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT")=="14402" and
        os.environ.get("DB_NAME")=="solqaryn_qa" and os.environ.get("DB_USER")=="solqaryn_qa_user" and bool(os.environ.get("DB_PASSWORD")),
        "QA binding mismatch")
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--connect-timeout=12","--host",os.environ["DB_HOST"],
      "--port",os.environ["DB_PORT"],"--user",os.environ["DB_USER"],"--batch","--skip-column-names","--raw",os.environ["DB_NAME"]]
env=dict(os.environ,MYSQL_PWD=os.environ["DB_PASSWORD"])
def read(statement, label):
    result=subprocess.run(args,input="SET SESSION TRANSACTION READ ONLY;\nSET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ;\nSTART TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;\n"+statement+"\nROLLBACK;\n",
                          text=True,capture_output=True,env=env,timeout=120)
    require(result.returncode==0,"Read-only accounting stage failed: "+label)
    return [line.split("\t") for line in result.stdout.strip().splitlines()]

identity=read("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1), @@version, @@transaction_read_only;","identity")
require(len(identity)==1 and identity[0][0:2]==["solqaryn_qa","solqaryn_qa_user"] and identity[0][2].startswith("8.4.11") and identity[0][3]=="1",
        "QA read-only identity mismatch")
schema=read("""
SELECT COUNT(*) FROM __EFMigrationsHistory;
SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261201124500_QaCentroCostoOwnershipV10';
SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';
SELECT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('CuentasContables','AsientosContables','AsientoDetalles','ConfiguracionesContables')
AND COLUMN_NAME IN ('Id','EmpresaId','CuentaPadreId','CuentaContableId','CuentaDebeId','CuentaHaberId','AsientoContableId','CreadoPorUsuarioId')
ORDER BY TABLE_NAME,COLUMN_NAME;
SELECT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='CuentasContables'
ORDER BY TABLE_NAME,COLUMN_NAME;
""","schema")
require(schema[:3]==[["119"],["1"],["142"]],"Unexpected V10 history or table count")
require(all(len(x)==2 and all(re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*",v) for v in x) for x in schema[3:]),"Unexpected metadata shape")
metadata={tuple(x) for x in schema[3:]}
required={("CuentasContables","Id"),("CuentasContables","CuentaPadreId"),("CuentasContables","CreadoPorUsuarioId"),
          ("AsientoDetalles","CuentaContableId"),("ConfiguracionesContables","CuentaDebeId"),("ConfiguracionesContables","CuentaHaberId")}
require(required.issubset(metadata),"Accounting schema contract changed")
print("QA_PLAN_CUENTAS_SCOPE=PASS",flush=True)
print("QA_PLAN_CUENTAS_METADATA="+json.dumps(schema[3:],separators=(",",":")),flush=True)

counts=read("""
SELECT 'accounts', COUNT(*), COALESCE(SUM(c.CuentaPadreId IS NULL),0), COALESCE(SUM(c.Activa=1),0)
FROM CuentasContables c;
SELECT 'creator_candidates', COUNT(*),
COALESCE(SUM(c.CreadoPorUsuarioId IS NULL),0),
COALESCE(SUM(c.CreadoPorUsuarioId IS NOT NULL AND COALESCE(m.companies,0)=0),0),
COALESCE(SUM(COALESCE(m.companies,0)=1),0),
COALESCE(SUM(COALESCE(m.companies,0)>1),0)
FROM CuentasContables c LEFT JOIN
(SELECT UsuarioId, COUNT(DISTINCT EmpresaId) AS companies FROM UsuarioEmpresas GROUP BY UsuarioId) m
ON m.UsuarioId=c.CreadoPorUsuarioId;
SELECT 'hierarchy', COUNT(*),
COALESCE(SUM(p.Id IS NULL),0),
COALESCE(SUM(p.Id=c.Id),0),
COALESCE(SUM(p.Id IS NOT NULL AND p.Tipo<>c.Tipo),0)
FROM CuentasContables c LEFT JOIN CuentasContables p ON p.Id=c.CuentaPadreId WHERE c.CuentaPadreId IS NOT NULL;
SELECT 'journal_references', COUNT(*),COUNT(DISTINCT CuentaContableId) FROM AsientoDetalles;
SELECT 'configuration_references', COUNT(*),COUNT(DISTINCT CuentaDebeId),COUNT(DISTINCT CuentaHaberId) FROM ConfiguracionesContables;
SELECT 'referenced_accounts',COUNT(*) FROM CuentasContables c WHERE
EXISTS (SELECT 1 FROM AsientoDetalles d WHERE d.CuentaContableId=c.Id)
OR EXISTS (SELECT 1 FROM ConfiguracionesContables f WHERE f.CuentaDebeId=c.Id OR f.CuentaHaberId=c.Id);
""","aggregate")
require([r[0] for r in counts]==["accounts","creator_candidates","hierarchy","journal_references","configuration_references","referenced_accounts"] and
        all(all(v.isdigit() for v in row[1:]) for row in counts),"Unexpected aggregate result")
require(int(counts[1][1])==int(counts[0][1]) and sum(map(int,counts[1][2:]))==int(counts[1][1]),"Membership classification count mismatch")
for row in counts:
    print("QA_PLAN_CUENTAS_AGGREGATE "+row[0]+"="+",".join(row[1:]),flush=True)
print("QA_PLAN_CUENTAS_DB_WRITES=0",flush=True)
print("QA_PLAN_CUENTAS_OWNERSHIP_CERTIFICATION=NOT_CERTIFIED",flush=True)
print("QA_PLAN_CUENTAS_READONLY_EVIDENCE=PASS",flush=True)
