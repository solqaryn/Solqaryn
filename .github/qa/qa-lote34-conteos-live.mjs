import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 34 conteos LIVE','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&Number.isSafeInteger(actor.role)&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id,'distinct fixtures');
async function envelope(r,status){
  check(r.headers()['x-solqaryn-environment']==='QA','QA response identity');
  check(r.status()===status,'HTTP expected '+status+' received '+r.status());
  if(status>=400)return null;
  const j=await r.json();check(j.success===true&&j.data!=null,'envelope');return j.data;
}
async function call(ctx,method,path,data,status=200){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative path');
  const login=method==='POST'&&path==='/auth/login';
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:method==='GET'?2:0,timeout:login?95000:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function actor(anonymous,s,label){
  stage='fixture '+label+' login';
  const a=await call(anonymous,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof a.token==='string'&&a.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'fixture auth');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    stage='fixture '+label+' membership';
    const m=await call(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador,'fixture membership');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function list(value){return Array.isArray(value)?value:value.items;}
function reply(page,method,path){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:method==='POST'&&path==='/auth/login'?105000:60000});
}
const aId=spec.a.tenant,raw=String(aId),tag=spec.tag;
check(tag===spec.a.user.slice(0,-1)&&tag===spec.b.user.slice(0,-1),'fixture tag');
const stock='/existencias-variante',counts='/conteos-inventario',countRoute='/inventario/conteos',adjustments='/inventario/ajustes';
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function id(x){check(Number.isSafeInteger(x?.id)&&x.id>0,'persisted positive identity');return x.id;}
function listPage(x){check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length,'page contract');return x.items;}
async function denied(ctx,method,path,data,statuses,label='fixture'){
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  const qa=r.headers()['x-solqaryn-environment']==='QA';
  check(qa&&statuses.includes(r.status()),'denied '+label+' '+method+' status '+r.status()+' QA '+qa);
  console.log('QA_LOTE34_RBAC_PROBE=PASS action='+label+' method='+method+' status='+r.status());
}

async function main(){
 const anonymous=await request.newContext({ignoreHTTPSErrors:false});
 const browser=await chromium.launch({headless:true,timeout:30000});
 let a,b,ctx,permit=null,writes=0,blocked=0,externalBlocked=0;
 try{
  a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
  stage='initial isolation';
  for(const c of [a,b]){
    for(const path of [stock,counts,'/productos',adjustments]){
      const v=await call(c,'GET',path+'?page=1&pageSize=25');
      check(v.totalCount===0&&listPage(v).length===0,'empty scoped fixture');
    }
  }
  stage='create isolated product and warehouses';
  const suffix=tag.slice(-12).toUpperCase();
  stage='fixture branch';
  const suc=await call(a,'POST','/sucursales',{codigo:'S'+suffix,nombre:tag,zonaHoraria:'America/Tegucigalpa'},201);
  check(suc.empresaId===aId,'owned branch');
  stage='fixture warehouses';
  const wh=[];
  for(const ending of ['A']){
    const w=await call(a,'POST','/almacenes',{sucursalId:id(suc),codigo:suffix+ending,nombre:tag+ending,tipo:'Bodega'},201);
    check(w.sucursalId===suc.id&&w.codigo===suffix+ending&&w.activo,'owned warehouse');wh.push(w);
  }
  stage='fixture color';
  const color=await call(a,'POST','/colores',{nombre:tag,codigoVisual:'#355C7D'},201);
  const sku=tag.toUpperCase()+'-SKU';
  stage='fixture product';
  const prodResp=await a.post(origin+'/api/productos',{multipart:{Nombre:tag,Descripcion:'Fixture QA inventario sin medios',AlmacenInicialId:String(wh[0].id),Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1','Variantes[0].ColorId':String(id(color)),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100','Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'},maxRedirects:0,maxRetries:0,timeout:60000,failOnStatusCode:false});
  const prod=await envelope(prodResp,201);id(prod);
  const variants=await call(a,'GET','/productos/'+prod.id+'/variantes');
  check(Array.isArray(variants)&&variants.length===1&&variants[0].productoId===prod.id&&variants[0].sku===sku,'owned exact variant');
  const variant=variants[0];id(variant);
  stage='fixture initial physical stock';
  const physical=await call(a,'GET',stock+'?page=1&pageSize=25&productoVarianteId='+variant.id);
  check(physical.totalCount===1&&listPage(physical).length===1,'initial physical stock count');
  const original=physical.items[0];id(original);
  check(original.productoVarianteId===variant.id&&original.almacenId===wh[0].id&&original.stockFisico===12&&original.stockDisponible===12&&original.stockReservado===0,'exact original stock');
  await denied(b,'GET',stock+'/'+original.id,undefined,[403,404]);
  await denied(b,'GET','/productos/'+prod.id,undefined,[403,404]);
  const newBody={productoVarianteId:variant.id,almacenId:wh[0].id,ubicacionAlmacenId:null,stockFisico:0,stockReservado:0,stockTransito:0,stockMinimo:2,stockMaximo:20};
  await denied(b,'POST',stock,newBody,[403]);
  stage='authenticated browser and controlled writes';
  ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    const q=route.request(),u=new URL(q.url()),m=q.method();
    if(u.origin!==origin){externalBlocked++;return route.abort();}
    if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
    if(permit&&m===permit.method&&u.pathname==='/api'+permit.path){
      const headers=await q.allHeaders();let matched=false;
      try{matched=headers['x-empresa-id']===raw&&headers.authorization?.startsWith('Bearer ')&&equal(q.postDataJSON(),permit.body);}catch{}
      if(matched){permit=null;writes++;return route.continue();}
    }
    blocked++;return route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
  await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
  const form=page.locator('app-login form[aria-labelledby="login-title"]');
  await expect(form).toBeVisible();await form.locator('input[autocomplete="username"]').fill(spec.a.user);
  await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
  const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
  check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
  await page.locator('#empresa-id').fill(raw);
  const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  const membership=await envelope(mr,200);
  check(membership.empresaId===aId&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
  await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  async function ui(method,path,button,body,status){
    check(permit===null,'no overlapping UI mutation');
    permit={method,path,body};
    await expect(button).toBeEnabled();
    const [response]=await Promise.all([reply(page,method,path),button.click()]);
    check(permit===null,'exact UI request consumed');
    return envelope(response,status);
  }
  async function widths(host,name){
    const previousStage=stage;
    for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
      stage=name+' responsive width='+width;
      await page.setViewportSize({width,height:900});
      await expect(host).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      if(width===320||width===1280)await host.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lote34-conteos-'+name+'-'+width+'.png')});
    }
    await page.setViewportSize({width:1280,height:900});
    stage=previousStage;
    console.log('QA_LOTE34_RESPONSIVE=PASS route='+name+' widths=16');
  }
  const f=page.locator('app-conteo-inventario-form'),detail=page.locator('app-conteo-inventario-detail');
  const draft={tipo:5,almacenId:wh[0].id,ubicacionAlmacenId:null,categoriaId:null,esCiego:true,observaciones:tag,productoVarianteIds:[variant.id]};
  const revised={...draft,observaciones:tag+'-EDIT'};
  async function choose(label,name,optionName){
    const previous=stage;
    const selector=f.getByRole('combobox',{name:label,exact:true});
    stage=previous+' '+name+' control';
    await expect(selector).toHaveCount(1);await expect(selector).toBeVisible();await expect(selector).toBeEnabled();
    stage=previous+' '+name+' open';
    // Opening is a read-only action; allow the real asynchronous Material
    // option list to settle before requiring the expanded panel.
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.locator('.cdk-overlay-backdrop')).toHaveCount(0);
    await selector.scrollIntoViewIfNeeded();
    await expect(async()=>{
      if(await selector.getAttribute('aria-expanded')!=='true')await selector.click({timeout:5000});
      await expect(selector).toHaveAttribute('aria-expanded','true',{timeout:1500});
    }).toPass({timeout:30000,intervals:[250,500,1000]});
    await expect(page.getByRole('listbox')).toBeVisible();
    stage=previous+' '+name+' option';
    const option=page.getByRole('option',{name:optionName,exact:true});
    await expect(option).toHaveCount(1);await expect(option).toBeVisible();await option.click();
    stage=previous+' '+name+' selected';
    await expect(selector).toHaveAttribute('aria-expanded','false');
    await expect(page.locator('.cdk-overlay-backdrop')).toHaveCount(0);
    await expect(selector).toContainText(optionName);
    stage=previous;
  }
  async function openForm(path,heading){
    const previous=stage;
    stage=previous+' browser catalogs';
    const [wr,cr]=await Promise.all([
      reply(page,'GET','/almacenes/activos'),
      reply(page,'GET','/categorias/activas'),
      page.goto(origin+path,{waitUntil:'domcontentloaded'})
    ]);
    const actualWarehouses=await envelope(wr,200),actualCategories=await envelope(cr,200);
    check(Array.isArray(actualWarehouses)&&actualWarehouses.length===1&&actualWarehouses[0].id===wh[0].id&&actualWarehouses[0].codigo===wh[0].codigo&&actualWarehouses[0].nombre===wh[0].nombre,'browser warehouse catalog');
    check(Array.isArray(actualCategories)&&actualCategories.every(c=>Number.isSafeInteger(c.id)&&typeof c.nombre==='string'),'browser category catalog');
    console.log('QA_LOTE34_BROWSER_CATALOGS=PASS');
    stage=previous+' navigation';
    await page.waitForURL(u=>u.origin===origin&&u.pathname===path);
    stage=previous+' heading';
    await expect(f.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    stage=previous+' form';
    await expect(f.locator('form')).toBeVisible();
    stage=previous;
  }
  async function confirmedUi(method,path,button,confirmText,body,status){
    const previous=stage;
    stage=previous+' open confirmation';
    await expect(button).toBeEnabled();await button.click();
    stage=previous+' confirmation button';
    const confirm=page.locator('.solqaryn-modal--s').getByRole('button',{name:confirmText,exact:true});
    await expect(confirm).toHaveCount(1);await expect(confirm).toBeVisible();
    stage=previous+' authorized request';
    const result=await ui(method,path,confirm,body,status);
    stage=previous;
    return result;
  }
  function verified(x,state,expected,expectedCapture=null){
    id(x);check(x.tipo===5&&x.estado===state&&x.almacenId===draft.almacenId&&x.esCiego===true&&(x.ubicacionAlmacenId??null)===null&&(x.categoriaId??null)===null&&x.observaciones===expected.observaciones&&x.cantidadLineas===1&&x.detalles.length===1,'count identity and scope');
    const d=x.detalles[0];id(d);
    check(d.conteoInventarioId===x.id&&d.productoVarianteId===variant.id&&d.almacenId===wh[0].id&&(d.ubicacionAlmacenId??null)===null&&(d.cantidadContada??null)===expectedCapture&&x.cantidadCapturadas===(expectedCapture===null?0:1),'count line and capture');
    if(state<=2)check(d.stockEsperado==null&&d.diferencia==null&&x.cantidadConDiferencia===0&&x.diferenciaNeta===0,'blind snapshot and aggregate hidden');
    else check(d.stockEsperado===12&&d.diferencia===-3&&x.cantidadConDiferencia===1&&x.diferenciaNeta===-3,'closed difference');
    return x;
  }
  async function unchangedStock(){
    const src=await call(a,'GET',stock+'/'+original.id);
    check(src.id===original.id&&src.productoVarianteId===variant.id&&src.almacenId===wh[0].id&&src.stockFisico===12&&src.stockDisponible===12&&src.stockReservado===0&&src.stockTransito===0,'physical stock unchanged');
  }
  stage='count catalog warehouses';
  const warehouses=await call(a,'GET','/almacenes/activos');
  check(Array.isArray(warehouses)&&warehouses.length===1&&warehouses[0].id===wh[0].id&&warehouses[0].codigo===wh[0].codigo&&warehouses[0].nombre===wh[0].nombre,'warehouse catalog');
  stage='count catalog categories';
  const categories=await call(a,'GET','/categorias/activas');
  check(Array.isArray(categories)&&categories.every(c=>Number.isSafeInteger(c.id)&&typeof c.nombre==='string'),'category catalog');
  stage='count catalog locations';
  const locations=await call(a,'GET','/ubicaciones-almacen/activas?almacenId='+wh[0].id);
  check(Array.isArray(locations)&&locations.every(u=>Number.isSafeInteger(u.id)&&u.almacenId===wh[0].id),'location catalog');
  console.log('QA_LOTE34_CATALOGS=PASS');
  stage='count create UI';
  await openForm(countRoute+'/nuevo','Nuevo conteo');
  await choose('Tipo','type','Ciego');
  await expect(f.getByRole('checkbox',{name:'Ocultar stock esperado durante la captura (conteo ciego)',exact:true})).toBeChecked();
  const [locationResponse]=await Promise.all([
    reply(page,'GET','/ubicaciones-almacen/activas'),
    choose('Almacén','warehouse',wh[0].codigo+' · '+wh[0].nombre)
  ]);
  stage='count create UI browser locations';
  check(new URL(locationResponse.url()).searchParams.get('almacenId')===String(wh[0].id),'browser location scope');
  const actualLocations=await envelope(locationResponse,200);
  check(Array.isArray(actualLocations)&&actualLocations.every(u=>Number.isSafeInteger(u.id)&&u.almacenId===wh[0].id),'browser location catalog');
  console.log('QA_LOTE34_BROWSER_LOCATIONS=PASS');
  stage='count create UI variant input';
  await f.locator('input[name="variantes"]').fill(String(variant.id));
  stage='count create UI observation input';
  await f.locator('textarea[name="observaciones"]').fill(tag);
  stage='count create UI catalog errors';
  await expect(f.locator('[role="alert"]')).toHaveCount(0);
  stage='count create UI save ready';
  await expect(f.getByRole('button',{name:'Crear conteo',exact:true})).toBeEnabled();
  await widths(f,'conteo-alta');
  const created=verified(await confirmedUi('POST',counts,f.getByRole('button',{name:'Crear conteo',exact:true}),'Guardar',draft,201),1,draft);
  const path=counts+'/'+created.id,route=countRoute+'/'+created.id;
  await page.waitForURL(u=>u.pathname===route);
  check(verified(await call(a,'GET',path),1,draft).id===created.id,'created readback');
  await unchangedStock();
  stage='count edit UI';
  await openForm(route+'/editar','Editar borrador');
  await expect(f.locator('textarea[name="observaciones"]')).toHaveValue(tag);
  await expect(f.locator('input[name="variantes"]')).toHaveValue(String(variant.id));
  await f.locator('textarea[name="observaciones"]').fill(revised.observaciones);
  await expect(f.getByRole('button',{name:'Guardar cambios',exact:true})).toBeEnabled();
  await expect(f.locator('[role="alert"]')).toHaveCount(0);
  await widths(f,'conteo-edicion');
  const edited=verified(await confirmedUi('PUT',path,f.getByRole('button',{name:'Guardar cambios',exact:true}),'Guardar',revised,200),1,revised);
  check(edited.id===created.id,'same count');
  await page.waitForURL(u=>u.pathname===route);
  const read=verified(await call(a,'GET',path),1,revised);
  check(read.id===created.id,'edited readback');const detailId=id(read.detalles[0]);
  console.log('QA_LOTE34_CREATE_EDIT=PASS create201=true edit200=true readback=true');
  stage='count RBAC';
  await denied(b,'GET',path,undefined,[403,404],'B-cross-tenant');
  await denied(b,'POST',counts,draft,[403],'B-create');
  await denied(b,'PUT',path,revised,[403],'B-edit');
  for(const [action,body] of [['iniciar',{}],['cerrar',{}],['aprobar',{}],['generar-ajuste',{}],['cancelar',{motivo:'QA prueba de permiso'}]])await denied(b,'POST',path+'/'+action,body,[403],'B-'+action);
  const capture={lineas:[{detalleId:detailId,cantidadContada:9}]};
  await denied(b,'PUT',path+'/detalles/captura-lote',capture,[403],'B-batch');
  await denied(b,'PUT',path+'/detalles/'+detailId+'/captura',{cantidadContada:9},[403],'B-line');
  await denied(anonymous,'GET',path,undefined,[401],'anonymous-read');
  await denied(anonymous,'POST',counts,draft,[401],'anonymous-create');
  check(verified(await call(a,'GET',path),1,revised).id===created.id,'RBAC count unchanged');
  await unchangedStock();
  stage='count detail';
  await expect(detail.getByRole('heading',{name:read.numero,exact:true})).toBeVisible();
  await expect(detail.locator('tbody tr')).toHaveCount(1);
  await expect(detail.locator('tbody tr')).toContainText(sku);
  await widths(detail,'conteo-detalle');
  async function transition(action,button,confirmText,state,captured){
    stage='count lifecycle '+action;
    const x=verified(await confirmedUi('POST',path+'/'+action,detail.getByRole('button',{name:button,exact:true}),confirmText,{},200),state,revised,captured);
    check(x.id===created.id&&x.detalles[0].id===detailId,'same count and line');
    await expect(detail.locator('.badge')).toHaveText(x.estadoNombre);
    const reread=verified(await call(a,'GET',path),state,revised,captured);
    check(reread.id===created.id&&reread.detalles[0].id===detailId,'transition readback');
    console.log('QA_LOTE34_TRANSITION=PASS action='+action+' state='+state);
    return reread;
  }
  await transition('iniciar','Iniciar','Iniciar',2,null);
  await expect(detail.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0);
  await expect(detail.getByText('Oculto',{exact:true})).toBeVisible();
  await expect(detail.getByRole('button',{name:'Cerrar',exact:true})).toBeDisabled();
  stage='count batch capture';
  await detail.getByRole('spinbutton',{name:'Cantidad contada para '+sku}).fill('9');
  await expect(detail.getByRole('button',{name:'Cerrar',exact:true})).toBeDisabled();
  const captured=verified(await confirmedUi('PUT',path+'/detalles/captura-lote',detail.getByRole('button',{name:'Guardar capturas',exact:true}),'Guardar',capture,200),2,revised,9);
  check(captured.id===created.id&&captured.detalles[0].id===detailId,'captured exact line');
  check(verified(await call(a,'GET',path),2,revised,9).id===created.id,'capture readback');
  await expect(detail.getByRole('spinbutton',{name:'Cantidad contada para '+sku})).toHaveValue('9');
  await expect(detail.getByRole('button',{name:'Guardar capturas',exact:true})).toBeDisabled();
  await expect(detail.getByText('Oculto',{exact:true})).toBeVisible();
  await widths(detail,'conteo-captura');
  console.log('QA_LOTE34_CAPTURE_BLIND=PASS');
  await transition('cerrar','Cerrar','Cerrar conteo',3,9);
  await transition('aprobar','Aprobar','Aprobar',4,9);
  stage='draft adjustment link and replay';
  function verifyAdjustment(x){
    id(x);check(x.estado==='Borrador'&&x.fechaConfirmacion==null&&x.fechaAnulacion==null&&Array.isArray(x.detalles)&&x.detalles.length===1,'draft adjustment');
    const d=x.detalles[0];check(d.productoId===prod.id&&d.productoVarianteId===variant.id&&d.almacenId===wh[0].id&&(d.ubicacionAlmacenId??null)===null&&d.cantidadObjetivo===9&&d.cantidadAnteriorSnapshot==null&&d.cantidadNuevaSnapshot==null,'exact draft adjustment line');return x;
  }
  const adjustment=verifyAdjustment(await confirmedUi('POST',path+'/generar-ajuste',detail.getByRole('button',{name:'Generar ajuste',exact:true}),'Generar ajuste',{},200));
  await page.waitForURL(u=>u.pathname==='/inventario/ajustes/'+adjustment.id);
  check(verifyAdjustment(await call(a,'GET',adjustments+'/'+adjustment.id)).id===adjustment.id,'adjustment readback');
  const linked=verified(await call(a,'GET',path),4,revised,9);
  check(linked.id===created.id&&linked.detalles[0].ajusteInventarioId===adjustment.id,'persisted link');
  await page.goto(origin+route,{waitUntil:'domcontentloaded'});
  await expect(detail.getByRole('heading',{name:read.numero,exact:true})).toBeVisible();
  const replay=verifyAdjustment(await confirmedUi('POST',path+'/generar-ajuste',detail.getByRole('button',{name:'Generar ajuste',exact:true}),'Generar ajuste',{},200));
  check(replay.id===adjustment.id,'idempotent draft adjustment');
  await page.waitForURL(u=>u.pathname==='/inventario/ajustes/'+adjustment.id);
  await unchangedStock();
  check((await call(a,'GET',adjustments+'?page=1&pageSize=25')).totalCount===1,'single draft adjustment');
  await denied(b,'GET',adjustments+'/'+adjustment.id,undefined,[403,404],'B-adjustment');
  console.log('QA_LOTE34_ADJUSTMENT=PASS linked=true replay=true stock_unchanged=true');
  stage='anonymous count route access';
  const anon=await browser.newContext({serviceWorkers:'block'});
  try{
    await anon.route('**/*',async route=>{const q=route.request();return new URL(q.url()).origin===origin&&['GET','HEAD','OPTIONS'].includes(q.method())?route.continue():route.abort();});
    const apage=await anon.newPage();let protectedReads=0;
    apage.on('request',q=>{const u=new URL(q.url());if(u.origin===origin&&q.method()==='GET'&&(u.pathname==='/api'+counts||u.pathname.startsWith('/api'+counts+'/')))protectedReads++;});
    for(const url of [countRoute+'/nuevo',route,route+'/editar']){
      await apage.goto(origin+url,{waitUntil:'domcontentloaded'});
      await apage.waitForURL(u=>u.origin===origin&&u.pathname==='/login',{timeout:45000});
      await expect(apage.locator('app-conteo-inventario-form,app-conteo-inventario-detail')).toHaveCount(0);
    }
    check(protectedReads===0,'anonymous reads blocked');
  }finally{await anon.close();}
  for(const url of [stock,counts,adjustments,'/productos'])check((await call(b,'GET',url+'?page=1&pageSize=25')).totalCount===0,'B unchanged');
  check(writes===8&&blocked===0&&permit===null,'exact UI mutations');
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-lote34-conteos-ids.json'),JSON.stringify({warehouse:wh[0].id,variant:variant.id,count:created.id,adjustment:adjustment.id}),{mode:0o600,flag:'wx'});
  console.log('QA_LOTE34_RBAC=PASS anonymous=3 cross_tenant=true read_only=true');
  console.log('QA_LOTE34_EXTERNAL=PASS blocked='+externalBlocked);
  console.log('QA_LOTE34_LIVE=PASS');
 }finally{if(ctx)await ctx.close();await browser.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();}
}
main().catch(e=>{
 const label=typeof e?.message==='string'&&/^QA_ASSERT:[A-Za-z0-9_ /+.-]{1,100}$/.test(e.message)?e.message.slice(10).replaceAll(' ','_'):e?.name==='TimeoutError'?'timeout':e?.name==='ReferenceError'?'reference_error':e?.name==='TypeError'?'type_error':e?.matcherResult?'expectation':'assertion_or_transport';
 console.error('QA_LOTE34_LIVE=FAIL stage='+stage+' reason='+label);process.exitCode=1;
});
