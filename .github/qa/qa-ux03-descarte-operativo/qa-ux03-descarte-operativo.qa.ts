import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:number|string;clienteId?:number;ventaId?:number;detalles?:{productoId:number;productoVarianteId?:number;cantidad:number;precioUnitario:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  const j=await r.json() as Envelope<T>&{message?:string;title?:string;detail?:string};
  expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.message??j.detail??j.title??'sin detalle').slice(0,160)).toBe(true);
  expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user:string){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}


async function start(p:Page,user='e2e_admin'){
 await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}
const casos=[
 ['ordenes-compra','nueva','app-orden-compra-form','observaciones',true],
 ['recepciones-compra','nueva','app-recepcion-compra-form','observaciones',false],
 ['inventario/existencias','nueva','app-existencia-variante-form','stockMinimo',true],
 ['inventario/ajustes','nuevo','app-ajuste-form','motivo',true]
] as const;
for(const [index,[nombre,alta,selector,campo,edita]] of casos.entries()){
 test('UX03D2A '+nombre+' descarte directo',async({page})=>{
  test.setTimeout(180000);const a=await actor(1,'e2e_admin');
  try{
   await start(page);
   const rutas=['/'+nombre+'/'+alta];if(edita)rutas.push('/'+nombre+'/'+fixture('/'+nombre+'/1/editar')+'/editar');
   const local=page.locator(selector),alerta=page.locator('app-alert-dialog');
   const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='5005'&&['POST','PATCH','PUT','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
   for(const [idx,ruta] of rutas.entries()){
    const width=[320,390,1280][(idx+index)%3];await page.setViewportSize({width,height:900});
    await page.goto(ruta);await expect(local).toBeVisible();
    const cancel=local.getByRole('button',{name:'Cancelar',exact:true});await expect(cancel).toBeEnabled();
    const valor=local.locator('input[formcontrolname="'+campo+'"],textarea[formcontrolname="'+campo+'"],input[name="'+campo+'"]').first();
    await expect(valor).toBeVisible();await expect(valor).toBeEditable();const editable=true;
    const previo=await valor.inputValue();const cambio=campo==='stockMinimo'?(previo==='7'?'8':'7'):'QA descarte directo';
    await valor.fill(cambio);
    expect(writes).toEqual([]);const previoWrites=writes.length;
    await cancel.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(alerta).toHaveCount(0);
    await expect(page).toHaveURL(u=>u.pathname===ruta);if(editable)await expect(valor).toHaveValue(cambio);
    await expect(cancel).toBeFocused();expect(writes.length).toBe(previoWrites);
    const volver=local.locator('button').filter({has:page.locator('mat-icon').filter({hasText:/^arrow_back$/})}).first();
    await expect(volver).toBeEnabled();await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await expect(alerta.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');await expect(alerta).toHaveCount(0);
    await expect(volver).toBeFocused();await expect(page).toHaveURL(u=>u.pathname===ruta);
    if(editable)await expect(valor).toHaveValue(cambio);expect(writes.length).toBe(previoWrites);
    await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await page.waitForURL(u=>u.pathname==='/'+nombre);
    expect(writes.length).toBe(previoWrites);
    if(editable&&ruta.endsWith('/editar')){
      await page.goto(ruta);await expect(valor).toHaveValue(previo!);await cancel.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();await page.waitForURL(u=>u.pathname==='/'+nombre);
    }
    console.log('QA_UX03D2A_DESCARTE=PASS ruta='+ruta+' ancho='+width+' borrador='+editable);
   }
  }finally{await a.dispose();}
 });
}

async function iniciarCambio(page:Page,host:string,destino:string){
  await page.evaluate(({host,destino})=>{
    // Exclusivamente runner CI local, compilación de desarrollo; usa el Router real, sin recarga ni acceso a credenciales.
    const w=window as unknown as {ng?:{getComponent:(e:Element)=>{router?:{navigateByUrl:(u:string)=>Promise<boolean>}}};qaCambioIdentidad?:Promise<boolean>};
    const element=document.querySelector(host);
    if(!element||!w.ng)throw Error('No se pudo localizar el editor de ensayo');
    const router=w.ng.getComponent(element)?.router;if(!router)throw Error('Router real no disponible');
    w.qaCambioIdentidad=router.navigateByUrl(destino);
  },{host,destino});
}
async function resultadoCambio(page:Page){
  return page.evaluate(()=>{const w=window as unknown as {qaCambioIdentidad?:Promise<boolean>};if(!w.qaCambioIdentidad)throw Error('Navegación no iniciada');return w.qaCambioIdentidad;});
}

type LineaOperativa={productoId:number;productoVarianteId:number;almacenId?:number;ubicacionAlmacenId?:number|null;cantidadObjetivo?:number;cantidadOrdenada?:number;precioUnitario?:number;descuento?:number;impuesto?:number;observacion?:string};
type DocumentoOperativo={id:number;estado:number|string;proveedorId?:number;moneda?:string;fechaEsperadaUtc?:string;observaciones?:string;motivo?:string;detalles:LineaOperativa[]};
type ExistenciaOperativa={id:number;productoVarianteId:number;almacenId:number;stockMinimo:number;stockFisico:number;stockReservado:number;stockTransito:number;ubicacionAlmacenId?:number|null};
async function verificarIdentidad(page:Page,host:string,base:string,apiBase:string,idA:number,idB:number,selectorCampo:string,valorA:string,valorB:string,modificado:string){
 const rutaA=base+'/'+idA+'/editar',rutaB=base+'/'+idB+'/editar',campo=page.locator(host).locator(selectorCampo),alerta=page.locator('app-alert-dialog');
 await page.goto(rutaA);await expect(campo).toHaveValue(valorA);await expect(campo).toBeEditable();
 const writes:string[]=[];page.on('request',r=>{if(new URL(r.url()).port==='5005'&&new URL(r.url()).pathname.startsWith(apiBase)&&['PUT','POST','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+new URL(r.url()).pathname);});
 await campo.fill(modificado);
 await iniciarCambio(page,host,rutaB);await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
 await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);
 await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(campo).toHaveValue(modificado);
 const consulta=response(page,apiBase+'/'+idB,'GET');
 await iniciarCambio(page,host,rutaB);await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
 expect((await consulta).ok()).toBe(true);await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(campo).toHaveValue(valorB);expect(writes).toEqual([]);
}
for(const [nombre,host,campo] of [
 ['ordenes-compra','app-orden-compra-form','observaciones'],['inventario/ajustes','app-ajuste-form','motivo']
] as const)test('UX03D2A identidad '+nombre+' cambio A B sin escritura',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const base='/'+nombre,idA=fixture(base+'/1/editar'),a=await data<DocumentoOperativo>(await apiCtx.get(base+'/'+idA),'A');expect(a.estado==='Borrador'||a.estado===1).toBe(true);
  const tag='QA identidad '+process.env.GITHUB_RUN_ID;
  const body=nombre==='ordenes-compra'?{proveedorId:a.proveedorId,moneda:a.moneda,fechaEsperadaUtc:a.fechaEsperadaUtc,observaciones:tag,detalles:a.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,cantidadOrdenada:d.cantidadOrdenada,precioUnitario:d.precioUnitario,descuento:d.descuento??0,impuesto:d.impuesto??0,observacion:d.observacion}))}:
   {motivo:tag,observaciones:'QA',detalles:a.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,almacenId:d.almacenId,ubicacionAlmacenId:d.ubicacionAlmacenId,cantidadObjetivo:d.cantidadObjetivo}))};
  const alta=await data<{id:number}>(await apiCtx.post(base,{data:body,headers:nombre==='ordenes-compra'?{'Idempotency-Key':'QA-UX03D2A-OC-'+process.env.GITHUB_RUN_ID}:undefined}),'B');const b=await data<DocumentoOperativo>(await apiCtx.get(base+'/'+alta.id),'leer B');
  expect(b.id).not.toBe(a.id);expect(b[campo]).toBe(tag);
  await start(page);await verificarIdentidad(page,host,base,base,a.id,b.id,'[formcontrolname="'+campo+'"]',a[campo]??'',tag,'A sin guardar');
  expect(await data<DocumentoOperativo>(await apiCtx.get(base+'/'+a.id),'A final')).toEqual(a);expect(await data<DocumentoOperativo>(await apiCtx.get(base+'/'+b.id),'B final')).toEqual(b);
 }finally{await apiCtx.dispose();}
});
test('UX03D2A identidad existencia cambio A B sin escritura',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const base='/existencias-variante',idA=fixture('/inventario/existencias/1/editar'),a=await data<ExistenciaOperativa>(await apiCtx.get(base+'/'+idA),'existencia A');
  const existencias=await data<{items:ExistenciaOperativa[]}>(await apiCtx.get(base,{params:{page:1,pageSize:200,productoVarianteId:a.productoVarianteId}}),'existencias de variante');
  const b=existencias.items.find(x=>x.id!==a.id&&x.almacenId!==a.almacenId&&x.productoVarianteId===a.productoVarianteId&&x.ubicacionAlmacenId==null);
  expect(b,'Existencia destino de fixture acreditado').toBeTruthy();
  await start(page);await verificarIdentidad(page,'app-existencia-variante-form','/inventario/existencias',base,a.id,b!.id,'input[name="stockMinimo"]',String(a.stockMinimo),String(b!.stockMinimo),String(a.stockMinimo+1));
  for(const x of [a,b!])expect(await data<ExistenciaOperativa>(await apiCtx.get(base+'/'+x.id),'Relectura final')).toMatchObject({id:x.id,stockMinimo:x.stockMinimo,stockFisico:x.stockFisico,stockReservado:x.stockReservado,stockTransito:x.stockTransito});
 }finally{await apiCtx.dispose();}
});
