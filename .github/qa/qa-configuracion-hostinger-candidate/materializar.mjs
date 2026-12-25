import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=".github/qa/qa-configuracion-hostinger-candidate";
const m=JSON.parse(readFileSync(dir+'/manifest.json','utf8'));
if(process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim()!==m.base||m.base!=="86e31a3308a95c5c948015ccb54568e5e2b39c52")throw Error('QA parent no acreditado');
const expected=new Set(m.files),entries=new Map();
if(expected.size!==132||m.chunks.length!==9)throw Error('Inventario incorrecto');
for(const name of m.chunks){if(!/^candidate-\d+\.json$/.test(name))throw Error('Nombre de fragmento inválido');for(const [p,v] of Object.entries(JSON.parse(readFileSync(dir+'/'+name,'utf8')))){if(!expected.delete(p)||p.includes('..')||p.includes('\\')||!(/^(backend\/|frontend\/|ops\/|docs\/|scripts\/)/.test(p)||['CHANGELOG_AI.md','render.yaml'].includes(p))||typeof v!=='string')throw Error('Ruta fuera de alcance');entries.set(p,v);}}
if(expected.size||entries.size!==132)throw Error('Candidato incompleto');
const show=(p)=>execFileSync('git',['show','HEAD^:'+p],{encoding:'utf8',maxBuffer:4*1024*1024});
const previous=JSON.parse(show(dir+'/manifest.json')),old=new Map();
for(const name of previous.chunks)for(const [p,v] of Object.entries(JSON.parse(show(dir+'/'+name))))old.set(p,v);
const actualDelta=[...new Set([...entries.keys(),...old.keys()])].filter(p=>entries.get(p)!==old.get(p)).sort();
const allowedDelta=["frontend/e2e/qa-configuracion-tarjetas-aislamiento.spec.ts","frontend/src/app/features/configuracion/configuracion-confirmaciones.spec.ts","frontend/src/app/features/configuracion/configuracion-tenant-contexto.spec.ts","frontend/src/app/features/configuracion/configuracion.component.html","frontend/src/app/features/configuracion/configuracion.component.ts","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts","frontend/src/app/features/configuracion/respaldo-empresa-card.component.spec.ts","frontend/src/app/features/configuracion/respaldo-empresa-card.component.ts","frontend/src/app/features/configuracion/tienda-publicacion-card.component.spec.ts","frontend/src/app/features/configuracion/tienda-publicacion-card.component.ts"];
if(actualDelta.some(p=>!allowedDelta.includes(p))||actualDelta.length!==allowedDelta.length)throw Error('Delta causal diferente: '+JSON.stringify(actualDelta));
for(const [p,v] of entries){mkdirSync(dirname(p),{recursive:true});writeFileSync(p,v);}
console.log('CANDIDATO QA AISLADO: '+entries.size+' archivos; delta causal '+actualDelta.length+'; backend exacto conservado, solo pruebas UI e interfaces.');
