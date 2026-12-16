import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import { quitarCrearVenta } from './qa-venta56-setup';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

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

const endpoint='/ventas', editorUser='e2e_qa_sales_editar';
type Venta56={id:number;estado:string;notas:string;clienteNombre:string;detalles:{productoId:number;productoVarianteId:number|null;cantidad:number;precioUnitario:number}[]};
const tag=(s:string)=>'QA56-'+s+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
async function leer(ctx:APIRequestContext,id:number){return data<Venta56>(await ctx.get(endpoint+'/'+id,{maxRedirects:0}),'venta persistida');}
async function catalog(admin:APIRequestContext){
 const quote=await data<Doc>(await admin.get('/cotizaciones/'+fixture('/cotizaciones/1/editar'),{maxRedirects:0}),'quote fixture');
 const item=quote.detalles?.[0];if(!item)throw Error('fixture detail missing');
 const product=await data<{nombre:string}>(await admin.get('/productos/'+item.productoId,{maxRedirects:0}),'product');
 const vs=await data<{id:number;sku:string;activo:boolean;cantidad:number;precio:number}[]>(await admin.get('/productos/'+item.productoId+'/variantes',{maxRedirects:0}),'variants');
 const v=vs.find(x=>x.id===item.productoVarianteId&&x.activo&&x.cantidad>0)??vs.find(x=>x.activo&&x.cantidad>0);
 if(!v?.sku)throw Error('fixture variant missing');return {productoId:item.productoId,productoVarianteId:v.id,precioUnitario:v.precio,sku:v.sku,nombre:product.nombre,clienteId:quote.clienteId};
}
async function login(page:Page,user:string){
 await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
}
const editor=(p:Page)=>p.locator('app-venta-form');
const urlApi=(u:URL,path:string)=>match(u,path);
const request=(p:Page,path:string,method:string)=>p.waitForResponse(r=>urlApi(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});
async function openNew(page:Page,item:Awaited<ReturnType<typeof catalog>>,value:string){
 await page.goto('/ventas/nueva');const host=editor(page);
 await expect(host.getByRole('heading',{name:'Nueva venta',exact:true})).toBeVisible();
 await host.locator('[formcontrolname="clienteNombre"]').fill(value);
 await host.getByRole('checkbox',{name:'Exonerar excepcionalmente el costo de envío'}).check();
 await host.locator('[formcontrolname="motivoExoneracionEnvio"]').fill('Retiro en mostrador QA');
 await host.getByTestId('venta-producto-autocomplete').fill(item.sku);
 await page.getByRole('option').filter({hasText:item.sku}).click();
 await host.locator('[formcontrolname="notas"]').fill(value);
 await expect(host.locator('.total')).toContainText('Total a cobrar');
 await expect(host.getByRole('button',{name:'Guardar borrador',exact:true})).toBeEnabled();
 return host;
}
async function confirm(page:Page){
 await editor(page).getByRole('button',{name:'Guardar borrador',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Guardar',exact:true}).click();
}
async function geometry(page:Page){
 for(const {width,height} of RESPONSIVE_VIEWPORTS){
  await page.setViewportSize({width,height});await expect(editor(page).getByRole('button',{name:'Guardar borrador',exact:true})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
 }
 await page.setViewportSize({width:1280,height:900});
}
async function notes(ctx:APIRequestContext,value:string){
 const result=await data<{items:Venta56[]}>(await ctx.get(endpoint,{params:{page:1,pageSize:100},maxRedirects:0}),'list sales');
 return result.items.filter(x=>x.notas===value);
}
test('venta-lote56 alta real con rechazo visible',async({page})=>{
 test.setTimeout(160000);const admin=await actor(1,'e2e_admin');
 try{
  const item=await catalog(admin),value=tag('alta');await login(page,'e2e_admin');const host=await openNew(page,item,value);
  expect(await notes(admin,value)).toHaveLength(0);
  await geometry(page);
  const only=(u:URL)=>urlApi(u,endpoint);
  let attempts=0;const reject=async(route:Route)=>{
   if(route.request().method()!=='POST'){await route.fallback();return;}
   const h=await route.request().allHeaders();expect(h['x-empresa-id']).toBe('1');expect(h.authorization?.startsWith('Bearer ')).toBe(true);
   expect(route.request().postDataJSON().notas).toBe(value);attempts++;
   await route.fulfill({status:200,json:{success:false,message:'QA56 rechazo de guardado',data:null},headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'}});
  };
  await page.route(only,reject);
  try{await confirm(page);await expect(host.getByTestId('venta-error-guardado')).toHaveText('QA56 rechazo de guardado');}
  finally{await page.unroute(only,reject);}
  expect(attempts).toBe(1);expect(await notes(admin,value)).toHaveLength(0);
  await expect(page).toHaveURL(/\/ventas\/nueva$/);await expect(host.locator('[formcontrolname="notas"]')).toHaveValue(value);
  const result=request(page,endpoint,'POST');await confirm(page);const rr=await result;expect(rr.status()).toBe(201);
  const real=await data<Venta56>(rr,'UI POST');await page.waitForURL(u=>u.pathname===endpoint+'/'+real.id);
  const read=await leer(admin,real.id);expect(read.estado).toBe('Borrador');expect(read.notas).toBe(value);
  expect(read.detalles.some(d=>d.productoVarianteId===item.productoVarianteId&&d.cantidad===1)).toBe(true);
  expect(await notes(admin,value)).toHaveLength(1);
  console.log('QA56_SALES_CREATE=PASS');
 }finally{await admin.dispose();}
});
test('venta-lote56 edición con permiso propio y aislamiento',async({page})=>{
 test.setTimeout(170000);const admin=await actor(1,'e2e_admin'),editorApi=await actor(1,editorUser),foreign=await actor(2,'e2e_admin');
 try{
  const item=await catalog(admin),value=tag('edita');
  const detalles=[{productoId:item.productoId,productoVarianteId:item.productoVarianteId,cantidad:1,precioUnitario:item.precioUnitario}];
  const methods=await data<{codigo:string;tipo:string;activo:boolean}[]>(await admin.get('/metodos-pago/activos',{maxRedirects:0}),'active payment methods');
  const cash=methods.find(m=>m.activo===true&&m.tipo==='Efectivo');expect(cash?.codigo).toBeTruthy();
  const envio={envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA'};
  const body={clienteNombre:value,metodoPago:cash!.codigo,estadoPago:'Pendiente',notas:value,detalles,...envio};
  const draft=await data<Venta56>(await editorApi.post(endpoint,{data:body,maxRedirects:0}),'own draft');
  quitarCrearVenta();
  const preview={detalles,clienteId:item.clienteId,...envio};
  const blocked=await foreign.post(endpoint+'/'+draft.id+'/calcular',{data:preview,maxRedirects:0});expect(blocked.status()).toBe(404);
  expect(await blocked.json()).toMatchObject({success:false,message:'Venta no encontrada.'});
  expect((await editorApi.post(endpoint+'/calcular',{data:preview,maxRedirects:0})).status()).toBe(403);
  expect((await editorApi.post(endpoint,{data:body,maxRedirects:0})).status()).toBe(403);
  expect(await notes(editorApi,value)).toHaveLength(1);
  await login(page,editorUser);await page.goto(endpoint+'/'+draft.id+'/editar');
  const host=editor(page),qty=host.locator('[formcontrolname="cantidad"]');
  await expect(qty).toHaveValue('1');const calc=request(page,endpoint+'/'+draft.id+'/calcular','POST');
  await qty.fill('2');expect((await calc).status()).toBe(200);
  const next=value+' editada';await host.locator('[formcontrolname="notas"]').fill(next);
  await expect(host.getByRole('button',{name:'Guardar borrador',exact:true})).toBeEnabled();
  await geometry(page);
  const put=request(page,endpoint+'/'+draft.id,'PUT');await confirm(page);const saved=await put;expect(saved.status()).toBe(200);
  await page.waitForURL(u=>u.pathname===endpoint+'/'+draft.id);
  const read=await leer(editorApi,draft.id);expect(read.notas).toBe(next);expect(read.detalles[0].cantidad).toBe(2);
  expect((await foreign.get(endpoint+'/'+draft.id,{maxRedirects:0})).status()).toBe(404);
  expect(await leer(admin,draft.id)).toEqual(read);expect(await notes(editorApi,next)).toHaveLength(1);
  console.log('QA56_SALES_EDIT=PASS');
 }finally{await admin.dispose();await editorApi.dispose();await foreign.dispose();}
});
test('venta-lote56 pérdida de respuesta no duplica',async({page})=>{
 test.setTimeout(135000);const admin=await actor(1,'e2e_admin');
 try{
  const item=await catalog(admin),value=tag('incierto');await login(page,'e2e_admin');const host=await openNew(page,item,value);
  const only=(u:URL)=>urlApi(u,endpoint);let writes=0;
  await page.route(only,async(route)=>{
   if(route.request().method()!=='POST'){await route.fallback();return;}
   writes++;
   const r=await route.fetch({maxRedirects:0,maxRetries:0});expect(r.status()).toBe(201);
   await route.abort();
  });
  await confirm(page);
  await expect(host.getByTestId('venta-error-guardado')).toContainText('No se pudo confirmar el guardado.');
  await expect(host.getByRole('button',{name:'Guardar borrador',exact:true})).toBeDisabled();
  await expect(host.locator('[formcontrolname="notas"]')).toHaveValue(value);
  await host.locator('form').evaluate(el=>(el as HTMLFormElement).requestSubmit());expect(writes).toBe(1);
  const persisted=await notes(admin,value);expect(persisted).toHaveLength(1);
  expect((await leer(admin,persisted[0].id)).estado).toBe('Borrador');expect(writes).toBe(1);
  console.log('QA56_SALES_UNCERTAIN=PASS');
 }finally{await admin.dispose();}
});

test('venta-lote56 cambio de un borrador a otro sin reutilizar datos',async({page})=>{
 test.setTimeout(170000);
 const admin=await actor(1,'e2e_admin');
 let release=()=>{};let observedA=false,returnedA=false;
 const writes:string[]=[];
 try{
  const item=await catalog(admin);
  const detalles=[{productoId:item.productoId,productoVarianteId:item.productoVarianteId,cantidad:1,precioUnitario:item.precioUnitario}];
  const dataBase={metodoPago:'Efectivo',estadoPago:'Pendiente',envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',detalles};
  const methods=await data<{codigo:string;tipo:string;activo:boolean}[]>(await admin.get('/metodos-pago/activos',{maxRedirects:0}),'active payment methods');
  const cash=methods.find(m=>m.activo===true&&m.tipo==='Efectivo');expect(cash?.codigo).toBeTruthy();
  const labelA=tag('routea'),labelB=tag('routeb');
  const a=await post(admin,endpoint,{...dataBase,metodoPago:cash!.codigo,notas:labelA,clienteNombre:labelA});
  const b=await post(admin,endpoint,{...dataBase,metodoPago:cash!.codigo,notas:labelB,clienteNombre:labelB});
  expect(a.id).not.toBe(b.id);const before=await leer(admin,a.id);
  await login(page,'e2e_admin');
  const wait=new Promise<void>(resolve=>{release=resolve;});
  await page.route(u=>urlApi(u,endpoint+'/'+a.id),async route=>{
   if(route.request().method()!=='GET'){await route.fallback();return;}
   const response=await route.fetch({maxRedirects:0,maxRetries:0});
   expect(response.status()).toBe(200);observedA=true;await wait;
   await route.fulfill({response});returnedA=true;
  });
  page.on('request',r=>{const u=new URL(r.url());if(r.method()==='PUT'&&(urlApi(u,endpoint+'/'+a.id)||urlApi(u,endpoint+'/'+b.id)))writes.push(u.pathname);});
  await page.goto(endpoint+'/'+a.id+'/editar');
  const host=editor(page),notesInput=host.locator('[formcontrolname="notas"]');
  await expect.poll(()=>observedA).toBe(true);
  await host.evaluate(e=>e.setAttribute('data-qa56-reuse','same-instance'));
  const change=endpoint+'/'+b.id+'/editar';
  await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},change);
  await page.waitForURL(u=>u.pathname===change);
  await expect(host).toHaveAttribute('data-qa56-reuse','same-instance');
  await expect(notesInput).toHaveValue(labelB);
  release();await expect.poll(()=>returnedA).toBe(true);
  await expect(notesInput).toHaveValue(labelB);
  const changed=labelB+' guardado';await notesInput.fill(changed);
  const saved=request(page,endpoint+'/'+b.id,'PUT');await confirm(page);expect((await saved).status()).toBe(200);
  await page.waitForURL(u=>u.pathname===endpoint+'/'+b.id);
  expect(writes).toEqual([endpoint+'/'+b.id]);
  expect((await leer(admin,b.id)).notas).toBe(changed);expect(await leer(admin,a.id)).toEqual(before);
  console.log('QA56_SALES_ROUTE_REUSE=PASS retained=B stale=A rejected=YES writes=1');
 }finally{release();await admin.dispose();}
});
