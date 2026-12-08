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
function check(value, label) { if (!value) throw Error('QA_LOTE06_LIVE_NO_GO:' + label); }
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
  const exactFrontend=gitBlob(front,'frontend')===gitBlob(head,'frontend');
  if(!exactFrontend){
    const failed='3a01ff29f969e2cdf6945f15066fe7c4fc519519';
    check(execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim()===failed&&
      gitBlob(front,'frontend')===gitBlob(failed,'frontend'),'served frontend exact recovery base');
    execFileSync('git',['diff','--exit-code',failed,head,'--','frontend',':!frontend/src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts'],{stdio:'ignore'});
  }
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
      console.log('QA_LOTE06_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE06_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE06_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE06_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE06_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE06_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE06_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE06_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE06_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE06_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE06_LIVE_NO_GO:deployed source equivalence not established');
}

const families=[
  {path:'/almacenes',host:'app-almacenes-list',form:'app-almacen-form',module:'Almacenes',field:'activo',paged:true,codeSelector:true,
    catalog:'/sucursales/activas',catalogField:'activa',filter:'Sucursal',owner:'sucursalId',
    title:'Nuevo almacén',editTitle:'Editar almacén',empty:'No hay almacenes que coincidan con los filtros.'},
  {path:'/ubicaciones-almacen',host:'app-ubicaciones-almacen-list',form:'app-ubicacion-almacen-form',module:'UbicacionesAlmacen',field:'activa',paged:true,codeSelector:true,
    catalog:'/almacenes/activos',catalogField:'activo',filter:'Almacén',owner:'almacenId',
    title:'Nueva ubicación',editTitle:'Editar ubicación',empty:'No hay ubicaciones que coincidan con los filtros.'}
];
async function choose(page,selector,label){
  await expect(selector).not.toHaveAttribute('aria-disabled','true');
  await selector.locator('.mat-mdc-select-arrow-wrapper').click();
  await page.getByRole('option',{name:label,exact:true}).click();
  await expect(selector).toHaveAttribute('aria-expanded','false');
}
async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE06_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}
function catalogData(rows,field){
  check(Array.isArray(rows)&&rows.every(r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&
    typeof r.codigo==='string'&&r.codigo.trim()&&typeof r.nombre==='string'&&r.nombre.trim()&&r[field]===true)&&
    new Set(rows.map(r=>r.id)).size===rows.length,'active catalog contract');
  return rows;
}
async function rejectedGet(page,path,callback){
  const match=u=>apiMatch(u,path);
  const reject=async route=>{
    if(route.request().method()==='GET')await route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({success:false,data:[],message:'QA temporary rejected catalog',errors:[]})});
    else await route.fallback();
  };
  await page.route(match,reject);
  try{await callback();}finally{await page.unroute(match,reject);}
}
async function checkList(page,c,grants){
  check(can(grants,c,'Ver')&&can(grants,c,'Crear')&&can(grants,c,'Editar'),'authorized list and modal '+c.path);
  const host=page.locator(c.host);
  const filter=host.getByRole('combobox',{name:c.filter,exact:true});
  const table=host.getByRole('table');
  const retry=host.getByRole('button',{name:'Reintentar catálogos',exact:true});
  let initial;
  stage=c.path+' list and catalog rejection';
  await rejectedGet(page,c.catalog,async()=>{
    const [response,failed]=await Promise.all([waitGet(page,c.path),waitGet(page,c.catalog),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
    initial=await listData(response,c);
    check((await failed.json()).success===false,'catalog rejection observed');
    await expect(retry).toBeVisible();
    await expect(filter).toHaveAttribute('aria-disabled','true');
  });
  stage=c.path+' real catalog recovery';
  const [recovered,typesResponse]=await Promise.all([waitGet(page,c.catalog),waitGet(page,c.path+'/tipos'),retry.click()]);
  const owners=catalogData(await envelope(recovered,c.catalog),c.catalogField);
  const types=await envelope(typesResponse,c.path+'/tipos');
  check(Array.isArray(types)&&types.length>0&&types.every(t=>t&&typeof t.codigo==='string'&&t.codigo.trim()&&typeof t.nombre==='string'&&t.nombre.trim())&&new Set(types.map(t=>t.codigo)).size===types.length,'types catalog contract');
  await expect(retry).toHaveCount(0);
  await expect(filter).not.toHaveAttribute('aria-disabled','true');
  await expect(table).toBeVisible();
  if(initial.items.length===0)await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
  else {
    await expect(table.locator('tbody tr')).toHaveCount(initial.items.length);
    await expect(table.locator('tbody tr').first()).toContainText(initial.items[0].codigo);
  }
  const search=host.locator('input[matinput]');
  const tag='QA-SIN-COINCIDENCIA-'+process.env.GITHUB_RUN_ID;
  stage=c.path+' search and real empty';
  const [filtered]=await Promise.all([waitGet(page,c.path,{buscar:tag,pagina:'1'}),search.fill(tag)]);
  check((await listData(filtered,c)).total===0,'empty filter readback');
  await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
  const [cleared]=await Promise.all([waitGet(page,c.path,{pagina:'1',tamanoPagina:'10'}),host.getByRole('button',{name:'Limpiar',exact:true}).click()]);
  const rows=await listData(cleared,c);
  await expect(search).toHaveValue('');
  let parentFilter=false;
  if(c.path==='/ubicaciones-almacen'&&owners.length){
    stage=c.path+' parent recovery';
    const parent=host.getByRole('combobox',{name:'Nivel / padre',exact:true});
    await expect(parent).toHaveAttribute('aria-disabled','true');
    await rejectedGet(page,c.path+'/activas',async()=>{
      const [failed]=await Promise.all([waitGet(page,c.path+'/activas',{almacenId:String(owners[0].id)}),choose(page,filter,owners[0].codigo+' · '+owners[0].nombre)]);
      check((await failed.json()).success===false,'rejected parent catalog');
      await expect(host.getByRole('button',{name:'Reintentar ubicaciones padre',exact:true})).toBeVisible();
      await expect(parent).toHaveAttribute('aria-disabled','true');
    });
    const [valid]=await Promise.all([waitGet(page,c.path+'/activas',{almacenId:String(owners[0].id)}),host.getByRole('button',{name:'Reintentar ubicaciones padre',exact:true}).click()]);
    const parents=catalogData(await envelope(valid,c.path+'/activas'),'activa');
    check(parents.every(p=>p.almacenId===owners[0].id),'parent owner');
    await expect(parent).not.toHaveAttribute('aria-disabled','true');
    const [root]=await Promise.all([waitGet(page,c.path,{almacenId:String(owners[0].id),soloRaiz:'true'}),choose(page,parent,'Solo raíz')]);
    const roots=await listData(root,c);
    check(roots.items.every(p=>p.almacenId===owners[0].id&&p.ubicacionPadreId==null),'root filter');
    await Promise.all([waitGet(page,c.path,{pagina:'1'}),host.getByRole('button',{name:'Limpiar',exact:true}).click()]);
    await expect(parent).toHaveAttribute('aria-disabled','true');
    parentFilter=true;
  }
  await geometry(page,c.path,table);
  stage=c.path+' create modal';
  const dialog=page.locator('.solqaryn-modal--l');
  const save=dialog.getByRole('button',{name:'Guardar',exact:true});
  const name=dialog.locator('input[formcontrolname="nombre"]');
  await rejectedGet(page,c.catalog,async()=>{
    await host.getByRole('button',{name:c.title,exact:true}).click();
    await expect(dialog.getByRole('button',{name:'Reintentar registro',exact:true})).toBeVisible();
    await expect(save).toBeDisabled();
  });
  const [modalCatalog]=await Promise.all([waitGet(page,c.catalog),dialog.getByRole('button',{name:'Reintentar registro',exact:true}).click()]);
  const modalOwners=catalogData(await envelope(modalCatalog,c.catalog),c.catalogField);
  await expect(name).toBeEnabled();
  await expect(save).toBeDisabled();
  let ownerAvailable=modalOwners.length>0;
  if(ownerAvailable){
    await choose(page,dialog.locator('mat-select[formcontrolname="'+c.owner+'"]'),modalOwners[0].codigo+' · '+modalOwners[0].nombre);
    await choose(page,dialog.locator('mat-select[formcontrolname="tipo"]'),types[0].nombre);
    await dialog.locator('input[formcontrolname="codigo"]').fill('QA-DESCARTE');
    await name.fill('   ');
    await expect(save).toBeDisabled();
    await name.fill('QA borrador descartado');
    await expect(save).toBeEnabled();
  }else{
    await name.fill('QA sin propietario');
    await expect(save).toBeDisabled();
  }
  await geometry(page,c.path+'/alta',name);
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  let edit=false,gallery=false;
  if(rows.items.length>0){
    stage=c.path+' real edit modal';
    const record=rows.items[0];
    const row=table.locator('tbody tr').filter({hasText:record.codigo});
    const button=row.getByRole('button',{name:'Editar '+record.nombre,exact:true});
    const endpoint=c.path+'/'+record.id;
    const [detail]=await Promise.all([waitGet(page,endpoint),button.click()]);
    const actual=await envelope(detail,endpoint);
    check(actual.id===record.id&&actual.codigo===record.codigo,'real edit record');
    await expect(name).toHaveValue(actual.nombre);
    await expect(name).toBeEnabled();
    const photos=dialog.locator('app-registro-galeria');
    await expect(photos).toBeVisible();
    await expect(photos.getByRole('heading',{name:'Fotografías del registro'})).toBeVisible();
    await expect(photos.locator('input[type="file"]')).toHaveCount(1);
    await expect(photos.getByRole('alert')).toHaveCount(0);
    gallery=true;
    await name.fill('QA borrador de edición');
    await geometry(page,c.path+'/edicion',name);
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    edit=true;
  }
  console.log('QA_LOTE06_LIVE_ROUTE=PASS route='+c.path+' widths=16 modal=16 owner='+ownerAvailable+' populated='+edit+' gallery='+gallery+' parents='+parentFilter+' writes=0');
  return {path:c.path,responsive:16,modalResponsive:16,realEmpty:true,catalogRecovered:true,createRecovered:true,
    ownerAvailable,populatedEdit:edit,gallery,parentFilter,businessWrites:0};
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
          if(r.method()==='GET'&&families.some(c=>apiMatch(u,c.path)||(u.origin===FRONT&&u.pathname.startsWith('/api'+c.path+'/'))))reads++;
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
      for(const c of families)routes.push(await checkList(page,c,grants));
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&routes.length===2,'two routes and no writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote06-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE06_LIVE=PASS routes=2 widths=16 writes=0 populated='+routes.filter(r=>r.populatedEdit).length);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE06_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE06_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
