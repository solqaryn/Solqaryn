import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import { quitarCrearVenta } from './qa-venta56-setup';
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


const endpoint='/pedidos-venta';
type Pedido={id:number;estado:number|string;cotizacionId:number;clienteId:number;observaciones:string;motivoAnulacion?:string;total:number;facturado?:boolean;facturaId?:number;ventaId?:number;detalles:{id:number;productoId:number;productoVarianteId:number;cantidad:number;precioUnitario:number}[]};
const tag=(s:string)=>'QA58-'+s+'-'+process.env.GITHUB_RUN_ID;
const state=(p:Pedido,n:number,s:string)=>p.estado===n||p.estado===s;
const read=async(c:APIRequestContext,id:number)=>data<Pedido>(await c.get(endpoint+'/'+id,{maxRedirects:0}),'pedido persistido');
const form=(p:Page)=>p.locator('app-pedido-venta-form'),detail=(p:Page)=>p.locator('app-pedido-venta-detail');
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function start(p:Page,user='e2e_admin'){await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});}
async function confirmarBorrador(p:Page,accion:Locator,path:string,method:'POST'|'PUT',campo?:Locator){
 let escrituras=0;const anterior=campo?await campo.inputValue():null;
 const observar=(r:import('@playwright/test').Request)=>{if(r.method()===method&&match(new URL(r.url()),path))escrituras++;};
 p.on('request',observar);
 const alerta=p.locator('app-alert-dialog'),titulo=method==='PUT'?'Confirmar actualización':'Confirmar creación';
 try {
  await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(alerta).toHaveCount(0);await expect(accion).toBeEnabled();
  if(campo)await expect(campo).toHaveValue(anterior!);
  expect(escrituras).toBe(0);
  await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
 }finally{p.off('request',observar);}
}
async function quote(c:APIRequestContext,scope:string){
 const draft=await data<Pedido>(await c.get('/cotizaciones/'+fixture('/cotizaciones/1/editar'),{maxRedirects:0}),'cotización base');
 const q=await post(c,'/cotizaciones',{clienteId:draft.clienteId,observaciones:tag(scope),detalles:draft.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,cantidad:d.cantidad,precioUnitario:d.precioUnitario}))});
 await post(c,'/cotizaciones/'+q.id+'/enviar');await post(c,'/cotizaciones/'+q.id+'/aceptar');return q.id;
}
async function newOrder(c:APIRequestContext,s:string){const cotizacionId=await quote(c,s);return data<Pedido>(await c.post(endpoint,{data:{cotizacionId,observaciones:tag(s)},headers:{'Idempotency-Key':tag(s)},maxRedirects:0}),'nuevo pedido');}

test('pedido-lote58 alta idempotente con respuesta perdida',async({page})=>{
 test.setTimeout(170000);const admin=await actor(1,'e2e_admin');
 try{
  const cotizacionId=await quote(admin,'alta');const url=endpoint+'/nuevo?cotizacionId='+cotizacionId;const text=tag('guardar');
  await start(page);await page.goto(url);await expect(form(page).getByLabel('ID de cotización aceptada')).toHaveValue(String(cotizacionId));
  await form(page).getByLabel('Observaciones').fill(text);
  let first: { id:number; key:string; payload:unknown }|undefined,second=0;
  await page.route(u=>match(u,endpoint),async route=>{
   const req=route.request();if(req.method()!=='POST'){await route.fallback();return;}
   const key=(await req.allHeaders())['idempotency-key'];expect(key).toBeTruthy();
   const payload=req.postDataJSON();expect(payload).toEqual({cotizacionId,observaciones:text});
   if(!first){
    const upstream=await route.fetch({maxRedirects:0});
    const saved=await data<Pedido>(upstream,'guardado inicial');first={id:saved.id,key,payload};await route.abort('failed');return;
   }
   expect(key).toBe(first.key);expect(payload).toEqual(first.payload);second++;await route.continue();
  });
  await confirmarBorrador(page,form(page).getByRole('button',{name:'Guardar',exact:true}),endpoint,'POST',form(page).getByLabel('Observaciones'));
  await expect(form(page).getByTestId('pedido-guardado-error')).toContainText('reintentar el mismo envío');
  expect(first?.id).toBeGreaterThan(0);const saved=first!;
  expect((await read(admin,saved.id)).observaciones).toBe(text);
  await expect(form(page).getByLabel('Observaciones')).toHaveJSProperty('readOnly',true);
  const retry=response(page,endpoint,'POST');await confirmarBorrador(page,form(page).getByRole('button',{name:'Reintentar el mismo envío',exact:true}),endpoint,'POST',form(page).getByLabel('Observaciones'));
  const replay=await data<Pedido>(await retry,'reintento idéntico');expect(replay.id).toBe(saved.id);expect(second).toBe(1);
  const list=await data<{items:Pedido[]}>(await admin.get(endpoint,{params:{cotizacionId,page:1,pageSize:10},maxRedirects:0}),'pedidos por cotización');
  expect(list.items.map(p=>p.id)).toEqual([saved.id]);
  await expect(detail(page).getByRole('heading',{name:'Pedido PED-'+saved.id,exact:true})).toBeVisible();
 }finally{await admin.dispose();}
});

test('pedido-lote58 edición y prohibición interempresa',async({page})=>{
 test.setTimeout(160000);const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin');
 try{
  const q=await newOrder(admin,'editar');quitarCrearVenta();const username='e2e_qa_sales_editar';
  const own=await actor(1,username);
  try{
   await start(page,username);await page.goto(endpoint+'/'+q.id+'/editar');
   await expect(form(page).getByLabel('Observaciones')).toHaveValue(tag('editar'));
   await form(page).getByLabel('Observaciones').fill(tag('guardado'));
   const pending=response(page,endpoint+'/'+q.id,'PUT');await confirmarBorrador(page,form(page).getByRole('button',{name:'Guardar',exact:true}),endpoint+'/'+q.id,'PUT',form(page).getByLabel('Observaciones'));
   const edited=await data<Pedido>(await pending,'edición UI');expect(edited.id).toBe(q.id);
   await expect(detail(page).getByRole('heading',{name:'Pedido PED-'+q.id,exact:true})).toBeVisible();
   const ownCreate=await own.post(endpoint,{data:{cotizacionId:q.cotizacionId},headers:{'Idempotency-Key':tag('prohibido')},maxRedirects:0});expect(ownCreate.status()).toBe(403);
   const deniedRead=await foreign.get(endpoint+'/'+q.id,{maxRedirects:0});expect(deniedRead.status()).toBe(404);
   const deniedEdit=await foreign.put(endpoint+'/'+q.id,{data:{id:q.id,observaciones:tag('ajeno')},maxRedirects:0});expect(deniedEdit.status()).toBe(404);
   expect(JSON.stringify(await deniedEdit.json())).toMatch(/no encontrad[oa]/i);
   const p=await read(admin,q.id);expect(p.observaciones).toBe(tag('guardado'));expect(p.cotizacionId).toBe(q.cotizacionId);expect(p.detalles).toEqual(q.detalles);
  }finally{await own.dispose();}
 }finally{await admin.dispose();await foreign.dispose();}
});

test('pedido-lote58 confirmar facturar y anular desde detalle',async({page})=>{
 test.setTimeout(210000);const admin=await actor(1,'e2e_admin');
 try{
  const invoiced=await newOrder(admin,'facturar'),cancelled=await newOrder(admin,'anular');
  const almac=fixture('/almacenes/1/editar');
  const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const fixturePay=manifest['/facturas/1/pagos'];const pay=fixturePay&&'url' in fixturePay?fixturePay.paymentMethod:undefined;
  expect(pay?.nombre).toBeTruthy();
  await start(page);
  async function confirm(p:Pedido){
   expect(p.detalles).toHaveLength(1);
   await page.goto(endpoint+'/'+p.id);await expect(detail(page).getByRole('heading',{name:'Pedido PED-'+p.id,exact:true})).toBeVisible();
   await detail(page).getByLabel('Almacén ID',{exact:true}).fill(String(almac));await detail(page).getByLabel('Cantidad',{exact:true}).fill(String(p.detalles[0].cantidad));
   await detail(page).getByRole('button',{name:'Confirmar y reservar',exact:true}).click();
   const pending=response(page,endpoint+'/'+p.id+'/confirmar','POST');
   await page.getByRole('dialog').getByRole('button',{name:'Confirmar y reservar',exact:true}).click();
   expect(state(await data<Pedido>(await pending,'confirmación UI'),2,'Confirmado')).toBe(true);
   expect(state(await read(admin,p.id),2,'Confirmado')).toBe(true);
  }
  await confirm(invoiced);
  await detail(page).getByRole('combobox',{name:'Método de pago previsto',exact:true}).click();
  await page.getByRole('option',{name:pay!.nombre,exact:true}).click();
  await detail(page).getByRole('button',{name:'Facturar pedido',exact:true}).click();
  const billing=response(page,endpoint+'/'+invoiced.id+'/facturar','POST');
  await page.getByRole('dialog').getByRole('button',{name:'Emitir factura',exact:true}).click();
  const billed=await data<{id:number;facturaId:number;total:number}>(await billing,'facturación UI');expect(billed.facturaId).toBeGreaterThan(0);expect(billed.total).toBe(invoiced.total);
  const persisted=await read(admin,invoiced.id);expect(persisted.facturado).toBe(true);expect(persisted.facturaId).toBe(billed.facturaId);expect(persisted.ventaId).toBe(billed.id);
  const factura=await data<{ventaId:number;saldoPendiente:number}>(await admin.get('/facturas/'+billed.facturaId,{maxRedirects:0}),'factura persistida');
  expect(factura.ventaId).toBe(billed.id);expect(factura.saldoPendiente).toBeGreaterThan(0);
  await page.goto(endpoint+'/'+invoiced.id);await expect(detail(page).getByRole('link',{name:'Ver factura'})).toHaveAttribute('href','/facturas/'+billed.facturaId);
  await expect(detail(page).getByRole('button',{name:'Anular',exact:true})).toHaveCount(0);
  await confirm(cancelled);
  await detail(page).getByRole('button',{name:'Anular',exact:true}).click();const dialog=page.getByRole('dialog');const motivo=tag('motivo');
  await dialog.getByRole('textbox').fill(motivo);const pending=response(page,endpoint+'/'+cancelled.id+'/anular','POST');
  await dialog.getByRole('button',{name:'Anular pedido',exact:true}).click();
  expect(state(await data<Pedido>(await pending,'anulación UI'),3,'Anulado')).toBe(true);
  const final=await read(admin,cancelled.id);expect(state(final,3,'Anulado')).toBe(true);expect(final.motivoAnulacion).toBe(motivo);
 }finally{await admin.dispose();}
});
