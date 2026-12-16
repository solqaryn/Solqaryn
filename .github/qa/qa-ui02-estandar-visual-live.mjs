import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - UI02 estándar visual en QA');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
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


  const palettes={
    claro:{colorPrimario:'#245b49',colorSecundario:'#204a3a',colorAcento:'#996b22',fondoPrincipal:'#f4eee4',fondoTarjetas:'#e7f0e8',menuLateral:'#182c25',barraSuperior:'#14251e',encabezados:'#182c25',botonesPrincipales:'#245b49',textoPrincipal:'#182c25',textoSecundario:'#354c40',colorExito:'#166534',colorAdvertencia:'#a16207',colorError:'#b91c1c',colorInformacion:'#1d4ed8'},
    oscuro:{colorPrimario:'#56b09b',colorSecundario:'#8fb1c9',colorAcento:'#e9ae58',fondoPrincipal:'#142331',fondoTarjetas:'#1e3347',menuLateral:'#101b29',barraSuperior:'#0e1a29',encabezados:'#edf4f7',botonesPrincipales:'#81cfbd',textoPrincipal:'#f4f8fb',textoSecundario:'#bed4e0',colorExito:'#6fcbaa',colorAdvertencia:'#f4c374',colorError:'#ffaaa6',colorInformacion:'#96c3ef'},
    mixto:{colorPrimario:'#245b49',colorSecundario:'#204a3a',colorAcento:'#996b22',fondoPrincipal:'#ffffff',fondoTarjetas:'#000000',menuLateral:'#182c25',barraSuperior:'#ffffff',encabezados:'#111111',botonesPrincipales:'#245b49',textoPrincipal:'#222222',textoSecundario:'#333333',colorExito:'#166534',colorAdvertencia:'#a16207',colorError:'#b91c1c',colorInformacion:'#1d4ed8'}
  };
  const routeTheme=u=>u.origin===base&&u.pathname==='/api/tema-visual';
  const routes=['/ordenes-compra','/periodos-contables','/cuentas-por-cobrar'];
  const widthsDirected=[390,1280];
  const paletteNames=Object.keys(palettes);
  evidence.matrix=[];evidence.findings=[];
  const stats=async(page,own)=>{
    return page.evaluate(({own})=>{
      const root=getComputedStyle(document.documentElement),token=n=>root.getPropertyValue(n).trim();
      const context=document.createElement('canvas').getContext('2d');
      function rgb(x){
        if(!x||!CSS.supports('color',x))return null;
        context.fillStyle=x;const canonical=context.fillStyle;
        const h=canonical.match(/^#([\da-f]{6})$/i);
        if(h)return [0,2,4].map(i=>parseInt(h[1].slice(i,i+2),16));
        const r=canonical.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/);
        return r?r.slice(1).map(Number):null;
      }
      const lum=x=>x.map(a=>{const n=a/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((acc,v,i)=>acc+v*[.2126,.7152,.0722][i],0);
      function ratio(a,b){const x=rgb(a),y=rgb(b);if(!x||!y)return null;const v=lum(x),w=lum(y);return (Math.max(v,w)+.05)/(Math.min(v,w)+.05);}
      const pairs=[['--color-text','--color-surface'],['--color-text','--color-bg'],['--color-text-muted','--color-surface'],['--color-text-muted','--color-bg'],['--color-heading','--color-surface'],['--color-heading','--color-bg'],['--color-on-primary','--color-button'],['--color-on-sidebar','--color-sidebar'],['--color-on-topbar','--color-topbar'],['--color-on-danger','--color-danger'],['--color-on-success','--color-success'],['--color-on-warning','--color-warning'],['--color-on-info','--color-info']];
      const ink=pairs.map(([fg,bg])=>[fg,bg,ratio(token(fg),token(bg))]);
      const main=document.querySelector('main#main-content');
      const title=main?.querySelector('h1, [role=heading], h2');
      const st=title?getComputedStyle(title):null;
      const visible=e=>{const r=e.getBoundingClientRect();const c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&c.display!=='none';};
      const topbar=document.querySelector('.topbar');
      const iconButtons=[...(topbar?.querySelectorAll('button, a, [role=button]')||[])].filter(e=>visible(e)&&e.querySelector('svg.shell-icon, mat-icon'));
      const badIcons=iconButtons.filter(e=>{
        if(e.getAttribute('aria-label')?.trim()||e.getAttribute('title')?.trim())return false;
        const id=e.getAttribute('aria-labelledby');
        if(id&&id.split(/\s+/).some(x=>document.getElementById(x)?.textContent?.trim()))return false;
        const copy=e.cloneNode(true);copy.querySelectorAll('mat-icon,svg,[aria-hidden=true]').forEach(x=>x.remove());
        return !copy.textContent?.trim();
      }).length;
      const clippedIcons=iconButtons.filter(e=>{
        const i=e.querySelector('svg.shell-icon, mat-icon').getBoundingClientRect(),r=e.getBoundingClientRect();
        return i.width<1||i.height<1||i.left<r.left-2||i.right>r.right+2||i.top<r.top-2||i.bottom>r.bottom+2;
      }).length;
      const surface=document.querySelector('.card.app-list-surface');
      const surfaceStyle=surface?getComputedStyle(surface):null;
      return {width:innerWidth, hasTitle:!!title,titleFont:st?parseFloat(st.fontSize):null,
       lineHeight:st?parseFloat(st.lineHeight):null, fontToken:!!token('--font-sans'),
       overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth,
       ink,iconButtons:iconButtons.length,badIcons,clippedIcons,
       applied:own?JSON.stringify(rgb(token('--color-bg')))===JSON.stringify(rgb(own)):true,
       painted:surfaceStyle?JSON.stringify(rgb(surfaceStyle.backgroundColor))===JSON.stringify(rgb(token('--color-surface'))):null,
       focusSurface:ratio(token('--color-control-focus'),token('--color-surface'))};
    },{own});
  };
  const out=()=>writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');
  stage='configured-theme';
  const configuredPath='/ordenes-compra';
  const configuredThemeResponse=page.waitForResponse(r=>isApi(r,'/api/tema-visual'),{timeout:60000});
  await page.goto(base+configuredPath,{waitUntil:'domcontentloaded'});
  qa(await configuredThemeResponse);
  await page.waitForURL(u=>u.origin===base&&u.pathname===configuredPath);
  await expect(page.locator('main#main-content')).toBeVisible();
  stage='configured-theme-heading';
  await expect(page.locator('main#main-content').getByRole('heading',{name:'Órdenes de compra',exact:true})).toBeVisible();
  stage='configured-theme-tokens';
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const actual=await stats(page,null);evidence.configuredTheme=actual;
  console.log('QAUI02_CONFIGURED_DIAG font='+actual.fontToken+' heading='+actual.hasTitle);
  assert(actual.fontToken,'Token tipográfico ausente');assert(actual.hasTitle,'Falta encabezado visible');
  mark('CONFIGURED_THEME_BASELINE');
  stage='palette-matrix';
  for(const palette of paletteNames){
    const theme=palettes[palette];
    const route=async r=>{
      const req=r.request();if(req.method()!=='GET')return r.fallback();
      const authHeaders=await req.allHeaders();
      assert(authHeaders.authorization?.startsWith('Bearer ')&&authHeaders['x-empresa-id']===tenant);
      await r.fulfill({status:200,headers:{'x-solqaryn-environment':'QA'},json:{success:true,data:theme,message:'',errors:[]}});
    };
    await page.route(routeTheme,route);
    try{
      for(const width of widthsDirected){
        await page.setViewportSize({width,height:900});
        for(const path of routes){
          stage='palette-'+palette+'-'+width+'-'+path;
          const response=page.waitForResponse(r=>isApi(r,'/api/tema-visual'),{timeout:30000});
          await page.goto(base+path,{waitUntil:'domcontentloaded'});qa(await response);
          await page.waitForURL(u=>u.origin===base&&u.pathname===path);
          await expect(page.locator('main#main-content')).toBeVisible();
          await expect.poll(async()=> (await stats(page,theme.fondoPrincipal)).applied).toBe(true);
          await expect(page.locator('main#main-content').getByRole('heading').first()).toBeVisible();
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
          const a=await stats(page,theme.fondoPrincipal);
          evidence.matrix.push({palette,path,...a});out();
          const failures=[];
          if(a.width!==width||a.overflow>2) failures.push('geometria');
          if(!a.hasTitle||!a.fontToken||!Number.isFinite(a.titleFont)||a.titleFont<16) failures.push('tipografia');
          if(a.painted===false) failures.push('superficie');
          if(a.iconButtons<1||a.badIcons||a.clippedIcons) failures.push('iconos '+a.iconButtons+'/'+a.badIcons+'/'+a.clippedIcons);
          const badPairs=a.ink.filter(([, ,ratio])=>!Number.isFinite(ratio)||ratio<4.5);
          if(badPairs.length) failures.push('contraste '+badPairs.map(([fg,bg,r])=>fg+'/'+bg+' '+(r===null?'sin-color':r.toFixed(2))).join(','));
          if(!Number.isFinite(a.focusSurface)||a.focusSurface<3) failures.push('foco '+a.focusSurface);
          if(failures.length){evidence.findings.push({palette,path,width,failures});console.log('QAUI02_FINDING '+JSON.stringify({palette,path,width,failures}));}
          out();
        }
      }
    }finally{await page.unroute(routeTheme,route);}
  }
  stage='palette-findings';assert(evidence.findings.length===0,'Hallazgos de paletas; revisar evidencia');
  mark('PALETTES_COMPONENTS_CONTRAST');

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


  stage='feedback-loading-error-recovery';
  const poPath=u=>u.origin===base&&u.pathname==='/api/ordenes-compra';
  let finishResponse;
  const hold=new Promise(resolve=>{finishResponse=resolve;});
  let intercepted=0;
  const forced=async r=>{
    if(r.request().method()!=='GET')return r.fallback();
    intercepted++;
    assert.equal(intercepted,1,'Una única lectura de órdenes simulada');
    const h=await r.request().allHeaders();
    assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    await hold;
    await r.fulfill({status:503,headers:{'x-solqaryn-environment':'QA'},json:{success:false,data:null,message:'Indisponibilidad simulada en el navegador',errors:[]}});
  };
  const loadingTitle='Cargando órdenes de compra',errorTitle='No fue posible cargar las órdenes de compra';
  const loading=page.getByRole('status').filter({has:page.getByRole('heading',{name:loadingTitle,exact:true})});
  const errorBanner=page.getByRole('alert').filter({has:page.getByRole('heading',{name:errorTitle,exact:true})});
  await page.route(poPath,forced);
  try{
    await page.goto(base+'/ordenes-compra',{waitUntil:'domcontentloaded'});
    await expect(loading).toBeVisible();await expect(loading).toHaveAttribute('aria-busy','true');
    finishResponse();
    await expect(errorBanner).toBeVisible();await expect(errorBanner).toHaveAttribute('aria-live','assertive');
    await expect(loading).toHaveCount(0);
  }finally{finishResponse();await page.unroute(poPath,forced);}
  const retry=errorBanner.getByRole('button',{name:'Reintentar',exact:true});
  await expect(retry).toBeEnabled();await retry.focus();await expect(retry).toBeFocused();
  const [recovered]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/ordenes-compra')),page.keyboard.press('Enter')]);
  qa(recovered);assert.equal((await recovered.json()).success,true);
  await expect(errorBanner).toHaveCount(0);
  const table=page.getByRole('region',{name:'Tabla de órdenes de compra',exact:true});
  const empty=page.getByRole('status').filter({hasText:'No se encontraron órdenes'});
  await expect(table.or(empty)).toBeVisible();
  evidence.feedback={simulatedResponse:503,realRecovery:200,state:await table.isVisible()?'table':'empty',intercepted};
  assert.equal(intercepted,1);mark('FEEDBACK_STATES_RECOVERY');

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
  assert(evidence.matrix.length===18&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-ui02-estandar-visual-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QAUI02_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
