import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE02_LIVE_NO_GO:' + label); }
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

const routes = [
  { path:'/categorias', module:'Categorias', heading:'Categorías', search:'Buscar por nombre', clear:'Limpiar filtros', create:'Nueva categoría', field:'activa', state:'Activa', inactive:'Inactiva', error:'No fue posible cargar las categorías', nameCell:1 },
  { path:'/sucursales', module:'Sucursales', heading:'Sucursales', search:'Buscar sucursal', clear:'Limpiar', create:'Nueva sucursal', field:'activa', state:'Activa', inactive:'Inactiva', error:'No fue posible cargar las sucursales', nameCell:2, nameSelector:'strong', codeSelector:'td:first-child .code-chip', paged:true },
  { path:'/proveedores', module:'Proveedores', heading:'Proveedores', search:'Buscar por nombre', clear:'Limpiar filtros', create:'Nuevo proveedor', field:'activo', state:'Activo', inactive:'Inactivo', error:'No fue posible cargar los proveedores', nameCell:1 },
  { path:'/clientes', module:'Clientes', heading:'Clientes', search:'Buscar clientes', clear:'Limpiar filtros', create:'Nuevo cliente', field:'activo', state:'Activo', inactive:'Inactivo', error:'No fue posible cargar los clientes', nameCell:1, clientPage:true },
  { path:'/tipo-clientes', module:'TiposClientes', heading:'Clasificaciones de Clientes', search:'Buscar por nombre o código', clear:'Limpiar filtros', create:'Nueva clasificación', field:'activo', state:'Activo', inactive:'Inactivo', error:'No fue posible cargar las clasificaciones', nameCell:2, nameSelector:'.badge-tipo', codeSelector:'.codigo-tecnico', codeParens:true }
];
const pendingRoutes=routes.filter(c=>c.path==='/tipo-clientes');
const priorEvidence={run:47914134395,job:146959474021,sha:'d1d5aa47b03d2a08b2a6f044a77fc754998190f3',
  routes:['/categorias','/sucursales','/proveedores','/clientes']};
const norm = x => String(x ?? '').replace(/\s+/g,' ').trim();
const ordered = a => JSON.stringify(a.map(x=>JSON.stringify(x)).sort());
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
    await route.continue();
  });
}
async function envelope(response,path) {
  check(response.status()===200,'HTTP status '+path);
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
function rowExpected(c,r,grants) {
  const active=r[c.field];
  const protectedState=c.codeParens&&(r.codigo==='SIN_CLASIFICAR'||r.esPredeterminado);
  const protectedDelete=c.codeParens&&(r.esSistema||r.esPredeterminado||r.totalClientesAsignados!==0);
  return [norm(r.nombre), c.codeSelector?norm(c.codeParens?'('+r.codigo+')':r.codigo):'',
    active, !protectedState&&can(grants,c,active?'Desactivar':'Activar'),
    can(grants,c,'Editar'), !protectedDelete&&can(grants,c,'EliminarLogico')];
}
async function visibleItems(page,c,items) {
  if(!c.clientPage)return items;
  const ids=await page.evaluate(list=>[...list].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es',{sensitivity:'base'})).slice(0,10).map(x=>x.id),
    items.map(x=>({id:x.id,nombre:x.nombre})));
  return ids.map(id=>items.find(x=>x.id===id));
}
async function reconcile(page,c,items,grants) {
  const host=page.locator('app-'+c.path.slice(1)+'-list');
  const expected=ordered((await visibleItems(page,c,items)).map(r=>rowExpected(c,r,grants)));
  const rows=host.locator('table.app-data-table tbody tr:has(td.actions)');
  await expect(host.locator('table.app-data-table')).toBeVisible();
  await expect.poll(async()=>{
    const tuples=await rows.evaluateAll((elements,cfg)=>elements.map(row=>{
      const norm=x=>String(x??'').replace(/\s+/g,' ').trim();
      const name=row.querySelector('td:nth-child('+cfg.nameCell+')'+(cfg.nameSelector?' '+cfg.nameSelector:''));
      const state=row.querySelector('td.app-col-center');
      const sw=state?.querySelector('[role="switch"]');
      const badge=state?.querySelector('span.badge');
      const active=sw?sw.getAttribute('aria-checked')==='true':norm(badge?.textContent)===cfg.state;
      if(!name||(!sw&&!badge)||(!sw&&![cfg.state,cfg.inactive].includes(norm(badge?.textContent)))||
         (sw&&!['true','false'].includes(sw.getAttribute('aria-checked')))) return ['invalid-row'];
      return [norm(name.textContent),cfg.codeSelector?norm(row.querySelector(cfg.codeSelector)?.textContent):'',
        active,!!sw,!!row.querySelector('button[title="Editar"]'),!!row.querySelector('button[title="Eliminar"]')];
    }),c);
    return ordered(tuples)===expected;
  },{timeout:30000}).toBe(true);
  if(items.length===0)await expect(host.locator('table.app-data-table tbody td.empty')).toBeVisible();
  else await expect(rows.first()).toBeVisible();
  return rows;
}
async function selectState(page,host,label) {
  await host.getByRole('combobox',{name:'Estado',exact:true}).click();
  await page.getByRole('option',{name:label,exact:true}).click();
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
      console.log('QA_LOTE02_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE02_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE02_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE02_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE02_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE02_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE02_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE02_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE02_LIVE_CONTEXT=PASS');
  return grants;
}

async function routeCheck(page,c,grants) {
  const host=page.locator('app-'+c.path.slice(1)+'-list');
  stage=c.path+' initial';
  check(can(grants,c,'Ver'),'designated account lacks read permission '+c.path);
  const [first]=await Promise.all([waitGet(page,c.path),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  let original=await listData(first,c);
  await expect(host.locator('h1')).toHaveText(c.heading);
  const search=host.getByRole('textbox',{name:c.search,exact:true});
  await expect(search).toBeVisible();
  await expect(host.getByRole('button',{name:c.create,exact:true})).toHaveCount(can(grants,c,'Crear')?1:0);
  let rows=await reconcile(page,c,original.items,grants);
  const initialRows=await rows.count();
  if(c.path==='/tipo-clientes')check(initialRows>0,'classification detail recovery requires a real populated list');

  stage=c.path+' detail';
  if(initialRows>0) {
    const row=rows.first();
    // CSS uppercases .badge-tipo visually. Identity is the exact original
    // DOM value already reconciled against the real API, not innerText.
    const nameCell=row.locator('td:nth-child('+c.nameCell+')'+(c.nameSelector?' '+c.nameSelector:''));
    await expect(nameCell).toBeVisible();
    const expectedName=norm(await nameCell.textContent());
    const displayedCode=c.codeSelector?norm(await row.locator(c.codeSelector).textContent()):'';
    if(c.codeParens)check(displayedCode.startsWith('(')&&displayedCode.endsWith(')'),'technical code delimiters '+c.path);
    const expectedCode=c.codeParens?norm(displayedCode.slice(1,-1)):displayedCode;
    check(original.items.some(item=>norm(item.nombre)===expectedName&&
      (!c.codeSelector||norm(item.codigo)===expectedCode)), 'detail row identity matches API '+c.path);
    const detailButton=row.locator('button[title="Ver detalle"]');
    stage=c.path+' detail open';
    await expect(detailButton).toBeVisible();
    await expect(detailButton).toBeEnabled();
    await detailButton.click();
    const detail=page.locator('app-consulta-registro-dialog');
    await expect(detail).toHaveCount(1);
    await expect(detail).toBeVisible();
    stage=c.path+' detail read-only notice';
    const note=detail.locator('.consulta-nota');
    await expect(note).toBeVisible();
    // The shared template contains an aria-hidden material icon whose text is
    // "visibility". Verify the literal visible notice, not that decorative glyph.
    await expect.poll(async()=>await note.evaluate(el=>Array.from(el.childNodes)
      .filter(n=>n.nodeType===Node.TEXT_NODE)
      .map(n=>n.textContent).join(' ').replace(/\s+/g,' ').trim()
    )==='Información de solo lectura').toBe(true);
    stage=c.path+' detail title identity';
    const expectedTitle=({'/categorias':'Categoría: ','/sucursales':'Sucursal: ','/proveedores':'Proveedor: ','/clientes':'Cliente: ','/tipo-clientes':'Clasificación: '})[c.path]+expectedName;
    await expect(detail.locator('h2[mat-dialog-title]')).toBeVisible();
    await expect.poll(async()=>norm(await detail.locator('h2[mat-dialog-title]').textContent())===expectedTitle).toBe(true);
    async function verifyField(label,expected) {
      await expect.poll(async()=>{
        const value=await detail.locator('dl.consulta-campos dt').evaluateAll((nodes,label)=>{
          const matches=nodes.filter(n=>n.textContent.trim()===label);
          const dd=matches[0]?.nextElementSibling;
          return matches.length===1&&dd?.tagName==='DD'?dd.textContent:null;
        },label);
        return value!==null&&norm(value)===expected;
      }).toBe(true);
    }
    stage=c.path+' detail name identity';
    await verifyField('Nombre',expectedName);
    if(c.codeSelector) {
      stage=c.path+' detail code identity';
      check(expectedCode.length>0,'detail code exists '+c.path);
      await verifyField('Código',expectedCode);
    }
    stage=c.path+' detail close';
    await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(detail).toHaveCount(0);
    await expect(row).toBeVisible();
    console.log('QA_LOTE02_LIVE_DETAIL=PASS route='+c.path);
  }

  stage=c.path+' responsive';
  for(const width of widths) {
    await page.setViewportSize({width,height:width<768?900:1080});
    await expect(host.locator('h1')).toBeVisible();
    await expect(search).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth<=2)).toBe(true);
  }
  await page.setViewportSize({width:1280,height:900});

  stage=c.path+' status filters';
  for(const active of [true,false]) {
    const label=c.paged?(active?'Activas':'Inactivas'):(active?'Activos':'Inactivos');
    if(c.paged) {
      const [response]=await Promise.all([waitGet(page,c.path,{activa:String(active)}),selectState(page,host,label)]);
      const filtered=await listData(response,c);
      check(filtered.items.every(x=>x[c.field]===active),'server status filter '+c.path);
      await reconcile(page,c,filtered.items,grants);
    } else {
      await selectState(page,host,label);
      await reconcile(page,c,original.items.filter(x=>x[c.field]===active),grants);
    }
  }
  const clear=host.getByRole('button',{name:c.clear,exact:true});
  async function reset() {
    if(c.paged) {
      const [response]=await Promise.all([waitGet(page,c.path,{activa:null,buscar:null}),clear.click()]);
      original=await listData(response,c);
    } else await clear.click();
    await reconcile(page,c,original.items,grants);
  }
  await reset();

  stage=c.path+' search';
  const unmatched='QA-NO-MATCH-'+process.env.GITHUB_RUN_ID;
  if(c.paged) {
    const [response]=await Promise.all([waitGet(page,c.path,{buscar:unmatched}),search.fill(unmatched)]);
    const empty=await listData(response,c);
    check(empty.total===0 && empty.items.length===0,'server search empty '+c.path);
  } else await search.fill(unmatched);
  await reconcile(page,c,[],grants);
  await reset();

  stage=c.path+' error and recovery';
  const exact=u=>apiMatch(u,c.path);
  let injected=0;
  const fail=async route=>{
    if(route.request().method()==='GET') {
      injected++;
      await route.fulfill({status:503,contentType:'application/json',
        body:JSON.stringify({success:false,data:null,message:'QA temporary transport'})});
    } else await route.fallback();
  };
  await page.route(exact,fail);
  try {
    const [failed]=await Promise.all([waitGet(page,c.path,{},503),page.reload({waitUntil:'domcontentloaded'})]);
    check(failed.status()===503 && injected>0,'observed outage '+c.path);
    await expect(host.getByText(c.error,{exact:true})).toBeVisible();
    await expect(host.locator('table.app-data-table tbody tr:has(td.actions)')).toHaveCount(0);
  } finally { await page.unroute(exact,fail); }
  const [recovered]=await Promise.all([waitGet(page,c.path),host.getByRole('button',{name:'Reintentar',exact:true}).click()]);
  const fresh=await listData(recovered,c);
  await reconcile(page,c,fresh.items,grants);
  check(businessWrites===0,'zero business writes');
  console.log('QA_LOTE02_LIVE_ROUTE=PASS route='+c.path+' widths=16 rows='+initialRows+' recovered='+fresh.items.length);
  return {path:c.path,read:true,rbac:true,filters:true,detail:initialRows>0?'verified':'empty-live-list',
    rows:initialRows,responsive:widths.length,recovered:true,businessWrites:0};
}
async function run() {
  scope();
  const browser=await chromium.launch({headless:true});
  try {
    const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
    try {
      await guard(anon);
      const page=await anon.newPage();
      let anonymousReads=0;
      page.on('request',r=>{
        const url=new URL(r.url());
        if(r.method()==='GET' && routes.some(c=>apiMatch(url,c.path)))anonymousReads++;
      });
      for(const c of pendingRoutes) {
        stage='anonymous '+c.path;
        await page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'});
        await page.waitForURL(u=>u.origin===FRONT && u.pathname==='/login',{timeout:45000});
        await expect(page.locator('app-'+c.path.slice(1)+'-list')).toHaveCount(0);
      }
      check(anonymousReads===0,'anonymous protected reads');
    } finally {await anon.close();}
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try {
      await guard(ctx);
      stage='initial deployed identity';
      const start=await identity(ctx);
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      check(businessWrites===0,'zero business writes during authentication');
      const results=[];
      for(const c of pendingRoutes)results.push(await routeCheck(page,c,grants));
      stage='final deployed identity';
      const end=await identity(ctx);
      check(businessWrites===0 && results.length===1 && results[0].path==='/tipo-clientes' &&
        results[0].detail==='verified','complete pending populated route without business writes');
      // Both served source trees are identical to the certified HEAD before and
      // after; a documentary-only redeployment may change the metadata SHA.
      const result={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,
        start,end,authenticated:true,anonymousGuard:true,tenantVerified:true,
        priorEvidence,routes:results,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote02-live.json',JSON.stringify(result,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE02_LIVE=PASS executed=1 preserved=4 widths=16 business_writes=0');
      if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
    } finally {await ctx.close();}
  } finally {await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE02_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE02_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
