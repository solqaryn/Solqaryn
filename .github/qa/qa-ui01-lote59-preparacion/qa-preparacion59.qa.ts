import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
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
const tag=(s:string)=>'QA59-'+s+'-'+process.env.GITHUB_RUN_ID;
const state=(p:Pedido,n:number,s:string)=>p.estado===n||p.estado===s;
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function start(p:Page,user='e2e_admin'){await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);await p.locator('button[type="submit"]').click();await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});}
async function quote(c:APIRequestContext,scope:string){
 const draft=await data<Pedido>(await c.get('/cotizaciones/'+fixture('/cotizaciones/1/editar'),{maxRedirects:0}),'cotización base');
 const q=await post(c,'/cotizaciones',{clienteId:draft.clienteId,observaciones:tag(scope),detalles:draft.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,cantidad:d.cantidad,precioUnitario:d.precioUnitario}))});
 await post(c,'/cotizaciones/'+q.id+'/enviar');await post(c,'/cotizaciones/'+q.id+'/aceptar');return q.id;
}
async function newOrder(c:APIRequestContext,s:string){const cotizacionId=await quote(c,s);return data<Pedido>(await c.post(endpoint,{data:{cotizacionId,observaciones:tag(s)},headers:{'Idempotency-Key':tag(s)},maxRedirects:0}),'nuevo pedido');}

const prep='/preparaciones-pedido-venta';
type Prep={id:number;pedidoVentaId:number;reservaInventarioId:number;estado:number;motivoCancelacion?:string;detalles:{productoVarianteId:number;almacenId:number;cantidadPreparar:number}[];fechaPickingCompletadoUtc?:string;fechaPackingCompletadoUtc?:string;fechaDespachoUtc?:string;fechaEntregaUtc?:string};
const host=(p:Page)=>p.locator('app-preparaciones-pedido-venta');
const byOrder=(id:number)=>prep+'/pedido/'+id;
const orderPage=(id:number)=>endpoint+'/'+id+'/preparacion';
const getPrep=async(c:APIRequestContext,id:number)=>data<Prep>(await c.get(byOrder(id),{maxRedirects:0}),'relectura preparación');
const makePrep=async(c:APIRequestContext,id:number)=>data<Prep>(await c.post(byOrder(id),{data:{},maxRedirects:0}),'iniciar preparación');
async function confirm(c:APIRequestContext,p:Pedido){
 expect(p.detalles).toHaveLength(1);
 const d=p.detalles[0];expect(d.productoVarianteId).toBeGreaterThan(0);
 const body={asignaciones:[{productoVarianteId:d.productoVarianteId,almacenId:fixture('/almacenes/1/editar'),ubicacionAlmacenId:null,cantidad:d.cantidad}]};
 const result=await data<Pedido>(await c.post(endpoint+'/'+p.id+'/confirmar',{data:body,maxRedirects:0}),'reserva automática');
 expect(state(result,2,'Confirmado')).toBe(true);
}

test('preparacion-lote59 consulta inicio y transiciones persistidas',async({page})=>{
 test.setTimeout(180000);const admin=await actor(1,'e2e_admin');
 try{
  const p=await newOrder(admin,'despacho');await confirm(admin,p);
  await start(page);await page.goto(prep);
  const form=host(page);await form.getByLabel('ID del pedido de venta').fill(String(p.id));
  await form.getByRole('button',{name:'Consultar'}).click();
  await expect(page).toHaveURL(u=>u.pathname===orderPage(p.id));
  await expect(form.getByTestId('preparacion-error')).toHaveText('No existe una preparación para este pedido.');
  const created=response(page,byOrder(p.id),'POST');await form.getByRole('button',{name:'Iniciar preparación'}).click();
  const a=await data<Prep>(await created,'alta UI');expect(a.pedidoVentaId).toBe(p.id);expect(a.estado).toBe(1);
  expect(a.reservaInventarioId).toBeGreaterThan(0);expect(a.detalles.map(d=>[d.productoVarianteId,d.almacenId,d.cantidadPreparar])).toEqual([[p.detalles[0].productoVarianteId,fixture('/almacenes/1/editar'),p.detalles[0].cantidad]]);
  const repeated=await makePrep(admin,p.id);expect(repeated.id).toBe(a.id);expect(repeated.detalles).toEqual(a.detalles);
  const transitions=[
   ['Completar picking','picking',2,'fechaPickingCompletadoUtc'],
   ['Completar packing','packing',3,'fechaPackingCompletadoUtc'],
   ['Marcar despachado','despachar',4,'fechaDespachoUtc'],
   ['Marcar entregado','entregar',5,'fechaEntregaUtc']
  ] as const;
  for(const [label,action,status,timestamp] of transitions){
   const pending=response(page,prep+'/'+a.id+'/'+action,'POST');await form.getByRole('button',{name:label}).click();
   const changed=await data<Prep>(await pending,action);expect(changed.id).toBe(a.id);expect(changed.estado).toBe(status);
   const persisted=await getPrep(admin,p.id);expect(persisted.estado).toBe(status);expect(persisted[timestamp]).toBeTruthy();expect(persisted.detalles).toEqual(a.detalles);
  }
  await expect(form.getByRole('button',{name:'Cancelar',exact:true})).toHaveCount(0);
  await page.reload();await expect(form.locator('.summary').getByText('Entregado',{exact:true})).toBeVisible();
 }finally{await admin.dispose();}
});

test('preparacion-lote59 cancelación válida y aislamiento entre empresas',async({page})=>{
 test.setTimeout(170000);const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin');
 try{
  const p=await newOrder(admin,'cancelar');await confirm(admin,p);const a=await makePrep(admin,p.id);
  const noRead=await foreign.get(byOrder(p.id),{maxRedirects:0});expect(noRead.status()).toBe(404);expect(JSON.stringify(await noRead.json())).toMatch(/no existe preparación/i);
  const noCancel=await foreign.post(prep+'/'+a.id+'/cancelar',{data:{motivo:tag('otra-empresa')},maxRedirects:0});expect(noCancel.status()).toBe(404);expect(JSON.stringify(await noCancel.json())).toMatch(/no encontrada/i);
  expect(await getPrep(admin,p.id)).toEqual(a);
  await start(page);await page.goto(orderPage(p.id));
  const panel=host(page);await expect(panel.locator('.summary').getByText('PREP-'+a.id,{exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Cancelar',exact:true}).click();const dialog=page.getByRole('dialog');
  const motivo=tag('motivo');await dialog.getByRole('textbox').fill(motivo);
  const cancelled=response(page,prep+'/'+a.id+'/cancelar','POST');
  await dialog.getByRole('button',{name:'Cancelar preparación',exact:true}).click();
  const b=await data<Prep>(await cancelled,'cancelación UI');expect(b.estado).toBe(6);expect(b.motivoCancelacion).toBe(motivo);
  const readBack=await getPrep(admin,p.id);expect(readBack.motivoCancelacion).toBe(motivo);expect(readBack.estado).toBe(6);expect(readBack.detalles).toEqual(a.detalles);
  await expect(panel.getByText('Preparación cancelada',{exact:true})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Completar picking'})).toHaveCount(0);
 }finally{await admin.dispose();await foreign.dispose();}
});

test('preparacion-lote59 sin crear y recuperación de respuesta perdida',async({page})=>{
 test.setTimeout(170000);const admin=await actor(1,'e2e_admin');
 try{
  const p=await newOrder(admin,'recuperar');await confirm(admin,p);const a=await makePrep(admin,p.id);
  const other=await newOrder(admin,'sin-preparacion');await confirm(admin,other);
  quitarCrearVenta();const user='e2e_qa_sales_editar',own=await actor(1,user);
  try{
   const noCreate=await own.post(byOrder(other.id),{data:{},maxRedirects:0});expect(noCreate.status()).toBe(403);
   expect((await admin.get(byOrder(other.id),{maxRedirects:0})).status()).toBe(404);
   await start(page,user);await page.goto(orderPage(other.id));
   await expect(host(page).getByTestId('preparacion-error')).toBeVisible();
   await expect(host(page).getByRole('button',{name:'Iniciar preparación'})).toHaveCount(0);
   await page.goto(orderPage(p.id));
   const physical=prep+'/'+a.id+'/picking';let delivered=0;
   await page.route(u=>match(u,physical),async r=>{
    if(r.request().method()!=='POST'){await r.fallback();return;}
    delivered++;const b=await data<Prep>(await r.fetch({maxRedirects:0}),'picking confirmado antes de perder respuesta');expect(b.estado).toBe(2);await r.abort('failed');
   });
   await host(page).getByRole('button',{name:'Completar picking'}).click();
   await expect(host(page).getByTestId('preparacion-error')).toHaveText('No se pudo verificar la operación. Vuelve a consultar antes de repetirla.');
   expect(delivered).toBe(1);
   await expect(host(page).getByRole('button',{name:'Completar picking'})).toHaveCount(0);
   expect((await getPrep(admin,p.id)).estado).toBe(2);
   await host(page).getByRole('button',{name:'Reintentar consulta'}).click();
   await expect(host(page).getByRole('button',{name:'Completar packing'})).toBeVisible();
   expect(delivered).toBe(1);
  }finally{await own.dispose();}
 }finally{await admin.dispose();}
});
