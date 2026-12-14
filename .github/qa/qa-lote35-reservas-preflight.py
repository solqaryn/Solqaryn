"""QA-only, read-only EXPLAIN of the reservation reconciliation contract."""
import json
import os
from pathlib import Path
import re
import subprocess
from qa_lote35_reservas_verify import preflight as preflight35
from qa_lote36_trazabilidad_verify import preflight as preflight36


def require(ok, label):
    if not ok:
        raise RuntimeError(label)


def main():
    expected = {
        'CI': 'true', 'GITHUB_REPOSITORY': 'solqaryn/Solqaryn',
        'GITHUB_REF': 'refs/heads/qa', 'GITHUB_EVENT_NAME': 'push',
        'GITHUB_WORKFLOW': 'QA - Lote 35 reservas SQL preflight',
        'DB_NAME': 'solqaryn_qa', 'DB_USER': 'solqaryn_qa_user',
        'DB_HOST': 'solqaryn-mysql-solqaryn.h.aivencloud.com', 'DB_PORT': '14402',
    }
    require(all(os.environ.get(k) == v for k,v in expected.items()), 'QA scope / database binding mismatch')
    require(bool(os.environ.get('DB_PASSWORD')), 'QA database credential missing')
    sha = os.environ.get('GITHUB_SHA','')
    require(re.fullmatch(r'[a-f0-9]{40}',sha) is not None, 'Invalid SHA')
    require(subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==sha,'Checkout SHA mismatch')
    args = ['mysql','--protocol=TCP','--default-character-set=utf8mb4','--connect-timeout=12','--ssl-mode=REQUIRED','-h',expected['DB_HOST'],'-P',expected['DB_PORT'],'-u',expected['DB_USER'],expected['DB_NAME'],'--batch','--skip-column-names','--raw']
    env = {**os.environ,'MYSQL_PWD':os.environ['DB_PASSWORD']}
    env.pop('DB_PASSWORD',None)
    identity = "SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);"
    version = 'SELECT VERSION();'
    topology = "SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'));"
    results = {}
    def sql(statement,stage):
        require(statement in (identity,version,topology) or (statement.startswith('EXPLAIN SELECT ') and statement.count(';')==1 and statement.endswith(';')), 'Read-only allowlist')
        r=subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
        if r.returncode:
            code=re.search(r'\bERROR ([0-9]{4}) \(([A-Z0-9]{5})\)',r.stderr)
            raise RuntimeError('SQL stage failed: '+stage+(' code='+code.group(1)+' state='+code.group(2) if code else ' code=unavailable'))
        if stage.startswith('preflight '):
            results[stage.removeprefix('preflight ')]=bool(r.stdout.strip())
        return r.stdout.strip()
    require(sql(identity,'identity').split('\t')==[expected['DB_NAME'],expected['DB_USER']], 'QA database identity mismatch')
    require(sql(version,'version').split('-')[0]=='8.4.11','MySQL version mismatch')
    require(sql(topology,'topology')=='142:121:1','Exact V12 schema mismatch')
    for lot,checks,count,filename in (
        (35,preflight35,13,'qa-lote35-reservas-preflight.json'),
        (36,preflight36,11,'qa-lote36-trazabilidad-preflight.json'),
    ):
        results.clear()
        checks(sql)
        require(len(results)==count and all(results.values()),'Incomplete EXPLAIN results for lot '+str(lot))
        evidence={'sha':sha,'scope':'qa','read_only':True,'live_certification':False,'lot':lot,'explain':results}
        Path(os.environ['RUNNER_TEMP'],filename).write_text(json.dumps(evidence,indent=2)+'\n',encoding='utf-8')
        print(f'QA_LOTE{lot}_SQL_PREFLIGHT=PASS checks={count} read_only=true live_certification=false')


if __name__=='__main__':
    main()
