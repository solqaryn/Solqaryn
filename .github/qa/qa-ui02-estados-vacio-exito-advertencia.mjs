import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Estados compartidos vacío éxito y advertencia');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='8b138de959602d0c15f208f9746e599a4b1dd5ae'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={cases:[],head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QAUI02_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>{const marker=r.headers()['x-solqaryn-environment']==='QA';if(r.status()!==status||!marker)console.error('QAUI02_HTTP_DIAG stage='+stage+' http='+r.status()+' expected='+status+' qaMarker='+marker);assert(r.status()===status&&marker);};
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


async function renderedContrast(locator, paint='text'){
  return locator.evaluate((el,kind)=>{
    const cvs=document.createElement('canvas');cvs.width=cvs.height=1;
    const c=cvs.getContext('2d',{willReadFrequently:true});
    const rgb=v=>{ if(!v||!CSS.supports('color',v))return null;c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);const d=c.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
    const over=(f,b)=>{const a=f[3]+b[3]*(1-f[3]);return a===0?[0,0,0,0]:[0,1,2].map(i=>(f[i]*f[3]+b[i]*b[3]*(1-f[3]))/a).concat(a);};
    const lum=p=>p.slice(0,3).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[0.2126,0.7152,0.0722][i],0);
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
    const expectedBad=ratio(rgb('#767676'),rgb('color-mix(in srgb, #fff 94%, #dc2626 6%)'));
    const expectedGood=ratio(rgb('#767676'),rgb('#fff'));
    if(!(expectedGood>=4.5&&expectedBad<4.5))return {unsupported:'negative-control'};
    const style=getComputedStyle(el),asset=kind==='icon'?(el.querySelector('svg path')??el.querySelector('mat-icon')):null;
    const ss=asset?getComputedStyle(asset):style;
    const ink=kind==='icon'&&asset?.localName==='path'?(ss.fill!=='none'?ss.fill:ss.stroke):ss.color;
    if(kind==='icon'&&!asset)return {unsupported:'missing-glyph'};
    const fg=rgb(ink);if(!fg||!fg[3])return {unsupported:'unpainted-foreground'};
    const layers=[];
    for(let n=el;n;n=n.parentElement){
      const ns=getComputedStyle(n);
      if(ns.backgroundImage!=='none')return {unsupported:'background-image'};
      const b=rgb(ns.backgroundColor);if(!b)return {unsupported:'unknown-background'};
      if(b[3])layers.push(b);
      if(b[3]===1)break;
    }
    for(let n=asset??el;n;n=n.parentElement){
      const ns=getComputedStyle(n);
      if(Number(ns.opacity)!==1||ns.mixBlendMode!=='normal'||ns.filter!=='none')return {unsupported:'ancestor-compositing'};
    }
    if(!layers.length||layers.at(-1)[3]!==1)return {unsupported:'no-opaque-background'};
    const bg=layers.reduceRight((back,front)=>over(front,back),[0,0,0,0]);
    const rendered=over(fg,bg),score=ratio(rendered,bg);
    const size=parseFloat(style.fontSize),bold=Number(style.fontWeight)>=700;
    const threshold=kind==='icon'?3:(size>=24||(bold&&size>=18.6667))?3:4.5;
    const rect=el.getBoundingClientRect(),ar=asset?.getBoundingClientRect();
    const within=!ar||(ar.width>0&&ar.height>0&&ar.top>=rect.top-1&&ar.bottom<=rect.bottom+1&&ar.left>=rect.left-1&&ar.right<=rect.right+1);
    return {format:kind,ratio:Math.round(score*1000)/1000,threshold,passes:score>=threshold&&within,within,foreground:rendered.slice(0,3).map(Math.round),background:bg.slice(0,3).map(Math.round),fontSize:size,fontWeight:style.fontWeight,negativeControl:Math.round(expectedBad*1000)/1000};
  },paint);
}
let stage='launch';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 const readPaths=new Set(['/api/facturas/formatos-pdf','/api/facturas/'+missing,'/api/facturas/9','/api/facturas/correo/estado','/api/pagos-online','/api/metodos-pago','/api/cuentas-bancarias','/api/costos-envio/administracion','/api/bancos','/api/tema-visual','/api/ordenes-compra','/api/periodos-contables','/api/cuentas-por-cobrar','/api/productos','/api/dashboard/resumen','/api/dashboard/kpis/configuracion','/api/dashboard/kpis/resueltos','/api/automatizaciones/sugerencias','/api/categorias','/api/marcas','/api/modelos','/api/colores','/api/tallas','/api/almacenes/activos','/api/proveedores/activos']);
 for(const path of ["/api/categorias","/api/sucursales","/api/almacenes","/api/ubicaciones-almacen","/api/centros-costo","/api/proveedores","/api/clientes","/api/tipo-clientes","/api/roles","/api/usuarios/paginado","/api/descuentos","/api/impuestos","/api/solicitudes-compra","/api/compras","/api/ventas","/api/devoluciones-clientes","/api/devoluciones-proveedor","/api/notas-credito-proveedor","/api/recepciones-compra","/api/almacenes/tipos","/api/almacenes/activos","/api/ubicaciones-almacen/tipos","/api/sucursales/activas","/api/proveedores/activos","/api/clientes/activos","/api/categorias/activas","/api/usuarios","/api/permisos","/api/tipo-clientes/activos","/api/centros-costo/activos"])readPaths.add(path);
 for(const path of ["/api/auditoria","/api/perfil","/api/cotizaciones","/api/pedidos-venta","/api/evaluaciones-proveedor","/api/facturas-proveedor","/api/cuentas-contables","/api/asientos-contables","/api/finanzas/resumen","/api/inventario/movimientos/paged","/api/transferencias-inventario","/api/conteos-inventario","/api/reservas-inventario","/api/inventario/ajustes","/api/existencias-variante","/api/costeo-inventario/politica-vigente","/api/inventario/movimientos","/api/costeo-inventario/politicas","/api/costeo-inventario/metodos","/api/finanzas/movimientos","/api/finanzas/revisiones","/api/cuentas-contables/raices","/api/ubicaciones-almacen/activas"])readPaths.add(path);
 for(const path of ["/api/categorias/activas","/api/empresas","/api/almacenes/tipos","/api/ubicaciones-almacen/tipos","/api/tipo-clientes/activos","/api/proveedores/activos","/api/metodos-pago/activos","/api/costos-envio","/api/ordenes-compra","/api/almacenes/activos","/api/existencias-variante","/api/productos","/api/colores","/api/colores/activos","/api/tallas","/api/tallas/activas","/api/marcas","/api/marcas/activas","/api/modelos","/api/metodos-pago","/api/productos/paged"])readPaths.add(path);
 for(const path of ['/api/colores/activos','/api/tallas/activos','/api/marcas/activas'])readPaths.add(path);
 for(const path of ["/api/proveedores/activos","/api/recepciones-compra","/api/clientes/activos","/api/cuentas-por-pagar","/api/facturas/9","/api/facturas-proveedor","/api/clientes","/api/ventas","/api/pedidos-venta","/api/cotizaciones","/api/devoluciones-clientes","/api/notas-credito-cliente","/api/notas-credito-proveedor","/api/preparaciones-pedido-venta","/api/facturas/formatos-pdf"])readPaths.add(path);
 for(const path of ["/api/cargas-masivas","/api/cargas-masivas/configuracion","/api/reportes-administrativos/resumen","/api/reportes-administrativos/usuarios-accesos","/api/reportes-administrativos/roles-permisos","/api/reportes-administrativos/auditoria-resumen","/api/inventario/reportes/valorizacion/resumen","/api/inventario/reportes/kardex","/api/inventario/reportes/stock-health","/api/inventario/reportes/reconciliacion","/api/ventas/reportes/resumen","/api/ventas/reportes/detalle","/api/compras/reportes/detalle","/api/ventas/rentabilidad","/api/estados-financieros/1","/api/estados-financieros/2","/api/estados-financieros/3","/api/estados-financieros/4"])readPaths.add(path);
 for(const path of ['/api/empresa-configuracion/plataforma/capacidades','/api/empresa-configuracion/tenant/'+tenant,'/api/empresa-configuracion','/api/empresa-configuracion/publica'])readPaths.add(path);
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
  stage='login-response';qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  stage='membership-response';qa(membership);stage='grants-response';qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(g.data.esAdministrador===true || g.data.permisos.length>0);
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  stage='inventario-sintetico-solo-lectura';
  const historyApi='/api/cargas-masivas',themeApi='/api/tema-visual',host=page.locator('app-cargas-masivas');
  stage='estados-compartidos';
  for(const width of [390,1280]){
    const item={route:'/cargas-masivas',width,mode:'VACIO_REAL_ESTILOS_AISLADOS_SIN_ESCRITURA',states:{}};evidence.cases.push(item);
    let phase='navigation',reads=0;
    const match=u=>u.origin===base&&u.pathname===historyApi;
    const mock=async route=>{
      const req=route.request(),u=new URL(req.url()),h=await req.allHeaders();
      if(req.method()!=='GET'||!match(u)||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return route.fallback();
      const page=Number(u.searchParams.get('page')||'1'),pageSize=Number(u.searchParams.get('pageSize')||'10');
      assert(Number.isSafeInteger(page)&&page>0&&Number.isSafeInteger(pageSize)&&pageSize>0);
      reads++;
      await route.fulfill({status:200,headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},json:{success:true,data:{items:[],page,pageSize,totalCount:0,totalPages:0}}});
    };
    await page.route(match,mock);
    try{
      await page.setViewportSize({width,height:900});
      const [resolved,hist,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,themeApi),{timeout:45000}),page.waitForResponse(r=>isApi(r,historyApi),{timeout:45000}),page.goto(base+item.route,{waitUntil:'domcontentloaded',timeout:60000})]);
      qa(resolved);qa(hist);assert(doc?.ok());
      const theme=await resolved.json();assert(theme.success===true&&typeof theme.data?.fondoTarjetas==='string'&&theme.data.fondoTarjetas.trim());
      await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--color-surface').trim().toLowerCase())).toBe(theme.data.fondoTarjetas.trim().toLowerCase());
      item.theme='EMPRESA_QA';
      const empty=host.locator('.app-feedback--empty').filter({has:page.getByRole('heading',{name:'Todavía no hay cargas registradas',exact:true})});
      phase='vacio-real';await expect(empty).toBeVisible();await expect(empty).toHaveAttribute('role','status');await expect(empty).toHaveAttribute('aria-live','polite');
      item.states.empty={mode:'REAL_CON_GET_SIMULADO',title:await renderedContrast(empty.locator('.app-feedback__title')),message:await renderedContrast(empty.locator('.app-feedback__message')),live:'polite'};
      phase='estilos-aislados';
      for(const variant of ['success','warning']){
        await empty.evaluate((source,type)=>{
          const clone=source.cloneNode(true);
          clone.classList.replace('app-feedback--empty','app-feedback--'+type);
          clone.setAttribute('data-qa-style-sample',type);
          clone.setAttribute('aria-hidden','true');clone.removeAttribute('role');clone.removeAttribute('aria-live');
          clone.querySelector('.app-feedback__title').textContent=type==='success'?'Éxito: muestra de contraste':'Advertencia: muestra de contraste';
          clone.querySelector('.app-feedback__message').textContent='Muestra visual de QA, sin ejecutar ninguna operación.';
          source.after(clone);
        },variant);
        const cloned=host.locator('[data-qa-style-sample="'+variant+'"]');
        try{
          await expect(cloned).toBeVisible();
          item.states[variant]={mode:'SOLO_ESTILO_EN_DOM',title:await renderedContrast(cloned.locator('.app-feedback__title')),message:await renderedContrast(cloned.locator('.app-feedback__message'))};
        }finally{await cloned.evaluate(el=>el.remove());}
      }
      const samples=Object.values(item.states).flatMap(x=>[x.title,x.message]);
      item.pass=reads>=1&&samples.length===6&&samples.every(x=>x.passes);
    }catch(error){item.failure=error.name;item.phase=phase;}
    finally{await page.unroute(match,mock);item.actualReads=reads;}
    console.log('QAUI02_SHARED_CASE '+JSON.stringify(item));
  }
  console.log('QAUI02_SHARED_SWEEP expected=2 measured='+evidence.cases.filter(c=>c.states.warning).length+' passed='+evidence.cases.filter(c=>c.pass).length+' writes='+evidence.unexpectedWrites);
  assert(evidence.cases.length===2&&evidence.unexpectedWrites===0);
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result=evidence.cases.every(c=>c.pass===true)?'PASS':'FINDINGS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;const frame=String(error?.stack??'').match(/qa-ui02-estados-vacio-exito-advertencia\.mjs:(\d+):\d+/);
 console.error('QAUI02_FAILURE_STAGE='+stage+' class='+error.name+' line='+(frame?.[1]??'unknown'));process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
