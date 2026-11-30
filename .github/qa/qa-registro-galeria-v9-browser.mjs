import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

// Pure classification and authorization helpers; no network or secrets in self-test.
const imageHash=bytes=>createHash('sha256').update(bytes).digest('hex');
const hasAuthority=(headers,tenant)=>typeof headers.authorization==='string'&&headers.authorization.startsWith('Bearer ')&&headers.authorization.length>7&&headers['x-empresa-id']===String(tenant);
function classifyRequest(url,base,recordPath,route,ids){
  const u=new URL(url);
  if(u.origin!==base){
    if(u.pathname.includes(recordPath.replace(/^\/api/, '')+'/')||ids.some(id=>u.href.includes(id)))return 'FOREIGN_RECORD';
    if(u.hostname==='cloudinary.com'||u.hostname.endsWith('.cloudinary.com'))return 'PROVIDER';
    return 'OTHER';
  }
  if(u.protocol!=='https:')return 'OTHER';
  if(u.pathname===route&&u.search==='')return 'GALLERY';
  if(u.pathname.startsWith(route+'/imagenes/')&&u.search===''){
    const id=u.pathname.slice((route+'/imagenes/').length);
    return ids.includes(id)?'IMAGE':'WRONG_GALLERY';
  }
  if(u.pathname.startsWith(recordPath+'/galeria'))return 'WRONG_GALLERY';
  if(u.pathname===recordPath)return 'CRUD';
  return 'OTHER';
}
function exactHashes(actual,expected){
  return actual.length===expected.length&&actual.every((hash,i)=>hash===expected[i])&&new Set(actual).size===actual.length;
}
if(process.argv.length===3&&process.argv[2]==='--self-test'){
  const origin='https://qa.invalid',record='/api/almacenes/1',route=record+'/galeria/empresas/2',ids=['a'.repeat(32),'b'.repeat(32)];
  assert.equal(classifyRequest(origin+route,origin,record,route,ids),'GALLERY');
  assert.equal(classifyRequest(origin+route+'/imagenes/'+ids[0],origin,record,route,ids),'IMAGE');
  assert.equal(classifyRequest(origin+route+'/imagenes/'+ids[0]+'?x=1',origin,record,route,ids),'WRONG_GALLERY');
  assert.equal(classifyRequest(origin+route.replace('/2','/3'),origin,record,route,ids),'WRONG_GALLERY');
  assert.equal(classifyRequest('https://res.cloudinary.com/public-logo.png',origin,record,route,ids),'PROVIDER');
  assert.equal(classifyRequest('https://res.cloudinary.com/'+ids[0],origin,record,route,ids),'FOREIGN_RECORD');
  assert.equal(classifyRequest('https://other.invalid/almacenes/1/galeria',origin,record,route,ids),'FOREIGN_RECORD');
  assert.equal(classifyRequest('blob:'+origin+'/fake',origin,record,route,ids),'OTHER');
  assert.equal(hasAuthority({authorization:'Bearer synthetic','x-empresa-id':'2'},2),true);
  assert.equal(hasAuthority({authorization:'Bearer synthetic','x-empresa-id':'3'},2),false);
  assert.equal(hasAuthority({'x-empresa-id':'2'},2),false);
  const a=imageHash(Buffer.from('first')),b=imageHash(Buffer.from('second'));
  assert.equal(exactHashes([a,b],[a,b]),true);
  assert.equal(exactHashes([b,a],[a,b]),false);
  assert.equal(exactHashes([a,a],[a,a]),false);
  console.log('QA_V9_BROWSER_AUDIT_SELF_TEST=PASS');
  process.exit(0);
}
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect}=require('@playwright/test');
const chunks=[];
for await(const chunk of process.stdin) chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
const kinds=['almacenes','ubicaciones-almacen','proveedores'];
const titles={'almacenes':'Galería de almacén','ubicaciones-almacen':'Galería de ubicación','proveedores':'Galería de proveedor'};
const headings={'almacenes':'Almacenes','ubicaciones-almacen':'Ubicaciones internas','proveedores':'Proveedores'};
const searchSelectors={'almacenes':'input[placeholder="Código, nombre o sucursal"]','ubicaciones-almacen':'input[placeholder="Código, nombre, almacén o padre"]','proveedores':'[aria-label="Filtros del listado"] input'};
const tableLabels={'almacenes':'Tabla de almacenes','ubicaciones-almacen':'Tabla de ubicaciones-almacen','proveedores':'Tabla de proveedores'};
const formIds={'almacenes':'almacen-form-institucional','ubicaciones-almacen':'ubicacion-almacen-form-institucional','proveedores':'proveedor-form-institucional'};
const integer=n=>Number.isSafeInteger(n)&&n>0;
const check=ok=>{if(!ok)throw new Error('QA browser assertion failed');};
check(process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_RUN_ATTEMPT==='1');
check(spec.base===base&&['A','B'].includes(spec.side)&&integer(spec.tenant)&&/^qag9[0-9a-f]{10}[AB]$/.test(spec.user)&&spec.user.endsWith(spec.side)&&typeof spec.password==='string');
check(Array.isArray(spec.records)&&spec.records.length===1&&spec.records.every(r=>kinds.includes(r.kind)&&integer(r.id)&&r.name===spec.user.slice(0,-1)+'-'+spec.side+'-'+r.kind&&/^[a-f0-9]{32}$/.test(r.version)&&Array.isArray(r.ids)&&r.ids.length===2&&r.ids.every(x=>/^[a-f0-9]{32}$/.test(x))&&r.ids[0]!==r.ids[1]));
const browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:spec.side==='A'?{width:1280,height:900}:{width:390,height:844},acceptDownloads:false});
let stage='LOGIN',current=spec.records[0].kind.toUpperCase().replaceAll('-','_'),page;
let activeRecord=null, pageErrors=0;
const statuses=new Map();
const listResponses=new Map();
const tag=()=>current+'_'+spec.side;
const mark=label=>console.log('QA_V9_UI_'+tag()+'_'+label+'=PASS');
try{
  page=await ctx.newPage();
  page.on('pageerror',()=>{pageErrors++;});
  // Only fixed endpoint categories and status codes. No URLs, response bodies,
  // query strings, user content, headers or exception messages in the log.
  page.on('response',response=>{
    const u=new URL(response.url());
    if(u.origin!==base)return;
    const path=u.pathname;
    let key=null;
    if(path==='/api/auth/login') key='LOGIN';
    else if(/^\/api\/tenant-context\/\d+$/.test(path)) key='TENANT';
    else if(path.startsWith('/api/permisos/mis-permisos/empresa/')) key='PERMISOS';
    else if(path==='/api/sucursales/activas') key='SUCURSALES';
    else if(path==='/api/almacenes/activos') key='ALMACENES_ACTIVOS';
    else if(path==='/api/ubicaciones-almacen/activas') key='UBICACIONES_ACTIVAS';
    else if(activeRecord){
      const root='/api/'+activeRecord.kind;
      const detail=root+'/'+activeRecord.id;
      const gallery=detail+'/galeria/empresas/'+spec.tenant;
      if(path===root){
        key='LIST';
        if(response.request().method()==='GET')listResponses.set(activeRecord.kind,response);
      }
      else if(path===detail)key='RECORD';
      else if(path===root+'/tipos')key='TIPOS';
      else if(path===gallery)key='GALLERY_'+response.request().method();
      else if(path.startsWith(gallery+'/imagenes/'))key='IMAGE';
    }
    if(key)statuses.set(key,response.status());
  });
  page.setDefaultTimeout(60000);
  await page.goto(base+'/login');
  await page.locator('input[autocomplete="username"]').fill(spec.user);
  await page.locator('input[autocomplete="current-password"]').fill(spec.password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#empresa-id').fill(String(spec.tenant));
  await page.getByRole('button',{name:'Entrar a la empresa'}).click();
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login',{timeout:45000});
  // A URL change alone does not prove that the login's navigation and
  // enterprise permission bootstrap have finished.
  stage='SESSION_READY';
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached({timeout:45000});
  for(const kind of kinds)await expect(page.locator('nav[aria-label="Navegación principal"] a[href="/'+kind+'"]')).toHaveCount(1,{timeout:45000});
  check(await page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user&&!!localStorage.getItem('solqaryn_token'),{tenant:spec.tenant,user:spec.user}));
  console.log('QA_V9_UI_LOGIN_'+spec.side+'=PASS');
  async function openList(record,phase){
    stage=phase+'_NAV';
    const path='/'+record.kind;
    const link=page.locator('nav[aria-label="Navegación principal"] a[href="'+path+'"]');
    if(new URL(page.url()).pathname!==path){
      await expect(link).toHaveCount(1,{timeout:30000});
      if(spec.side==='B'&&!(await link.isVisible())){
        await page.locator('#menu-toggle').click();
      }
      await expect(link).toBeVisible({timeout:30000});
      await link.click();
      await page.waitForURL(u=>u.origin===base&&u.pathname===path,{timeout:45000});
    }
    stage=phase+'_HEADING';
    await expect(page.getByRole('heading',{name:headings[record.kind],exact:true})).toBeVisible({timeout:30000});
    // Use the real institutional search, not an unfiltered first page.
    stage=phase+'_SEARCH';
    const search=page.locator(searchSelectors[record.kind]);
    await expect(search).toHaveCount(1,{timeout:30000});
    await expect(search).toBeVisible({timeout:30000});
    const table=page.locator('[aria-label="'+tableLabels[record.kind]+'"] table.app-data-table');
    await expect(table).toBeAttached({timeout:45000});
    const isPaged=record.kind!=='proveedores';
    const root='/api/'+record.kind;
    let response;
    if(isPaged && (await search.inputValue())!==record.name){
      stage=phase+'_SEARCH_RESPONSE';
      [response]=await Promise.all([
        page.waitForResponse(r=>{
          const u=new URL(r.url());
          return u.origin===base&&u.pathname===root&&r.request().method()==='GET'&&u.searchParams.get('buscar')===record.name;
        },{timeout:45000}),
        search.fill(record.name)
      ]);
    }else{
      if(!isPaged)await search.fill(record.name);
      response=listResponses.get(record.kind);
    }
    stage=phase+'_RESPONSE_SCOPE';
    check(!!response);
    const url=new URL(response.url());
    const headers=await response.request().allHeaders();
    check(url.origin===base&&url.pathname===root&&response.request().method()==='GET'&&response.status()===200&&response.headers()['x-solqaryn-environment']==='QA'&&headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(spec.tenant));
    if(isPaged)check(url.searchParams.get('buscar')===record.name&&url.searchParams.get('pagina')==='1');
    stage=phase+'_RESPONSE_RECORD';
    const envelope=await response.json();
    const rows=isPaged?envelope.data?.items:envelope.data;
    check(envelope.success===true&&Array.isArray(rows)&&rows.filter(r=>r.id===record.id&&r.nombre===record.name).length===1);
    stage=phase+'_ROW';
    // Bind to the exact rendered action and verify its name cell, independent
    // of table accessibility-tree representation or concatenated cell text.
    const row=table.locator('tbody tr').filter({
      has:page.locator('button[aria-label="Ver '+record.name+'"]')
    });
    await expect(row).toHaveCount(1,{timeout:45000});
    await expect(row).toBeVisible({timeout:30000});
    const nameCell=record.kind==='proveedores'?row.locator('td').nth(0):row.locator('td').nth(1).locator('strong');
    await expect(nameCell).toHaveText(record.name);
    return row;
  }
  const out=join(process.env.RUNNER_TEMP,'qa-v9-browser-evidence');
  await mkdir(out,{recursive:true});
  for(const record of spec.records){
    current=record.kind.toUpperCase().replaceAll('-','_');stage='OPEN';
    activeRecord=record;
    listResponses.delete(record.kind);
    for(const key of [...statuses.keys()])if(!['LOGIN','TENANT','PERMISOS'].includes(key))statuses.delete(key);
    const route='/api/'+record.kind+'/'+record.id+'/galeria/empresas/'+spec.tenant;
    const crud='/api/'+record.kind+'/'+record.id;
    // Retain request objects and inspect complete headers only after the network
    // exchange. Never print URLs, headers, image IDs, bodies or blob hashes.
    const observed=[], imageResponses=[], providerRequests=[], foreignRequests=[];
    let writes=0,crudWrites=0;
    const publicChrome=new Set();
    async function collectChrome(){
      const urls=await page.locator('img.brand-logo, img.user-avatar').evaluateAll(images=>images.map(img=>img.currentSrc||img.src));
      for(const url of urls)if(url)publicChrome.add(url);
    }
    function request(req){
      const category=classifyRequest(req.url(),base,crud,route,record.ids);
      if(category==='PROVIDER')providerRequests.push(req);
      if(category==='FOREIGN_RECORD'||category==='WRONG_GALLERY')foreignRequests.push(req);
      if(category==='GALLERY'||category==='IMAGE'){
        observed.push(req);
        if(req.method()!=='GET')writes++;
      }
      if(category==='CRUD'&&req.method()!=='GET')crudWrites++;
    }
    function galleryResponse(response){
      if(classifyRequest(response.url(),base,crud,route,record.ids)==='IMAGE'&&response.request().method()==='GET')
        imageResponses.push(response);
    }
    function scoped(response,method){
      const u=new URL(response.url());
      return u.origin===base&&u.pathname===route&&response.request().method()===method;
    }
    async function authority(phase,expectedWrites){
      stage=phase+'_REQUEST_AUTHORITY';
      check(observed.length>0);
      for(const req of observed){
        check(hasAuthority(await req.allHeaders(),spec.tenant));
        check(!req.redirectedFrom()&&!req.redirectedTo());
      }
      stage=phase+'_NO_FOREIGN_RECORD';
      check(foreignRequests.length===0);
      stage=phase+'_PROVIDER_SCOPE';
      await collectChrome();
      // AppComponent has separate institutional brand-logo and user-avatar
      // images. Only their exact rendered URLs may explain unrelated CDN use.
      // No other provider request, mutation or gallery image ID is exempt.
      for(const req of providerRequests){
        check(req.method()==='GET'&&req.resourceType()==='image'&&publicChrome.has(req.url()));
      }
      stage=phase+'_WRITE_COUNT';
      check(writes===expectedWrites&&crudWrites===0);
    }
    async function imageEvidence(phase,offset,ids,expectedWrites,locator){
      await authority(phase,expectedWrites);
      stage=phase+'_IMAGE_RESPONSES';
      const captured=imageResponses.slice(offset);
      const hashes=new Map();
      for(const response of captured){
        const req=response.request(), headers=await response.allHeaders();
        const id=new URL(response.url()).pathname.split('/').pop();
        check(ids.includes(id)&&response.status()===200&&headers['x-solqaryn-environment']==='QA'&&/^image\/(jpeg|png|webp)(?:;|$)/i.test(headers['content-type']||'')&&hasAuthority(await req.allHeaders(),spec.tenant));
        const bytes=await response.body();
        check(bytes.length>0&&bytes.length<=4*1024*1024);
        const hash=imageHash(bytes);
        check(!hashes.has(id)||hashes.get(id)===hash);
        hashes.set(id,hash);
      }
      check(ids.every(id=>hashes.has(id))&&hashes.size===ids.length);
      stage=phase+'_BLOB_BYTES';
      const actual=await locator.evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
        if(!img.src.startsWith('blob:')||new URL(img.src).origin!==location.origin||!img.complete||!img.naturalWidth)return '';
        const response=await fetch(img.src);
        if(!response.ok)return '';
        const bytes=await response.arrayBuffer();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      })));
      check(exactHashes(actual,ids.map(id=>hashes.get(id))));
      return ids.map(id=>hashes.get(id));
    }
    async function loaded(g){
      await expect(g.getByText('2 de 5',{exact:true})).toBeVisible();
      await expect(g.locator('.gallery-item img')).toHaveCount(2);
      await expect.poll(()=>g.locator('.gallery-item img').evaluateAll(imgs=>imgs.length===2&&imgs.every(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth>0)),{timeout:90000}).toBe(true);
    }
    page.on('request',request);
    page.on('response',galleryResponse);
    try{
      const row=await openList(record,'LIST');
      mark('LIST_ROW');
      await collectChrome();
      const initialOffset=imageResponses.length;
      if(spec.side==='A'){
        stage='EDIT_BUTTON';
        const edit=row.getByRole('button',{name:'Editar '+record.name,exact:true});
        await expect(edit).toBeVisible({timeout:30000});
        await expect(edit).toBeEnabled();
        stage='EDITOR_DIALOG';
        await edit.click();
        await expect(page.getByRole('dialog',{name:'Editar registro',exact:true})).toBeVisible({timeout:30000});
      }else{
        stage='MOBILE_DIRECT_ROUTE';
        const target='/'+record.kind+'/'+record.id+'/editar';
        await page.goto(base+target,{waitUntil:'domcontentloaded'});
        await page.waitForURL(u=>u.origin===base&&u.pathname===target,{timeout:45000});
      }
      stage='EDITOR_FORM';
      const form=page.locator('#'+formIds[record.kind]);
      await expect(form).toBeVisible({timeout:30000});
      stage='GALLERY_REGION';
      const g=form.getByRole('region',{name:titles[record.kind],exact:true});
      await expect(g).toBeVisible({timeout:45000});
      stage='GALLERY_PHOTOS';
      await loaded(g);
      const thumbs=g.locator('.gallery-item img');
      stage='GALLERY_DISTINCT_BLOBS';
      const initial=await thumbs.evaluateAll(imgs=>imgs.map(i=>i.src));
      check(initial.length===2&&new Set(initial).size===2);
      await imageEvidence('GALLERY',initialOffset,record.ids,0,thumbs);
      stage='GALLERY_VIEWPORT';
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth),{timeout:10000}).toBeLessThanOrEqual(2);
      stage='GALLERY_CONTAINER';
      await expect.poll(()=>g.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      mark('PRIVATE_BLOBS_LAYOUT');
      stage='SAVE_REORDER';
      await g.getByRole('button',{name:'Hacer portada de foto 2',exact:true}).click();
      await expect(thumbs.nth(0)).toHaveAttribute('src',initial[1]);
      await expect(thumbs.nth(1)).toHaveAttribute('src',initial[0]);
      stage='SAVE_RESPONSE';
      const saved=page.waitForResponse(response=>scoped(response,'PUT'),{timeout:90000});
      await g.getByRole('button',{name:'Guardar fotos',exact:true}).click();
      await page.getByRole('button',{name:'Confirmar fotos',exact:true}).click();
      const response=await saved;
      stage='SAVE_AUTHORITY';
      check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA'&&hasAuthority(await response.request().allHeaders(),spec.tenant));
      stage='SAVE_CONTRACT';
      const result=await response.json();
      check(result.success===true&&result.data.version!==record.version&&result.data.retirosPendientes===0&&result.data.imagenes.length===2&&result.data.imagenes[0].id===record.ids[1]&&result.data.imagenes[0].portada===true&&result.data.imagenes[1].id===record.ids[0]);
      await expect(g.getByText('Galería guardada.',{exact:true})).toBeVisible({timeout:90000});
      mark('SAVE_REAL');
      stage='RELOAD';
      const reloadOffset=imageResponses.length;
      const reload=page.waitForResponse(response=>scoped(response,'GET'),{timeout:90000});
      await g.getByRole('button',{name:'Recargar fotos',exact:true}).click();
      const reread=await reload;
      check(reread.status()===200&&reread.headers()['x-solqaryn-environment']==='QA'&&hasAuthority(await reread.request().allHeaders(),spec.tenant)&&(await reread.json()).data.version===result.data.version);
      await loaded(g);
      await imageEvidence('RELOAD',reloadOffset,[record.ids[1],record.ids[0]],1,thumbs);
      stage='RELOAD_LAYOUT';
      await expect.poll(()=>g.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      await g.screenshot({path:join(out,record.kind+'-editor-'+spec.side+'.png')});
      mark('RELOAD_LAYOUT');
      stage='CLOSE_EDITOR';
      if(spec.side==='A'){
        const editor=page.getByRole('dialog',{name:'Editar registro',exact:true});
        await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(editor).toHaveCount(0);
      }
      const detailRow=await openList(record,'DETAIL_LIST');
      stage='DETAIL_BUTTON';
      const detailOffset=imageResponses.length;
      await detailRow.getByRole('button',{name:'Ver '+record.name,exact:true}).click();
      stage='DETAIL_REGION';
      const detail=page.getByRole('dialog'),readonly=detail.getByRole('region',{name:titles[record.kind],exact:true});
      await expect(readonly.getByText('2 de 5',{exact:true})).toBeVisible();
      stage='DETAIL_IMAGES';
      const viewer=readonly.locator('app-galeria-lectura');
      await expect(viewer.getByText('Foto 1 de 2',{exact:true})).toBeVisible();
      const hero=viewer.locator('.hero-img');
      await expect(hero).toHaveAttribute('src',/^blob:/);
      await expect.poll(()=>hero.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      const cover=await hero.getAttribute('src');
      // Both thumbnail objects are real private responses, in saved order.
      const detailThumbs=viewer.locator('.miniaturas img');
      await expect(detailThumbs).toHaveCount(2);
      await expect.poll(()=>detailThumbs.evaluateAll(imgs=>imgs.every(i=>i.complete&&i.naturalWidth>0)),{timeout:90000}).toBe(true);
      const detailHashes=await imageEvidence('DETAIL',detailOffset,[record.ids[1],record.ids[0]],1,detailThumbs);
      stage='DETAIL_COVER';
      const heroHash=async()=>hero.evaluate(async img=>{
        const bytes=await (await fetch(img.src)).arrayBuffer();
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      });
      check(await heroHash()===detailHashes[0]);
      const next=viewer.getByRole('button',{name:'Ver fotografía 2',exact:true});
      await next.click();
      await expect(next).toHaveAttribute('aria-pressed','true');
      await expect(viewer.getByText('Foto 2 de 2',{exact:true})).toBeVisible();
      await expect(hero).not.toHaveAttribute('src',cover);
      await expect(hero).toHaveAttribute('src',/^blob:/);
      await expect.poll(()=>hero.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      stage='DETAIL_SECOND_PHOTO';
      check(await heroHash()===detailHashes[1]);
      stage='DETAIL_READONLY';
      await expect(readonly.locator('input[type=file]')).toHaveCount(0);
      await expect(readonly.getByRole('button',{name:'Guardar fotos'})).toHaveCount(0);
      await expect.poll(()=>detail.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      await authority('FINAL',1);
      await readonly.screenshot({path:join(out,record.kind+'-detalle-'+spec.side+'.png')});
      await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(detail).toHaveCount(0);
      mark('READONLY_DETAIL');mark('CERTIFICATE');
    }finally{page.off('request',request);page.off('response',galleryResponse);}
  }
}catch{
  console.log('QA_V9_UI_'+tag()+'_FAIL_'+stage+'=FAIL');
  const path=page?new URL(page.url()).pathname:'';
  const location=path==='/login'?'LOGIN':path==='/dashboard'?'DASHBOARD':activeRecord&&path==='/'+activeRecord.kind?'LIST':activeRecord&&path==='/'+activeRecord.kind+'/'+activeRecord.id+'/editar'?'EDITOR':'OTHER';
  console.log('QA_V9_UI_DIAG_LOCATION='+location);
  console.log('QA_V9_UI_DIAG_PAGE_ERRORS='+pageErrors);
  for(const [key,status] of statuses)if(/^[A-Z_]+$/.test(key)&&Number.isInteger(status)&&status>=100&&status<=599)console.log('QA_V9_UI_DIAG_HTTP_'+key+'='+status);
  if(page&&!page.isClosed()){
    for(const [key,locator] of [
      ['NAV',page.locator('nav[aria-label="Navegación principal"]')],
      ['ROW',activeRecord?page.locator('[aria-label="'+tableLabels[activeRecord.kind]+'"] table.app-data-table tbody tr').filter({has:page.locator('button[aria-label="Ver '+activeRecord.name+'"]')}):page.locator('qa-no-record')],
      ['DIALOG',page.getByRole('dialog')],
      ['FORM',activeRecord?page.locator('#'+formIds[activeRecord.kind]):page.locator('qa-no-form')],
      ['GALLERY',page.locator('app-registro-galeria')],
      ['ALERT',page.getByRole('alert')]
    ]){
      try{console.log('QA_V9_UI_DIAG_COUNT_'+key+'='+await locator.count());}catch{}
    }
  }
  process.exitCode=1;
}
finally{await ctx.close();await browser.close();}
