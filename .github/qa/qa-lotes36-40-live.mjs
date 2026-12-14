import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Recuperacion LIVE residual 36 39 40','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&actor.id>0&&Number.isSafeInteger(actor.role)&&actor.role>0&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id&&spec.tag===spec.a.user.slice(0,-1)&&spec.tag===spec.b.user.slice(0,-1),'distinct fixtures');
let stage='initial';
const lots=Object.fromEntries([36,39,40].map(n=>[String(n),{status:'NOT_RUN'}]));
const widthsList=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const trace='/trazabilidad-inventario',reports='/inventario/reportes',center='/centro-reportes';
const num=x=>typeof x==='number'&&Number.isFinite(x);
const id=x=>{check(Number.isSafeInteger(x?.id)&&x.id>0,'positive id');return x.id;};
const equal=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const pageItems=x=>{check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length&&Number.isSafeInteger(x.page)&&Number.isSafeInteger(x.pageSize),'page contract');return x.items;};
const isoDate=x=>typeof x==='string'?x.slice(0,10):null;
const makeQuery=(p,q)=>p+'?'+new URLSearchParams(Object.entries(q).map(([k,v])=>[k,String(v)])).toString();
async function envelope(res,status=200){
  check(res.headers()['x-solqaryn-environment']==='QA','QA response');
  check(res.status()===status,'HTTP expected '+status+' received '+res.status());
  if(status>=400)return null;
  const j=await res.json();check(j.success===true&&j.data!=null,'envelope');return j.data;
}
async function api(c,method,path,data,status=200,headers=undefined){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative API path');
  const r=await c.fetch(origin+'/api'+path,{method,data,headers,maxRedirects:0,maxRetries:method==='GET'?2:0,timeout:method==='POST'&&path==='/auth/login'?95000:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function deny(c,method,path,data,statuses){
  const r=await c.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  check(r.headers()['x-solqaryn-environment']==='QA'&&statuses.includes(r.status()),'denial status '+r.status());
}
const anon=await request.newContext({ignoreHTTPSErrors:false});
async function authenticate(s,synthetic=true){
  const auth=await api(anon,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof auth.token==='string'&&typeof auth.nombreUsuario==='string'&&auth.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'authenticated identity');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    const m=await api(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&(!synthetic||(m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador)),'verified tenant');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function reply(p,method,path){
  return p.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:method==='POST'&&path==='/auth/login'?105000:60000});
}
const browser=await chromium.launch({headless:true,timeout:30000});
let a,b,bcA,bcB,bcRead,cRead;
let permit=null,blocked=0,externalBlocked=0;
async function browserContext(actor,writes=false){
  const context=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),method=req.method();
    if(u.origin!==origin){externalBlocked++;return route.abort();}
    if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
    if(writes&&permit&&method===permit.method&&u.pathname==='/api'+permit.path){
      const h=await req.allHeaders();let ok=false;
      try{ok=h['x-empresa-id']===String(actor.tenant)&&h.authorization?.startsWith('Bearer ')&&equal(req.postDataJSON(),permit.body);}catch{}
      if(ok){permit=null;return route.continue();}
    }
    blocked++;return route.abort();
  });
  try{
    const p=await context.newPage();p.setDefaultTimeout(45000);p.setDefaultNavigationTimeout(60000);
    await p.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=p.locator('app-login form[aria-labelledby="login-title"]');await expect(form).toBeVisible();
    await form.locator('input[autocomplete="username"]').fill(actor.user);
    await form.locator('input[autocomplete="current-password"]').fill(actor.password);
    const [login]=await Promise.all([reply(p,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(login)).nombreUsuario.toLowerCase()===actor.user.toLowerCase(),'browser identity');
    await p.locator('#empresa-id').fill(String(actor.tenant));
    const [membership]=await Promise.all([reply(p,'GET','/tenant-context/'+actor.tenant),p.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const m=await envelope(membership);check(m.empresaId===actor.tenant&&(!actor.id||m.usuarioId===actor.id),'browser membership');
    await p.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    return {context,page:p};
  }catch(e){await context.close();throw e;}
}
async function ui(p,method,path,button,body,status){
  check(permit===null,'no overlapping UI mutation');
  permit={method,path,body};
  try{
    await expect(button).toBeEnabled();
    const [response]=await Promise.all([reply(p,method,path),button.click()]);
    check(permit===null,'exact authorized UI request consumed');
    return envelope(response,status);
  }finally{permit=null;}
}
async function widthCheck(p,host){
  for(const width of widthsList){
    await p.setViewportSize({width,height:900});await expect(host).toBeVisible();
    await expect.poll(()=>p.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  await p.setViewportSize({width:1280,height:900});
}
async function go(p,route,selector){
  await p.goto(origin+route,{waitUntil:'domcontentloaded'});
  await p.waitForURL(u=>u.origin===origin&&u.pathname===route);
  const host=p.locator(selector);await expect(host).toBeVisible();return host;
}
async function fromPage(p,route,selector,path){
  const [res,host]=await Promise.all([reply(p,'GET',path),go(p,route,selector)]);
  const data=await envelope(res);
  await expect(host.locator('[role="alert"]')).toHaveCount(0);
  return {data,host};
}
function writeSafe(name,data){writeFileSync(join(process.env.RUNNER_TEMP,name),JSON.stringify(data,null,2)+'\n',{encoding:'utf8',mode:0o600,flag:'wx'});}
function failureLabel(e){
  return typeof e?.message==='string'&&/^QA_ASSERT:[A-Za-z0-9_ /+.-]{1,100}$/.test(e.message)?e.message.slice(10).replaceAll(' ','_'):e?.name==='TimeoutError'?'timeout':e?.matcherResult?'expectation':'assertion_or_transport';
}
async function lot(n,fn){
  stage='lot '+n;
  try{const evidence=await fn();lots[String(n)]={status:'PASS',...evidence};console.log('QA_LOTE'+n+'_LIVE=PASS');}
  catch(e){lots[String(n)]={status:'FAIL',stage,reason:failureLabel(e)};console.log('QA_LOTE'+n+'_LIVE=FAIL stage='+stage+' reason='+failureLabel(e));}
}
async function makeProduct(c,warehouse,color,quantity,kind){
  const label=spec.tag+'-'+kind,sku=label.toUpperCase()+'-SKU';
  const r=await c.post(origin+'/api/productos',{multipart:{Nombre:label,Descripcion:'Fixture QA de reportes sin medios',AlmacenInicialId:String(warehouse),Cantidad:String(quantity),Costo:'100',Precio:'180',UmbralStockBajo:'1','Variantes[0].ColorId':String(color),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':String(quantity),'Variantes[0].Costo':'100','Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'},maxRedirects:0,maxRetries:0,timeout:60000,failOnStatusCode:false});
  const product=await envelope(r,201),variants=await api(c,'GET','/productos/'+id(product)+'/variantes');
  check(Array.isArray(variants)&&variants.length===1&&variants[0].productoId===product.id&&variants[0].sku===sku,'exact owned product variant');
  return {product:id(product),variant:id(variants[0]),sku};
}
let traceProof=null,reportProof=null;
let catalogPromise,designatedPromise;
async function designatedRead(){
  if(!designatedPromise)designatedPromise=(async()=>{
    const u=process.env.QA_LIVE_USERNAME,pw=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
    check(typeof u==='string'&&u.length>0&&typeof pw==='string'&&pw.length>0&&typeof raw==='string'&&/^[1-9][0-9]{0,9}$/.test(raw),'designated QA access configured');
    const designated={user:u,password:pw,tenant:Number(raw)};
    check(Number.isSafeInteger(designated.tenant)&&designated.tenant!==spec.a.tenant&&designated.tenant!==spec.b.tenant,'designated tenant distinct');
    cRead=await authenticate(designated,false);
    const membership=await api(cRead,'GET','/tenant-context/'+designated.tenant);
    check(membership.empresaId===designated.tenant,'designated membership');
    bcRead=await browserContext(designated,false);
    return {page:bcRead.page,client:cRead,membership};
  })();
  return designatedPromise;
}
async function fixtureCatalog(){
  if(!catalogPromise)catalogPromise=(async()=>{
    stage='report fixture warehouse';
    const suffix=spec.tag.slice(-12).toUpperCase();
    const branch=await api(a,'POST','/sucursales',{codigo:'R'+suffix,nombre:spec.tag+'-REPORT',zonaHoraria:'America/Tegucigalpa'},201);
    check(branch.empresaId===spec.a.tenant,'owned branch');
    const warehouse=await api(a,'POST','/almacenes',{sucursalId:id(branch),codigo:suffix+'R',nombre:spec.tag+'-REPORT',tipo:'Bodega'},201);
    check(warehouse.sucursalId===branch.id&&warehouse.activo,'owned report warehouse');
    const color=await api(a,'POST','/colores',{nombre:spec.tag+'-REPORT',codigoVisual:'#355C7D'},201);
    return {warehouse,color};
  })();
  return catalogPromise;
}
try{
  a=await authenticate(spec.a);b=await authenticate(spec.b);
  bcA=await browserContext(spec.a,true);bcB=await browserContext(spec.b);
  const p=bcA.page,q=bcB.page;
  await lot(36,async()=>{
    const {warehouse,color}=await fixtureCatalog();
    stage='trace zero stock fixture';
    const z=await makeProduct(a,warehouse.id,id(color),0,'TRACE');
    const stocks=await api(a,'GET',makeQuery('/existencias-variante',{page:1,pageSize:25,productoVarianteId:z.variant}));
    check(pageItems(stocks).every(x=>x.stockFisico===0&&x.stockDisponible===0&&x.stockReservado===0&&x.stockTransito===0),'zero stock trace');
    const configPath=trace+'/variantes/'+z.variant+'/configuracion',route='/inventario/trazabilidad/'+z.variant;
    stage='trace initial API catalogs';
    const traceQuery={page:1,pageSize:100,productoVarianteId:z.variant};
    const [initial,initialLots,initialSeries]=await Promise.all([api(a,'GET',configPath),api(a,'GET',makeQuery(trace+'/lotes',traceQuery)),api(a,'GET',makeQuery(trace+'/series',traceQuery))]);
    check(initial.productoVarianteId===z.variant&&!initial.controlaLote&&!initial.controlaNumeroSerie&&!initial.controlaFechaVencimiento,'initial policy');
    check([initialLots,initialSeries].every(x=>pageItems(x).length===0&&x.totalCount===0&&x.page===1&&x.pageSize===100&&x.totalPages===0),'empty exact trace catalogs');
    stage='trace browser initial responses';
    const [configResponse,lotsResponse,seriesResponse,panel]=await Promise.all([reply(p,'GET',configPath),reply(p,'GET',trace+'/lotes'),reply(p,'GET',trace+'/series'),go(p,route,'app-trazabilidad-variante-panel')]);
    check(equal(await envelope(configResponse),initial)&&equal(await envelope(lotsResponse),initialLots)&&equal(await envelope(seriesResponse),initialSeries),'browser initial readback');
    stage='trace browser policy loaded';
    await expect(panel.locator('.trace-card')).toHaveAttribute('aria-busy','false');
    await expect(panel.locator('[role="alert"]')).toHaveCount(0);
    const policyField=panel.locator('fieldset.policy'),save=policyField.locator('.policy-actions button');
    await expect(policyField).toBeVisible();await expect(save).toBeEnabled();
    await expect(save).toContainText('Guardar política');
    for(const [field,label] of [['controlaLote','Controlar lote'],['controlaNumeroSerie','Controlar número de serie'],['controlaFechaVencimiento','Controlar fecha de vencimiento']]){
      stage='trace checkbox '+field;
      const cb=policyField.locator('mat-checkbox[name="'+field+'"]');
      await expect(cb).toContainText(label);
      const input=cb.locator('input[type="checkbox"]');
      await expect(input).toBeEnabled();await expect(input).not.toBeChecked();
      await cb.locator('label').click();await expect(input).toBeChecked();
    }
    stage='trace alert days';
    await policyField.locator('input[name="diasAlertaVencimiento"]').fill('30');
    const policy={controlaLote:true,controlaNumeroSerie:true,controlaFechaVencimiento:true,diasAlertaVencimiento:30};
    stage='trace policy';
    const changed=await ui(p,'PUT',configPath,save,policy,200);
    check(changed.productoVarianteId===z.variant&&Object.entries(policy).every(([k,v])=>changed[k]===v),'policy response');
    await expect(panel.getByText('Política de trazabilidad actualizada.',{exact:true})).toBeVisible();
    const reread=await api(a,'GET',configPath);check(Object.entries(policy).every(([k,v])=>reread[k]===v),'policy readback');
    const codigo=(spec.tag+'-LOT').toUpperCase(),numero=(spec.tag+'-SER').toUpperCase();
    const fabricacion=new Date(Date.now()-86400000).toISOString().slice(0,10),vencimiento=new Date(Date.now()+86400000*90).toISOString().slice(0,10);
    stage='trace lot';
    await panel.locator('input[name="nuevoLoteCodigo"]').fill(codigo);
    await panel.locator('input[name="nuevoLoteFabricacion"]').fill(fabricacion);
    await panel.locator('input[name="nuevoLoteVencimiento"]').fill(vencimiento);
    const lotBody={productoVarianteId:z.variant,codigo,fechaFabricacion:fabricacion,fechaVencimiento:vencimiento};
    const created=await ui(p,'POST',trace+'/lotes',panel.locator('section.subcard').filter({hasText:'Lotes'}).locator('button'),lotBody,201);
    check(created.productoVarianteId===z.variant&&created.codigo===codigo&&created.activo&&isoDate(created.fechaFabricacion)===fabricacion&&isoDate(created.fechaVencimiento)===vencimiento,'lot response');
    await expect(panel.getByText(codigo,{exact:true})).toBeVisible();
    stage='trace series';
    await panel.locator('input[name="nuevaSerieNumero"]').fill(numero);
    const select=panel.locator('mat-select[name="nuevaSerieLoteId"]');await select.click();
    await p.getByRole('option',{name:codigo,exact:true}).click();
    const serieBody={productoVarianteId:z.variant,numeroSerie:numero,loteInventarioId:id(created)};
    const serial=await ui(p,'POST',trace+'/series',panel.locator('section.subcard').filter({hasText:'Series'}).locator('button'),serieBody,201);
    check(serial.productoVarianteId===z.variant&&serial.numeroSerie===numero&&serial.loteInventarioId===created.id&&serial.estado===1,'serial response');
    await expect(panel.getByText(numero,{exact:true})).toBeVisible();
    check((await api(a,'GET',trace+'/lotes/'+created.id)).codigo===codigo&&(await api(a,'GET',trace+'/series/'+id(serial))).numeroSerie===numero,'trace readback');
    await deny(b,'GET',configPath,undefined,[403,404]);
    await deny(b,'GET',trace+'/lotes/'+created.id,undefined,[403,404]);
    await deny(b,'GET',trace+'/series/'+serial.id,undefined,[403,404]);
    await deny(b,'PUT',configPath,policy,[403]);await deny(b,'POST',trace+'/lotes',lotBody,[403]);await deny(b,'POST',trace+'/series',serieBody,[403]);
    const lp=await api(b,'GET',makeQuery(trace+'/lotes',{page:1,pageSize:20,productoVarianteId:z.variant}));
    const sp=await api(b,'GET',makeQuery(trace+'/series',{page:1,pageSize:20,productoVarianteId:z.variant}));
    check(pageItems(lp).length===0&&pageItems(sp).length===0,'B trace isolation');
    await widthCheck(p,panel);
    traceProof={variant:z.variant,lot:created.id,series:serial.id,code:codigo,serial:numero,fabricacion,vencimiento,alert:30};
    return {positive:true,widths:16,rbac:true,physical:'PENDING'};
  });
  // 35 and 38 are retained by the coordinator; 37 has a separate ownership audit.
  let fixture=null;
  await lot(39,async()=>{
    const {warehouse,color}=await fixtureCatalog();
    stage='inventario positive fixture';
    fixture=await makeProduct(a,warehouse.id,id(color),12,'STOCK');
    const stockPage=await api(a,'GET',makeQuery('/existencias-variante',{page:1,pageSize:25,productoVarianteId:fixture.variant}));
    const stockRows=pageItems(stockPage);check(stockRows.length===1&&stockRows[0].stockFisico===12&&stockRows[0].stockDisponible===12&&stockRows[0].almacenId===warehouse.id,'stock exact');
    const count=await api(a,'POST','/conteos-inventario',{tipo:5,almacenId:warehouse.id,ubicacionAlmacenId:null,categoriaId:null,esCiego:true,observaciones:spec.tag+'-REPORT',productoVarianteIds:[fixture.variant]},201);
    check(count.detalles?.length===1&&count.detalles[0].productoVarianteId===fixture.variant,'count fixture');
    const cp='/conteos-inventario/'+id(count);
    await api(a,'POST',cp+'/iniciar',{});
    await api(a,'PUT',cp+'/detalles/captura-lote',{lineas:[{detalleId:id(count.detalles[0]),cantidadContada:9}]});
    const closed=await api(a,'POST',cp+'/cerrar',{});
    check(closed.detalles?.length===1&&closed.detalles[0].stockEsperado===12&&closed.detalles[0].cantidadContada===9&&closed.detalles[0].diferencia===-3,'count source reconciliation');
    const valPath=reports+'/valorizacion/resumen';
    stage='inventario valuation and redaction';
    const va=await api(a,'GET',valPath),vb=await api(b,'GET',valPath);
    const valueKeys=['valorInventarioCosto','valorInventarioCostoMercaderia','valorInventarioCostoInsumosAdministrativos','valorPotencialVentaMercaderia'];
    check(valueKeys.every(k=>num(va[k])&&va[k]===0&&vb[k]===null),'valuation non-administrator zero and financial redaction');
    const val=await fromPage(p,center+'/inventario/valorizacion','app-reporte-inventario-valorizacion',valPath);
    check(equal(val.data,va),'valuation browser API equivalence');await expect(val.host.locator('mat-card')).toHaveCount(4);await widthCheck(p,val.host);
    const hidden=await fromPage(q,center+'/inventario/valorizacion','app-reporte-inventario-valorizacion',valPath);
    check(valueKeys.every(k=>hidden.data[k]===null),'browser redaction');await expect(hidden.host.locator('mat-card')).toHaveCount(0);
    const pagination={page:1,pageSize:20,productoVarianteId:fixture.variant};
    async function reportRoute(route,selector,path,params,verify){
      stage='inventario report '+route;
      const loaded=await fromPage(p,center+'/inventario/'+route,selector,path);
      await expect(loaded.host.locator('input[formcontrolname="productoVarianteId"]')).toBeVisible();
      await loaded.host.locator('input[formcontrolname="productoVarianteId"]').fill(String(fixture.variant));
      const warehouseFilter=loaded.host.locator('input[formcontrolname="almacenId"]');
      await expect(warehouseFilter).toHaveValue('');
      if(route==='stock-health')await loaded.host.locator('select[formcontrolname="tipoReporte"]').selectOption({label:'Aging'});
      if(route==='reconciliacion')await loaded.host.locator('select[formcontrolname="origen"]').selectOption({label:'Conteo'});
      const [response]=await Promise.all([reply(p,'GET',path),loaded.host.getByRole('button',{name:'Consultar',exact:true}).click()]);
      const observed=new URL(response.url());
      check(observed.searchParams.get('productoVarianteId')===String(fixture.variant)&&!observed.searchParams.has('almacenId'),'exact UI filters');
      const data=await envelope(response),rows=pageItems(data);
      check(rows.length>0&&rows.every(x=>x.productoVarianteId===fixture.variant&&x.almacenId===warehouse.id)&&verify(rows),'positive scoped report');
      const readback=await api(a,'GET',makeQuery(path,params));check(verify(pageItems(readback)),'direct API readback');
      const foreign=await api(b,'GET',makeQuery(path,params));check(pageItems(foreign).length===0&&foreign.totalCount===0,'B foreign report empty');
      await expect(loaded.host.locator('tbody tr')).toHaveCount(rows.length);await expect(loaded.host.locator('[role="alert"]')).toHaveCount(0);
      await widthCheck(p,loaded.host);
      stage='inventario explicit scope denied '+route;
      const restricted=makeQuery(path,{...params,almacenId:warehouse.id});
      await deny(a,'GET',restricted,undefined,[403]);await deny(b,'GET',restricted,undefined,[403]);
      await warehouseFilter.fill(String(warehouse.id));
      const [forbidden]=await Promise.all([reply(p,'GET',path),loaded.host.getByRole('button',{name:'Consultar',exact:true}).click()]);
      check(forbidden.status()===403&&forbidden.headers()['x-solqaryn-environment']==='QA','explicit UI scope denied');
      await expect(loaded.host.locator('[role="alert"]')).toBeVisible();await expect(loaded.host.locator('tbody tr')).toHaveCount(0);
      await warehouseFilter.fill('');
      const [restored]=await Promise.all([reply(p,'GET',path),loaded.host.getByRole('button',{name:'Consultar',exact:true}).click()]);
      check(verify(pageItems(await envelope(restored))),'report recovery');
      await expect(loaded.host.locator('tbody tr')).toHaveCount(rows.length);await expect(loaded.host.locator('[role="alert"]')).toHaveCount(0);
      return rows.length;
    }
    const kardex=await reportRoute('kardex','app-reporte-inventario-kardex',reports+'/kardex',pagination,rows=>rows.some(x=>num(x.cantidad)&&x.stockNuevo===12));
    const health=await reportRoute('stock-health','app-reporte-stock-health',reports+'/stock-health',{...pagination,tipoReporte:4,dias:30},rows=>rows.some(x=>x.stockDisponible===12));
    const recon=await reportRoute('reconciliacion','app-reporte-reconciliacion',reports+'/reconciliacion',{...pagination,origen:1},rows=>rows.some(x=>x.documentoId===count.id&&x.cantidadEsperada===12&&x.cantidadObservada===9&&x.diferenciaNormalizada===-3));
    reportProof={variant:fixture.variant,warehouse:warehouse.id,count:count.id,physical:12,observed:9};
    // FinanzasService deliberately returns zero for non-administrators, even with
    // Finanzas.Ver. Verify positive amounts only using the approved QA reader,
    // never grant a global admin role or modify an existing tenant.
    stage='valuation designated read-only';
    const approvedReader=await designatedRead();
    check(approvedReader.membership.esAdministrador===true,'valuation requires designated administrator');
    const positive=await api(approvedReader.client,'GET',valPath);
    check(valueKeys.every(k=>num(positive[k])&&positive[k]>=0)&&positive.valorInventarioCosto>0&&Math.abs(positive.valorInventarioCosto-positive.valorInventarioCostoMercaderia-positive.valorInventarioCostoInsumosAdministrativos)<0.02,'authorized positive valuation');
    const positiveView=await fromPage(approvedReader.page,center+'/inventario/valorizacion','app-reporte-inventario-valorizacion',valPath);
    check(equal(positiveView.data,positive),'positive valuation browser API equivalence');
    await expect(positiveView.host.locator('mat-card')).toHaveCount(4);
    await widthCheck(approvedReader.page,positiveView.host);
    return {positive:true,valuation:true,redaction:true,kardex,health,recon,widths:80};
  });
  await lot(40,async()=>{
    const {warehouse,color}=await fixtureCatalog();
    stage='commercial purchase source';
    const purchaseProduct=fixture??await makeProduct(a,warehouse.id,id(color),12,'PURCHASE');
    stage='commercial supplier create';
    const supplier=await api(a,'POST','/proveedores',{nombre:spec.tag+'-SUPPLIER'},201);
    stage='commercial order create';
    const order=await api(a,'POST','/ordenes-compra',{proveedorId:id(supplier),moneda:'HNL',observaciones:spec.tag,detalles:[{productoId:purchaseProduct.product,productoVarianteId:purchaseProduct.variant,cantidadOrdenada:2,precioUnitario:100,descuento:0,impuesto:0}]},201,{'Idempotency-Key':spec.tag+'-ORDER'});
    check(order.proveedorId===supplier.id&&order.detalles?.length===1&&order.detalles[0].productoVarianteId===purchaseProduct.variant&&order.detalles[0].cantidadOrdenada===2,'purchase source');
    stage='commercial purchase readback';
    const persisted=await api(a,'GET','/ordenes-compra/'+id(order));
    check(persisted.id===order.id&&persisted.proveedorId===supplier.id&&persisted.detalles?.length===1&&persisted.detalles[0].id===order.detalles[0].id,'purchase persisted');
    const purchasePath='/compras/reportes/detalle';
    const own=await api(a,'GET',makeQuery(purchasePath,{page:1,pageSize:50,proveedorId:supplier.id,productoVarianteId:purchaseProduct.variant}));
    const purchaseRows=pageItems(own);
    check(purchaseRows.length===1&&purchaseRows[0].ordenCompraId===id(order)&&purchaseRows[0].ordenCompraDetalleId===order.detalles[0].id&&purchaseRows[0].cantidadOrdenada===2&&purchaseRows[0].precioUnitarioOrdenado===100,'purchase report reconciliation');
    stage='commercial purchase browser';
    const purchaseView=await fromPage(p,center+'/compras','app-reportes-compras',purchasePath);
    check(pageItems(purchaseView.data).some(x=>x.ordenCompraId===order.id),'purchase browser real row');
    await expect(purchaseView.host.locator('tbody tr').first()).toBeVisible();await widthCheck(p,purchaseView.host);
    await deny(b,'GET',purchasePath+'?page=1&pageSize=50',undefined,[403]);
    await deny(b,'GET','/ventas/reportes/resumen?page=1&pageSize=20',undefined,[403]);
    await deny(b,'GET','/ventas/rentabilidad/productos?page=1&pageSize=20',undefined,[403]);
    // Read-only designated QA identity used previously by the authorized sales LIVE workflow.
    // No commercial write, no provisioning/change of this identity, no data printed.
    stage='commercial designated positive data';
    const approvedReader=await designatedRead();
    const commercialPage=approvedReader.page;
    const detailPath='/ventas/reportes/detalle',summaryPath='/ventas/reportes/resumen';
    const params={page:1,pageSize:20};
    stage='commercial sales API';
    const detail=await api(cRead,'GET',makeQuery(detailPath,params)),summary=await api(cRead,'GET',makeQuery(summaryPath,params));
    const rows=pageItems(detail);check(rows.length>0&&[summary.importeBruto,summary.subtotal,summary.descuento,summary.impuesto,summary.total,summary.costoTotal,summary.utilidadBruta].every(num),'positive sales and summary contract');
    const first=rows[0],sale=await api(cRead,'GET','/ventas/'+first.ventaId);
    check(sale.id===first.ventaId&&sale.numeroVenta===first.numeroVenta&&Array.isArray(sale.detalles)&&sale.detalles.some(x=>x.productoId===first.productoId&&(x.productoVarianteId??null)===(first.productoVarianteId??null)&&x.cantidad===first.cantidad),'sale report source');
    stage='commercial sales browser';
    const [detailResponse,summaryResponse,salesHost]=await Promise.all([reply(commercialPage,'GET',detailPath),reply(commercialPage,'GET',summaryPath),go(commercialPage,center+'/ventas','app-reportes-ventas')]);
    check(pageItems(await envelope(detailResponse)).length>0&&num((await envelope(summaryResponse)).total),'sales browser positive');
    await expect(salesHost.locator('tbody tr').first()).toBeVisible();await widthCheck(commercialPage,salesHost);
    stage='commercial profitability API';
    const groups=await api(cRead,'GET',makeQuery('/ventas/rentabilidad/productos',{...params,productoId:first.productoId}));
    check(Array.isArray(groups)&&groups.some(x=>x.agrupacionId===first.productoId&&x.agrupacion==='producto'&&[x.venta,x.costo,x.utilidadBruta].every(num)&&Math.abs(x.venta-x.costo-x.utilidadBruta)<0.02),'profitability source-backed group');
    stage='commercial profitability browser';
    const profit=await fromPage(commercialPage,center+'/rentabilidad','app-rentabilidad','/ventas/rentabilidad/vendedores');
    check(Array.isArray(profit.data)&&profit.data.length>0&&profit.data.every(x=>[x.venta,x.costo,x.utilidadBruta].every(num)),'profitability browser positive');
    await expect(profit.host.locator('tbody tr').first()).toBeVisible();await widthCheck(commercialPage,profit.host);
    return {purchase:true,sales:true,profitability:true,rbac:true,widths:48,designatedBusinessWrites:0};
  });
}catch(e){console.log('QA_LOTES36_40_SETUP=FAIL stage='+stage+' reason='+failureLabel(e));}
finally{
  for(const session of [bcRead,bcB,bcA])if(session)await session.context.close();
  await browser.close();
  for(const session of [cRead,b,a,anon])if(session)await session.dispose();
}
check(permit===null&&blocked===0,'unexpected business mutation blocked');
writeSafe('qa-lotes36-40-results.json',{lots,traceProof,reportProof,externalBlocked,businessWritesExistingTenants:0});
console.log('QA_LOTES36_40_EVIDENCE=PASS');
