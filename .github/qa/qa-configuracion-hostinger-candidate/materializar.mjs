import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=".github/qa/qa-configuracion-hostinger-candidate";
const m=JSON.parse(readFileSync(dir+'/manifest.json','utf8'));
if(process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim()!==m.base||m.base!=="9110097dd5cddbb04bc6f34c9b3ecb21f39af37f")throw Error('QA parent no acreditado');
const expected=new Set(m.files),entries=new Map();
if(expected.size!==131||m.chunks.length!==8)throw Error('Inventario incorrecto');
for(const name of m.chunks){if(!/^candidate-\d+\.json$/.test(name))throw Error('Nombre de fragmento inválido');for(const [p,v] of Object.entries(JSON.parse(readFileSync(dir+'/'+name,'utf8')))){if(!expected.delete(p)||p.includes('..')||p.includes('\\')||!(/^(backend\/|frontend\/|ops\/|docs\/|scripts\/)/.test(p)||['CHANGELOG_AI.md','render.yaml'].includes(p))||typeof v!=='string')throw Error('Ruta fuera de alcance');entries.set(p,v);}}
if(expected.size||entries.size!==131)throw Error('Candidato incompleto');
const show=(p)=>execFileSync('git',['show','HEAD^:'+p],{encoding:'utf8',maxBuffer:4*1024*1024});
const previous=JSON.parse(show(dir+'/manifest.json')),old=new Map();
for(const name of previous.chunks)for(const [p,v] of Object.entries(JSON.parse(show(dir+'/'+name))))old.set(p,v);
const actualDelta=[...new Set([...entries.keys(),...old.keys()])].filter(p=>entries.get(p)!==old.get(p)).sort();
const allowedDelta=["backend/ops/tenant-backup-manifest.qa.json","backend/src/Application/Services/EmpresaConfiguracionService.cs","backend/src/Infrastructure/Services/TenantBackupWorker.cs","backend/tests/Solqaryn.Tests/Application/TenantBackupContractTests.cs","backend/tests/Solqaryn.Tests/Application/TenantBackupSnapshotIsolationMySqlTests.cs","backend/tests/Solqaryn.Tests/QaIdentidadVisualEmpresaTests.cs","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/empresa-administracion-card.component.ts"];
if(actualDelta.some(p=>!allowedDelta.includes(p))||actualDelta.length!==allowedDelta.length)throw Error('Delta causal diferente: '+JSON.stringify(actualDelta));
for(const [p,v] of entries){mkdirSync(dirname(p),{recursive:true});writeFileSync(p,v);}
console.log('CANDIDATO QA AISLADO: '+entries.size+' archivos; delta causal '+actualDelta.length+'; 15 Node + 62 pruebas frontend anteriores, solo se recupera componente afectado y compilacion.');
