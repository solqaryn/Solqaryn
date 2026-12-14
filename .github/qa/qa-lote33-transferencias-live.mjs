import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 33 transferencias LIVE','QA scope');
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
const stock='/existencias-variante',transfer='/transferencias-inventario',transferRoute='/inventario/transferencias';
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function id(x){check(Number.isSafeInteger(x?.id)&&x.id>0,'persisted positive identity');return x.id;}
function listPage(x){check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length,'page contract');return x.items;}
async function denied(ctx,method,path,data,statuses,label='fixture'){
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  const qa=r.headers()['x-solqaryn-environment']==='QA';
  check(qa&&statuses.includes(r.status()),'denied '+label+' '+method+' status '+r.status()+' QA '+qa);
  console.log('QA_LOTE33_RBAC_PROBE=PASS action='+label+' method='+method+' status='+r.status());
}

async function main(){
 const anonymous=await request.newContext({ignoreHTTPSErrors:false});
 const browser=await chromium.launch({headless:true,timeout:30000});
 let a,b,ctx,permit=null,writes=0,blocked=0,externalBlocked=0;
 try{
  a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
  stage='initial isolation';
  for(const c of [a,b]){
    for(const path of [stock,transfer,'/productos']){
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
  for(const ending of ['A','B']){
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
  const newBody={productoVarianteId:variant.id,almacenId:wh[1].id,ubicacionAlmacenId:null,stockFisico:0,stockReservado:0,stockTransito:0,stockMinimo:2,stockMaximo:20};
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
  async function select(selector,matcher){
    await expect(selector).not.toHaveAttribute('aria-disabled','true');
    await selector.click();
    const option=page.getByRole('option').filter({hasText:matcher});
    await expect(option).toHaveCount(1);await option.click();
  }
  async function widths(host,name){
    const previousStage=stage;
    for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
      stage=name+' responsive width='+width;
      await page.setViewportSize({width,height:900});
      await expect(host).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      if(width===320||width===1280)await host.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lote33-transferencias-'+name+'-'+width+'.png')});
    }
    await page.setViewportSize({width:1280,height:900});
    stage=previousStage;
    console.log('QA_LOTE33_RESPONSIVE=PASS route='+name+' widths=16');
  }
  stage='create exact destination physical stock';
  const destination=await call(a,'POST',stock,newBody,201);id(destination);
  check(destination.almacenId===wh[1].id&&destination.productoVarianteId===variant.id&&destination.stockFisico===0,'destination identity');
  const f=page.locator('app-transferencia-form'),detail=page.locator('app-transferencia-detail');
  const line={productoVarianteId:variant.id,ubicacionOrigenId:null,ubicacionDestinoId:null,cantidadSolicitada:4};
  const draft={almacenOrigenId:wh[0].id,almacenDestinoId:wh[1].id,observaciones:tag,detalles:[line]};
  const revised={...draft,observaciones:tag+'-EDIT',detalles:[{...line,cantidadSolicitada:5}]};
  // Use a descendant label locator rather than ng-reflect attributes in production.
  async function choose(label,text){
    const selector=f.locator('mat-form-field').filter({has:page.locator('mat-label').filter({hasText:new RegExp('^'+label+'$')})}).locator('mat-select');
    await expect(selector).toHaveCount(1);
    await select(selector,text);
    await expect(selector).toHaveAttribute('aria-expanded','false');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(selector).toContainText(text);
  }
  async function formReady(path,heading){
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    await expect(f.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(f.locator('form')).toBeVisible();
    await expect(f.locator('button[type="submit"]')).toBeEnabled();
    await expect(f.locator('[role="alert"]')).toHaveCount(0);
  }
  async function confirmedUi(method,path,button,confirmText,body,status){
    await expect(button).toBeEnabled();await button.click();
    const confirm=page.locator('.app-alert__confirm').filter({hasText:confirmText});
    await expect(confirm).toHaveCount(1);
    await expect(confirm).toBeVisible();
    return ui(method,path,confirm,body,status);
  }
  function verified(x,state,expected){
    id(x);check(x.estado===state&&x.almacenOrigenId===draft.almacenOrigenId&&x.almacenDestinoId===draft.almacenDestinoId&&x.observaciones===expected.observaciones&&x.detalles.length===1,'transfer identity and state');
    const d=x.detalles[0];id(d);
    check(d.productoVarianteId===variant.id&&(d.ubicacionOrigenId??null)===null&&(d.ubicacionDestinoId??null)===null&&d.cantidadSolicitada===expected.detalles[0].cantidadSolicitada,'transfer exact detail');
    return x;
  }
  async function physicalState(source,dest,transit){
    const src=await call(a,'GET',stock+'/'+original.id);
    const dst=await call(a,'GET',stock+'/'+destination.id);
    check(src.id===original.id&&dst.id===destination.id&&src.productoVarianteId===variant.id&&dst.productoVarianteId===variant.id&&src.almacenId===wh[0].id&&dst.almacenId===wh[1].id&&src.stockFisico===source&&src.stockDisponible===source&&src.stockReservado===0&&src.stockTransito===0&&dst.stockFisico===dest&&dst.stockDisponible===dest&&dst.stockReservado===0&&dst.stockTransito===transit,'physical source destination transit');
  }
  stage='new transfer UI';
  await formReady(transferRoute+'/nueva','Nueva transferencia');
  await choose('Almacén origen',wh[0].codigo);
  await choose('Almacén destino',wh[1].codigo);
  await choose('Variante',sku);
  await f.locator('textarea[name="observaciones"]').fill(tag);
  await f.locator('input[type="number"]').fill('4');
  await widths(f,'transferencia-alta');
  stage='transfer create exact UI submit';
  const created=verified(await confirmedUi('POST',transfer,f.getByRole('button',{name:'Crear transferencia',exact:true}),'Guardar',draft,201),'Borrador',draft);
  const path=transfer+'/'+created.id,route=transferRoute+'/'+created.id;
  await page.waitForURL(u=>u.pathname===route);
  check(verified(await call(a,'GET',path),'Borrador',draft).id===created.id,'created readback');
  await physicalState(12,0,0);
  stage='transfer edit UI';
  await expect(detail.getByRole('button',{name:'Editar',exact:true})).toBeEnabled();
  await formReady(route+'/editar','Editar transferencia');
  await expect(f.locator('textarea[name="observaciones"]')).toHaveValue(tag);
  await expect(f.locator('input[type="number"]')).toHaveValue('4');
  await f.locator('textarea[name="observaciones"]').fill(revised.observaciones);
  await f.locator('input[type="number"]').fill('5');
  await widths(f,'transferencia-edicion');
  stage='transfer edit exact UI submit';
  const edited=verified(await confirmedUi('PUT',path,f.getByRole('button',{name:'Guardar cambios',exact:true}),'Guardar',revised,200),'Borrador',revised);
  check(edited.id===created.id,'updated same transfer');
  await page.waitForURL(u=>u.pathname===route);
  const read=verified(await call(a,'GET',path),'Borrador',revised);
  check(read.id===created.id,'edited readback');
  console.log('QA_LOTE33_CREATE_EDIT=PASS create201=true edit200=true readback=true');
  stage='transfer RBAC valid requests';
  const lineId=id(read.detalles[0]);
  const forbiddenActions=[
    ['solicitar',{}],
    ['aprobar',{detalles:[{detalleId:lineId,cantidadAprobada:5}]}],
    ['despachar',{detalles:[{detalleId:lineId,cantidadDespachada:5}]}],
    ['recibir',{detalles:[{detalleId:lineId,cantidadRecibida:5,cantidadFaltante:0,cantidadDanada:0,cantidadSobrante:0}]}],
    ['cancelar',{motivo:'QA prueba de permiso'}]
  ];
  await denied(b,'GET',path,undefined,[403,404],'B-cross-tenant');
  await denied(b,'POST',transfer,draft,[403],'B-create');
  await denied(b,'PUT',path,revised,[403],'B-edit');
  for(const [action,body] of forbiddenActions){
    stage='transfer RBAC B '+action;
    await denied(b,'POST',path+'/'+action,body,[403],'B-'+action);
  }
  stage='transfer RBAC anonymous';
  await denied(anonymous,'GET',path,undefined,[401],'anonymous-read');
  await denied(anonymous,'POST',transfer,draft,[401],'anonymous-create');
  check(verified(await call(a,'GET',path),'Borrador',revised).id===created.id,'RBAC document unchanged');
  await physicalState(12,0,0);
  check((await call(b,'GET',transfer+'?page=1&pageSize=25')).totalCount===0,'RBAC B has no transfers');
  stage='transfer detail UI';
  await expect(detail.getByRole('heading',{name:read.numero,exact:true})).toBeVisible();
  await expect(detail.locator('.timeline')).toContainText(revised.observaciones);
  await expect(detail.locator('.details tbody tr')).toHaveCount(1);
  await expect(detail.locator('.details tbody tr')).toContainText(sku);
  await widths(detail,'transferencia-detalle');
  const detailId=read.detalles[0].id;
  async function lifecycle(action,button,body,state){
    stage='transfer lifecycle '+action;
    const x=verified(await confirmedUi('POST',path+'/'+action,detail.getByRole('button',{name:button,exact:true}),button,body,200),state,revised);
    check(x.id===created.id&&x.detalles[0].id===detailId,'same document and line');
    await expect(detail.locator('.summary strong').first()).toHaveText(state);
    const reread=verified(await call(a,'GET',path),state,revised);
    check(reread.id===x.id&&reread.detalles[0].id===detailId,'lifecycle readback');
    console.log('QA_LOTE33_TRANSITION=PASS action='+action+' state='+state);
    return reread.detalles[0];
  }
  await lifecycle('solicitar','Solicitar',{},'Solicitada');
  await expect(detail.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0);
  const approved=await lifecycle('aprobar','Aprobar',{detalles:[{detalleId:detailId,cantidadAprobada:5}]},'Aprobada');
  check(approved.cantidadAprobada===5,'approved exact quantity');await physicalState(12,0,0);
  const dispatched=await lifecycle('despachar','Despachar',{detalles:[{detalleId:detailId,cantidadDespachada:5}]},'EnTransito');
  check(dispatched.cantidadDespachada===5,'dispatched exact quantity');await physicalState(7,0,5);
  stage='receipt discrepancy controls';
  const received=detail.locator('input[name="recibida-'+detailId+'"]');
  await expect(received).toHaveValue('5');
  await received.fill('4');
  await expect(detail.getByRole('button',{name:'Registrar recepción',exact:true})).toBeDisabled();
  await received.fill('5');
  const receipt=await lifecycle('recibir','Registrar recepción',{detalles:[{detalleId:detailId,cantidadRecibida:5,cantidadFaltante:0,cantidadDanada:0,cantidadSobrante:0}]},'Recibida');
  check(receipt.cantidadRecibida===5&&receipt.cantidadFaltante===0&&receipt.cantidadDanada===0&&receipt.cantidadSobrante===0,'received exact quantity');
  await physicalState(7,5,0);
  await expect(detail.getByRole('button',{name:'Cancelar',exact:true})).toHaveCount(0);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(detail.locator('.summary strong').first()).toHaveText('Recibida');
  console.log('QA_LOTE33_TRANSFERENCIAS=PASS create201=true edit200=true lifecycle=true physical=true');
  stage='anonymous route access';
  const anon=await browser.newContext({serviceWorkers:'block'});
  try{
    await anon.route('**/*',async route=>{const q=route.request();return new URL(q.url()).origin===origin&&['GET','HEAD','OPTIONS'].includes(q.method())?route.continue():route.abort();});
    const apage=await anon.newPage();let protectedReads=0;
    apage.on('request',q=>{const u=new URL(q.url());if(u.origin===origin&&q.method()==='GET'&&(u.pathname==='/api'+transfer||u.pathname.startsWith('/api'+transfer+'/')))protectedReads++;});
    for(const url of [transferRoute+'/nueva',route,route+'/editar']){
      await apage.goto(origin+url,{waitUntil:'domcontentloaded'});
      await apage.waitForURL(u=>u.origin===origin&&u.pathname==='/login',{timeout:45000});
      await expect(apage.locator('app-transferencia-form,app-transferencia-detail')).toHaveCount(0);
    }
    check(protectedReads===0,'anonymous reads blocked');
  }finally{await anon.close();}
  for(const url of [stock,transfer,'/productos'])check((await call(b,'GET',url+'?page=1&pageSize=25')).totalCount===0,'B unchanged');
  check(writes===6&&blocked===0&&permit===null,'exact UI mutations');
  console.log('QA_LOTE33_RBAC=PASS anonymous=3 cross_tenant=true read_only=true');
  console.log('QA_LOTE33_EXTERNAL=PASS blocked='+externalBlocked);
  console.log('QA_LOTE33_LIVE=PASS');
 }finally{if(ctx)await ctx.close();await browser.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();}
}
main().catch(e=>{
 const label=typeof e?.message==='string'&&/^QA_ASSERT:[A-Za-z0-9_ /+.-]{1,100}$/.test(e.message)?e.message.slice(10).replaceAll(' ','_'):e?.name==='TimeoutError'?'timeout':e?.name==='ReferenceError'?'reference_error':e?.name==='TypeError'?'type_error':e?.matcherResult?'expectation':'assertion_or_transport';
 console.error('QA_LOTE33_LIVE=FAIL stage='+stage+' reason='+label);process.exitCode=1;
});
