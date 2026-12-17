import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const env=process.env;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Línea base de textos');
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert(head===env.GITHUB_SHA);
const files=execFileSync('git',['ls-files','-z','--','frontend/src','backend/src/API/Controllers','backend/src/Application'],{encoding:'utf8',maxBuffer:8*1024*1024}).split('\0').filter(p=>/\.(?:html|ts|json|arb|xlf|resx|cs)$/i.test(p)&&!/\.(?:spec|test)\.[^.]+$/i.test(p));
const strict=new TextDecoder('utf-8',{fatal:true});
const garbled=/\uFFFD|[ÃÂ][\u0080-\u00BF]|\u00E2(?:\u20AC|[\u0080-\u00BF])[\u0080-\u00FF\u2018-\u203A\u20AC]|\u00EF\u00BB\u00BF/;
assert(garbled.test('Espa\u00c3\u00b1ol')&&garbled.test('\uFFFD')&&!garbled.test('Compañía, emisión, devolución, año.'));
assert.throws(()=>strict.decode(Uint8Array.of(0xc3,0x28)),TypeError);
const manifest='docs/evidencias/QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md';
const routes=Array.from(strict.decode(readFileSync(manifest)).matchAll(/^\| \x60(\/[^\x60]*)\x60 \|/gm),m=>m[1]);
assert.equal(routes.length,150);assert.equal(new Set(routes).size,150);
const cues=[
 ['terminologia_revisar_clave',/\b(?:checkout|dashboard|stock|SKU|batch|tenant|fallback|snapshot|email)\b/i],
 ['posible_texto_ingles',/\b(?:Loading|Something went wrong|No results|Save changes|Delete item|Cancel order|Access denied|Required field)\b/i],
 ['diagnostico_tecnico_en_mensaje',/\b(?:stack trace|Unhandled exception|NullReferenceException|HttpErrorResponse|Internal Server Error)\b/i]
];
const proof={head,mode:'ESTATICA_SIN_DATOS_DE_NEGOCIO',routes:routes.map(route=>({route,languageReview:'PENDIENTE'})),files:files.length,invalidUtf8:[],mojibake:[],candidates:[],textSurfaces:{html:0,frontendTs:0,backend:0,resources:0},writes:0};
for(const path of files){
 let src;try{src=strict.decode(readFileSync(path));}catch{proof.invalidUtf8.push(path);continue;}
 const kind=path.startsWith('backend/')?'backend':path.endsWith('.html')?'html':path.endsWith('.ts')?'frontendTs':'resources';
 proof.textSurfaces[kind]++;
 for(const [i,line] of src.split(/\r?\n/u).entries()){
  if(garbled.test(line))proof.mojibake.push({path,line:i+1});
  // Discovery only: avoid classifying identifiers, API paths or markup tokens as user-visible prose.
  const authored=kind==='html'?Array.from(line.matchAll(/>([^<>{}]+)<|(?:aria-label|title|placeholder)="([^"]+)"/gu),x=>x[1]??x[2]).join(' '):
    Array.from(line.matchAll(/(['"])([^'"]{5,})\1/gu),x=>x[2]).filter(t=>/\s/u.test(t)&&!/https?:\/\/|^\/api\/|;\s|^\.\//u.test(t)).join(' ');
  if(authored)for(const [label,re] of cues)if(re.test(authored))proof.candidates.push({path,line:i+1,label});
 }
}
assert(files.length>0&&proof.textSurfaces.html>0&&proof.textSurfaces.backend>0);
writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui04-baseline.json'),JSON.stringify(proof,null,2)+'\n');
console.log('QAUI04_BASELINE '+JSON.stringify({routes:routes.length,files:files.length,invalidUtf8:proof.invalidUtf8.length,mojibake:proof.mojibake.length,candidates:proof.candidates.length,writes:0,textSurfaces:proof.textSurfaces}));
for(const x of proof.mojibake.slice(0,20))console.log('QAUI04_ENCODING_CANDIDATE '+JSON.stringify(x));
for(const x of proof.candidates.filter(x=>x.label!=='terminologia_revisar_clave').slice(0,30))console.log('QAUI04_EDITORIAL_CANDIDATE '+JSON.stringify(x));
assert.equal(proof.invalidUtf8.length,0,'Hay archivos de texto que no son UTF-8 válido.');
console.log('QAUI04_BASELINE_INVENTORY=PASS');
