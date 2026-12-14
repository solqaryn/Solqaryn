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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Cierre LIVE lotes 35-40','QA scope');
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
const stock='/existencias-variante',reservas='/reservas-inventario',baseRoute='/inventario/reservas';
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function id(x){check(Number.isSafeInteger(x?.id)&&x.id>0,'persisted positive identity');return x.id;}
function listPage(x){check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length,'page contract');return x.items;}
async function denied(ctx,method,path,data,statuses,label='fixture'){
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  const qa=r.headers()['x-solqaryn-environment']==='QA';
  check(qa&&statuses.includes(r.status()),'denied '+label+' '+method+' status '+r.status()+' QA '+qa);
  console.log('QA_LOTE35_RBAC_PROBE=PASS action='+label+' method='+method+' status='+r.status());
}

async function main(){
 const anonymous=await request.newContext({ignoreHTTPSErrors:false});
 const browser=await chromium.launch({headless:true,timeout:30000});
 let a,b,ctx,permit=null,writes=0,blocked=0,externalBlocked=0;
 try{
  a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
  stage='initial isolation';
  for(const c of [a,b]){
    for(const path of [stock,reservas,'/productos']){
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
  const initialPhysical=await call(a,'GET',stock+'?page=1&pageSize=25&productoVarianteId='+variant.id);
  check(initialPhysical.totalCount===1&&listPage(initialPhysical).length===1,'initial physical stock count');
  const original=initialPhysical.items[0];id(original);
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
      if(width===320||width===1280)await host.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lote35-reservas-'+name+'-'+width+'.png')});
    }
    await page.setViewportSize({width:1280,height:900});
    stage=previousStage;
    console.log('QA_LOTE35_RESPONSIVE=PASS route='+name+' widths=16');
  }
  const f=page.locator('app-reserva-inventario-form'),detail=page.locator('app-reserva-inventario-detail');
  const reason=tag+'-QA';
  const line=quantity=>({productoVarianteId:variant.id,almacenId:wh[0].id,ubicacionAlmacenId:null,cantidad:quantity});
  const body=(quantity,expiry=null)=>({ventaId:null,fechaExpiracion:expiry,detalles:[line(quantity)]});
  const dateValue=x=>x==null?null:Date.parse(/(?:Z|[+-][0-9]{2}:[0-9]{2})$/i.test(x)?x:x+'Z');
  function verified(x,state,quantity,expiry=null){
    id(x);check(x.estado===state&&(x.ventaId??null)===null&&dateValue(x.fechaExpiracion)===dateValue(expiry)&&Array.isArray(x.detalles)&&x.detalles.length===1,'reservation identity and state');
    const d=x.detalles[0];id(d);check(d.productoVarianteId===variant.id&&d.almacenId===wh[0].id&&(d.ubicacionAlmacenId??null)===null&&d.cantidadReservada===quantity&&d.cantidadConsumida===(state==='Consumida'?quantity:0),'exact reservation line');
    if(state==='Liberada')check(x.motivoLiberacion===reason,'release reason');
    if(state==='Cancelada')check(x.motivoCancelacion===reason,'cancellation reason');
    if(state==='Expirada')check(dateValue(x.fechaExpiracionAplicada)>=dateValue(expiry),'expiry applied after due');
    return x;
  }
  async function read(x,state,quantity,expiry=null){
    const actual=verified(await call(a,'GET',reservas+'/'+x.id),state,quantity,expiry);
    check(actual.id===x.id,'same reservation readback');return actual;
  }
  async function physical(reserved){
    const x=await call(a,'GET',stock+'/'+original.id);
    check(x.id===original.id&&x.productoVarianteId===variant.id&&x.almacenId===wh[0].id&&x.stockFisico===12&&x.stockReservado===reserved&&x.stockDisponible===12-reserved&&x.stockTransito===0,'exact physical and reserved stock');
  }
  async function openForm(path,heading,expectedQuantity){
    const [response]=await Promise.all([reply(page,'GET',stock),page.goto(origin+path,{waitUntil:'domcontentloaded'})]);
    const url=new URL(response.url()),data=await envelope(response,200),h=await response.request().allHeaders();
    check(h['x-empresa-id']===raw&&h.authorization?.startsWith('Bearer ')&&url.searchParams.get('page')==='1'&&data.totalCount===1&&listPage(data).length===1&&data.items[0].id===original.id,'browser exact stock catalogue');
    await expect(f.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(f.locator('form')).toBeVisible();
    await expect(f.locator('mat-select[formcontrolname="existenciaVarianteId"]')).toBeEnabled();
    if(expectedQuantity!==null)await expect(f.locator('input[formcontrolname="cantidad"]')).toHaveValue(String(expectedQuantity));
  }
  async function selectStock(){
    const selector=f.locator('mat-select[formcontrolname="existenciaVarianteId"]');
    await expect(selector).toHaveCount(1);await expect(selector).toBeEnabled();await selector.scrollIntoViewIfNeeded();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(async()=>{
      if(await selector.getAttribute('aria-expanded')!=='true')await selector.click({timeout:5000});
      await expect(selector).toHaveAttribute('aria-expanded','true',{timeout:1500});
    }).toPass({timeout:30000,intervals:[250,500,1000]});
    const option=page.getByRole('option').filter({hasText:sku});
    await expect(option).toHaveCount(1);await expect(option).toContainText('disponible 12');await option.click();
    await expect(selector).toContainText(sku);await expect(selector).toHaveAttribute('aria-expanded','false');
    await expect(page.locator('.cdk-overlay-backdrop')).toHaveCount(0);
  }
  async function confirmedUi(method,path,button,confirmText,payload,status,motiveLabel=null){
    const previous=stage;stage=previous+' confirmation';
    await expect(button).toBeEnabled();await button.click();
    const dialog=page.locator('app-alert-dialog');await expect(dialog).toBeVisible();
    if(motiveLabel)await dialog.getByRole('textbox',{name:motiveLabel,exact:true}).fill(reason);
    const confirm=dialog.getByRole('button',{name:confirmText,exact:true});
    await expect(confirm).toHaveCount(1);stage=previous+' authorized request';
    const result=await ui(method,path,confirm,payload,status);stage=previous;return result;
  }
  async function show(x,state){
    await expect(detail.getByRole('heading',{name:x.numero,exact:true})).toBeVisible();
    await expect(detail.locator('.summary > div').first().locator('strong')).toHaveText(state);
    await expect(detail.locator('tbody tr')).toHaveCount(1);await expect(detail.locator('tbody tr')).toContainText(sku);
    await expect(detail.locator('[role="alert"]')).toHaveCount(0);
  }
  async function openDetail(x,state){await page.goto(origin+baseRoute+'/'+x.id,{waitUntil:'domcontentloaded'});await show(x,state);}
  async function transition(x,action,button,confirmText,state,quantity,expiry=null,motiveLabel=null){
    stage='reservation transition '+action;
    const payload=motiveLabel?{motivo:reason}:{};
    const result=verified(await confirmedUi('POST',reservas+'/'+x.id+'/'+action,detail.getByRole('button',{name:button,exact:true}),confirmText,payload,200,motiveLabel),state,quantity,expiry);
    check(result.id===x.id&&result.detalles[0].id===x.detalles[0].id,'same reservation and line');
    await show(result,state);const persisted=await read(result,state,quantity,expiry);
    check(persisted.detalles[0].id===x.detalles[0].id,'same persisted line');
    console.log('QA_LOTE35_TRANSITION=PASS action='+action+' state='+state);return persisted;
  }
  stage='reservation create UI';
  await openForm(baseRoute+'/nueva','Nueva reserva',null);await selectStock();
  await f.locator('input[formcontrolname="cantidad"]').fill('3');
  await expect(f.locator('[role="alert"]')).toHaveCount(0);await widths(f,'reserva-alta');
  const created=verified(await confirmedUi('POST',reservas,f.getByRole('button',{name:'Guardar reserva',exact:true}),'Guardar',body(3),201),'Borrador',3);
  const path=reservas+'/'+created.id,route=baseRoute+'/'+created.id;
  await page.waitForURL(u=>u.pathname===route);await show(created,'Borrador');await read(created,'Borrador',3);await physical(0);
  stage='reservation edit UI';
  await openForm(route+'/editar','Editar reserva',3);
  await expect(f.locator('mat-select[formcontrolname="existenciaVarianteId"]')).toContainText(sku);
  await f.locator('input[formcontrolname="cantidad"]').fill('4');await widths(f,'reserva-edicion');
  const edited=verified(await confirmedUi('PUT',path,f.getByRole('button',{name:'Guardar reserva',exact:true}),'Guardar',{fechaExpiracion:null,detalles:[line(4)]},200),'Borrador',4);
  check(edited.id===created.id,'same edited reservation');
  await page.waitForURL(u=>u.pathname===route);await show(edited,'Borrador');await read(edited,'Borrador',4);await physical(0);
  console.log('QA_LOTE35_CREATE_EDIT=PASS create201=true edit200=true readback=true');
  await widths(detail,'reserva-detalle');
  stage='reservation RBAC';
  await denied(b,'GET',path,undefined,[403,404],'B-cross-tenant');
  await denied(b,'POST',reservas,body(2),[403],'B-create');
  await denied(b,'PUT',path,{fechaExpiracion:null,detalles:[line(2)]},[403],'B-edit');
  for(const [action,payload] of [['activar',{}],['consumir',{}],['liberar',{motivo:reason}],['cancelar',{motivo:reason}],['expirar',{}]])
    await denied(b,'POST',path+'/'+action,payload,[403],'B-'+action);
  await denied(anonymous,'GET',path,undefined,[401],'anonymous-read');
  await denied(anonymous,'POST',reservas,body(2),[401],'anonymous-create');
  await read(edited,'Borrador',4);await physical(0);
  const active=await transition(edited,'activar','Activar','Activar','Activa',4);await physical(4);
  await expect(detail.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0);
  const consumed=await transition(active,'consumir','Consumir','Consumir','Consumida',4);await physical(0);
  stage='release fixture';
  const releaseDraft=verified(await call(a,'POST',reservas,body(2),201),'Borrador',2);
  await openDetail(releaseDraft,'Borrador');
  const releaseActive=await transition(releaseDraft,'activar','Activar','Activar','Activa',2);await physical(2);
  const released=await transition(releaseActive,'liberar','Liberar','Liberar','Liberada',2,null,'Motivo de liberación');await physical(0);
  stage='cancel fixture';
  const cancelDraft=verified(await call(a,'POST',reservas,body(2),201),'Borrador',2);
  await openDetail(cancelDraft,'Borrador');
  const cancelActive=await transition(cancelDraft,'activar','Activar','Activar','Activa',2);await physical(2);
  const cancelled=await transition(cancelActive,'cancelar','Cancelar','Cancelar reserva','Cancelada',2,null,'Motivo de cancelación');await physical(0);
  stage='expiry fixture';
  const expiry=new Date(Math.ceil((Date.now()+180000)/1000)*1000).toISOString();
  const expiryDraft=verified(await call(a,'POST',reservas,body(2,expiry),201),'Borrador',2,expiry);
  await openDetail(expiryDraft,'Borrador');
  const expiryActive=await transition(expiryDraft,'activar','Activar','Activar','Activa',2,expiry);await physical(2);
  const expireButton=detail.getByRole('button',{name:'Expirar',exact:true});
  check(Date.now()<Date.parse(expiry),'positive pre-expiration window');await expect(expireButton).toBeDisabled();
  stage='real expiration deadline';await expect(expireButton).toBeEnabled({timeout:240000});
  const expired=await transition(expiryActive,'expirar','Expirar','Expirar','Expirada',2,expiry);await physical(0);
  check(new Set([consumed.id,released.id,cancelled.id,expired.id]).size===4,'four unique reservations');
  const listed=await call(a,'GET',reservas+'?page=1&pageSize=25');
  check(listed.totalCount===4&&listPage(listed).length===4&&[consumed,released,cancelled,expired].every(x=>listed.items.some(y=>y.id===x.id&&y.estado===x.estado)),'four persisted final reservations');
  stage='anonymous route access';
  const anon=await browser.newContext({serviceWorkers:'block'});
  try{
    await anon.route('**/*',async route=>{const q=route.request();return new URL(q.url()).origin===origin&&['GET','HEAD','OPTIONS'].includes(q.method())?route.continue():route.abort();});
    const apage=await anon.newPage();let protectedReads=0;
    apage.on('request',q=>{const u=new URL(q.url());if(u.origin===origin&&q.method()==='GET'&&(u.pathname==='/api'+reservas||u.pathname.startsWith('/api'+reservas+'/')))protectedReads++;});
    for(const target of [baseRoute+'/nueva',route,route+'/editar']){
      await apage.goto(origin+target,{waitUntil:'domcontentloaded'});await apage.waitForURL(u=>u.origin===origin&&u.pathname==='/login',{timeout:45000});
      await expect(apage.locator('app-reserva-inventario-form,app-reserva-inventario-detail')).toHaveCount(0);
    }
    check(protectedReads===0,'anonymous protected reads blocked');
  }finally{await anon.close();}
  for(const target of [stock,reservas,'/productos'])check((await call(b,'GET',target+'?page=1&pageSize=25')).totalCount===0,'B unchanged');
  check(writes===10&&blocked===0&&permit===null,'exact UI mutations');
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-lote35-reservas-ids.json'),JSON.stringify({warehouse:wh[0].id,variant:variant.id,consumed:consumed.id,released:released.id,cancelled:cancelled.id,expired:expired.id}),{mode:0o600,flag:'wx'});
  console.log('QA_LOTE35_RBAC=PASS anonymous=3 cross_tenant=true read_only=true');
  console.log('QA_LOTE35_EXTERNAL=PASS blocked='+externalBlocked);
  console.log('QA_LOTE35_LIVE=PASS');
 }finally{if(ctx)await ctx.close();await browser.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();}
}
main().catch(e=>{
 const label=typeof e?.message==='string'&&/^QA_ASSERT:[A-Za-z0-9_ /+.-]{1,100}$/.test(e.message)?e.message.slice(10).replaceAll(' ','_'):e?.name==='TimeoutError'?'timeout':e?.name==='ReferenceError'?'reference_error':e?.name==='TypeError'?'type_error':e?.matcherResult?'expectation':'assertion_or_transport';
 console.error('QA_LOTE35_LIVE=FAIL stage='+stage+' reason='+label);process.exitCode=1;
});
