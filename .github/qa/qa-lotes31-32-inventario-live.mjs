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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lotes 31 y 32 inventario LIVE','QA scope');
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
const stock='/existencias-variante',adjust='/inventario/ajustes',stockRoute='/inventario/existencias';
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function id(x){check(Number.isSafeInteger(x?.id)&&x.id>0,'persisted positive identity');return x.id;}
function listPage(x){check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length,'page contract');return x.items;}
async function denied(ctx,method,path,data,statuses){const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});check(r.headers()['x-solqaryn-environment']==='QA'&&statuses.includes(r.status()),'denied '+method+' '+path.split('/').slice(0,2).join('/'));}

async function main(){
 const anonymous=await request.newContext({ignoreHTTPSErrors:false});
 const browser=await chromium.launch({headless:true,timeout:30000});
 let a,b,ctx,permit=null,writes=0,blocked=0,externalBlocked=0;
 try{
  a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
  stage='initial isolation';
  for(const c of [a,b]){
    for(const path of [stock,adjust,'/productos']){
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
      if(width===320||width===1280)await host.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lotes31-32-inventario-'+name+'-'+width+'.png')});
    }
    await page.setViewportSize({width:1280,height:900});
    stage=previousStage;
    console.log('QA_LOTES31_32_RESPONSIVE=PASS route='+name+' widths=16');
  }
  stage='new physical existence UI';
  await page.goto(origin+stockRoute+'/nueva?productoId='+prod.id+'&productoVarianteId='+variant.id,{waitUntil:'domcontentloaded'});
  const sf=page.locator('app-existencia-variante-form');
  await expect(sf.getByRole('heading',{name:'Nueva existencia por variante',exact:true})).toBeVisible();
  await expect(sf.locator('mat-select[name="productoId"]')).toContainText(tag);
  await expect(sf.locator('mat-select[name="productoVarianteId"]')).not.toHaveAttribute('aria-disabled','true');
  await expect(sf.locator('mat-select[name="productoVarianteId"]')).toContainText(variant.etiqueta?.trim()||sku);
  await select(sf.locator('mat-select[name="almacenId"]'),wh[1].codigo);
  await sf.locator('input[name="stockMinimo"]').fill('2');await sf.locator('input[name="stockMaximo"]').fill('20');
  await widths(sf,'existencia-alta');
  const saved=await ui('POST',stock,sf.getByRole('button',{name:'Crear existencia',exact:true}),newBody,201);id(saved);
  check(saved.almacenId===wh[1].id&&saved.productoVarianteId===variant.id&&saved.stockFisico===0,'created physical key');
  await page.waitForURL(u=>u.pathname===stockRoute);
  const savedPath=stock+'/'+saved.id;
  const reread=await call(a,'GET',savedPath);
  check(reread.id===saved.id&&reread.stockMinimo===2&&reread.stockMaximo===20,'independent stock persistence');
  stage='edit physical configuration UI';
  await page.goto(origin+stockRoute+'/'+saved.id+'/editar',{waitUntil:'domcontentloaded'});
  await expect(sf.getByRole('heading',{name:'Configurar existencia',exact:true})).toBeVisible();
  await expect(sf.locator('input[name="stockMinimo"]')).toHaveValue('2');
  await expect(sf.locator('input[name="stockFisico"]')).not.toBeEditable();
  await expect(sf.locator('input[name="stockFisico"]')).toHaveValue('0');
  await sf.locator('input[name="stockMinimo"]').fill('3');await sf.locator('input[name="stockMaximo"]').fill('21');
  await widths(sf,'existencia-edicion');
  await ui('PUT',savedPath+'/configuracion',sf.getByRole('button',{name:'Guardar configuración',exact:true}),{ubicacionAlmacenId:null,stockMinimo:3,stockMaximo:21},200);
  await page.waitForURL(u=>u.pathname===stockRoute);
  const edited=await call(a,'GET',savedPath);
  check(edited.id===saved.id&&edited.stockMinimo===3&&edited.stockMaximo===21&&edited.stockFisico===reread.stockFisico&&edited.stockReservado===reread.stockReservado&&edited.stockTransito===reread.stockTransito,'persisted configuration only');
  await denied(b,'GET',savedPath,undefined,[403,404]);
  await denied(b,'PUT',savedPath+'/configuracion',{ubicacionAlmacenId:null,stockMinimo:4,stockMaximo:22},[403]);
  console.log('QA_LOTES31_32_EXISTENCIAS=PASS create201=true edit200=true persistence=true');
  stage='new adjustment UI';
  const d={productoId:prod.id,productoVarianteId:variant.id,almacenId:wh[0].id,ubicacionAlmacenId:null,cantidadObjetivo:14};
  const draft={fechaAjuste:null,motivo:tag,observaciones:'Fixture QA aislada',detalles:[d]};
  const af=page.locator('app-ajuste-form');
  // A select may be enabled before its asynchronously populated options render.
  // Correlate the browser's own read and then wait for the actual control state.
  async function openAdjustment(path,phase,heading){
    stage=phase+' catalog response';
    const [response]=await Promise.all([
      page.waitForResponse(r=>{
        const u=new URL(r.url());
        return u.origin===origin&&u.pathname==='/api'+stock&&r.request().method()==='GET'&&u.searchParams.get('productoVarianteId')===String(variant.id);
      },{timeout:60000}),
      page.goto(origin+path,{waitUntil:'domcontentloaded'})
    ]);
    const data=await envelope(response,200),items=listPage(data);
    check(data.totalCount===2&&items.length===2,'exact adjustment physical catalog count');
    for(const expected of [original,edited]){
      const row=items.find(x=>x.id===expected.id);
      check(row&&row.productoVarianteId===variant.id&&row.almacenId===expected.almacenId&&(row.ubicacionAlmacenId??null)===(expected.ubicacionAlmacenId??null)&&row.stockFisico===expected.stockFisico&&row.stockReservado===expected.stockReservado&&row.stockTransito===expected.stockTransito&&row.stockMinimo===expected.stockMinimo&&(row.stockMaximo??null)===(expected.stockMaximo??null),'exact adjustment physical catalog row');
    }
    stage=phase+' product and variant ready';
    await expect(af.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(af.locator('mat-select[formcontrolname="productoId"]')).toContainText(tag);
    await expect(af.locator('mat-select[formcontrolname="productoVarianteId"]')).toContainText(sku);
    stage=phase+' physical select ready';
    const selector=af.locator('mat-select[formcontrolname="existenciaId"]');
    await expect(selector).toBeVisible();
    await expect(af.getByText('Cargando existencias físicas…',{exact:true})).toHaveCount(0);
    await expect(selector).toHaveAttribute('aria-disabled','false');
    return selector;
  }
  const physicalSelector=await openAdjustment(adjust+'/nuevo?productoId='+prod.id+'&productoVarianteId='+variant.id,'adjustment create','Nuevo ajuste');
  stage='adjustment create draft inputs';
  await af.locator('input[formcontrolname="motivo"]').fill(tag);
  await af.locator('textarea[formcontrolname="observaciones"]').fill(draft.observaciones);
  stage='adjustment create open physical options';
  await physicalSelector.click();
  await expect(physicalSelector).toHaveAttribute('aria-expanded','true');
  const physicalPanel=page.getByRole('listbox');
  await expect(physicalPanel).toBeVisible();
  await expect(physicalPanel.getByRole('option')).toHaveCount(2);
  const target=physicalPanel.getByRole('option').filter({hasText:wh[0].codigo});
  await expect(target).toHaveCount(1);
  await expect(physicalPanel.getByRole('option').filter({hasText:wh[1].codigo})).toHaveCount(1);
  stage='adjustment create select exact warehouse';
  await target.click();
  await expect(physicalSelector).toHaveAttribute('aria-expanded','false');
  await expect(physicalPanel).toHaveCount(0);
  await expect(physicalSelector).toContainText(wh[0].codigo);
  stage='adjustment create quantity';
  await af.locator('input[formcontrolname="cantidadObjetivo"]').fill('14');
  await widths(af,'ajuste-alta');
  stage='adjustment create exact submit';
  const created=await ui('POST',adjust,af.getByRole('button',{name:'Guardar borrador',exact:true}),draft,201);id(created);
  stage='adjustment create persisted readback';
  await page.waitForURL(u=>u.pathname===adjust);
  const ap=adjust+'/'+created.id;
  const read=await call(a,'GET',ap);
  check(read.id===created.id&&read.estado==='Borrador'&&read.motivo===tag&&read.detalles.length===1&&read.detalles[0].cantidadObjetivo===14,'persisted draft');
  const editSelector=await openAdjustment(ap+'/editar','adjustment edit','Editar borrador');
  stage='adjustment edit persisted fields';
  await expect(af.locator('input[formcontrolname="motivo"]')).toHaveValue(tag);
  await expect(editSelector).toContainText(wh[0].codigo);
  await af.locator('input[formcontrolname="motivo"]').fill(tag+'-EDIT');
  await af.locator('input[formcontrolname="cantidadObjetivo"]').fill('13');
  const date=await af.locator('input[formcontrolname="fechaAjuste"]').inputValue();
  await widths(af,'ajuste-edicion');
  stage='adjustment edit exact submit';
  await ui('PUT',ap,af.getByRole('button',{name:'Guardar borrador',exact:true}),{...draft,fechaAjuste:date?new Date(date).toISOString():null,motivo:tag+'-EDIT',detalles:[{...d,cantidadObjetivo:13}]},200);
  stage='adjustment edit persisted readback';
  await page.waitForURL(u=>u.pathname===adjust);
  const revised=await call(a,'GET',ap);
  check(revised.id===created.id&&revised.motivo===tag+'-EDIT'&&revised.detalles.length===1&&revised.detalles[0].cantidadObjetivo===13,'persisted edited draft');
  await denied(b,'GET',ap,undefined,[403,404]);
  await denied(b,'PUT',ap,draft,[403]);
  stage='adjustment detail and lifecycle';
  const detail=page.locator('app-ajuste-detail');
  await page.goto(origin+ap,{waitUntil:'domcontentloaded'});
  await expect(detail.getByRole('heading',{name:revised.numeroAjuste,exact:true})).toBeVisible();
  await expect(detail.getByText(tag+'-EDIT',{exact:true})).toBeVisible();
  await expect(detail.getByRole('link',{name:'Editar borrador'})).toBeVisible();
  await widths(detail,'ajuste-detalle');
  const confirmed=await call(a,'POST',ap+'/confirmar',{},200);
  check(confirmed.id===created.id&&confirmed.estado==='Confirmado','confirmed adjustment');
  check((await call(a,'GET',stock+'/'+original.id)).stockFisico===13,'confirmed physical stock');
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(detail.locator('.summary-grid .status')).toHaveText('Confirmado');
  await expect(detail.getByRole('link',{name:'Editar borrador'})).toHaveCount(0);
  const cancelled=await call(a,'POST',ap+'/anular',{motivoAnulacion:'QA cierre aislado'},200);
  check(cancelled.id===created.id&&cancelled.estado==='Anulado','cancelled adjustment');
  const restored=await call(a,'GET',stock+'/'+original.id);
  check(restored.stockFisico===12&&restored.stockDisponible===12&&restored.stockReservado===0&&restored.stockTransito===0,'physical stock restored');
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(detail.locator('.summary-grid .status')).toHaveText('Anulado');
  await expect(detail.getByText('QA cierre aislado')).toBeVisible();
  await expect(detail.getByRole('link',{name:'Editar borrador'})).toHaveCount(0);
  console.log('QA_LOTES31_32_AJUSTES=PASS create201=true edit200=true detail=true restore=true');
  stage='anonymous route access';
  const anon=await browser.newContext({serviceWorkers:'block'});
  try{
    await anon.route('**/*',async route=>{const q=route.request();return new URL(q.url()).origin===origin&&['GET','HEAD','OPTIONS'].includes(q.method())?route.continue():route.abort();});
    const apage=await anon.newPage();
    let protectedReads=0;
    apage.on('request',q=>{const u=new URL(q.url());if(u.origin===origin&&q.method()==='GET'&&[stock,adjust].some(s=>u.pathname==='/api'+s||u.pathname.startsWith('/api'+s+'/')))protectedReads++;});
    for(const path of [stockRoute+'/nueva',stockRoute+'/'+saved.id+'/editar',adjust+'/nuevo',ap,ap+'/editar']){
      await apage.goto(origin+path,{waitUntil:'domcontentloaded'});
      await apage.waitForURL(u=>u.origin===origin&&u.pathname==='/login',{timeout:45000});
      await expect(apage.locator('app-ajuste-form, app-ajuste-detail, app-existencia-variante-form')).toHaveCount(0);
    }
    check(protectedReads===0,'anonymous reads blocked');
  }finally{await anon.close();}
  for(const path of [stock,adjust,'/productos'])check((await call(b,'GET',path+'?page=1&pageSize=25')).totalCount===0,'B unchanged');
  check(writes===4&&blocked===0&&permit===null,'exact UI mutations');
  console.log('QA_LOTES31_32_RBAC=PASS anonymous=5 cross_tenant=true read_only=true');
  console.log('QA_LOTES31_32_EXTERNAL=PASS blocked='+externalBlocked);
  console.log('QA_LOTES31_32_LIVE=PASS');
 }finally{if(ctx)await ctx.close();await browser.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();}
}
main().catch(e=>{
  // Assertion labels are authored constants; never emit response bodies or browser traces.
  const label=typeof e?.message==='string'&&/^QA_ASSERT:[A-Za-z0-9_ /+.-]{1,100}$/.test(e.message)?e.message.slice(10).replaceAll(' ','_'):e?.name==='TimeoutError'?'timeout':e?.matcherResult?'expectation':'assertion_or_transport';
  console.error('QA_LOTES31_32_LIVE=FAIL stage='+stage+' reason='+label);process.exitCode=1;
});
