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
function check(value, label) { if (!value) throw Error('QA_LOTE05_LIVE_NO_GO:' + label); }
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
  check(gitBlob(front,'frontend')===gitBlob(head,'frontend'), 'served frontend equals verified qa tree');
  check(gitBlob(back,'backend')===gitBlob(head,'backend'), 'served backend equals verified qa tree');
  return {back,front};
}

let stage='scope';
let businessWrites=0;
// Un solo proveedor de prueba, únicamente si el catálogo QA está vacío.
const fixture={phase:'closed',name:'',description:'',id:null,post:0,deleted:0};
async function fixtureRequest(r,url,method) {
  if(fixture.phase==='closed' || url.origin!==FRONT || url.search) return false;
  const h=await r.allHeaders();
  if(!h.authorization?.startsWith('Bearer ')||h['x-empresa-id']!==process.env.QA_LIVE_TENANT) return false;
  if(fixture.phase==='create'&&method==='POST'&&apiMatch(url,'/proveedores')&&fixture.post===0){
    const value=r.postDataJSON();
    if(!value||value.nombre!==fixture.name||value.direccion!==fixture.description||value.activo!==true||
       Object.keys(value).some(k=>!['nombre','direccion','activo'].includes(k)))return false;
    fixture.post++;
    return true;
  }
  if(fixture.phase==='delete'&&method==='DELETE'&&Number.isSafeInteger(fixture.id)&&fixture.id>0&&
      apiMatch(url,'/proveedores/'+fixture.id)&&fixture.post===1&&fixture.deleted===0&&!r.postData()){
    fixture.deleted++;
    return true;
  }
  return false;
}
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
async function guard(ctx,allowFixture=false) {
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),method=r.method();
    if (!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && url.origin===FRONT &&
          ['/api/auth/login','/api/auth/renovar'].includes(url.pathname))) {
      if(allowFixture && await fixtureRequest(r,url,method)){
        await route.continue();
        return;
      }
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
      console.log('QA_LOTE05_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE05_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE05_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE05_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE05_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE05_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE05_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE05_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE05_LIVE_CONTEXT=PASS');
  return grants;
}


const supplier={path:'/proveedores',create:'/proveedores/nuevo',edit:'/proveedores/1/editar',module:'Proveedores',
  host:'app-proveedor-form',form:'proveedor-form-institucional',field:'activo',paged:false};
async function formCheck(page,c,id,grants) {
  const edit=id!==null,canonical=edit?c.edit:c.create;
  const target=edit?c.path+'/'+id+'/editar':c.create;
  stage=canonical+' permission';
  check(can(grants,c,edit?'Editar':'Crear')&&can(grants,c,'Ver'),'required effective permission '+canonical);
  const host=page.locator(c.host),form=host.locator('form#'+c.form);
  const name=form.locator('input[formControlName="nombre"]');
  const save=form.locator('button[type="submit"]');
  const retry=host.getByRole('button',{name:'Reintentar proveedor',exact:true});
  const error=host.getByRole('alert').filter({hasText:'No se pudo cargar el registro.'});
  const draft='Borrador QA sin guardar';
  let detailRecovered=false,galleryRecovered=false;
  await page.setViewportSize({width:1280,height:900});
  if(edit) {
    const detail=c.path+'/'+id;
    const galleryPath=detail+'/galeria/empresas/'+process.env.QA_LIVE_TENANT;
    const exact=u=>apiMatch(u,detail);
    const exactGallery=u=>apiMatch(u,galleryPath);
    let failed=0;
    const reject=async route=>{
      if(route.request().method()==='GET'){
        failed++;
        await route.fulfill({status:503,contentType:'application/json',
          body:JSON.stringify({success:false,data:null,message:'QA temporary transport',errors:[]})});
      }else await route.fallback();
    };
    stage=canonical+' unavailable detail';
    await page.route(exact,reject);
    try{
      const [response]=await Promise.all([waitGet(page,detail,{},503),page.goto(FRONT+target,{waitUntil:'domcontentloaded'})]);
      check(response.status()===503&&failed===1,'observed detail GET failure');
      await expect(error).toBeVisible();
      await expect(name).toBeDisabled();
      await expect(save).toBeDisabled();
      await expect(retry).toBeEnabled();
      await expect(host.locator('app-registro-galeria')).toHaveCount(0);
      for(const width of [390,320]){
        await page.setViewportSize({width,height:900});
        await expect(retry).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      }
    }finally{await page.unroute(exact,reject);}
    stage=canonical+' detail recovery';
    const galleryReject=async route=>{
      if(route.request().method()==='GET')await route.fulfill({status:503,contentType:'application/json',
        body:JSON.stringify({success:false,data:null,message:'QA temporary transport',errors:[]})});
      else await route.fallback();
    };
    await page.route(exactGallery,galleryReject);
    const gallery=host.locator('app-registro-galeria');
    try{
      const [response,photos]=await Promise.all([waitGet(page,detail),waitGet(page,galleryPath,{},503),retry.click()]);
      const record=await envelope(response,detail);
      check(record.id===id&&typeof record.nombre==='string'&&record.nombre.trim().length>0&&typeof record.activo==='boolean','existing real record');
      await expect(name).toHaveValue(record.nombre);
      await expect(name).toBeEnabled();
      await expect(error).toHaveCount(0);
      await expect(retry).toHaveCount(0);
      detailRecovered=true;
      check(photos.status()===503,'gallery transport failure observed');
      await expect(gallery.getByRole('alert')).toContainText('No se pudo cargar la galería.');
      await expect(gallery.locator('input[type="file"]')).toHaveCount(0);
      await name.fill(draft);
      // Legacy contact values may require correction. Only the unsaved draft is touched.
      for(const field of ['telefono','documento','correo','direccion'])
        await form.locator('input[formControlName="'+field+'"]').clear();
      await expect(save).toBeEnabled();
    }finally{await page.unroute(exactGallery,galleryReject);}
    stage=canonical+' real gallery recovery';
    const [response]=await Promise.all([waitGet(page,galleryPath),gallery.getByRole('button',{name:'Recargar fotos',exact:true}).click()]);
    const actual=await envelope(response,galleryPath);
    check(typeof actual.version==='string'&&(actual.version===''||/^[a-f0-9]{32}$/.test(actual.version))&&
      Array.isArray(actual.imagenes)&&actual.imagenes.length<=5&&Number.isInteger(actual.retirosPendientes)&&
      actual.retirosPendientes>=0&&actual.retirosPendientes<=50&&
      (!!actual.version||(actual.imagenes.length===0&&actual.retirosPendientes===0))&&
      actual.imagenes.every((x,i)=>x&&/^[a-f0-9]{32}$/.test(x.id)&&x.portada===(i===0))&&
      new Set(actual.imagenes.map(x=>x.id)).size===actual.imagenes.length,'private gallery contract');
    await expect(gallery.getByRole('alert')).toHaveCount(0);
    await expect(gallery.locator('.gallery-item')).toHaveCount(actual.imagenes.length);
    await expect(gallery.locator('input[type="file"]')).toHaveCount(1);
    await expect(name).toHaveValue(draft);
    galleryRecovered=true;
  }else{
    stage=canonical+' new form';
    await page.goto(FRONT+target,{waitUntil:'domcontentloaded'});
    await expect(name).toBeEnabled();
    await expect(name).toHaveValue('');
    await expect(save).toBeDisabled();
    await name.fill('   ');
    await expect(save).toBeDisabled();
    await name.fill('N'.repeat(201));
    await expect(save).toBeDisabled();
    await name.fill(draft);
    for(const [field,limit] of [['telefono',30],['documento',50],['direccion',300]]){
      const input=form.locator('input[formControlName="'+field+'"]');
      await input.fill('X'.repeat(limit+1));
      await expect(save).toBeDisabled();
      await input.clear();
    }
    const mail=form.locator('input[formControlName="correo"]');
    await mail.fill('correo inválido');
    await expect(save).toBeDisabled();
    await mail.clear();
    await expect(host.locator('app-registro-galeria')).toHaveCount(0);
  }
  await expect(name).toHaveValue(draft);
  await expect(save).toBeEnabled();
  stage=canonical+' responsive';
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=canonical+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(name).toBeVisible();
    await expect(save).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE05_LIVE_WIDTH=PASS route='+canonical+' width='+width);
  }
  stage=canonical+' discard';
  await host.getByRole('link',{name:'Cancelar',exact:true}).click();
  await page.waitForURL(u=>u.origin===FRONT&&u.pathname===c.path);
  check(businessWrites===0,'zero unauthorized business writes '+canonical);
  console.log('QA_LOTE05_LIVE_ROUTE=PASS route='+canonical+' widths=16 detail='+detailRecovered+' gallery='+galleryRecovered+' discard=PASS writes=0');
  return {path:canonical,edit,realRecord:edit,detailRecovered,galleryRecovered,validations:true,discarded:true,responsive:16,businessWrites:0};
}
async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE05_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE05_LIVE_NO_GO:deployed source equivalence not established');
}
async function supplierRows(page,c) {
  const [response]=await Promise.all([waitGet(page,c.path,{},null,90000),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  return (await listData(response,c)).items;
}
function ownFixture(row) {
  return row.nombre===fixture.name&&row.direccion===fixture.description&&row.totalCompras===0&&row.totalComprado===0&&row.activo===true&&
    (fixture.id===null||row.id===fixture.id);
}
function mutationResponse(page,path,method) {
  return page.waitForResponse(r=>apiMatch(new URL(r.url()),path)&&r.request().method()===method,{timeout:90000});
}
async function createSupplierFixture(page,c,grants) {
  stage='supplier fixture permissions';
  check(['Ver','Crear','Editar','EliminarLogico'].every(action=>can(grants,c,action)),'fixture creation and logical cleanup permissions');
  check(/^[1-9]\d{0,19}$/.test(process.env.GITHUB_RUN_ID||''),'fixture execution identity');
  fixture.name='QA temporal lote 05 '+process.env.GITHUB_RUN_ID;
  fixture.description='Prueba de edición QA; retirar al finalizar la ejecución '+process.env.GITHUB_RUN_ID;
  stage='supplier fixture create';
  await page.setViewportSize({width:1280,height:900});
  await page.goto(FRONT+c.create,{waitUntil:'domcontentloaded'});
  const form=page.locator('app-proveedor-form form#proveedor-form-institucional');
  await expect(form.locator('input[formControlName="nombre"]')).toBeEnabled();
  await form.locator('input[formControlName="nombre"]').fill(fixture.name);
  await form.locator('input[formControlName="direccion"]').fill(fixture.description);
  await form.locator('button[type="submit"]').click();
  const dialog=page.locator('.solqaryn-modal--s');
  await expect(dialog.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
  fixture.phase='create';
  try {
    const [response]=await Promise.all([mutationResponse(page,c.path,'POST'),dialog.getByRole('button',{name:'Guardar',exact:true}).click()]);
    const record=await envelope(response,c.path,201);
    check(fixture.post===1&&Number.isSafeInteger(record.id)&&record.id>0&&ownFixture(record),'real fixture created');
    fixture.id=record.id;
    await page.waitForURL(u=>u.origin===FRONT&&u.pathname===c.path,{timeout:45000});
  } finally {fixture.phase='closed';}
  const rows=await supplierRows(page,c);
  check(rows.filter(x=>x.nombre===fixture.name).length===1&&rows.some(ownFixture),'fixture persisted in authorized catalog');
  console.log('QA_LOTE05_SUPPLIER_FIXTURE=CREATED writes=1');
  return fixture.id;
}
async function cleanupSupplierFixture(page,c) {
  stage='supplier fixture cleanup readback';
  fixture.phase='closed';
  // No repetir POST ambiguo. Localizar sólo el registro propio y sin compras.
  await page.setViewportSize({width:1280,height:900});
  const rows=await supplierRows(page,c);
  const matches=rows.filter(x=>x.nombre===fixture.name);
  check(matches.length<=1,'unique cleanup record');
  if(matches.length===0){
    check(fixture.id===null,'created fixture unexpectedly missing');
    console.log('QA_LOTE05_SUPPLIER_FIXTURE=NO_RECORD_AFTER_FAILED_CREATE');
    return false;
  }
  const record=matches[0];
  check(ownFixture(record),'owned fixture identity and no purchases before cleanup');
  fixture.id=record.id;
  const row=page.getByRole('row').filter({has:page.getByRole('cell',{name:fixture.name,exact:true})});
  await expect(row).toHaveCount(1);
  await row.locator('button[title="Eliminar"]').click();
  const dialog=page.locator('.solqaryn-modal--s');
  await expect(dialog.getByRole('heading',{name:'Eliminar proveedor',exact:true})).toBeVisible();
  await expect(dialog).toContainText(fixture.name);
  stage='supplier fixture logical cleanup';
  fixture.phase='delete';
  try {
    const [response]=await Promise.all([mutationResponse(page,c.path+'/'+fixture.id,'DELETE'),dialog.getByRole('button',{name:'Eliminar',exact:true}).click()]);
    const data=await envelope(response,c.path+'/'+fixture.id);
    check(fixture.deleted===1&&data&&Object.keys(data).length===0,'logical cleanup confirmed');
  } finally {fixture.phase='closed';}
  const after=await supplierRows(page,c);
  const retired=after.filter(x=>x.id===fixture.id&&x.nombre===fixture.name&&x.direccion===fixture.description);
  check(retired.length===1&&retired[0].activo===false&&retired[0].totalCompras===0&&retired[0].totalComprado===0,'fixture inactive, history retained');
  console.log('QA_LOTE05_SUPPLIER_FIXTURE=INACTIVE_HISTORY_RETAINED');
  console.log('QA_LOTE05_SUPPLIER_FIXTURE=CLEANED writes=1');
  return true;
}
async function supplierEditCheck(page,grants) {
  const c=supplier;
  check(c&&can(grants,c,'Ver')&&can(grants,c,'Editar'),'authorized supplier edit');
  stage='supplier fixture discovery';
  const rows=await supplierRows(page,c);
  if(rows.length>0) {
    const id=(rows.find(x=>x.activo)||rows[0]).id;
    const route=await formCheck(page,c,id,grants);
    return {route,fixture:{mode:'existing',created:false,cleaned:false,post:0,deleted:0}};
  }
  let route,cleaned=false;
  try {
    const id=await createSupplierFixture(page,c,grants);
    route=await formCheck(page,c,id,grants);
  } finally {
    if(fixture.post===1)cleaned=await cleanupSupplierFixture(page,c);
  }
  check(route&&cleaned&&fixture.post===1&&fixture.deleted===1&&businessWrites===0,'fixture lifecycle complete');
  return {route,fixture:{mode:'temporary',created:true,cleaned:true,post:1,deleted:1}};
}
async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try{
      await guard(ctx,true);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
      try{
        await guard(anon);
        const page=await anon.newPage();
        let protectedReads=0;
        page.on('request',r=>{
          const u=new URL(r.url());
          if(r.method()==='GET'&&(apiMatch(u,supplier.path)||(u.origin===FRONT&&u.pathname.startsWith('/api'+supplier.path+'/'))))protectedReads++;
        });
        for(const path of [supplier.create,supplier.edit]){
          stage='anonymous '+path;
          await page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
          await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
          await expect(page.locator(supplier.host)).toHaveCount(0);
        }
        check(protectedReads===0,'anonymous protected reads');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const created=await formCheck(page,supplier,null,grants);
      const checked=await supplierEditCheck(page,grants);
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&created.responsive===16&&checked.route.responsive===16,'complete without unauthorized writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes:[created,checked.route],
        fixture:checked.fixture,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote05-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE05_LIVE=PASS routes=2 widths=16 fixture='+checked.fixture.mode+' post='+checked.fixture.post+' deleted='+checked.fixture.deleted);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE05_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE05_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
