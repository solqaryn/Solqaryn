"""Recover only the retired fixtures from the exact QA lot 41 residual run."""
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import time
from pathlib import Path

spec = importlib.util.spec_from_file_location('qa41_residual', Path(__file__).with_name('qa-lote41-public-residual.py'))
res = importlib.util.module_from_spec(spec)
spec.loader.exec_module(res)
require = res.require
PRIOR = '32835ef77aa8e777384af397ddbffbcd40148f37'
RUN = '49420791632'
CHECKS = {'productos', 'ofertas', 'categorias', 'categoriaPoblada', 'filtroCategoria', 'categoriaVacia'}


def evidence(folder):
    b = json.loads((folder / 'qa41-residual.json').read_text())
    j = json.loads((folder / ('qa41-'+RUN+'.started.json')).read_text())
    require(b.get('sha') == PRIOR and b.get('lot') == 41 and b.get('browser') == 'PASS'
            and b.get('writes') == 0 and b.get('widths') == 16
            and b.get('checks') == dict.fromkeys(CHECKS, 'PASS'), 'Incomplete prior browser evidence')
    p, owner, cats = j['prefix'], j['owner'], j['categoryIds']
    require(re.fullmatch('QA41TEST'+RUN+r'[a-f0-9]{12}', p) is not None
            and type(owner) is int and owner > 0 and type(cats) is list
            and len(cats) == 2 and len(set(cats)) == 2
            and all(type(x) is int and x > 0 for x in cats)
            and not j.get('cleaned'), 'Invalid prior fixture journal')
    return p, owner, set(cats)


def ids_for(query, stage):
    vals = res.read(query, stage).splitlines()
    require(all(x.isdigit() and int(x) > 0 for x in vals), 'Invalid row IDs: '+stage)
    return {int(x) for x in vals}


def ids_sql(ids):
    require(bool(ids) and all(type(x) is int and x > 0 for x in ids), 'Invalid exclusion IDs')
    return ','.join(str(x) for x in sorted(ids))


def retired(prefix, owner, category_ids):
    result = {}
    for table, count, inactive in (('Categorias',2,'Activa=0 AND Eliminada=1'),
                                    ('Productos',2,'Activo=0 AND Eliminado=1 AND Cantidad=0'),
                                    ('Descuentos',1,'Activo=0 AND Eliminado=1')):
        pred = res.predicate(table, prefix, owner)
        rows = ids_for(f'SELECT Id FROM {table} WHERE {pred};', 'prior exact '+table)
        require(len(rows) == count and res.number(f'SELECT COUNT(*) FROM {table} WHERE {pred} AND {inactive};', 'prior retired '+table) == count,
                'Unexpected prior fixture state: '+table)
        result[table] = rows
    require(result['Categorias'] == category_ids, 'Category journal mismatch')
    products, discounts = ids_sql(result['Productos']), ids_sql(result['Descuentos'])
    pred = f'EmpresaId={owner} AND DescuentoId IN ({discounts}) AND ProductoId IN ({products})'
    result['DescuentoProductos'] = ids_for(f'SELECT Id FROM DescuentoProductos WHERE {pred};', 'prior promotion association')
    require(len(result['DescuentoProductos']) == 1, 'Unexpected prior association')
    return result


def preservation(owner, excluded):
    # All rows and columns of these four tables, across tenants, except the exact
    # independently verified IDs. Never emit row data or names in logs/artifacts.
    statements = ['START TRANSACTION WITH CONSISTENT SNAPSHOT;',
                  'SELECT Id,HEX(Nombre),Activa FROM Empresas ORDER BY Id;',
                  'SELECT Id,HEX(NombreComercial),HEX(NombreVisibleSistema),Activa FROM EmpresaConfiguraciones ORDER BY Id;']
    for table in ('Categorias','Productos','Descuentos','DescuentoProductos'):
        statements.append(f"SELECT 'QA41_{table}';")
        statements.append(f'SELECT * FROM {table} WHERE NOT (EmpresaId <=> {owner} AND Id IN ({ids_sql(excluded[table])})) ORDER BY Id;')
    statements.append('COMMIT;')
    return hashlib.sha256(res.read('\n'.join(statements), 'preservation fingerprint').encode()).hexdigest()


def guard_preflight():
    require(res.number("SELECT COUNT(*) FROM information_schema.ENGINES WHERE ENGINE='InnoDB' AND SUPPORT IN ('YES','DEFAULT');", 'InnoDB support') == 1, 'InnoDB unavailable')
    ddl = 'CREATE TEMPORARY TABLE qa41_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa41_guard VALUES(0);\n'
    require(res.sql(ddl+'SELECT COUNT(*) FROM qa41_guard;\nDROP TEMPORARY TABLE qa41_guard;', 'temporary InnoDB probe') == '1', 'Temporary guard unavailable')
    try:
        res.sql(ddl+'START TRANSACTION;\nINSERT INTO qa41_guard SELECT 0 WHERE EXISTS (SELECT 1);\nCOMMIT;', 'guard negative probe')
    except RuntimeError as exc:
        require('code=1062 state=23000' in str(exc), 'Guard did not reject duplicate safely')
    else:
        raise RuntimeError('Guard failed to reject a reference')
    print('QA_LOTE41_INNODB_GUARD=PASS', flush=True)


def stable_equivalent(head):
    prev, n = None, 0
    for _ in range(24):
        try:
            pair = res.deployed(head)
            n = n+1 if pair == prev else 1
            prev = pair
            if n == 3:
                return pair
        except (RuntimeError, subprocess.SubprocessError, OSError, ValueError):
            prev, n = None, 0
        time.sleep(10)
    raise RuntimeError('Stable equivalent QA deployment unavailable')


def main():
    res.caller()
    head = os.environ['GITHUB_SHA']
    require(re.fullmatch(r'[a-f0-9]{40}', head) is not None and res.git('rev-parse','HEAD') == head
            and res.git('rev-parse','HEAD^') == PRIOR and res.api('branches/qa')['commit']['sha'] == head, 'Exact recovery source')
    res.equivalent(res.SOURCE, head, ('backend','frontend',*res.GUARDS))
    temp = Path(os.environ['RUNNER_TEMP'])
    prefix, owner, cats = evidence(temp/'qa41-residual-source')
    res.db_identity()
    require(res.owner_id() == owner, 'Public owner changed')
    excluded = retired(prefix, owner, cats)
    guard_preflight()
    before = preservation(owner, excluded)
    result = {'lot':41,'head':head,'sourceCi':49401860864,'sourceLive':49415943252,
              'sourceResidual':int(RUN),'sourceArtifact':16824392668,'browser':'PASS',
              'checks':dict.fromkeys(CHECKS,'PASS'),'widths':16,'browserWrites':0,
              'priorPreInsertFingerprint':'NOT_PERSISTED','cleanup':'PENDING','result':'FAIL'}
    path = temp/'qa41-cleanup-result.json'
    def save(): path.write_text(json.dumps(result,indent=2,sort_keys=True))
    save()
    require(res.api('branches/qa')['commit']['sha'] == head and res.owner_id() == owner, 'QA identity changed before cleanup')
    require(res.cleanup(prefix, owner) == cats, 'Cleanup category identity')
    for table, row_ids in excluded.items():
        require(res.number(f'SELECT COUNT(*) FROM {table} WHERE Id IN ({ids_sql(row_ids)});', 'exact ID absence') == 0, 'Fixture row remains: '+table)
    require(preservation(owner, excluded) == before and res.owner_id() == owner, 'Non-fixture data changed during recovery')
    result.update(cleanup='PASS',rowsRemoved=sum(map(len,excluded.values())),nonFixtureFingerprint=before,
                  nonFixturePreservationDuringRecovery='PASS')
    save()
    print('QA_LOTE41_RECOVERY_DB_PRESERVATION=PASS rows=6',flush=True)
    pair = stable_equivalent(head)
    res.verify_public_absence(cats,prefix)
    for base in (res.BACKEND,res.PROXY):
        require(res.products(base,prefix,True)['totalCount'] == 0, 'Offer cache residue')
    require(res.deployed(head) == pair and preservation(owner,excluded) == before and res.owner_id() == owner, 'Final identity/preservation changed')
    result.update(backend=pair[0],frontend=pair[1],publicAbsence='PASS',stable='PASS',result='PASS')
    save()
    print('QA_LOTE41_RECOVERY_CLEANUP=PASS',flush=True)


if __name__ == '__main__':
    main()
