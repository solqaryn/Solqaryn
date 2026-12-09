import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE10_LIVE_NO_GO:' + label); }
function scope() {
  check(process.env.CI === 'true' && process.env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' &&
    process.env.GITHUB_REF === 'refs/heads/qa' && process.env.GITHUB_RUN_ATTEMPT === '1' &&
    process.env.GITHUB_EVENT_NAME === 'push', 'strict qa runner');
  check(process.env.QA_LIVE_USERNAME && process.env.QA_LIVE_PASSWORD &&
    /^[1-9]\d{0,14}$/.test(process.env.QA_LIVE_TENANT || ''), 'designated existing QA account');
}
function gitBlob(commit, input) {
  check(/^[a-f0-9]{40}$/.test(commit), 'git identity sha');
  return execFileSync('git', ['rev-parse', commit + ':' + input], { encoding: 'utf8' }).trim();
}
function header(resp, key) {
  const s = resp.headers()[key.toLowerCase()];
  check(typeof s === 'string' && s.length > 0 && !s.includes(','), 'missing/duplicated ' + key);
  return s;
}
async function identity(ctx) {
  const [direct, proxy] = await Promise.all([
    ctx.request.get(BACKEND + '/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 }),
    ctx.request.get(FRONT + '/api/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 })
  ]);
  check(direct.status() === 200 && proxy.status() === 200, 'qa backend/proxy readiness');
  const [a,b] = await Promise.all([direct.json(),proxy.json()]);
  check(a.status==='ok' && b.status==='ok' && a.service==='Solqaryn API' && b.service==='Solqaryn API',
    'health contract');
  const back = header(direct,'x-solqaryn-backend-commit');
  check(header(proxy,'x-solqaryn-backend-commit')===back, 'backend proxy equivalence');
  const front = header(proxy,'x-solqaryn-frontend-commit');
  check(header(proxy,'x-solqaryn-environment')==='QA','qa environment');
  const head=process.env.GITHUB_SHA;
  check(gitBlob(front,'frontend')===gitBlob(head,'frontend'), 'served frontend exact tree');
  check(gitBlob(back,'backend')===gitBlob(head,'backend'), 'served backend equals verified qa tree');
  return {back,front};
}

let stage='scope';
let businessWrites=0;
function apiMatch(url,path) {
  return url.origin===FRONT && url.pathname==='/api'+path;
}
function waitGet(page,path,params={},status=null,timeout=45000) {
  return page.waitForResponse(r=>{
    const url=new URL(r.url());
    return apiMatch(url,path) && r.request().method()==='GET' &&
      (status===null || r.status()===status) &&
      Object.entries(params).every(([key,value])=>url.searchParams.get(key)===value);
  },{timeout});
}
async function guard(ctx) {
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),method=r.method();
    if (!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && url.origin===FRONT &&
          ['/api/auth/login','/api/auth/renovar'].includes(url.pathname))) {
      businessWrites++;
      await route.abort();
      return;
    }
    // Repeat the corrected shell's real no-external-font scenario. No API,
    // auth, business payload, or application script is intercepted.
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname)) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
async function envelope(response,path,status=200) {
  check(response.status()===status,'HTTP status '+path);
  check(header(response,'x-solqaryn-environment')==='QA','environment '+path);
  const h=await response.request().allHeaders();
  check(h.authorization?.startsWith('Bearer ') && h['x-empresa-id']===process.env.QA_LIVE_TENANT,
    'verified authorization '+path);
  const value=await response.json();
  check(value?.success===true && value.data!==null && value.data!==undefined,'success envelope '+path);
  return value.data;
}
async function listData(response,c) {
  const data=await envelope(response,c.path);
  const items=c.paged?data.items:data;
  check(Array.isArray(items) && items.every(x=>x && Number.isSafeInteger(x.id) && x.id>0 &&
    typeof x.nombre==='string' && typeof x[c.field]==='boolean' &&
    (!c.codeSelector || typeof x.codigo==='string')), 'list contract '+c.path);
  check(new Set(items.map(x=>x.id)).size===items.length,'unique ids '+c.path);
  if(c.paged)check(Number.isSafeInteger(data.total) && data.total>=items.length &&
    Number.isSafeInteger(data.pagina) && data.pagina>=1,'pagination '+c.path);
  return {items,total:c.paged?data.total:items.length};
}
function can(grants,c,action) {
  return grants.esAdministrador || grants.permisos.includes(c.module+':'+action);
}
async function login(page) {
  const user=process.env.QA_LIVE_USERNAME;
  const tenant=process.env.QA_LIVE_TENANT;
  const authPath='/auth/login';
  stage='login form';
  await page.goto(FRONT+'/login',{waitUntil:'domcontentloaded'});
  const form=page.locator('app-login form[aria-labelledby="login-title"]');
  const username=form.locator('input[autocomplete="username"]');
  const password=form.locator('input[autocomplete="current-password"]');
  const submit=form.locator('button[type="submit"]');
  await expect(form).toBeVisible();
  await expect(username).toBeEditable();
  await expect(password).toBeEditable();

  const requests=[];
  const collect=r=>{
    if(apiMatch(new URL(r.url()),authPath)&&r.method()==='POST')requests.push(r);
  };
  page.on('request',collect);
  try {
    let response;
    for(let attempt=1;attempt<=2;attempt++) {
      stage='login form ready';
      await expect(form).toBeVisible({timeout:45000});
      await username.fill(user);
      await password.fill(process.env.QA_LIVE_PASSWORD);
      await expect(submit).toBeEnabled();
      const offset=requests.length;
      console.log('QA_LOTE10_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
      stage='login request';
      // Use the native keyboard submit first. Recover once via the visible
      // button only when no authentication POST was observed.
      await password.press('Enter');
      try {
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      } catch {
        if(requests.length===offset) {
          await expect(form).toBeVisible();
          await expect(submit).toBeEnabled();
          if(requests.length===offset)await submit.click();
        }
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      }
      check(requests.length===offset+1,'one authentication request per attempt');
      console.log('QA_LOTE10_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE10_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE10_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE10_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE10_LIVE_STAGE=login_transient_recovery');
        continue;
      }
      break;
    }
    check(response&&response.status()===200,'authentication HTTP '+(response?.status()??'NO_RESPONSE'));
    check(header(response,'x-solqaryn-environment')==='QA','authentication environment');
    const body=await response.json();
    check(body?.success===true&&typeof body.data?.token==='string'&&body.data.token.length>0&&
      typeof body.data.nombreUsuario==='string'&&body.data.nombreUsuario.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
      'authentication accepted by QA for designated account');
  } finally {page.off('request',collect);}

  stage='tenant selector';
  // A fresh context has no tenant preference. Require the explicit gate,
  // then start membership/grants timers only when this step can issue them.
  const tenantInput=page.locator('#empresa-id');
  const tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
  await expect(tenantInput).toBeVisible({timeout:45000});
  await tenantInput.fill(tenant);
  await expect(tenantButton).toBeEnabled();
  const tenantPath='/tenant-context/'+tenant;
  const grantsPath='/permisos/mis-permisos/empresa/'+tenant;
  stage='tenant membership and grants';
  const [tenantResponse,grantResponse]=await Promise.all([
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE10_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE10_LIVE_NO_GO:permissions response absent');}),
    tenantButton.click()
  ]);
  check(tenantResponse.status()===200&&header(tenantResponse,'x-solqaryn-environment')==='QA','membership environment/status');
  const membershipHeaders=await tenantResponse.request().allHeaders();
  check(membershipHeaders.authorization?.startsWith('Bearer '),'authenticated membership request');
  const membership=await tenantResponse.json();
  check(membership?.success===true&&String(membership.data?.empresaId)===tenant,'verified membership');
  const grants=await envelope(grantResponse,grantsPath);
  check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&
    grants.permisos.every(p=>typeof p==='string'&&/^[^:\s]+:[^:\s]+$/.test(p)),'verified grants');
  stage='authenticated navigation';
  await page.waitForURL(u=>u.origin===FRONT&&u.pathname!=='/login',{timeout:45000});
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(({tenant,user})=>
    localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
    localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
    {tenant,user})).toBe(true);
  console.log('QA_LOTE10_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE10_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE10_LIVE_NO_GO:deployed source equivalence not established');
}

const familiasInventario=[{"path":"/inventario/movimientos","api":"/inventario/movimientos/paged","host":"app-movimientos-list","module":"MovimientosInventario"},{"path":"/inventario/transferencias","api":"/transferencias-inventario","host":"app-transferencias-list","module":"MovimientosInventario"},{"path":"/inventario/conteos","api":"/conteos-inventario","host":"app-conteos-inventario-list","module":"MovimientosInventario"},{"path":"/inventario/reservas","api":"/reservas-inventario","host":"app-reservas-inventario-list","module":"MovimientosInventario"},{"path":"/inventario/ajustes","api":"/inventario/ajustes","host":"app-ajustes-list","module":"Inventario"},{"path":"/inventario/existencias","api":"/existencias-variante","host":"app-existencias-variante-list","module":"Inventario"}];
const productMode=process.argv[2]==='productos';
check(process.argv.length===2 || (process.argv.length===3 && productMode),'unsupported mode');
const families=productMode?[{path:'/productos',api:'/productos',host:'app-productos-list',module:'Productos'}]:familiasInventario;
const protectedPaths=families.map(c=>c.api);
async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE10_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}

async function checkProduct(page,c,grants){
  check(can(grants,c,'Ver'),'authorized products');
  const checkedPage=async response=>{
    const d=await envelope(response,c.api);
    const url=new URL(response.url());
    check(d&&Array.isArray(d.items)&&d.page===Number(url.searchParams.get('page'))&&d.pageSize===Number(url.searchParams.get('pageSize'))&&
      Number.isSafeInteger(d.page)&&d.page>=1&&Number.isSafeInteger(d.pageSize)&&d.pageSize>0&&Number.isSafeInteger(d.totalCount)&&d.totalCount>=0&&
      d.totalPages===Math.ceil(d.totalCount/d.pageSize)&&d.items.length===Math.max(0,Math.min(d.pageSize,d.totalCount-(d.page-1)*d.pageSize))&&
      d.items.every(p=>p&&Number.isSafeInteger(p.id)&&p.id>0&&typeof p.nombre==='string'&&typeof p.activo==='boolean')&&
      new Set(d.items.map(p=>p.id)).size===d.items.length,'product page contract');
    return d;
  };
  const [initial]=await Promise.all([waitGet(page,c.api),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  const data=await checkedPage(initial);
  const host=page.locator(c.host);
  const table=host.getByRole('region',{name:'Tabla de productos',exact:true});
  await expect(table).toBeVisible();
  const names=table.locator('tbody .product-name');
  await expect(names).toHaveCount(data.items.length);
  if(data.items.length)await expect(names).toHaveText(data.items.map(p=>p.nombre));
  else await expect(table.getByText('No se encontraron productos con los filtros seleccionados.',{exact:true})).toBeVisible();
  await geometry(page,c.path,table);
  const filter=host.getByRole('textbox',{name:'Buscar productos',exact:true});
  const absent='qa-no-match-'+process.env.GITHUB_SHA.slice(0,20);
  const [filtered]=await Promise.all([waitGet(page,c.api,{search:absent,page:'1'}),filter.fill(absent)]);
  check((await checkedPage(filtered)).totalCount===0,'real filtered empty');
  await expect(names).toHaveCount(0);
  await expect(table.getByText('No se encontraron productos con los filtros seleccionados.',{exact:true})).toBeVisible();
  await geometry(page,c.path+' filtered empty',table);
  const [restored]=await Promise.all([waitGet(page,c.api,{page:'1'}),host.getByRole('button',{name:'Limpiar filtros',exact:true}).click()]);
  const recovery=await checkedPage(restored);
  await expect(names).toHaveCount(recovery.items.length);
  if(recovery.items.length)await expect(names).toHaveText(recovery.items.map(p=>p.nombre));
  let detailValidated=false;
  if(recovery.items.length){
    const row=recovery.items[0];
    const [resp]=await Promise.all([waitGet(page,c.api+'/'+row.id),table.locator('tbody tr').first().getByRole('button',{name:'Ver '+row.nombre,exact:true}).click()]);
    const detail=await envelope(resp,c.api+'/'+row.id);
    check(detail.id===row.id&&detail.nombre===row.nombre,'real product detail identity');
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByRole('heading',{name:row.nombre,exact:true})).toBeVisible();
    await geometry(page,c.path+' detail',dialog);
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    detailValidated=true;
  }
  const create=host.getByRole('button',{name:'Nuevo producto',exact:true});
  let formAccess='denied';
  if(can(grants,c,'Crear')){
    await create.click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByRole('heading',{name:'Nuevo producto',exact:true})).toBeVisible();
    await expect(dialog.locator('form#producto-form-institucional')).toBeVisible();
    await geometry(page,c.path+' create',dialog);
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    formAccess='opened-cancelled';
  }else await expect(create).toHaveCount(0);
  console.log('QA_LOTE11_PRODUCTOS_LIVE=PASS widths=16 writes=0 populated='+Boolean(recovery.items.length));
  return {path:c.path,responsive:16,businessWrites:0,readValidated:true,populated:recovery.items.length>0,detailValidated,formAccess,emptyValidated:true};
}
async function checkList(page,c,grants){
  check(can(grants,c,'Ver'),'authorized '+c.path);
  stage=c.path+' initial read';
  const [response]=await Promise.all([waitGet(page,c.api),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  const data=await envelope(response,c.api);
  check(data&&Array.isArray(data.items)&&Number.isSafeInteger(data.page)&&data.page>=1&&Number.isSafeInteger(data.pageSize)&&data.pageSize>0&&
    Number.isSafeInteger(data.totalCount)&&data.totalCount>=0&&data.totalPages===Math.ceil(data.totalCount/data.pageSize)&&
    data.items.length===Math.max(0,Math.min(data.pageSize,data.totalCount-(data.page-1)*data.pageSize))&&
    data.items.every(r=>r&&Number.isSafeInteger(r.id)&&r.id>0)&&new Set(data.items.map(r=>r.id)).size===data.items.length,'page '+c.path);
  const host=page.locator(c.host);
  await expect(host).toBeVisible();
  await expect(host.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);
  if(data.items.length)await expect(host.locator('tbody tr')).toHaveCount(data.items.length);
  else await expect(host.getByText(/No (se encontraron|hay)/).first()).toBeVisible();
  await geometry(page,c.path,host);
  let detailValidated=false;
  if(data.items.length && ['/inventario/movimientos','/inventario/existencias'].includes(c.path)){
    const row=data.items[0];
    const movement=c.path==='/inventario/movimientos';
    stage=c.path+' detalle: contrato';
    check(typeof row.productoNombre==='string'&&row.productoNombre.length>0,'detail product');
    stage=c.path+' detalle: abrir';
    const open=host.getByRole('button',{name:(movement?'Ver movimiento ':'Ver existencia ')+row.id,exact:true});
    await expect(open).toBeVisible();
    await open.click();
    const dialog=page.getByRole('dialog');
    stage=c.path+' detalle: diálogo';
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toBeVisible();
    stage=c.path+' detalle: título';
    await expect(dialog.getByRole('heading',{name:movement?'Movimiento de inventario #'+row.id:'Existencia: '+row.productoNombre,exact:true})).toBeVisible();
    stage=c.path+' detalle: nota de solo lectura';
    await expect(dialog.locator('.consulta-nota')).toHaveText(/^(?:visibility\s*)?Información de solo lectura$/);
    stage=c.path+' detalle: campo Producto';
    const product=dialog.locator('dl > div').filter({has:page.locator('dt').filter({hasText:/^Producto$/})}).locator('dd');
    await expect(product).toHaveCount(1);
    await expect(product).toBeVisible();
    await expect(product).toHaveText(row.productoNombre);
    await geometry(page,c.path+' detalle',dialog);
    stage=c.path+' detalle: cerrar';
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    detailValidated=true;
    console.log('QA_LOTE10_LIVE_DETAIL=PASS route='+c.path+' widths=16 writes=0');
  }
  if(data.items.length && c.path==='/inventario/reservas'){
    const row=data.items[0];
    stage=c.path+' detalle: solicitud';
    const path=c.api+'/'+row.id;
    const [detailResponse]=await Promise.all([
      waitGet(page,path),
      host.locator('tbody tr').first().getByRole('button',{name:'Ver reserva',exact:true}).click()
    ]);
    const detail=await envelope(detailResponse,path);
    check(detail.id===row.id&&detail.numero===row.numero&&Array.isArray(detail.detalles),'reserva: identidad');
    stage=c.path+' detalle: contenido';
    const dialog=page.getByRole('dialog');
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole('heading',{name:detail.numero,exact:true})).toBeVisible();
    const table=dialog.getByRole('table');
    await expect(table).toBeVisible();
    await expect(table.locator('tbody tr')).toHaveCount(detail.detalles.length);
    await geometry(page,c.path+' detalle',dialog);
    stage=c.path+' detalle: cerrar';
    await dialog.getByRole('button',{name:'Cerrar detalle',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    detailValidated=true;
    console.log('QA_LOTE10_LIVE_DETAIL=PASS route='+c.path+' widths=16 writes=0');
  }
  const formularios={
    '/inventario/transferencias':{boton:'Nueva transferencia',host:'app-transferencia-form',titulo:'Nueva transferencia'},
    '/inventario/conteos':{boton:'Nuevo conteo',host:'app-conteo-inventario-form',titulo:'Nuevo conteo'},
    '/inventario/reservas':{boton:'Nueva reserva',host:'app-reserva-inventario-form',titulo:'Nueva reserva'}
  };
  const config=formularios[c.path];
  let formAccess=null;
  if(config){
    stage=c.path+' alta modal: autorización';
    const nuevo=host.getByRole('button',{name:config.boton,exact:true});
    if(can(grants,c,'Crear')){
      if(data.items.length)await expect(host.locator('tbody tr')).toHaveCount(data.items.length);
      else await expect(host.getByText(/No (se encontraron|hay)/).first()).toBeVisible();
      await nuevo.click();
      const dialog=page.getByRole('dialog');
      const form=dialog.locator(config.host);
      await expect(dialog.getByRole('heading',{name:config.titulo,exact:true})).toBeVisible();
      await expect(form.locator('form')).toBeVisible();
      await geometry(page,c.path+' alta modal',dialog);
      await form.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(dialog).toHaveCount(0);
      formAccess='opened-cancelled';
    } else {
      await expect(nuevo).toHaveCount(0);
      formAccess='denied';
    }
    console.log('QA_LOTE10_LIVE_FORM=PASS route='+c.path+' access='+formAccess+' writes=0');
  }
  console.log('QA_LOTE10_LIVE_ROUTE=PASS route='+c.path+' populated='+Boolean(data.items.length)+' widths=16 writes=0');
  return {path:c.path,responsive:16,businessWrites:0,readValidated:true,populated:data.items.length>0,detailValidated,formAccess};
}
async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try{
      await guard(ctx);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
      try{
        await guard(anon);
        const page=await anon.newPage();
        let reads=0;
        page.on('request',r=>{
          const u=new URL(r.url());
          if(r.method()==='GET'&&protectedPaths.some(path=>apiMatch(u,path)||(u.origin===FRONT&&u.pathname.startsWith('/api'+path+'/'))))reads++;
        });
        for(const c of families){
          await page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'});
          await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
          await expect(page.locator(c.host)).toHaveCount(0);
        }
        check(reads===0,'anonymous protected reads');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const routes=[];
      for(const c of families)routes.push(await (productMode?checkProduct(page,c,grants):checkList(page,c,grants)));
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&routes.length===(productMode?1:6),'required routes and no writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes,businessWrites:0,skipped:0};
      writeFileSync(productMode?'qa-ui01-lote11-live.json':'qa-ui01-lote10-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log((productMode?'QA_LOTE11_LIVE':'QA_LOTE10_LIVE')+'=PASS routes='+routes.length+' widths=16 writes=0 populated='+routes.filter(r=>r.populated).length);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE10_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE10_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
