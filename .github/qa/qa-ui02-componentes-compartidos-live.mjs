import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Componentes compartidos con teclado');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='8b138de959602d0c15f208f9746e599a4b1dd5ae'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QAUI02_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 const readPaths=new Set(['/api/facturas/formatos-pdf','/api/facturas/'+missing,'/api/facturas/9','/api/facturas/correo/estado','/api/pagos-online','/api/metodos-pago','/api/bancos','/api/tema-visual','/api/ordenes-compra','/api/periodos-contables','/api/cuentas-por-cobrar','/api/productos','/api/dashboard/resumen','/api/dashboard/kpis/configuracion','/api/dashboard/kpis/resueltos','/api/automatizaciones/sugerencias','/api/categorias','/api/marcas','/api/modelos','/api/colores','/api/tallas','/api/almacenes/activos','/api/proveedores/activos']);
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  const localRead=u.origin===base&&['GET','HEAD','OPTIONS'].includes(method)&&(!u.pathname.startsWith('/api/')||readPaths.has(u.pathname)||/^(?:\/api\/)(?:tenant-context\/|permisos\/|sucursales\/|usuarios\/me|auth\/perfil)/.test(u.pathname));
  if(localRead||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  if(['GET','HEAD','OPTIONS'].includes(method)){await route.abort();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const createPath='/dashboard';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'/'+missing,{maxRedirects:0}),401);
 await page.goto(base+createPath,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
  stage='login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/auth/login','POST')),login.locator('button[type="submit"]').click()]);
  qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  qa(membership);qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(g.data.esAdministrador||g.data.permisos.includes('Facturacion:Ver'));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};


  stage='shared-filters';
  await page.setViewportSize({width:1280,height:900});
  await page.goto(base+'/ordenes-compra',{waitUntil:'domcontentloaded'});
  const filter=page.getByRole('form',{name:'Filtros de órdenes de compra',exact:true});
  await expect(filter).toBeVisible();
  const combo=filter.getByRole('combobox').first();
  await expect(combo).toBeVisible();await expect(combo).toHaveAccessibleName(/\S/);
  await combo.focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);await expect(combo).toBeFocused();
  mark('SHARED_FILTER_KEYBOARD');


  evidence.modalWidths=[];
  for(const width of [390,1280]){
  await page.setViewportSize({width,height:900});
  stage='shared-modal';
  assert.equal(tenant,'1','Fixture sintético autorizado sólo para empresa QA 1');
  await page.goto(base+'/facturas/9/pagos',{waitUntil:'domcontentloaded'});
  const opener=page.getByRole('button',{name:'Ver pago 13',exact:true});
  await expect(opener).toBeVisible();await opener.focus();await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Pago #13',exact:true});await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading',{name:'Pago #13',exact:true})).toBeVisible();
  const focusInside=()=>dialog.evaluate(e=>e.contains(document.activeElement));
  await expect.poll(focusInside).toBe(true);
  await page.keyboard.press('Tab');await expect.poll(focusInside).toBe(true);
  await page.keyboard.press('Shift+Tab');await expect.poll(focusInside).toBe(true);
  stage='shared-modal-institutional-exit';
  // El modal institucional prohíbe el cierre implícito. Se debe poder salir con teclado por Cerrar.
  await page.keyboard.press('Escape');await expect(dialog).toBeVisible();
  const close=dialog.getByRole('button',{name:'Cerrar',exact:true});await expect(close).toBeEnabled();
  for(let i=0;i<6&&!(await close.evaluate(el=>el===document.activeElement));i++){
    await page.keyboard.press('Tab');await expect.poll(focusInside).toBe(true);
  }
  await expect(close).toBeFocused();await page.keyboard.press('Enter');await expect(dialog).toHaveCount(0);
  stage='shared-modal-focus-return';
  await expect(opener).toBeFocused();
  evidence.modalWidths.push(width);
  console.log('QAUI02_MODAL_WIDTH=PASS width='+width);
  }
  mark('SHARED_MODAL_FOCUS');
  stage='keyboard';
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/dashboard',{waitUntil:'domcontentloaded'});
  const toggle=page.getByRole('button',{name:'Abrir menú principal',exact:true});await expect(toggle).toBeVisible();await toggle.focus();
  await page.keyboard.press('Enter');await expect(page.locator('#menu-toggle')).toHaveAttribute('aria-expanded','true');
  await expect(page.getByRole('button',{name:'Cerrar menú',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');await expect(page.locator('#menu-toggle')).toBeFocused();
  await expect(page.locator('#menu-toggle')).toHaveAttribute('aria-expanded','false');
  stage='reduced-motion-computed';
  await page.emulateMedia({reducedMotion:'reduce'});
  const motion=await page.evaluate(()=>{
    const nodeIds=['#menu-toggle','main#main-content'];
    const toMs=x=>x.trim().endsWith('ms')?parseFloat(x):x.trim().endsWith('s')?parseFloat(x)*1000:NaN;
    return {matched:matchMedia('(prefers-reduced-motion: reduce)').matches,nodes:nodeIds.map(selector=>{
      const node=document.querySelector(selector);if(!node)return null;
      const style=getComputedStyle(node);
      return {selector,animation:style.animationDuration.split(',').map(toMs),transition:style.transitionDuration.split(',').map(toMs),scroll:style.scrollBehavior};
    })};
  });
  evidence.motion=motion;
  assert(motion.matched&&motion.nodes.every(n=>n&&n.scroll==='auto'&&[...n.animation,...n.transition].every(ms=>Number.isFinite(ms)&&ms>=0&&ms<=0.011)),'Movimiento reducido en controles reales');

  mark('KEYBOARD_AND_REDUCED_MOTION');
  assert(evidence.modalWidths.length===2&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-ui02-componentes-compartidos-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QAUI02_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
