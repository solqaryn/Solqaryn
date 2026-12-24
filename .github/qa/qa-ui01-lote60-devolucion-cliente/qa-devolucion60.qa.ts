import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import { quitarCrearVenta } from './qa-venta56-setup';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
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



const route='/devoluciones-clientes';
type ReturnLine={ventaDetalleId:number;cantidad:number;montoReferencia:number;precioUnitarioSnapshot?:number;resolucion:number};
type Devolucion={id:number;ventaId:number;facturaId:number;observaciones:string;estado:number|string;montoReferencia:number;motivoAnulacion?:string;detalles:ReturnLine[]};
const tag=(s:string)=>'QA60-'+s+'-'+process.env.GITHUB_RUN_ID;
const form=(p:Page)=>p.locator('app-devolucion-cliente-form'),detail=(p:Page)=>p.locator('app-devolucion-cliente-detail');
const state=(r:Devolucion,n:number,name:string)=>r.estado===n||r.estado===name;
async function start(p:Page,user='e2e_admin'){await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
const read=async(c:APIRequestContext,id:number)=>data<Devolucion>(await c.get(route+'/'+id,{maxRedirects:0}),'devolución persistida');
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
async function seed(c:APIRequestContext,label:string){
 const base=await read(c,fixture('/devoluciones-clientes/1'));
 expect(base.ventaId).toBe(fixture('/ventas/1'));expect(base.facturaId).toBe(fixture('/facturas/1'));
 const venta=await data<{estado:string;detalles:{id:number;cantidad:number;precioUnitario:number}[]}>(await c.get('/ventas/'+base.ventaId,{maxRedirects:0}),'venta directa base');
 expect(venta.estado).toBe('Confirmada');expect(venta.detalles).toHaveLength(1);
 const linea=venta.detalles[0];expect(linea.id).toBeGreaterThan(0);expect(linea.cantidad).toBeGreaterThanOrEqual(1);expect(linea.precioUnitario).toBeGreaterThan(0);
 return {venta,facturaId:base.facturaId,body:{ventaId:base.ventaId,facturaId:base.facturaId,observaciones:tag(label),detalles:[{ventaDetalleId:linea.id,cantidad:1,resolucion:3}]}};
}
async function create(c:APIRequestContext,body:Awaited<ReturnType<typeof seed>>['body'],key:string){
 return data<Devolucion>(await c.post(route,{data:body,headers:{'Idempotency-Key':key},maxRedirects:0}),'alta');
}

test('devolucion-lote60 alta desde factura y reintento tras respuesta perdida',async({page})=>{
 test.setTimeout(165000);const admin=await actor(1,'e2e_admin');
 try{
  const {body}=await seed(admin,'alta');const target=route+'/nueva?ventaId='+body.ventaId;
  await start(page);await page.goto(target);
  const f=form(page);await expect(f.getByTestId('devolucion-venta-id')).toHaveValue(String(body.ventaId));
  await f.getByLabel('Factura ID (opcional)',{exact:true}).fill(String(body.facturaId));
  await f.getByLabel('Venta detalle ID',{exact:true}).fill(String(body.detalles[0].ventaDetalleId));
  await f.getByLabel('Observaciones').fill(body.observaciones);
  await f.getByRole('combobox',{name:'Resolución',exact:true}).click();await page.getByRole('option',{name:'Crédito a favor',exact:true}).click();
  let first:{id:number;key:string}|undefined,replays=0;
  await page.route(u=>match(u,route),async r=>{
   if(r.request().method()!=='POST'){await r.fallback();return;}
   const key=(await r.request().allHeaders())['idempotency-key'];expect(key).toBeTruthy();
   expect(r.request().postDataJSON()).toEqual(body);
   if(!first){const created=await data<Devolucion>(await r.fetch({maxRedirects:0}),'alta persistida antes de perder respuesta');first={id:created.id,key};await r.abort('failed');return;}
   expect(key).toBe(first.key);replays++;await r.continue();
  });
  await confirmarBorrador(page,f.getByTestId('guardar-devolucion-cliente'),route,'POST',f.getByLabel('Observaciones'));
  await expect(f.getByTestId('devolucion-cliente-error')).toHaveText('No se pudo confirmar el guardado. Reintenta el mismo envío sin cambiar sus datos.');
  await expect(f.getByLabel('Observaciones')).toBeDisabled();
  expect(first?.id).toBeGreaterThan(0);const a=await read(admin,first!.id);expect(a.ventaId).toBe(body.ventaId);expect(a.facturaId).toBe(body.facturaId);
  expect(a.detalles[0].cantidad).toBe(1);expect(a.montoReferencia).toBeGreaterThan(0);expect(a.montoReferencia).toBe(a.detalles[0].montoReferencia);
  const retried=response(page,route,'POST');await confirmarBorrador(page,f.getByRole('button',{name:'Reintentar el mismo envío'}),route,'POST',f.getByLabel('Observaciones'));
  const b=await data<Devolucion>(await retried,'reintento exacto');expect(b.id).toBe(a.id);expect(replays).toBe(1);
  await expect(detail(page).getByRole('heading',{name:'Devolución #'+a.id,exact:true})).toBeVisible();
  const list=await data<{items:Devolucion[]}>(await admin.get(route,{params:{ventaId:body.ventaId,page:1,pageSize:20},maxRedirects:0}),'un único registro para el contenido');
  expect(list.items.filter(d=>d.observaciones===body.observaciones).map(d=>d.id)).toEqual([a.id]);
 }finally{await admin.dispose();}
});

test('devolucion-lote60 detalle confirma y anula sin alterar venta o factura',async({page})=>{
 test.setTimeout(165000);const admin=await actor(1,'e2e_admin');
 try{
  const {body,venta}=await seed(admin,'transiciones');const a=await create(admin,body,tag('transiciones'));
  const competidora=await create(admin,{...body,observaciones:tag('borrador-competidor')},tag('borrador-competidor'));
  const facturaAntes=await data<{id:number;ventaId:number;saldoPendiente:number}>(await admin.get('/facturas/'+body.facturaId,{maxRedirects:0}),'factura original');
  await start(page);await page.goto(route+'/'+a.id);const d=detail(page);
  await expect(d.getByRole('heading',{name:'Devolución #'+a.id,exact:true})).toBeVisible();
  await expect(d.getByRole('cell',{name:'#'+body.detalles[0].ventaDetalleId,exact:true})).toBeVisible();
  const confirm=response(page,route+'/'+a.id+'/confirmar','POST');await d.getByTestId('confirmar-devolucion-cliente').click();
  expect(state(await data<Devolucion>(await confirm,'confirmación UI'),2,'Confirmada')).toBe(true);
  const b=await read(admin,a.id);expect(state(b,2,'Confirmada')).toBe(true);
  const noCupo=await admin.post(route+'/'+competidora.id+'/confirmar',{data:{},maxRedirects:0});
  expect(noCupo.status()).toBe(400);expect(JSON.stringify(await noCupo.json())).toMatch(/cantidad originalmente vendida/i);
  expect(state(await read(admin,competidora.id),1,'Borrador')).toBe(true);
  const motivo=tag('motivo');await d.getByLabel('Motivo de anulación').fill(motivo);
  const cancel=response(page,route+'/'+a.id+'/anular','POST');await d.getByRole('button',{name:'Anular',exact:true}).click();
  expect(state(await data<Devolucion>(await cancel,'anulación UI'),3,'Anulada')).toBe(true);
  const c=await read(admin,a.id);expect(state(c,3,'Anulada')).toBe(true);expect(c.motivoAnulacion).toBe(motivo);
  expect(c.detalles).toEqual(b.detalles);expect(c.montoReferencia).toBe(a.montoReferencia);
  const ventaLeida=await data<{estado:string;detalles:unknown[]}>(await admin.get('/ventas/'+body.ventaId,{maxRedirects:0}),'venta final');
  const factura=await data<{id:number;ventaId:number;saldoPendiente:number}>(await admin.get('/facturas/'+body.facturaId,{maxRedirects:0}),'factura final');
  expect(ventaLeida.estado).toBe(venta.estado);expect(ventaLeida.detalles).toEqual(venta.detalles);
  expect(factura.id).toBe(facturaAntes.id);expect(factura.ventaId).toBe(body.ventaId);expect(factura.saldoPendiente).toBe(facturaAntes.saldoPendiente);
 }finally{await admin.dispose();}
});

test('devolucion-lote60 aislamiento y rechazo sin cambios persistidos',async({page})=>{
 test.setTimeout(165000);const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin');
 try{
  const {body,venta}=await seed(admin,'aislamiento');const a=await create(admin,body,tag('aislamiento'));
  const noRead=await foreign.get(route+'/'+a.id,{maxRedirects:0});expect(noRead.status()).toBe(404);
  const noConfirm=await foreign.post(route+'/'+a.id+'/confirmar',{data:{},maxRedirects:0});expect(noConfirm.status()).toBe(404);expect(JSON.stringify(await noConfirm.json())).toMatch(/devoluci[oó]n de cliente.+no encontrada/i);
  const noCreate=await foreign.post(route,{data:body,headers:{'Idempotency-Key':tag('ajeno')},maxRedirects:0});expect(noCreate.status()).toBe(404);expect(JSON.stringify(await noCreate.json())).toMatch(/venta.+no encontrada/i);
  quitarCrearVenta();const user='e2e_qa_sales_editar',own=await actor(1,user);
  try{
   const roleCreate=await own.post(route,{data:body,headers:{'Idempotency-Key':tag('rol')},maxRedirects:0});expect(roleCreate.status()).toBe(403);
  }finally{await own.dispose();}
  const malformed={...body,observaciones:tag('exceso'),detalles:[{...body.detalles[0],cantidad:venta.detalles[0].cantidad+1}]};
  const rejected=await admin.post(route,{data:malformed,headers:{'Idempotency-Key':tag('exceso')},maxRedirects:0});
  expect(rejected.status()).toBe(400);expect(JSON.stringify(await rejected.json())).toMatch(/cantidad originalmente vendida/i);
  expect(await read(admin,a.id)).toEqual(a);
  const list=await data<{items:Devolucion[]}>(await admin.get(route,{params:{ventaId:body.ventaId,page:1,pageSize:20},maxRedirects:0}),'sin alta excedida');
  expect(list.items.some(x=>x.observaciones===malformed.observaciones)).toBe(false);
  await start(page);await page.goto(route+'/'+a.id);
  await expect(detail(page).getByRole('heading',{name:'Devolución #'+a.id,exact:true})).toBeVisible();
 }finally{await admin.dispose();await foreign.dispose();}
});
