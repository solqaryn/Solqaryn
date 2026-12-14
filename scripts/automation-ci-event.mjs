import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
const workflowNames=["SOLQARYN Project Scope Lock","SOLQARYN - CI permanente del ERP","DEV - Compilación y pruebas","SOLQARYN - Calidad y contratos del ERP","Priority 3 - ERP security and isolated restore","SOLQARYN - Prueba comercial dirigida","DEV - aceptación funcional integral","ERP-N0.1 - Certificación ProductoVariante"];
// Public GitHub run metadata only. No Sheets data, credentials, state transitions or wake-up.
export function normalizeCompletedRun(event,run){
  const repo="solqaryn/Solqaryn";
  const trusted=x=>x?.repository?.full_name===repo&&x?.head_repository?.full_name===repo&&x?.head_branch==="dev"&&["push","workflow_dispatch"].includes(x?.event)&&x.status==="completed"&&workflowNames.includes(x.name)&&Number.isSafeInteger(x.id)&&x.id>0&&Number.isSafeInteger(x.run_attempt)&&x.run_attempt>0&&/^[a-f0-9]{40}$/.test(x.head_sha||"")&&["success","failure","cancelled","skipped","timed_out","action_required","neutral","stale","startup_failure"].includes(x.conclusion);
  if(event?.repository?.full_name!==repo||event.action!=="completed"||!trusted(event.workflow_run)||!trusted(run))throw Error("UNTRUSTED_CI_EVENT");
  const e=event.workflow_run;for(const k of ["id","run_attempt","head_sha","conclusion","name","event"])if(e[k]!==run[k])throw Error("CI_EVENT_CHANGED");
  return {schema:1,eventId:`${run.id}:${run.run_attempt}:${run.head_sha}`,repository:repo,branch:"dev",runId:run.id,attempt:run.run_attempt,sha:run.head_sha,workflow:run.name,conclusion:run.conclusion,action:run.conclusion==="success"?"REVIEW_CAUSAL_EVIDENCE":"INVESTIGATE_OR_REPAIR",url:`https://github.com/${repo}/actions/runs/${run.id}`,canMarkListo:false,canWakeTask:false};
}
function selfTest(){
 const run={id:123,run_attempt:1,head_sha:'a'.repeat(40),head_branch:'dev',repository:{full_name:'solqaryn/Solqaryn'},head_repository:{full_name:'solqaryn/Solqaryn'},event:'push',name:workflowNames[0],status:'completed',conclusion:'success'};
 const e={action:'completed',repository:run.repository,workflow_run:run};
 assert.equal(normalizeCompletedRun(e,run).action,'REVIEW_CAUSAL_EVIDENCE');assert.equal(normalizeCompletedRun(e,run).canMarkListo,false);assert.equal(normalizeCompletedRun(e,run).canWakeTask,false);
 const bad={...run,conclusion:'failure'};assert.equal(normalizeCompletedRun({...e,workflow_run:bad},bad).action,'INVESTIGATE_OR_REPAIR');
 for(const mutant of [{head_branch:'qa'},{head_repository:{full_name:'fork/repo'}},{event:'pull_request'},{run_attempt:2},{head_sha:'b'.repeat(40)},{conclusion:'skipped'},{name:'unknown'}])assert.throws(()=>normalizeCompletedRun(e,{...run,...mutant}));
 console.log('DEV_CI_EVENT_SELF_TEST=PASS');
}
async function main(){
 if(process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_EVENT_NAME!=='workflow_run')throw Error('WRONG_PROJECT_SCOPE');
 const e=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));const id=e.workflow_run?.id;
 if(!Number.isSafeInteger(id)||id<1||!process.env.GH_TOKEN)throw Error('INVALID_EVENT_CONTEXT');
 const r=await fetch('https://api.github.com/repos/solqaryn/Solqaryn/actions/runs/'+id,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('GITHUB_READBACK_'+r.status);
 const receipt=normalizeCompletedRun(e,await r.json());mkdirSync('ci-event-receipt',{recursive:true});writeFileSync('ci-event-receipt/event.json',JSON.stringify(receipt,null,2)+'\n');
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### DEV CI event receipt\n'+receipt.eventId+' — '+receipt.action+'\n'+receipt.url+'\nNo authorization to certify or wake a Task.\n');
 console.log('DEV_CI_EVENT_RECEIPT='+receipt.eventId+' '+receipt.action);
}
if(process.argv.includes('--self-test'))selfTest();else await main();
