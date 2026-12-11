import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';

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
    const attempts=(purchaseMode||receiptMode||supplierMode||salesMode||financeMode||operationMode||operationDetailMode)?1:2; // Never resend an ambiguous authentication POST in this recovery.
    for(let attempt=1;attempt<=attempts;attempt++) {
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
      if(attempt<attempts&&(!response||[502,503,504].includes(response.status()))) {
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
  let reason='transport or invalid response';
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE10_LIVE_IDENTITY=PASS');
      return result;
    } catch(e) {
      if(typeof e?.message==='string'&&/^QA_LOTE10_LIVE_NO_GO:[a-zA-Z0-9 _/-]+$/.test(e.message))
        reason=e.message.slice('QA_LOTE10_LIVE_NO_GO:'.length);
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE10_LIVE_NO_GO:deployed source equivalence not established; '+reason);
}

const familiasInventario=[{"path":"/inventario/movimientos","api":"/inventario/movimientos/paged","host":"app-movimientos-list","module":"MovimientosInventario"},{"path":"/inventario/transferencias","api":"/transferencias-inventario","host":"app-transferencias-list","module":"MovimientosInventario"},{"path":"/inventario/conteos","api":"/conteos-inventario","host":"app-conteos-inventario-list","module":"MovimientosInventario"},{"path":"/inventario/reservas","api":"/reservas-inventario","host":"app-reservas-inventario-list","module":"MovimientosInventario"},{"path":"/inventario/ajustes","api":"/inventario/ajustes","host":"app-ajustes-list","module":"Inventario"},{"path":"/inventario/existencias","api":"/existencias-variante","host":"app-existencias-variante-list","module":"Inventario"}];
const locationRecovery=process.argv[2]==='ubicaciones';
const topologyMode=process.argv[2]==='topologia'||locationRecovery;
const receiptMode=process.argv[2]==='recepciones';
const operationMode=process.argv[2]==='operaciones-listas';
const operationDetailMode=process.argv[2]==='operaciones-detalles';
const financeMode=process.argv[2]==='cuentas-financieras';
const salesMode=process.argv[2]==='ventas-listados';
const supplierDetailMode=process.argv[2]==='proveedores-detalles';
const supplierMode=process.argv[2]==='proveedores-documentos'||supplierDetailMode;
const purchaseMode=process.argv[2]==='compras';
const productMode=process.argv[2]==='productos';
const formMode=process.argv[2]==='formularios';
const residualMode=process.argv[2]==='residuales';
const detailMode=process.argv[2]==='detalle'||residualMode;
check(process.argv.length===2 || (process.argv.length===3 && (productMode||formMode||detailMode||topologyMode||purchaseMode||receiptMode||supplierMode||salesMode||financeMode||operationMode||operationDetailMode)),'unsupported mode');
const catalogPaths=['/categorias/activas','/colores/activos','/tallas/activos','/marcas/activas','/modelos'];
const topologyFamilies=[
  {api:'/almacenes',host:'app-almacen-form',module:'Almacenes',owner:'sucursalId',ownerCatalog:'/sucursales/activas',ownerActive:'activa',ownerCode:'sucursalCodigo',ownerName:'sucursalNombre',active:'activo',create:'/almacenes/nuevo',edit:'/almacenes/1/editar',createTitle:'Nuevo almacén',editTitle:'Editar almacén',save:'Guardar almacén'},
  {api:'/ubicaciones-almacen',host:'app-ubicacion-almacen-form',module:'UbicacionesAlmacen',owner:'almacenId',ownerCatalog:'/almacenes/activos',ownerActive:'activo',ownerCode:'almacenCodigo',ownerName:'almacenNombre',active:'activa',create:'/ubicaciones-almacen/nueva',edit:'/ubicaciones-almacen/1/editar',createTitle:'Nueva ubicación',editTitle:'Editar ubicación',save:'Guardar ubicación'}
];
const selectedTopology=locationRecovery?topologyFamilies.filter(c=>c.module==='UbicacionesAlmacen'):topologyFamilies;
const families=topologyMode?selectedTopology.flatMap(c=>[{...c,path:c.create},{...c,path:c.edit}]):formMode?[
  {path:'/productos/nuevo',api:'/productos',host:'app-producto-form',module:'Productos'},
  {path:'/productos/1/editar',api:'/productos',host:'app-producto-form',module:'Productos'}
]:residualMode?[
  {path:'/productos/1',api:'/productos',host:'app-producto-detail',module:'Productos'},
  {path:'/productos/1/variantes',api:'/productos',host:'app-producto-variantes',module:'Productos'}
]:detailMode?[{path:'/productos/1',api:'/productos',host:'app-producto-detail',module:'Productos'}]:
  productMode?[{path:'/productos',api:'/productos',host:'app-productos-list',module:'Productos'}]:purchaseMode?[
    {path:'/solicitudes-compra',api:'/solicitudes-compra',host:'app-solicitudes-compra-shell',module:'Compras',request:true},
    {path:'/ordenes-compra',api:'/ordenes-compra',host:'app-ordenes-compra-shell',module:'Compras',request:false}
  ]:operationDetailMode?[
    {path:'/compras/1',api:'/compras',host:'app-compra-detail',module:'Compras',number:'numeroCompra'},
    {path:'/ventas/1',api:'/ventas',host:'app-venta-detail',module:'Ventas',number:'numeroVenta'}
  ]:operationMode?[
    {path:'/compras',api:'/compras',host:'app-compras-list',module:'Compras',number:'numeroCompra',label:'Buscar por número o proveedor',noun:'compras',create:'Nueva compra'},
    {path:'/ventas',api:'/ventas',host:'app-ventas-list',module:'Ventas',number:'numeroVenta',label:'Buscar por número o cliente',noun:'ventas',create:'Nueva venta'}
  ]:financeMode?[
    {path:'/cuentas-por-pagar',api:'/cuentas-por-pagar',host:'app-cuentas-por-pagar',module:'Finanzas'},
    {path:'/cuentas-por-cobrar',api:'/cuentas-por-cobrar',host:'app-cuentas-por-cobrar',module:'Facturacion'}
  ]:salesMode?[
    {path:'/cotizaciones',api:'/cotizaciones',host:'app-cotizaciones-list',module:'Ventas'},
    {path:'/pedidos-venta',api:'/pedidos-venta',host:'app-pedidos-venta-list',module:'Ventas'},
    {path:'/devoluciones-clientes',api:'/devoluciones-clientes',host:'app-devoluciones-cliente-list',module:'Ventas'}
  ]:supplierMode?[
    {path:supplierDetailMode?'/facturas-proveedor/1':'/facturas-proveedor',api:'/facturas-proveedor',host:supplierDetailMode?'app-factura-proveedor-detail':'app-facturas-proveedor-list',module:'Compras'},
    {path:supplierDetailMode?'/devoluciones-proveedor/1':'/devoluciones-proveedor',api:'/devoluciones-proveedor',host:supplierDetailMode?'app-devolucion-proveedor-detail':'app-devoluciones-proveedor-list',module:'Compras'},
    {path:supplierDetailMode?'/notas-credito-proveedor/1':'/notas-credito-proveedor',api:'/notas-credito-proveedor',host:supplierDetailMode?'app-nota-credito-proveedor-detail':'app-notas-credito-proveedor-list',module:'Compras'}
  ]:receiptMode?[
    {path:'/recepciones-compra',api:'/recepciones-compra',host:'app-recepciones-compra-shell',module:'Compras'},
    {path:'/evaluaciones-proveedor',api:'/evaluaciones-proveedor',host:'app-evaluaciones-proveedor',module:'Compras'}
  ]:familiasInventario;
const protectedPaths=topologyMode?['/almacenes','/ubicaciones-almacen','/sucursales/activas']:formMode?['/productos',...catalogPaths]:families.map(c=>c.api);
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


// Downloads are authenticated GETs and may create their normal audit entry,
// never a business mutation. The temporary browser file is always removed.
async function verifyDownload(page,button,path,zip=false){
  const [response,download]=await Promise.all([
    waitGet(page,path,{},null,90000),
    page.waitForEvent('download',{timeout:90000}),
    button.click()
  ]);
  try{
    check(response.status()===200&&header(response,'x-solqaryn-environment')==='QA','authorized download response');
    const h=await response.request().allHeaders();
    check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===process.env.QA_LIVE_TENANT,'download scope');
    const mime=header(response,'content-type').split(';')[0].toLowerCase();
    check(zip?mime==='application/zip':/^image\/(png|jpeg|webp)$/.test(mime),'download content type');
    check(await download.failure()===null,'browser download completed');
    const file=await download.path();
    check(typeof file==='string','temporary browser file');
    const bytes=readFileSync(file);
    check(bytes.length>0&&bytes.equals(await response.body()),'download bytes match response');
    const valid=zip?bytes.subarray(0,4).equals(Buffer.from([80,75,3,4])):
      mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
      mime==='image/jpeg'?bytes.subarray(0,2).equals(Buffer.from([255,216])):
      bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
    check(valid,'download file signature');
    check(zip?/\.zip$/i.test(download.suggestedFilename()):/\.(png|jpe?g|webp)$/i.test(download.suggestedFilename()),'download file extension');
  }finally{await download.delete();}
  await expect(button).toBeEnabled();
}

async function cancelPhysicalAdjustment(page,button,product,variant){
  await Promise.all([
    page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/inventario/ajustes/nuevo',{timeout:45000}),
    button.click()
  ]);
  const url=new URL(page.url());
  check(url.searchParams.get('productoId')===String(product.id)&&
    url.searchParams.get('productoVarianteId')===String(variant.id),'physical adjustment exact identity');
  const form=page.locator('app-ajuste-form');
  await expect(form.locator('mat-select[formcontrolname="productoId"]')).toContainText(product.nombre);
  await expect(form.locator('mat-select[formcontrolname="productoVarianteId"]')).toContainText(variant.sku||'Variante #'+variant.id);
  await expect(form.locator('input[formcontrolname="cantidadObjetivo"]')).toHaveValue('');
  await expect(form.getByRole('button',{name:'Guardar borrador',exact:true})).toBeDisabled();
  await Promise.all([
    page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/inventario/ajustes',{timeout:45000}),
    form.getByRole('button',{name:'Cancelar',exact:true}).click()
  ]);
  await expect(form).toHaveCount(0);
}

async function checkProductDetail(page,grants){
  const c={module:'Productos'};
  check(can(grants,c,'Ver'),'authorized product detail');
  stage='detail real list';
  const [response]=await Promise.all([waitGet(page,'/productos',{},null,90000),
    page.goto(FRONT+'/productos',{waitUntil:'domcontentloaded'})]);
  const list=await envelope(response,'/productos');
  check(Array.isArray(list.items)&&list.items.length>0&&list.items.every(p=>
    Number.isSafeInteger(p.id)&&p.id>0&&typeof p.nombre==='string'),'real populated product list');
  const first=list.items[0];
  const host=page.locator('app-producto-detail');
  const card=host.locator('.detail-card');
  const readDetail=async(item,keepInstance=false)=>{
    const path='/productos/'+item.id;
    const move=keepInstance?()=>page.evaluate(next=>{
      history.pushState(history.state,'',next);
      dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    },path):()=>page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
    const [detailResponse]=await Promise.all([waitGet(page,path,{},null,90000),move()]);
    const detail=await envelope(detailResponse,path);
    check(detail.id===item.id&&detail.nombre===item.nombre&&
      Array.isArray(detail.variantes)&&Array.isArray(detail.imagenes)&&
      Number.isSafeInteger(detail.cantidad)&&detail.cantidad>=0,'real detail identity and aggregate');
    await expect(host.getByRole('heading',{name:detail.nombre,exact:true})).toBeVisible();
    await expect(card).toBeVisible();
    await expect(card.locator('.detail-grid > div').first().locator('span').last()).toHaveText(String(detail.cantidad));
    await expect(card.locator('.variante-card')).toHaveCount(detail.variantes.length);
    if(detail.variantes.length)await expect(card.locator('.variante-card .sku')).toHaveText(detail.variantes.map(v=>v.sku));
    else await expect(card.getByText('Producto legado sin variantes. Puede seguir operando con su stock general.',{exact:true})).toBeVisible();
    return detail;
  };
  stage='direct product detail';
  const detail=await readDetail(first);
  await geometry(page,'/productos/1',card);
  stage='detail gallery and authorization';
  const gallery=card.locator('.gallery-trigger');
  await expect(gallery).toHaveCount(detail.imagenes.length);
  if(detail.imagenes.length){
    await gallery.first().click();
    const lightbox=host.locator('.lightbox');
    await expect(lightbox).toBeVisible();
    await lightbox.getByRole('button',{name:'Cerrar imagen ampliada',exact:true}).click();
    await expect(lightbox).toHaveCount(0);
  }else await expect(card.getByText('Este producto no tiene imágenes cargadas.',{exact:true})).toBeVisible();
  const canExport=can(grants,c,'Exportar');
  await expect(card.locator('.galeria-item .btn-descargar')).toHaveCount(canExport?detail.imagenes.length:0);
  await expect(card.getByRole('button',{name:'Descargar todas',exact:true})).toHaveCount(canExport&&detail.totalImagenes>0?1:0);
  const canEdit=can(grants,c,'Editar');
  const editButton=card.getByRole('button',{name:'Editar',exact:true});
  const variantsButton=card.getByRole('button',{name:'Variantes',exact:true});
  const stockButton=card.getByRole('button',{name:'Ajustar inventario',exact:true});
  await expect(editButton).toHaveCount(canEdit?1:0);
  await expect(variantsButton).toHaveCount(canEdit?1:0);
  const simple=residualMode?detail.variantes.length===1&&detail.variantes[0].esTecnica===true&&
    detail.variantes[0].activo===true&&!detail.variantes[0].eliminado&&detail.variantes[0].productoId===detail.id:!detail.usaVariantes;
  const canAdjust=residualMode?canEdit&&can(grants,{module:'Inventario'},'Crear')&&simple:canEdit&&simple;
  await expect(stockButton).toHaveCount(canAdjust?1:0);
  let editCancelled=false, variantsClosed=false, stockCancelled=false, downloadsVerified=0;
  if(residualMode&&canExport&&detail.imagenes.length){
    stage='detail actual downloads';
    const path='/productos/'+detail.id+'/imagenes/';
    await verifyDownload(page,card.locator('.galeria-item .btn-descargar').first(),path+detail.imagenes[0].id+'/descargar');
    await verifyDownload(page,card.getByRole('button',{name:'Descargar todas',exact:true}),path+'descargar-todas',true);
    downloadsVerified=2;
  }
  if(canEdit){
    stage='detail edit modal and cancel';
    const editForm=page.locator('app-producto-form');
    await editButton.click();
    await expect(editForm.getByRole('heading',{name:'Editar producto',exact:true})).toBeVisible();
    await expect(editForm.locator('input[formcontrolname="nombre"]')).toHaveValue(detail.nombre);
    await editForm.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(editForm).toHaveCount(0);
    editCancelled=true;
    stage='detail variants modal and close';
    const variants=page.locator('app-producto-variantes');
    await variantsButton.click();
    await expect(variants.getByRole('heading',{name:'Variantes y existencias',exact:true})).toBeVisible();
    if(!residualMode||detail.variantes.length)await expect(variants.getByRole('region',{name:'Tabla de variantes',exact:true})).toBeVisible();
    else await expect(variants.getByText('Este producto todavía no tiene variantes.',{exact:true})).toBeVisible();
    await variants.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(variants).toHaveCount(0);
    variantsClosed=true;
    if(canAdjust){
      stage='detail simple stock cancel';
      if(residualMode){
        await cancelPhysicalAdjustment(page,stockButton,detail,detail.variantes[0]);
        await readDetail(first);
      }else{
        await stockButton.click();
        const alert=page.locator('app-alert-dialog');
        await expect(alert.getByRole('heading',{name:'Ajustar inventario',exact:true})).toBeVisible();
        await alert.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(alert).toHaveCount(0);
      }
      stockCancelled=true;
    }
  }
  check(businessWrites===0,'detail actions did not write');
  stage='detail route identity and recovery';
  await host.evaluate(el=>el.setAttribute('data-qa-detail-instance','retained'));
  const second=list.items.find(p=>p.id!==first.id);
  if(second){
    await readDetail(second,true);
    await expect(host).toHaveAttribute('data-qa-detail-instance','retained');
  }
  let invalidReads=0;
  const observe=r=>{if(r.method()==='GET'&&apiMatch(new URL(r.url()),'/productos/0'))invalidReads++;};
  page.on('request',observe);
  try{
    await page.evaluate(()=>{
      history.pushState(history.state,'','/productos/0');
      dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    });
    await expect(host.getByText('El producto no existe o fue eliminado.',{exact:true})).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(host).toHaveAttribute('data-qa-detail-instance','retained');
    check(invalidReads===0,'invalid id must not request product');
    const restored=await readDetail(first,true);
    check(restored.id===first.id,'recovered original identity');
    await expect(host).toHaveAttribute('data-qa-detail-instance','retained');
  }finally{page.off('request',observe);}
  await Promise.all([
    page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/productos',{timeout:45000}),
    host.getByRole('link',{name:'Volver a productos',exact:true}).click()
  ]);
  await expect(page.locator('app-productos-list')).toBeVisible();
  check(businessWrites===0,'zero business writes');
  console.log('QA_LOTE11_DETAIL_LIVE=PASS widths=16 writes=0');
  return [{path:'/productos/1',responsive:16,businessWrites:0,readValidated:true,populated:true,
    detailValidated:true,galleryValidated:true,galleryPopulated:detail.imagenes.length>0,
    permissionControls:true,canEdit,canExport,editCancelled,variantsClosed,stockCancelled,
    simpleProduct:simple,...(residualMode?{canAdjust,downloadsVerified}:{}),invalidIdRejected:true,recovered:true,
    secondRecordAvailable:!!second,retainedInstance:true,returnedToList:true}];
}


async function checkProductVariants(page,grants){
  const c={module:'Productos'};
  check(can(grants,c,'Ver')&&can(grants,c,'Editar'),'authorized direct variants');
  stage='variants real list';
  const [response]=await Promise.all([waitGet(page,'/productos',{},null,90000),
    page.goto(FRONT+'/productos',{waitUntil:'domcontentloaded'})]);
  const list=await envelope(response,'/productos');
  check(Array.isArray(list.items)&&list.items.length>0&&list.items.every(p=>
    Number.isSafeInteger(p.id)&&p.id>0&&typeof p.nombre==='string'),'populated real list for variants');
  const first=list.items.find(p=>Array.isArray(p.variantes)&&p.variantes.length>0)||list.items[0];
  const host=page.locator('app-producto-variantes');
  const table=host.getByRole('region',{name:'Tabla de variantes',exact:true});
  const form=host.locator('form.variant-form');
  const gallery=host.locator('#galeria-variante');
  const read=async(item,keepInstance=false)=>{
    const api='/productos/'+item.id;
    const path=api+'/variantes';
    const move=keepInstance?()=>page.evaluate(next=>{
      history.pushState(history.state,'',next);
      dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    },path):()=>page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
    const [resp]=await Promise.all([waitGet(page,api,{},null,90000),move()]);
    const data=await envelope(resp,api);
    check(data.id===item.id&&data.nombre===item.nombre&&Array.isArray(data.variantes)&&Array.isArray(data.imagenes)&&
      Number.isSafeInteger(data.cantidad)&&data.cantidad>=0&&data.variantes.every(v=>
        v.productoId===data.id&&Number.isSafeInteger(v.id)&&v.id>0&&typeof v.sku==='string'&&
        typeof v.activo==='boolean'&&Number.isSafeInteger(v.cantidad)&&v.cantidad>=0&&Array.isArray(v.imagenes))&&
      new Set(data.variantes.map(v=>v.id)).size===data.variantes.length,'variant product and identity contract');
    await expect(host.getByRole('heading',{name:'Variantes y existencias',exact:true})).toBeVisible();
    await expect(host.locator('.page-header')).toContainText(data.nombre);
    await expect(host.locator('.page-header strong')).toHaveText(String(data.cantidad));
    await expect(form).toBeVisible();
    if(data.variantes.length){
      await expect(table).toBeVisible();
      await expect(table.locator('td.mat-column-sku')).toHaveText(data.variantes.map(v=>v.sku));
      await expect(table.locator('td.mat-column-stock')).toHaveText(data.variantes.map(v=>String(v.cantidad)));
    }else{
      await expect(table).toHaveCount(0);
      await expect(host.getByText('Este producto todavía no tiene variantes.',{exact:true})).toBeVisible();
    }
    return data;
  };
  stage='variants direct route';
  const data=await read(first);
  await geometry(page,'/productos/1/variantes',data.variantes.length?table:form);
  const row=v=>table.getByRole('row').filter({has:page.getByRole('cell',{name:v.sku,exact:true}).and(page.locator('td.mat-column-sku'))});
  const canCreate=can(grants,c,'Crear'), canDelete=can(grants,c,'EliminarLogico'), canExport=can(grants,c,'Exportar');
  const canAdjust=can(grants,{module:'Inventario'},'Crear');
  for(const v of data.variantes){
    const r=row(v);
    await expect(r).toHaveCount(1);
    if(v.esTecnica)await expect(r.getByTitle('Editar metadatos',{exact:true})).toBeDisabled();
    if(v.esTecnica||v.cantidad!==0||!canDelete)await expect(r.getByTitle('Eliminar',{exact:true})).toBeDisabled();
    await expect(r.getByTitle('Nuevo ajuste físico',{exact:true})).toHaveCount(canAdjust&&v.activo&&!v.eliminado?1:0);
  }
  const save=form.getByRole('button',{name:'Guardar variante',exact:true});
  await expect(save).toBeDisabled();
  let editCancelled=false, stateCancelled=false, deleteCancelled=false, adjustmentCancelled=false;
  const commercial=data.variantes.find(v=>!v.esTecnica);
  if(commercial){
    stage='variant edit and state cancellation';
    const r=row(commercial);
    await r.getByTitle('Editar metadatos',{exact:true}).click();
    await expect(form.locator('input[formcontrolname="cantidad"]')).toBeDisabled();
    await expect(form.locator('input[formcontrolname="cantidad"]')).toHaveValue(String(commercial.cantidad));
    await expect(form.locator('input[formcontrolname="sku"]')).toHaveValue(commercial.sku);
    const price=form.locator('input[formcontrolname="precio"]');
    await price.fill((Number(commercial.precio)+1).toFixed(2));
    await expect(save).toBeEnabled();
    await save.click();
    const dialog=page.locator('app-alert-dialog');
    await expect(dialog.getByRole('heading',{name:'Guardar cambios de variante',exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    await form.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(host.getByRole('heading',{name:'Nueva variante',exact:true})).toBeVisible();
    editCancelled=true;
    const action=commercial.activo?'Desactivar':'Activar';
    await r.getByTitle(action,{exact:true}).click();
    await expect(dialog.getByRole('heading',{name:action+' variante',exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    stateCancelled=true;
  }
  const removable=data.variantes.find(v=>!v.esTecnica&&v.cantidad===0);
  if(canDelete&&removable){
    stage='variant logical deletion cancellation';
    await row(removable).getByTitle('Eliminar',{exact:true}).click();
    const dialog=page.locator('app-alert-dialog');
    await expect(dialog.getByRole('heading',{name:'Eliminar variante',exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    deleteCancelled=true;
  }
  let galleriesChecked=0, downloadableGalleries=0, downloadsVerified=0, ownGalleries=0;
  const galleryTargets=[...data.variantes].sort((a,b)=>Number(b.imagenes.length>0)-Number(a.imagenes.length>0)).slice(0,2);
  for(const v of galleryTargets){
    stage='variant gallery exact identity';
    const path='/productos/'+data.id+'/variantes/'+v.id+'/imagenes';
    const [resp]=await Promise.all([waitGet(page,path,{},null,90000),
      row(v).getByTitle('Galería de la variante',{exact:true}).click()]);
    const images=await envelope(resp,path);
    const expected=v.imagenes.length?v.imagenes:data.imagenes;
    check(Array.isArray(images)&&images.length===expected.length&&
      images.every((img,i)=>img.id===expected[i].id&&(img.productoVarianteId??null)===(v.imagenes.length?v.id:null)),
      'variant own or fallback images only');
    await expect(gallery.getByRole('heading',{name:'Imágenes · '+(v.etiqueta||v.sku),exact:true})).toBeVisible();
    await expect(gallery.locator('.variant-gallery-item')).toHaveCount(images.length);
    const download=gallery.getByRole('button',{name:'Descargar imagen de variante',exact:true});
    await expect(download).toHaveCount(canExport?images.length:0);
    if(!images.length)await expect(gallery.getByText('No hay imágenes generales ni específicas disponibles.',{exact:true})).toBeVisible();
    if(v.imagenes.length)ownGalleries++;
    if(images.length&&canExport){
      downloadableGalleries++;
      stage='variant actual download';
      await verifyDownload(page,download.first(),path+'/'+images[0].id+'/descargar');
      downloadsVerified++;
    }
    await gallery.getByRole('button',{name:'Cerrar galería de variante',exact:true}).click();
    await expect(gallery).toHaveCount(0);
    galleriesChecked++;
  }
  const active=data.variantes.find(v=>v.activo&&!v.eliminado);
  if(active&&canAdjust){
    stage='variant adjustment exact identity';
    await cancelPhysicalAdjustment(page,row(active).getByTitle('Nuevo ajuste físico',{exact:true}),data,active);
    await read(first);
    adjustmentCancelled=true;
  }
  stage='variants retained route and recovery';
  await host.evaluate(el=>el.setAttribute('data-qa-variant-instance','retained'));
  const second=list.items.find(p=>p.id!==first.id);
  if(second){
    await read(second,true);
    await expect(host).toHaveAttribute('data-qa-variant-instance','retained');
  }
  let invalidReads=0;
  const observe=r=>{if(r.method()==='GET'&&apiMatch(new URL(r.url()),'/productos/0'))invalidReads++;};
  page.on('request',observe);
  try{
    await page.evaluate(()=>{
      history.pushState(history.state,'','/productos/0/variantes');
      dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    });
    await expect(host.getByRole('alert')).toContainText('Producto o autorización inválidos.');
    await expect(table).toHaveCount(0);
    await expect(gallery).toHaveCount(0);
    await expect(save).toBeDisabled();
    check(invalidReads===0,'invalid variant route must not request product');
    const restored=await read(first,true);
    check(restored.id===data.id,'variant restored exact identity');
    await expect(host).toHaveAttribute('data-qa-variant-instance','retained');
  }finally{page.off('request',observe);}
  await Promise.all([
    page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/productos/'+data.id,{timeout:45000}),
    host.getByRole('link',{name:'Volver al producto',exact:true}).click()
  ]);
  await expect(page.locator('app-producto-detail').getByRole('heading',{name:data.nombre,exact:true})).toBeVisible();
  check(businessWrites===0,'variant actions did not write');
  console.log('QA_LOTE11_VARIANTS_LIVE=PASS widths=16 writes=0');
  return {path:'/productos/1/variantes',responsive:16,businessWrites:0,readValidated:true,
    populated:data.variantes.length>0,variantCount:data.variantes.length,permissionControls:true,
    canCreate,canDelete,canExport,canAdjust,commercialAvailable:!!commercial,removableAvailable:!!removable,
    activeAvailable:!!active,editCancelled,stateCancelled,deleteCancelled,adjustmentCancelled,
    galleriesChecked,ownGalleries,downloadableGalleries,downloadsVerified,
    invalidIdRejected:true,recovered:true,secondRecordAvailable:!!second,retainedInstance:true,returnedToDetail:true};
}


async function checkTopologyForms(page,c,grants){
  const locations=c.module==='UbicacionesAlmacen';
  check(can(grants,c,'Ver')&&can(grants,c,'Crear')&&can(grants,c,'Editar'),'authorized topology forms '+c.api);
  const host=page.locator(c.host);
  const form=host.locator('form');
  const name=form.locator('input[formcontrolname="nombre"]');
  const code=form.locator('input[formcontrolname="codigo"]');
  const owner=form.locator('mat-select[formcontrolname="'+c.owner+'"]');
  const type=form.locator('mat-select[formcontrolname="tipo"]');
  const parent=form.locator('mat-select[formcontrolname="ubicacionPadreId"]');
  const save=form.getByRole('button',{name:c.save,exact:true});
  const typesPath=c.api+'/tipos';
  const parentsPath='/ubicaciones-almacen/activas';
  const validOwners=items=>Array.isArray(items)&&items.every(v=>v&&Number.isSafeInteger(v.id)&&v.id>0&&
    typeof v.codigo==='string'&&!!v.codigo.trim()&&typeof v.nombre==='string'&&!!v.nombre.trim()&&v[c.ownerActive]===true)&&
    new Set(items.map(v=>v.id)).size===items.length;
  const validTypes=items=>Array.isArray(items)&&items.length>0&&items.every(v=>v&&typeof v.codigo==='string'&&
    !!v.codigo.trim()&&typeof v.nombre==='string'&&!!v.nombre.trim())&&new Set(items.map(v=>v.codigo)).size===items.length;
  const validParents=(items,id)=>Array.isArray(items)&&items.every(v=>v&&Number.isSafeInteger(v.id)&&v.id>0&&
    v.almacenId===id&&v.activa===true&&typeof v.codigo==='string'&&typeof v.nombre==='string')&&new Set(items.map(v=>v.id)).size===items.length;
  async function choose(selector,label){
    await expect(selector).not.toHaveAttribute('aria-disabled','true');
    await selector.locator('.mat-mdc-select-arrow-wrapper').click();
    await page.getByRole('option',{name:label,exact:true}).click();
    await expect(selector).toHaveAttribute('aria-expanded','false');
  }
  async function read(path,item=null){
    const detailPath=item?c.api+'/'+item.id:null;
    const pending=[waitGet(page,c.ownerCatalog,{},null,90000),waitGet(page,typesPath,{},null,90000)];
    if(item)pending.push(waitGet(page,detailPath,{},null,90000));
    if(item&&locations)pending.push(waitGet(page,parentsPath,{almacenId:String(item.almacenId)},null,90000));
    const responses=await Promise.all([...pending,page.goto(FRONT+path,{waitUntil:'domcontentloaded'})]);
    const owners=await envelope(responses[0],c.ownerCatalog);
    const types=await envelope(responses[1],typesPath);
    check(validOwners(owners)&&validTypes(types),'real owner and type catalogs '+c.api);
    const detail=item?await envelope(responses[2],detailPath):null;
    const parents=item&&locations?await envelope(responses[3],parentsPath):[];
    if(item){
      check(detail.id===item.id&&detail[c.owner]===item[c.owner]&&detail.codigo===item.codigo&&
        typeof detail.nombre==='string'&&typeof detail[c.active]==='boolean'&&
        Number.isSafeInteger(detail[c.owner])&&detail[c.owner]>0&&types.some(t=>t.codigo===detail.tipo),
        'real detail identity '+c.api);
      if(locations)check(validParents(parents,detail.almacenId),'real edit parent scope');
    }
    await expect(form).toBeVisible();
    await expect(name).toBeEditable();
    return {owners,types,detail,parents};
  }
  async function cancelConfirmation(title){
    await expect(save).toBeEnabled();
    await save.click();
    const dialog=page.locator('app-alert-dialog');
    await expect(dialog.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    await expect(save).toBeEnabled();
  }
  async function discard(){
    await Promise.all([page.waitForURL(u=>u.origin===FRONT&&u.pathname===c.api,{timeout:45000}),
      form.getByRole('link',{name:'Cancelar',exact:true}).click()]);
    await expect(host).toHaveCount(0);
  }
  stage=c.create+' direct form';
  const {owners,types}=await read(c.create);
  stage=c.create+' heading and empty draft';
  await expect(host.getByRole('heading',{name:c.createTitle,exact:true})).toBeVisible();
  await expect(name).toHaveValue('');
  await expect(code).toHaveValue('');
  await expect(save).toBeDisabled();
  if(locations){
    stage=c.create+' parent disabled before owner';
    await expect(parent).toHaveAttribute('aria-disabled','true');
  }
  await geometry(page,c.create,form);
  stage=c.create+' valid draft and parent dependency';
  let parentsValidated=false;
  if(owners.length){
    const chosen=owners[0],label=chosen.codigo+' · '+chosen.nombre;
    if(locations){
      const [response]=await Promise.all([waitGet(page,parentsPath,{almacenId:String(chosen.id)},null,90000),choose(owner,label)]);
      stage=c.create+' parent catalog loaded';
      const parents=await envelope(response,parentsPath);
      check(validParents(parents,chosen.id),'new location parent scope');
      await expect(parent).not.toHaveAttribute('aria-disabled','true');
      if(parents.length){
        await choose(parent,parents[0].codigo+' · '+parents[0].nombre);
        await expect(parent).toContainText(parents[0].codigo);
      }
      parentsValidated=true;
    }else await choose(owner,label);
  }
  await choose(type,types[0].nombre);
  await code.fill('QA-DESCARTE');
  await name.fill('   ');
  await expect(save).toBeDisabled();
  await name.fill('QA borrador descartado');
  if(owners.length)await cancelConfirmation('Confirmar creación');
  else await expect(save).toBeDisabled();
  await discard();
  check(businessWrites===0,'create without writes');
  const created={path:c.create,responsive:16,businessWrites:0,readValidated:true,permissionControls:true,
    catalogsValidated:true,validationChecked:true,ownerAvailable:owners.length>0,parentsValidated,
    confirmationCancelled:owners.length>0,discarded:true};
  console.log('QA_LOTE12_LIVE_ROUTE=PASS route='+c.create+' widths=16 writes=0');

  stage=c.edit+' select actual record';
  const [listResponse]=await Promise.all([waitGet(page,c.api,{},null,90000),page.goto(FRONT+c.api,{waitUntil:'domcontentloaded'})]);
  const listing=await envelope(listResponse,c.api);
  check(Array.isArray(listing.items)&&listing.items.length>0&&listing.items.every(v=>v&&Number.isSafeInteger(v.id)&&v.id>0&&
    typeof v.codigo==='string'&&typeof v.nombre==='string'&&Number.isSafeInteger(v[c.owner])&&v[c.owner]>0),
    'populated topology list '+c.api);
  const item=listing.items[0],path=c.api+'/'+item.id+'/editar';
  stage=c.edit+' direct record and actual gallery';
  const loaded=await read(path,item),detail=loaded.detail;
  stage=c.edit+' actual fields and owner';
  await expect(host.getByRole('heading',{name:c.editTitle,exact:true})).toBeVisible();
  await expect(name).toHaveValue(detail.nombre);
  await expect(code).toHaveValue(detail.codigo);
  await expect(owner).toContainText(detail[c.ownerCode]);
  await expect(type).toContainText(loaded.types.find(t=>t.codigo===detail.tipo).nombre);
  if(locations){
    await expect(owner).toHaveAttribute('aria-disabled','true');
    await expect(parent).not.toHaveAttribute('aria-disabled','true');
  }
  stage=c.edit+' actual gallery';
  const gallery=form.locator('app-registro-galeria');
  await expect(gallery.getByRole('heading',{name:'Fotografías del registro'})).toBeVisible();
  await expect(gallery.getByRole('alert')).toHaveCount(0);
  await geometry(page,c.edit,form);
  stage=c.edit+' validation and cancellation';
  await name.fill('   ');
  await expect(save).toBeDisabled();
  const draft=detail.nombre==='QA edición descartada'?'QA edición descartada 2':'QA edición descartada';
  await name.fill(draft);
  await cancelConfirmation('Confirmar actualización');
  await discard();
  const reopened=await read(path,item);
  check(reopened.detail.id===detail.id&&reopened.detail.nombre===detail.nombre&&reopened.detail.codigo===detail.codigo&&
    reopened.detail[c.owner]===detail[c.owner]&&reopened.detail.tipo===detail.tipo&&
    (!locations||(reopened.detail.ubicacionPadreId??null)===(detail.ubicacionPadreId??null)),'discarded edit readback');
  await expect(name).toHaveValue(detail.nombre);

  stage=c.edit+' invalid identity and recovery';
  let invalidReads=0;
  const invalid=c.api+'/2147483648';
  const observe=r=>{if(r.method()==='GET'&&apiMatch(new URL(r.url()),invalid))invalidReads++;};
  page.on('request',observe);
  try{
    await page.evaluate(next=>{
      history.pushState(history.state,'',next);
      dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
    },invalid+'/editar');
    await expect(form.getByRole('alert')).toContainText('El identificador del registro no es válido.');
    await expect(name).toHaveValue('');
    await expect(name).toBeDisabled();
    await expect(save).toBeDisabled();
    await expect(gallery).toHaveCount(0);
    check(invalidReads===0,'out of range identity did not query');
  }finally{page.off('request',observe);}
  const recovered=await read(path,item);
  check(recovered.detail.id===detail.id,'recovered exact record');
  await expect(name).toHaveValue(detail.nombre);
  await discard();
  check(businessWrites===0,'edit without writes');
  console.log('QA_LOTE12_LIVE_ROUTE=PASS route='+c.edit+' widths=16 writes=0');
  return [created,{path:c.edit,responsive:16,businessWrites:0,readValidated:true,permissionControls:true,
    catalogsValidated:true,validationChecked:true,populated:true,gallery:true,ownerImmutable:locations,
    parentsValidated:locations,confirmationCancelled:true,discarded:true,readback:true,invalidIdRejected:true,recovered:true}];
}

async function checkProductForms(page,grants){
  const c={module:'Productos'};
  check(can(grants,c,'Ver')&&can(grants,c,'Crear')&&can(grants,c,'Editar'),
    'designated QA account must authorize read, create and edit');
  const host=page.locator('app-producto-form');
  const form=host.locator('form#producto-form-institucional');
  const nombre=form.locator('input[formcontrolname="nombre"]');
  const save=form.getByRole('button',{name:'Guardar producto',exact:true});
  const cards=form.locator('.variant-card');
  const cancel=async()=>{
    await Promise.all([
      page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/productos',{timeout:45000}),
      form.getByRole('link',{name:'Cancelar',exact:true}).click()
    ]);
    await expect(host).toHaveCount(0);
    await expect(page.locator('app-productos-list')).toBeVisible();
  };
  const readCatalogs=async(path,detailPath=null)=>{
    const pending=catalogPaths.map(p=>waitGet(page,p,{},null,90000));
    if(detailPath)pending.push(waitGet(page,detailPath,{},null,90000));
    const responses=await Promise.all([...pending,page.goto(FRONT+path,{waitUntil:'domcontentloaded'})]);
    const catalogs=await Promise.all(catalogPaths.map((p,i)=>envelope(responses[i],p)));
    check(catalogs.every(items=>Array.isArray(items)&&items.every(item=>item&&
      Number.isSafeInteger(item.id)&&item.id>0&&typeof item.nombre==='string')&&
      new Set(items.map(item=>item.id)).size===items.length),'complete real catalogs');
    await expect(form).toBeVisible();
    return {catalogs,detail:detailPath?await envelope(responses[catalogPaths.length],detailPath):null};
  };
  stage='product form direct create';
  const {catalogs}=await readCatalogs('/productos/nuevo');
  await expect(host.getByRole('heading',{name:'Nuevo producto',exact:true})).toBeVisible();
  await expect(nombre).toHaveValue('');
  await expect(cards).toHaveCount(1);
  await expect(cards.locator('input[formcontrolname="cantidad"]')).toHaveValue('0');
  await expect(cards.locator('mat-select[formcontrolname="modeloId"]')).toHaveAttribute('aria-disabled','true');
  await expect(save).toBeDisabled();
  await geometry(page,'/productos/nuevo',form);
  stage='product form valid draft and cancellation';
  // Cover the actual authorized tenant's populated or empty catalog state.
  // The positive create/confirm/commit path was already proven in isolated MySQL.
  const dimensions=[[1,'colorId'],[2,'tallaId'],[3,'marcaId']];
  const selected=dimensions.find(([index])=>catalogs[index].length>0);
  const dimensionState=selected?'available':'empty';
  let confirmationCancelled=false, emptyOptionsValidated=false, dimensionRejected=false;
  if(selected){
    const [index,control]=selected;
    const option=catalogs[index][0];
    await cards.locator('mat-select[formcontrolname="'+control+'"]').click();
    const options=page.getByRole('option',{name:option.nombre,exact:true});
    await expect(options.first()).toBeVisible();
    await options.first().click();
  }else{
    check(dimensions.every(([index])=>catalogs[index].length===0),'real active dimensions empty');
    for(const [,control] of dimensions){
      const select=cards.locator('mat-select[formcontrolname="'+control+'"]');
      await select.click();
      const options=page.getByRole('option');
      await expect(options).toHaveCount(1);
      await expect(options.first()).toHaveText('No aplica');
      await page.keyboard.press('Escape');
      await expect(select).toHaveAttribute('aria-expanded','false');
    }
    emptyOptionsValidated=true;
  }
  await cards.locator('input[formcontrolname="costo"]').fill('12');
  await cards.locator('input[formcontrolname="precio"]').fill('25');
  await nombre.fill('   ');
  await expect(save).toBeDisabled();
  const draft='Borrador QA sin guardar';
  await nombre.fill(draft);
  await expect(save).toBeEnabled();
  await save.click();
  const confirm=page.locator('app-alert-dialog');
  if(selected){
    await expect(confirm.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
    await confirm.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(confirm).toHaveCount(0);
    confirmationCancelled=true;
  }else{
    await expect(form.getByRole('alert')).toHaveText('Cada variante debe definir al menos Marca, Modelo, Color o Talla.');
    await expect(confirm).toHaveCount(0);
    dimensionRejected=true;
  }
  await expect(nombre).toHaveValue(draft);
  await expect(save).toBeEnabled();
  await cancel();
  check(businessWrites===0,'create cancellation without writes');
  console.log('QA_LOTE11_FORM_CREATE=PASS dimensions='+dimensionState+' writes=0');
  const create={path:'/productos/nuevo',responsive:16,businessWrites:0,readValidated:true,
    formAccess:'opened-cancelled',catalogsValidated:true,validationChecked:true,
    dimensionState,confirmationCancelled,emptyOptionsValidated,dimensionRejected};

  stage='select real product for direct edit';
  const [response]=await Promise.all([waitGet(page,'/productos',{},null,90000),
    page.goto(FRONT+'/productos',{waitUntil:'domcontentloaded'})]);
  const products=await envelope(response,'/productos');
  check(Array.isArray(products.items)&&products.items.length>0&&
    products.items.every(p=>Number.isSafeInteger(p.id)&&p.id>0&&typeof p.nombre==='string'),
    'populated product list required');
  const item=products.items.find(p=>p.nombre!==draft) || products.items[0];
  const detailPath='/productos/'+item.id;
  stage='product form direct edit';
  const {detail}=await readCatalogs(detailPath+'/editar',detailPath);
  check(detail&&detail.id===item.id&&typeof detail.nombre==='string'&&
    Array.isArray(detail.variantes)&&Array.isArray(detail.imagenes),'product detail identity and complete aggregate');
  await expect(host.getByRole('heading',{name:'Editar producto',exact:true})).toBeVisible();
  await expect(nombre).toHaveValue(detail.nombre);
  const commercial=detail.variantes.filter(v=>!v.esTecnica);
  await expect(cards).toHaveCount(commercial.length||1);
  for(let i=0;i<(commercial.length||1);i++){
    const card=cards.nth(i);
    const v=commercial.length?commercial[i]:detail;
    const qty=card.locator('input[formcontrolname="cantidad"]');
    const sku=card.locator('input[formcontrolname="sku"]');
    await expect(qty).toBeDisabled();
    await expect(qty).toHaveValue(String(v.cantidad));
    await expect(sku).toBeDisabled();
    if(commercial.length)await expect(sku).toHaveValue(v.sku||'');
    await expect(card.locator('input[formcontrolname="precio"]')).toBeDisabled();
  }
  await geometry(page,'/productos/1/editar',form);
  await nombre.fill('   ');
  await expect(save).toBeDisabled();
  const editDraft=detail.nombre===draft?draft+' 2':draft;
  await nombre.fill(editDraft);
  await expect(nombre).toHaveValue(editDraft);
  await cancel();
  // Reopen the same real aggregate and verify that the discarded draft did not persist.
  const reopened=await readCatalogs(detailPath+'/editar',detailPath);
  check(reopened.detail.id===detail.id&&reopened.detail.nombre===detail.nombre&&
    reopened.detail.nombre!==editDraft,'discarded draft not persisted');
  await expect(nombre).toHaveValue(reopened.detail.nombre);
  await cancel();
  check(businessWrites===0,'edit cancellation without writes');
  const edit={path:'/productos/1/editar',responsive:16,businessWrites:0,readValidated:true,
    formAccess:'opened-cancelled',catalogsValidated:true,validationChecked:true,
    populated:true,detailValidated:true,variantFieldsLocked:true,discardVerified:true};
  console.log('QA_LOTE11_FORM_LIVE=PASS routes=2 widths=16 writes=0');
  return [create,edit];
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

async function checkPurchase(page,c,grants){
  check(can(grants,c,'Ver'),'authorized purchase read '+c.path);
  const request=c.request;
  const number=request?'numeroSolicitud':'numeroOrden';
  const host=page.locator(c.host);
  const surface=host.locator('.app-list-surface');
  const table=host.getByRole('region',{name:request?'Tabla de solicitudes de compra':'Tabla de órdenes de compra',exact:true});
  const empty=surface.getByText(request?'No se encontraron solicitudes':'No se encontraron órdenes',{exact:true});
  const paginator=surface.locator('mat-paginator');
  const input=surface.getByRole('textbox',{name:request?'Número de solicitud':'Número',exact:true});
  const filter=surface.getByRole('button',{name:request?'Aplicar filtros':'Filtrar',exact:true});
  const clear=surface.getByRole('button',{name:'Limpiar',exact:true});
  const create=host.getByRole('button',{name:request?'Nueva solicitud':'Nueva orden',exact:true});
  const states=request?['Borrador','Solicitada','Aprobada','Rechazada']:['Borrador','PendienteAprobacion','Aprobada','Cancelada'];
  const state=r=>!request&&typeof r.estado==='number'?states[r.estado-1]:r.estado;
  const checkedPage=async response=>{
    const d=await envelope(response,c.api);
    const u=new URL(response.url());
    check(d&&Array.isArray(d.items)&&d.page===Number(u.searchParams.get('page'))&&d.pageSize===Number(u.searchParams.get('pageSize'))&&
      Number.isSafeInteger(d.page)&&d.page>=1&&Number.isSafeInteger(d.pageSize)&&d.pageSize>0&&
      Number.isSafeInteger(d.totalCount)&&d.totalCount>=0&&d.totalPages===Math.ceil(d.totalCount/d.pageSize)&&
      d.items.length===Math.max(0,Math.min(d.pageSize,d.totalCount-(d.page-1)*d.pageSize))&&
      d.items.every(r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r[number]==='string'&&states.includes(state(r))&&Array.isArray(r.detalles))&&
      new Set(d.items.map(r=>r.id)).size===d.items.length,'purchase page contract '+c.path);
    return d;
  };
  const rendered=async d=>{
    if(d.items.length){
      await expect(table).toBeVisible();
      await expect(table.locator('tbody tr td:first-child strong')).toHaveText(d.items.map(r=>r[number]));
      await expect(paginator).toBeVisible();
      await expect(empty).toHaveCount(0);
      for(let i=0;i<d.items.length;i++){
        const row=table.locator('tbody tr').nth(i);
        const edit=request?row.getByRole('button',{name:'Editar '+d.items[i][number],exact:true}):row.getByRole('button',{name:'Editar',exact:true});
        await expect(edit).toHaveCount(state(d.items[i])==='Borrador'&&can(grants,c,'Editar')?1:0);
      }
    }else{
      await expect(empty).toBeVisible();
      await expect(table).toHaveCount(0);
      await expect(paginator).toHaveCount(0);
    }
  };
  stage=c.path+' initial list';
  const [initial]=await Promise.all([waitGet(page,c.api,{page:'1',pageSize:'10'}),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  const baseline=await checkedPage(initial);
  await rendered(baseline);
  await expect(create).toHaveCount(can(grants,c,'Crear')?1:0);
  await geometry(page,c.path,surface);
  stage=c.path+' real filtered empty';
  const absent='QA-NO-EXISTE-'+process.env.GITHUB_SHA.slice(0,12);
  await input.fill(absent);
  const [filtered]=await Promise.all([waitGet(page,c.api,{numero:absent,page:'1'}),filter.click()]);
  const filteredData=await checkedPage(filtered);
  check(filteredData.totalCount===0,'real filtered empty '+c.path);
  await rendered(filteredData);
  stage=c.path+' controlled incoherent page';
  const probe=u=>apiMatch(u,c.api)&&u.searchParams.get('numero')===absent;
  await page.route(probe,async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    await route.fulfill({status:200,contentType:'application/json',json:{success:true,message:'',errors:[],data:{items:[],page:1,pageSize:20,totalCount:0,totalPages:0}}});
  });
  try{
    const [bad]=await Promise.all([waitGet(page,c.api,{numero:absent,page:'1'}),filter.click()]);
    check(bad.status()===200,'controlled response');
    const alert=surface.getByRole('alert').filter({hasText:request?'No fue posible cargar las solicitudes de compra':'No fue posible cargar las órdenes de compra'});
    await expect(alert).toBeVisible();
    await expect(table).toHaveCount(0);
    await expect(empty).toHaveCount(0);
    stage=c.path+' recover real filtered query';
    await page.unroute(probe);
    const [recovered]=await Promise.all([waitGet(page,c.api,{numero:absent,page:'1'}),alert.getByRole('button',{name:'Reintentar',exact:true}).click()]);
    const data=await checkedPage(recovered);
    check(data.totalCount===0,'recovered empty page');
    await rendered(data);
    await expect(input).toHaveValue(absent);
    await expect(alert).toHaveCount(0);
  }finally{await page.unroute(probe);}
  stage=c.path+' clear filters';
  const [restored]=await Promise.all([waitGet(page,c.api,{page:'1',pageSize:'10'}),clear.click()]);
  check(!new URL(restored.url()).searchParams.has('numero'),'cleared query');
  let current=await checkedPage(restored);
  await rendered(current);
  const populated=current.items.length>0;
  let detailValidated=false,paginationValidated=false,confirmationCancelled=false;
  if(populated){
    stage=c.path+' page size';
    const size=paginator.getByRole('combobox');
    await size.click();
    const [larger]=await Promise.all([waitGet(page,c.api,{page:'1',pageSize:'25'}),page.getByRole('option',{name:'25',exact:true}).click()]);
    await rendered(await checkedPage(larger));
    await size.click();
    const [original]=await Promise.all([waitGet(page,c.api,{page:'1',pageSize:'10'}),page.getByRole('option',{name:'10',exact:true}).click()]);
    current=await checkedPage(original);
    check(current.items.length>0,'populated page restored');
    await rendered(current);
    paginationValidated=true;
    stage=c.path+' detail';
    const idx=current.items.findIndex(r=>request?state(r)==='Solicitada':state(r)==='Borrador'||state(r)==='PendienteAprobacion');
    const index=idx>=0?idx:0;
    const row=current.items[index];
    const detailPath=c.api+'/'+row.id;
    const open=table.locator('tbody tr').nth(index).getByRole('button',{name:request?'Ver detalle de '+row[number]:'Ver',exact:true});
    const [response]=await Promise.all([waitGet(page,detailPath),open.click()]);
    const document=await envelope(response,detailPath);
    check(document.id===row.id&&document[number]===row[number]&&states.includes(state(document))&&Array.isArray(document.detalles),'purchase detail identity');
    const panel=host.locator(request?'.detail-card':'article.detail-panel');
    await expect(panel.getByRole('heading',{name:document[number],exact:true})).toBeVisible();
    await expect(panel.locator(request?'table.detail-table tbody tr':'.detail-lines .line-card')).toHaveCount(document.detalles.length);
    const controls=panel.locator('.lifecycle-actions');
    const st=state(document);
    const actions=request?
      [['Editar borrador','Editar',st==='Borrador',false],['Enviar','Confirmar',st==='Borrador',false],
       ['Aprobar','Aprobar',st==='Solicitada',true],['Rechazar','Rechazar',st==='Solicitada',true]]:
      [['Enviar a aprobación','Confirmar',st==='Borrador',true],['Aprobar','Aprobar',st==='PendienteAprobacion',true],
       ['Cancelar','Anular',st==='Borrador'||st==='PendienteAprobacion',true]];
    for(const [label,permission,eligible,modal] of actions){
      const button=controls.getByRole('button',{name:label,exact:true});
      const allowed=eligible&&can(grants,c,permission);
      await expect(button).toHaveCount(allowed?1:0);
      if(allowed&&modal&&!confirmationCancelled){
        stage=c.path+' discard confirmation';
        await button.click();
        const dialog=page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(dialog).toHaveCount(0);
        await expect(button).toBeEnabled();
        await expect(panel.getByRole('heading',{name:document[number],exact:true})).toBeVisible();
        confirmationCancelled=true;
      }
    }
    await geometry(page,c.path+' detail',panel);
    stage=c.path+' close detail';
    if(request){
      await host.getByRole('button',{name:'Volver a solicitudes',exact:true}).click();
      await expect(surface).toBeVisible();
    }else{
      await panel.getByRole('button',{name:'Cerrar detalle',exact:true}).click();
    }
    await expect(panel).toHaveCount(0);
    detailValidated=true;
  }
  console.log('QA_LOTE13_LIVE_ROUTE=PASS route='+c.path+' widths=16 populated='+populated+' detail='+detailValidated+' writes=0');
  return {path:c.path,responsive:16,businessWrites:0,readValidated:true,permissionControls:true,emptyValidated:true,
    recovered:true,inconsistentRejected:true,populated,detailValidated,paginationValidated,confirmationCancelled};
}


async function preparePurchaseDatabase(ctx) {
  // Liveness alone does not initialize the EF model or validate MySQL.
  // Warm the designated QA instance with a read-only readiness probe.
  stage='purchase database readiness';
  const direct=await ctx.request.get(BACKEND+'/health/ready',{headers:{'Cache-Control':'no-cache'},timeout:120000});
  check(direct.status()===200,'purchase direct database readiness');
  const a=await direct.json();
  check(a.status==='ready'&&a.database==='connected','purchase direct database connected');
  const proxy=await ctx.request.get(FRONT+'/api/health/ready',{headers:{'Cache-Control':'no-cache'},timeout:45000});
  check(proxy.status()===200&&header(proxy,'x-solqaryn-environment')==='QA','purchase proxy readiness');
  const b=await proxy.json();
  check(b.status==='ready'&&b.database==='connected','purchase proxy database connected');
  await identity(ctx);
  console.log('QA_LOTE13_DATABASE_READY=PASS');
}

async function checkOperation(page,c,grants){
  check(can(grants,c,'Ver'),'authorized operation read');
  const host=page.locator(c.host),table=host.locator('table'),alert=host.getByRole('alert'),retry=host.getByRole('button',{name:'Reintentar',exact:true});
  const pager=host.locator('mat-paginator'),next=pager.getByRole('button',{name:'Página siguiente',exact:true}),prev=pager.getByRole('button',{name:'Página anterior',exact:true});
  const input=host.getByRole('textbox',{name:c.label,exact:true}),firstParams={page:'1',pageSize:'10'};
  const match=u=>apiMatch(u,c.api);
  const pending=(params=firstParams)=>waitGet(page,c.api,params);
  async function render(r,n){
    const d=await envelope(r,c.api);
    check(d&&d.page===n&&d.pageSize===10&&Number.isSafeInteger(d.totalCount)&&d.totalCount>=0&&d.totalPages===Math.ceil(d.totalCount/10)&&
      Array.isArray(d.items)&&d.items.length===Math.max(0,Math.min(10,d.totalCount-(n-1)*10))&&
      d.items.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0&&typeof x[c.number]==='string')&&new Set(d.items.map(x=>x.id)).size===d.items.length,'exact page contract');
    await expect(alert).toHaveCount(0);await expect(table).toBeVisible();await expect(pager).toBeVisible();
    if(d.items.length)await expect(table.locator('tbody tr td:nth-child(2)')).toHaveText(d.items.map(x=>x[c.number]));
    else await expect(table.locator('td.empty')).toBeVisible();
    if(n===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
    if(n>=d.totalPages)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
    await expect(host.getByRole('button',{name:c.create,exact:true})).toHaveCount(can(grants,c,'Crear')?1:0);
    return d;
  }
  stage=c.path+' transport';
  const reject=async r=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});};
  await page.route(match,reject);
  try{const p=pending();await page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'});check((await p).status()===503,'controlled transport');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);await geometry(page,c.path+' error',alert);}
  finally{await page.unroute(match,reject);}
  let p=pending();await retry.click();const first=await render(await p,1);
  const population=first.items.length?'POPULATED':'EMPTY';
  for(const kind of ['page',...(first.items.length?['duplicate']:[])]){
    stage=c.path+' '+kind;
    const corrupt=async r=>{
      if(r.request().method()!=='GET')return r.fallback();
      const raw=await r.fetch({maxRedirects:0,maxRetries:0});check(raw.status()===200&&header(raw,'x-solqaryn-environment')==='QA','authentic response');
      const e=await raw.json();check(e.success===true,'source envelope');const d=e.data;
      await r.fulfill({response:raw,json:{...e,data:kind==='page'?{...d,page:2}:{...d,items:d.items.length>1?[d.items[0],...d.items.slice(0,-1)]:[d.items[0],d.items[0]]}}});
    };
    await page.route(match,corrupt);
    try{p=pending();await page.reload({waitUntil:'domcontentloaded'});check((await p).status()===200,'controlled contract');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
    finally{await page.unroute(match,corrupt);}
    p=pending();await retry.click();await render(await p,1);
  }
  let paging=population==='EMPTY'?'NOT_RUN_NO_RECORDS':'NOT_RUN_SINGLE_PAGE';
  if(first.totalPages>1){p=pending({page:'2',pageSize:'10'});await next.click();await render(await p,2);p=pending();await prev.click();await render(await p,1);paging='PASS';}
  const absent='QA-UI-01-NO-EXISTE-LOTE19';
  p=pending({...firstParams,search:absent});await input.fill(absent);const empty=await render(await p,1);check(empty.totalCount===0,'no matching records');
  p=pending();await host.getByRole('button',{name:'Limpiar filtros'}).click();await render(await p,1);
  await geometry(page,c.path,table);
  return {path:c.path,responsive:16,businessWrites:0,population,paging,recovery:'PASS',inconsistentPage:'PASS',duplicate:population==='EMPTY'?'NOT_RUN_NO_RECORDS':'PASS',filters:'PASS',clearFilters:'PASS'};
}

async function checkOperationDetail(page,c,grants){
  check(can(grants,c,'Ver'),'authorized operation detail');
  const host=page.locator(c.host),alert=host.locator('.detail-error'),table=host.getByRole('region',{name:'Detalle de productos',exact:true});
  const list=waitGet(page,c.api);
  await page.goto(FRONT+c.api,{waitUntil:'domcontentloaded'});
  const listing=await envelope(await list,c.api);
  check(Array.isArray(listing.items)&&listing.items.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0&&typeof x[c.number]==='string'),'operation candidates');
  const invalid=c.api+'/2147483648';let invalidReads=0;
  const observe=req=>{if(req.method()==='GET'&&apiMatch(new URL(req.url()),invalid))invalidReads++;};
  page.on('request',observe);
  try{await page.goto(FRONT+invalid,{waitUntil:'domcontentloaded'});await expect(alert).toBeVisible();await expect(alert.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);check(invalidReads===0,'invalid identifier queried');}
  finally{page.off('request',observe);}
  const absent=c.api+'/2147483647';
  let q=waitGet(page,absent);await page.goto(FRONT+absent,{waitUntil:'domcontentloaded'});check([403,404].includes((await q).status()),'absent document');
  await expect(alert).toBeVisible();await expect(table).toHaveCount(0);await geometry(page,c.path+' error',alert);
  q=waitGet(page,absent);await alert.getByRole('button',{name:'Reintentar',exact:true}).click();check([403,404].includes((await q).status()),'retry absence');await expect(alert).toBeVisible();
  if(!listing.items.length)return {path:c.path,responsive:16,businessWrites:0,population:'EMPTY',invalidId:'PASS',missingAndRetry:'PASS',identity:'NOT_RUN_NO_RECORDS',documents:'NOT_RUN_NO_RECORDS'};
  const candidate=listing.items[0],path=c.api+'/'+candidate.id;
  const render=async r=>{
    const d=await envelope(r,path);
    check(d.id===candidate.id&&typeof d[c.number]==='string'&&Array.isArray(d.detalles),'detail identity');
    await expect(host.locator('h1')).toHaveText(d[c.number]);await expect(table).toBeVisible();await expect(table.locator('tbody tr')).toHaveCount(d.detalles.length);
    return d;
  };
  q=waitGet(page,path);await page.goto(FRONT+path,{waitUntil:'domcontentloaded'});await render(await q);
  const exact=u=>apiMatch(u,path);
  const corrupt=async r=>{if(r.request().method()!=='GET')return r.fallback();const raw=await r.fetch({maxRedirects:0,maxRetries:0});
    check(raw.status()===200&&header(raw,'x-solqaryn-environment')==='QA','authentic detail');
    const e=await raw.json();check(e.success===true,'detail envelope');await r.fulfill({response:raw,json:{...e,data:{...e.data,id:0}}});};
  await page.route(exact,corrupt);
  try{q=waitGet(page,path);await page.reload({waitUntil:'domcontentloaded'});check((await q).status()===200,'controlled identity');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
  finally{await page.unroute(exact,corrupt);}
  q=waitGet(page,path);await alert.getByRole('button',{name:'Reintentar',exact:true}).click();await render(await q);
  await geometry(page,c.path,table);
  let documents='NOT_APPLICABLE';
  if(c.api==='/compras'){
    const docPath=path+'/documentos';
    const detail=waitGet(page,path),docs=waitGet(page,docPath);
    await page.reload({waitUntil:'domcontentloaded'});await render(await detail);
    const values=await envelope(await docs,docPath);
    check(Array.isArray(values)&&values.every(d=>d&&d.compraId===candidate.id&&Number.isSafeInteger(d.id)&&d.id>0),'documents identity');
    if(values.length)await expect(host.locator('.documento-card')).toHaveCount(values.length);
    else await expect(host.getByText('Esta compra todavía no tiene comprobantes adjuntos.',{exact:true})).toBeVisible();
    documents=values.length?'POPULATED':'EMPTY';
  }
  return {path:c.path,responsive:16,businessWrites:0,population:'POPULATED',invalidId:'PASS',missingAndRetry:'PASS',identity:'PASS',documents};
}

async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:residualMode,serviceWorkers:'block'});
    try{
      await guard(ctx);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      if(purchaseMode||receiptMode||supplierMode||salesMode||financeMode||operationMode||operationDetailMode)await preparePurchaseDatabase(ctx);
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
      const routes=detailMode?await checkProductDetail(page,grants):formMode?await checkProductForms(page,grants):[];
      if(residualMode)routes.push(await checkProductVariants(page,grants));
      if(topologyMode)for(const c of selectedTopology)routes.push(...await checkTopologyForms(page,c,grants));
      if(operationDetailMode){
        for(const c of families)routes.push(await checkOperationDetail(page,c,grants));
      }else if(operationMode){
        for(const c of families)routes.push(await checkOperation(page,c,grants));
      }else if(financeMode){
        check(can(grants,{module:'Finanzas'},'Ver')&&can(grants,{module:'Facturacion'},'Ver'),'authorized finance reads');
        const {bind}=await import('./qa-ui01-equivalence/browser.mjs');
        const cfg=bind('live',Number(process.env.QA_LIVE_TENANT));
        const {cxpCase}=await import('./qa-ui01-equivalence/cxp-live.mjs');
        const {cxcCase}=await import('./qa-ui01-equivalence/cxc-live.mjs');
        stage='authenticated accounts payable';
        routes.push({path:'/cuentas-por-pagar',responsive:16,businessWrites:0,...await cxpCase(page,cfg)});
        stage='authenticated accounts receivable';
        routes.push({path:'/cuentas-por-cobrar',responsive:16,businessWrites:0,...await cxcCase(page,cfg,grants)});
      }else if(salesMode){
        check(can(grants,{module:'Ventas'},'Ver'),'authorized sales list read');
        const {bind}=await import('./qa-ui01-equivalence/browser.mjs');
        const cfg=bind('live',Number(process.env.QA_LIVE_TENANT));
        const {cases,listCase}=await import('./qa-ui01-equivalence/sales-lists-live.mjs');
        for(const c of cases){
          stage='sales list '+c.slug;
          const result=await listCase(page,cfg,c);
          routes.push({path:c.path,responsive:16,businessWrites:0,...result});
        }
      }else if(supplierMode){
        check(can(grants,{module:'Compras'},'Ver'),'authorized document read');
        const {bind}=await import('./qa-ui01-equivalence/browser.mjs');
        const cfg=bind('live',Number(process.env.QA_LIVE_TENANT));
        const {cases,listCase,supplierDetailCase}=await import('./qa-ui01-equivalence/supplier-live.mjs');
        for(const c of cases){
          stage='supplier document list '+c.tag;
          if(supplierDetailMode){
            const result=await supplierDetailCase(page,cfg,c);
            routes.push({path:c.path+'/1',responsive:16,businessWrites:0,invalidId:'PASS',missingAndRetry:'PASS',populated:result.populated});
          }else{
            const result=await listCase(page,cfg,c,true);
            routes.push({path:c.path,responsive:16,businessWrites:0,listRecovery:'PASS',filters:'PASS',population:result.population,paging:result.pagination});
          }
        }
      }else if(receiptMode){
        check(can(grants,{module:'Compras'},'Ver'),'authorized receipt/evaluation read');
        const {bind}=await import('./qa-ui01-equivalence/browser.mjs');
        const cfg=bind('live',Number(process.env.QA_LIVE_TENANT));
        const {listCase}=await import('./qa-ui01-equivalence/receipt-live.mjs');
        const {evaluationCase}=await import('./qa-ui01-equivalence/evaluation-live.mjs');
        stage='receipt list authenticated';
        const receipt=await listCase(page,cfg);
        routes.push({path:'/recepciones-compra',responsive:16,businessWrites:0,listRecovery:'PASS',invalidFilters:'PASS',clearFilters:'PASS',
          population:receipt.candidates.length?'POPULATED':'EMPTY',paging:receipt.pagination,pageSize:receipt.pageSize});
        stage='supplier evaluation authenticated';
        const evaluation=await evaluationCase(page,cfg);
        routes.push({path:'/evaluaciones-proveedor',responsive:16,businessWrites:0,...evaluation});
      }else if(!topologyMode&&!formMode&&!detailMode)for(const c of families)routes.push(await (purchaseMode?checkPurchase(page,c,grants):productMode?checkProduct(page,c,grants):checkList(page,c,grants)));
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&routes.length===((financeMode||operationMode||operationDetailMode)?2:(supplierMode||salesMode)?3:topologyMode?(locationRecovery?2:4):(formMode||residualMode||purchaseMode||receiptMode)?2:(productMode||detailMode)?1:6),'required routes and no writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes,businessWrites:0,skipped:0};
      writeFileSync(operationDetailMode?'qa-ui01-lote21-detalles-live.json':operationMode?'qa-ui01-lote19-operaciones-live.json':financeMode?'qa-ui01-lote18-finanzas-live.json':salesMode?'qa-ui01-lote17-ventas-live.json':supplierDetailMode?'qa-ui01-lote16-detalles-live.json':supplierMode?'qa-ui01-lote15-listas-live.json':receiptMode?'qa-ui01-lote14-listas-live.json':purchaseMode?'qa-ui01-lote13-compras-live.json':topologyMode?'qa-ui01-lote12-topologia-live.json':residualMode?'qa-ui01-lote11-residual-live.json':detailMode?'qa-ui01-lote11-detail-live.json':formMode?'qa-ui01-lote11-form-live.json':productMode?'qa-ui01-lote11-live.json':'qa-ui01-lote10-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log((operationDetailMode?'QA_LOTE21_LIVE':operationMode?'QA_LOTE19_LIVE':financeMode?'QA_LOTE18_LIVE':salesMode?'QA_LOTE17_LIVE':supplierDetailMode?'QA_LOTE16_LIVE':supplierMode?'QA_LOTE15_LIVE':receiptMode?'QA_LOTE14_LIVE':purchaseMode?'QA_LOTE13_LIVE':productMode?'QA_LOTE11_LIVE':'QA_LOTE10_LIVE')+'=PASS routes='+routes.length+' widths=16 writes=0 populated='+routes.filter(r=>supplierDetailMode?r.populated==='PASS':r.populated||r.population==='POPULATED').length);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE10_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE10_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
