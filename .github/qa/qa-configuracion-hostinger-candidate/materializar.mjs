import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=".github/qa/qa-configuracion-hostinger-candidate";
const m=JSON.parse(readFileSync(dir+'/manifest.json','utf8'));
if(process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim()!==m.base||m.base!=="4bd1642d19e7184eafd7fa3ff763897aca707cb4") throw Error('QA parent no acreditado');
const expected=new Set(m.files),entries=new Map();
if(expected.size!==130||m.chunks.length!==8)throw Error('Inventario incorrecto');
for(const name of m.chunks){if(!/^candidate-\d+\.json$/.test(name))throw Error('Nombre de fragmento inválido');for(const [p,v] of Object.entries(JSON.parse(readFileSync(dir+'/'+name,'utf8')))){if(!expected.delete(p)||p.includes('..')||p.includes('\\')||!(/^(backend\/|frontend\/|ops\/|docs\/|scripts\/)/.test(p)||['CHANGELOG_AI.md','render.yaml'].includes(p))||typeof v!=='string')throw Error('Path fuera de alcance');entries.set(p,v);}}
if(expected.size||entries.size!==130)throw Error('Candidato incompleto');
for(const [p,v] of entries){mkdirSync(dirname(p),{recursive:true});writeFileSync(p,v);}
console.log('CANDIDATO QA AISLADO: '+entries.size+' archivos; no modifica rama ejecutable, no despliegue, no base activa.');
