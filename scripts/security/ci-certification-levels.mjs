import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

// Existing, independently dispatched and verified integration workflows.
// Pins are Git blobs, not just names; changes to a workflow require re-review.
const specs = [
  ['c0401-jwt','v22-c04-01-m03-03-jwt-mysql84-http.yml','846e97bb7577259002e34f45186248dc0d5cb62b','C04-01.M03.03 - real signed JWT HTTP MySQL 8.4',['C0401M0303SignedJwtMysql84HttpIntegrationTests']],
  ['c0402-jwt','v22-c04-02-m03-03-jwt-mysql84-http.yml','4a3dc8a2274374b237c1d8261b4521fe385c68e9','C04-02.M03.03 - real signed JWT HTTP MySQL 8.4',['C0402M0303SignedJwtMysql84HttpIntegrationTests']],
  ['c0601-jwt','v22-c06-01-m03-03-jwt-mysql84-http.yml','8c3f31a3de28b4a74baf951e8aae3525b93a73ff','C06-01.M03.03 - real signed JWT HTTP MySQL 8.4',['C0601M0303SignedJwtMysql84HttpIntegrationTests']],
  ['c0701-jwt','v22-c07-01-m03-03-jwt-mysql84-http.yml','04501c7fb8950103a21a74f1e1e8a4340e6ca7c3','C07-01.M03.03 - real signed JWT HTTP MySQL 8.4',['C0701M0303SignedJwtMysql84HttpIntegrationTests']],
  ['c0401-snapshot','v22-c04-01-m03-04-isolated-mysql84.yml','944638d2abc444f08739f2450fa5816228b13526','C04-01.M03.04 - MySQL 8.4 isolated versioned read and rollback',['C0401M0304IsolatedMySqlSnapshotTests']],
  ['c0402-snapshot','v22-c04-02-m03-04-isolated-mysql84.yml','7e8a96ecf1b5263570bcd1a9d0e5ecf8c3b3dbb7','C04-02.M03.04 - isolated real MySQL 8.4 snapshot and negatives',['C0402M0304IsolatedMySqlContractSnapshotTests']],
  ['c0601-snapshot','v22-c06-01-m03-04-isolated-mysql84.yml','fa54f67eb6c9c1330716b0c82b8435b5d6b0cf7e','C06-01.M03.04 - real MySQL 8.4 isolated draft and tenant negatives',['C0601M0304IsolatedLandingMysqlTests']],
  ['c0701-snapshot','v22-c07-01-m03-04-isolated-mysql84.yml','969a741bee05069a97ad1a002f893c81878e405f','C07-01.M03.04 - real isolated MySQL 8.4 product ownership rollback',['C0701M0304IsolatedMySqlResourceReaderTests']],
  ['c0701-persistence','v22-c07-01-m05-03-mysql84-acceptance.yml','9e099b9d13afb3227a12c751b2ebb4a3e900c408','C07-01.M05.03 - real MySQL 8.4 tenant A B rollback',['C0701M0503CatalogPersistenceAcceptanceTests']],
  ['c0402-audit','v23-c04-02-m03-06-durable-audit-mysql84.yml','573783235373785a8490e4d45b8e4614b6ae2537','C04-02.M03.06 - durable MySQL 8.4 positive and negatives',['C0402M0306DurableAuditMysql84Tests','C0402M0306SignedJwtAuditMysql84HttpIntegrationTests']],
  ['c0401-persistence','v22-c04-01-m05-03-mysql84-persistence.yml','5a311a005831d1985a41840a5f89fe44033dc02e','C04-01.M05.03 - physical MySQL 8.4 tenant rollback and revocation',['C0401M0503Mysql84PlanPersistenceTests']],
];
const routes = Object.fromEntries(specs.map(([id,file,blob,job,classes])=>[id,{file,blob,job,paths:classes.map(c=>'backend/tests/Solqaryn.Tests/Integration/'+c+'.cs')} ]));
const isolated = {
  'backend/src/Infrastructure/AutomationV5/C0401IsolatedMySqlSnapshotSource.cs': ['C0401IsolatedMySqlSnapshotSource',['c0401-snapshot']],
  'backend/src/Infrastructure/AutomationV5/C0701IsolatedMySqlResourceReader.cs': ['C0701IsolatedMySqlResourceReader',['c0701-snapshot','c0701-persistence']],
};
const full = () => ({level:'3', routes:[], runMysql:true});
const wfPath = id => '.github/workflows/'+routes[id].file;
const sha40 = /^[a-f0-9]{40}$/;
const protectedDoc = /^(?:AGENTS\.md|docs\/(?:PROJECT_SCOPE_LOCK|AUTOMATION_STATUS|AUTOMATION_AUTHORITY|GITHUB_ACCOUNT_ROLES|PRODUCTION_READINESS_CONTRACT|PERFORMANCE_BENCHMARK_CONTRACT|CI_IMPACT_ROUTING)\.md)$/;
const neutral = p => p==='CHANGELOG_AI.md'||(p.startsWith('docs/')&&p.endsWith('.md')&&!protectedDoc.test(p));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');

export function classifyLevels(changes, c, legacyNeedsMysql) {
  if (!Array.isArray(changes)||!changes.length||changes.length>200||!['push','pull_request'].includes(c.event)||changes.some(x=>!x||!['A','M'].includes(x.status)||typeof x.path!=='string'||!x.path||x.path.includes('..')||x.path.includes('\\')||x.path.includes('\0')||protectedDoc.test(x.path))) return full();
  const paths=changes.map(x=>x.path);
  if(new Set(paths).size!==paths.length) return full();
  const ids=new Set(); let mapped=false, valid=c.event==='push'&&c.ref==='refs/heads/dev';
  for(const x of changes){
    const p=x.path;if(neutral(p))continue;
    const source=isolated[p], matches=Object.keys(routes).filter(id=>routes[id].paths.includes(p));
    if(!source&&!matches.length){valid=false;continue;}
    mapped=true;if(x.status!=='M'){valid=false;continue;}
    if(source){
      const [symbol, required]=source;required.forEach(id=>ids.add(id));
      try{
        const expected=[p,...required.flatMap(id=>routes[id].paths)].sort();
        const same=refs=>Array.isArray(refs)&&JSON.stringify([...new Set(refs)].sort())===JSON.stringify(expected);
        const old=c.readBase(p), next=c.readHead(p), code=strip(next);
        const imports=s=>[...s.matchAll(/^\s*using\s+[^;]+;/gm)].map(m=>m[0].trim()).sort().join('\n');
        // Isolated readers only: no shared consumer, import change or potential write.
        if(!same(c.references(c.base,symbol))||!same(c.references(c.head,symbol))||imports(old)!==imports(next)||!code.includes('public sealed class '+symbol+'(')||!code.includes('SELECT ')||!code.includes('RollbackAsync')||/\b(?:INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE|REPLACE|CALL|GRANT|REVOKE|ExecuteNonQuery\w*|SaveChanges\w*|CommitAsync|AppDbContext|HttpClient|Process|Assembly|Reflection|Activator|DllImport|unsafe|dynamic)\b/i.test(code))valid=false;
      }catch{valid=false;}
    }
    for(const id of matches){ids.add(id);try{
      const code=strip(c.readHead(p)), name=p.split('/').at(-1).slice(0,-3);
      if(!code.includes('class '+name)||!/\[\s*Trait\s*\(\s*"Category"\s*,\s*"Integration"\s*\)/.test(code)||/\[\s*assembly\s*:|\b(?:CollectionDefinition|ModuleInitializer)\b|^\s*global\s+using/m.test(code))valid=false;
    }catch{valid=false;}}
  }
  if(mapped){
    if(!valid||!ids.size)return full();
    try{if([...ids].some(id=>c.blob(wfPath(id))!==routes[id].blob))return full();}catch{return full();}
    return {level:'2',routes:[...ids].sort(),runMysql:false};
  }
  return legacyNeedsMysql(paths,c.readHead)?full():{level:'1',routes:[],runMysql:false};
}

const git=args=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4*1024*1024});
export function exactImpact(legacyNeedsMysql){
  const base=process.env.CI_BASE_SHA||'',head=process.env.CI_HEAD_SHA||'',event=process.env.GITHUB_EVENT_NAME||'',ref=process.env.GITHUB_REF||'';
  if(!sha40.test(head))throw Error('CI_IMPACT_INVALID_HEAD');
  if(event==='push'&&git(['rev-parse','HEAD']).trim()!==head)throw Error('CI_IMPACT_CHECKOUT_SHA_MISMATCH');
  if(!sha40.test(base)||/^0+$/.test(base))return {...full(),count:0};
  const fields=git(['diff','--name-status','--no-renames','-z',base,head]).split('\0');
  if(fields.at(-1)==='')fields.pop();if(fields.length%2)throw Error('CI_IMPACT_DIFF_FORMAT_INVALID');
  const changes=[];for(let i=0;i<fields.length;i+=2)changes.push({status:fields[i],path:fields[i+1]});
  const references=(revision,symbol)=>{
    let output;try{output=git(['grep','-l','-F','-e',symbol,revision,'--','backend']);}catch(e){if(e.status===1)return [];throw e;}
    const prefix=revision+':';return output.trim().split('\n').filter(Boolean).map(l=>{if(!l.startsWith(prefix))throw Error('CI_IMPACT_REF_FORMAT');return l.slice(prefix.length);});
  };
  const result=classifyLevels(changes,{event,ref,base,head,readHead:p=>git(['show',head+':'+p]),readBase:p=>git(['show',base+':'+p]),blob:p=>git(['rev-parse',head+':'+p]).trim(),references},legacyNeedsMysql);
  return {...result,count:changes.length};
}

function runEvidence(runs,id,head){
  if(!Array.isArray(runs)||!Object.hasOwn(routes,id))throw Error('CI_DIRECTED_INVALID_RUNS');
  const matches=runs.filter(r=>r.head_sha===head&&r.event==='push'&&r.head_branch==='dev'&&r.repository?.full_name==='solqaryn/Solqaryn'&&r.head_repository?.full_name==='solqaryn/Solqaryn'&&String(r.path||'').split('@')[0]===wfPath(id));
  if(!matches.length)return null;if(matches.length!==1)throw Error('CI_DIRECTED_AMBIGUOUS_RUN:'+id);
  const r=matches[0];if(!Number.isSafeInteger(r.id)||r.id<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0)throw Error('CI_DIRECTED_INVALID_RUN_ID');
  if(r.status!=='completed')return null;if(r.conclusion!=='success')throw Error('CI_DIRECTED_RUN_NOT_GREEN:'+id+':'+r.conclusion);return r;
}
function jobEvidence(jobs,id,head){
  if(!Array.isArray(jobs))throw Error('CI_DIRECTED_INVALID_JOBS');
  const m=jobs.filter(j=>j.name===routes[id].job&&j.head_sha===head);
  if(m.length!==1||m[0].status!=='completed'||m[0].conclusion!=='success'||!Number.isSafeInteger(m[0].id)||m[0].id<=0)throw Error('CI_DIRECTED_JOB_NOT_GREEN:'+id);
  return m[0];
}
export async function verifyDirected(legacyNeedsMysql){
  const plan=exactImpact(legacyNeedsMysql),head=process.env.CI_HEAD_SHA;
  if(process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||plan.level!=='2'||process.env.CI_DIRECTED_ROUTES!==JSON.stringify(plan.routes)||!process.env.GH_TOKEN)throw Error('CI_DIRECTED_PLAN_MISMATCH');
  const get=async suffix=>{
    const r=await fetch('https://api.github.com/repos/solqaryn/Solqaryn'+suffix,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000),redirect:'error'});
    if(!r.ok)throw Error('CI_DIRECTED_API_HTTP_'+r.status);const json=await r.json();if(!Number.isInteger(json.total_count)||json.total_count>100)throw Error('CI_DIRECTED_UNBOUNDED');return json;
  };
  const pending=new Set(plan.routes),deadline=Date.now()+30*60*1000;
  while(pending.size&&Date.now()<deadline){
    for(const id of [...pending]){
      const data=await get('/actions/workflows/'+encodeURIComponent(routes[id].file)+'/runs?head_sha='+head+'&event=push&branch=dev&per_page=100');
      const run=runEvidence(data.workflow_runs,id,head);if(!run)continue;
      const result=await get('/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
      const job=jobEvidence(result.jobs,id,head);
      console.log('CI_DIRECTED_PASS route='+id+' sha='+head+' run='+run.id+' job='+job.id);pending.delete(id);
    }
    if(pending.size)await new Promise(resolve=>setTimeout(resolve,15000));
  }
  if(pending.size)throw Error('CI_DIRECTED_EVIDENCE_PENDING:'+ [...pending].join(','));
  console.log('CI_CERTIFICATION_LEVEL_2=PASS');
}

export function selfTestLevels(){
  const head='a'.repeat(40),base='b'.repeat(40),id='c0401-jwt',p=routes[id].paths[0];
  const legacy=paths=>paths.some(x=>!neutral(x)&&!x.startsWith('frontend/'));
  const c={event:'push',ref:'refs/heads/dev',base,head,readHead:x=>'[Trait("Category", "Integration")] public class '+x.split('/').at(-1).slice(0,-3)+' {}',readBase:()=>'',blob:path=>Object.values(routes).find(r=>'.github/workflows/'+r.file===path)?.blob,references:()=>[]};
  const m=path=>({status:'M',path});let count=0;
  const check=(level,changes,overrides={})=>{const actual=classifyLevels(changes,{...c,...overrides},legacy);assert.equal(actual.level,level);assert.equal(actual.runMysql,level==='3');count++;return actual;};
  check('1',[m('frontend/src/app/app.component.ts')]);check('1',[m('docs/a.md')]);check('2',[m(p),m('CHANGELOG_AI.md')]);check('2',[m(p),m(routes['c0402-snapshot'].paths[0])]);
  check('3',[m('backend/tests/Solqaryn.Tests/Integration/Unknown.cs')]);check('3',[m(p),m('backend/src/API/Middleware/UnscopedCommercialTenantGuardMiddleware.cs')]);check('3',[m('backend/src/Infrastructure.Migrations/NewMigration.cs')]);
  check('3',[m(p),m(wfPath(id))]);check('3',[m(p)],{blob:()=>head});check('3',[m(p)],{event:'workflow_dispatch'});check('3',[m(p)],{event:'schedule'});check('3',[m(p)],{event:'pull_request'});
  check('3',[{status:'D',path:p}]);check('3',[{status:'T',path:p}]);check('3',[{status:'A',path:p}]);check('3',[m(p)],{readHead:()=> '[assembly: Foo]'});check('3',[m(p),m('docs/PROJECT_SCOPE_LOCK.md')]);check('3',[m(p),m('frontend/src/app/app.component.ts')]);
  const source=Object.keys(isolated)[0],[symbol,required]=isolated[source];const adapter='public sealed class '+symbol+'(object x) { string q="SELECT 1"; void RollbackAsync() {} }';const refs=[source,...required.flatMap(r=>routes[r].paths)];const local={readHead:()=>adapter,readBase:()=>adapter,references:()=>refs};
  check('2',[m(source)],local);check('3',[m(source)],{...local,references:()=>[...refs,'backend/src/API/Program.cs']});check('3',[m(source)],{...local,readHead:()=>adapter+' string sql="DELETE FROM T";'});check('3',[m(source)],{...local,readHead:()=> 'using System.Net;'+adapter});
  const run={head_sha:head,event:'push',head_branch:'dev',repository:{full_name:'solqaryn/Solqaryn'},head_repository:{full_name:'solqaryn/Solqaryn'},path:wfPath(id),id:1,run_attempt:1,status:'completed',conclusion:'success'};
  const job={head_sha:head,name:routes[id].job,id:2,status:'completed',conclusion:'success'};
  assert.equal(runEvidence([run],id,head),run);assert.equal(jobEvidence([job],id,head),job);assert.equal(runEvidence([{...run,head_sha:base}],id,head),null);assert.equal(runEvidence([{...run,status:'in_progress'}],id,head),null);assert.equal(runEvidence([{...run,head_repository:{full_name:'foreign/repo'}}],id,head),null);
  for(const bad of ['failure','cancelled','skipped','timed_out']){assert.throws(()=>runEvidence([{...run,conclusion:bad}],id,head));assert.throws(()=>jobEvidence([{...job,conclusion:bad}],id,head));}
  assert.throws(()=>jobEvidence([{...job,head_sha:base}],id,head));assert.throws(()=>runEvidence([run,run],id,head));assert.throws(()=>jobEvidence([job,job],id,head));
  console.log('CI_CERTIFICATION_LEVELS_SELF_TEST=PASS ('+(count+16)+' assertions/cases)');
}
