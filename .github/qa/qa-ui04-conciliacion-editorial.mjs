import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const env=process.env;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==="QA-UI-04 Conciliación editorial");
const pin='5a5bfcd7849ed17c2aca18b671604e1151ac93f4';
const git=(args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
assert(git(['rev-parse','HEAD']).trim()===env.GITHUB_SHA);
const routes=text=>Array.from(text.matchAll(/^\| \x60(\/[^\x60]*)\x60 \|/gm),m=>m[1]);
const table=readFileSync("docs/evidencias/QA_UI_04_CONCILIACION_150_RUTAS_2026-12-17.md",'utf8'),manifest=readFileSync('docs/evidencias/QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md','utf8');
assert.deepEqual(routes(table),routes(manifest));
assert.equal(new Set(routes(table)).size,150);
assert.equal((table.match(/\| \[Medido\]/g)||[]).length,298);
assert.equal((table.match(/\| \[Redirección\]/g)||[]).length,2);
const known=new Set(["frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts:83","frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts:33","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts:59","frontend/src/app/features/configuracion/email-empresarial-card.component.ts:72","frontend/src/app/features/configuracion/email-empresarial-card.component.ts:203","frontend/src/app/features/configuracion/email-empresarial-card.component.ts:205","frontend/src/app/features/configuracion/empresa-administracion-card.component.ts:52","frontend/src/app/features/configuracion/empresa-administracion-card.component.ts:68","frontend/src/app/features/configuracion/empresa-configuracion-plantillas-tenant-card.component.ts:39","frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts:28","frontend/src/app/features/configuracion/secuencia-documento-card.component.ts:63","frontend/src/app/features/configuracion/secuencia-documento-card.component.ts:85","frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts:53","frontend/src/app/features/configuracion/whatsapp-business-card.component.ts:96","frontend/src/app/features/cotizaciones/cotizaciones.components.ts:30","frontend/src/app/features/cotizaciones/cotizaciones.components.ts:281","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts:25","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts:55","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts:82","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts:118","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts:121","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts:203","frontend/src/app/features/inventario/costeo-inventario.component.ts:54","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts:27","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts:234","frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts:47","frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts:118","frontend/src/app/features/preparaciones-pedido-venta/preparaciones-pedido-venta.component.ts:42","frontend/src/app/features/productos/trazabilidad-variante-panel.component.ts:45","frontend/src/app/features/reportes-inventario/kardex/kardex.component.ts:5"]);
const files=git(['ls-tree','-r','--name-only','-z',pin,'--','frontend/src','backend/src/API/Controllers','backend/src/Application']).split('\0').filter(p=>/\.(?:html|ts|json|arb|xlf|resx|cs)$/i.test(p)&&!/\.(?:spec|test)\.[^.]+$/i.test(p));
const cues=[
 ['terminologia_revisar_clave',/\b(?:checkout|dashboard|stock|SKU|batch|tenant|fallback|snapshot|email)\b/gi],
 ['posible_texto_ingles',/\b(?:Loading|Something went wrong|No results|Save changes|Delete item|Cancel order|Access denied|Required field)\b/gi],
 ['diagnostico_tecnico_en_mensaje',/\b(?:stack trace|Unhandled exception|NullReferenceException|HttpErrorResponse|Internal Server Error)\b/gi]
];
const proof={pin,head:env.GITHUB_SHA,items:[]};
for(const path of files){
 const src=git(['show',pin+':'+path]);
 for(const [i,line] of src.split(/\r?\n/u).entries()){
  const authored=path.endsWith('.html')?Array.from(line.matchAll(/>([^<>{}]+)<|(?:aria-label|title|placeholder)="([^"]+)"/gu),x=>x[1]??x[2]).join(' '):
    Array.from(line.matchAll(/(['"])([^'"]{5,})\1/gu),x=>x[2]).filter(t=>/\s/u.test(t)&&!/https?:\/\/|^\/api\/|;\s|^\.\//u.test(t)).join(' ');
  if(!authored)continue;
  for(const [label,re] of cues){
   const terms=[...new Set([...authored.matchAll(re)].map(m=>m[0].toLowerCase()))];
   if(!terms.length)continue;
   const previous=label==='posible_texto_ingles'&&known.has(path+':'+(i+1));
   const bucket=previous?'INTERNO_YA_VERIFICADO':label==='terminologia_revisar_clave'?'GLOSARIO_POR_REVISAR':label==='diagnostico_tecnico_en_mensaje'?'DIAGNOSTICO_POR_REVISAR':'TEXTO_INGLES_POR_REVISAR';
   proof.items.push({path,line:i+1,label,terms,bucket});
  }
 }
}
const counts={};for(const x of proof.items)counts[x.bucket]=(counts[x.bucket]??0)+1;
assert.equal(proof.items.length,243);assert.equal(counts.INTERNO_YA_VERIFICADO,30);
writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui04-conciliacion-editorial.json'),JSON.stringify({...proof,counts},null,2)+'\n');
console.log('QAUI04_COLA_EDITORIAL '+JSON.stringify(counts));
for(const x of proof.items.filter(x=>x.bucket!=='INTERNO_YA_VERIFICADO'))console.log('QAUI04_CANDIDATO '+JSON.stringify(x));
console.log('QAUI04_CONCILIACION=PASS pantallas=149 redirecciones=1 pares=298 candidatos=243 internos_verificados=30 pendientes=213');
