import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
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


const endpoint='/cotizaciones';
type Quote={id:number;estado:number|string;clienteId:number;clienteNombreSnapshot:string;observaciones:string;motivoRechazo?:string;detalles:{id:number;productoId:number;productoVarianteId:number|null;cantidad:number;precioUnitario:number}[]};
async function get(ctx:APIRequestContext,id:number){return data<Quote>(await ctx.get(endpoint+'/'+id,{maxRedirects:0}),'cotización persistida');}
async function fixtureQuote(ctx:APIRequestContext){return get(ctx,fixture('/cotizaciones/1/editar'));}
const tag=(name:string)=>'QA57-'+name+'-'+process.env.GITHUB_RUN_ID;
const isState=(q:Quote,n:number,s:string)=>q.estado===n||q.estado===s;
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
async function newQuote(admin:APIRequestContext,q:Quote,value:string){
 return data<Quote>(await admin.post(endpoint,{maxRedirects:0,data:{clienteId:q.clienteId,observaciones:value,
 detalles:q.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,cantidad:d.cantidad,precioUnitario:d.precioUnitario}))}}),'alta aislada');
}
const form=(p:Page)=>p.locator('app-cotizacion-form');
const detail=(p:Page)=>p.locator('app-cotizacion-detail');

test('cotizacion-lote57 alta y relectura',async({page})=>{
 test.setTimeout(160000);const admin=await actor(1,'e2e_admin');
 try {
  const q=await fixtureQuote(admin), product=await data<{nombre:string}>(await admin.get('/productos/'+q.detalles[0].productoId,{maxRedirects:0}),'producto');
  await start(page);await page.goto('/cotizaciones/nueva');
  await form(page).getByRole('combobox',{name:'Cliente',exact:true}).click();
  await page.getByRole('option',{name:q.clienteNombreSnapshot,exact:true}).click();
  await form(page).getByRole('combobox',{name:'Producto',exact:true}).click();
  await page.getByRole('option',{name:product.nombre,exact:true}).click();
  const note=tag('alta');await form(page).getByLabel('Observaciones').fill(note);
  for(const {width,height} of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width,height});
   await expect(form(page).getByRole('button',{name:'Guardar',exact:true})).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
  const saved=response(page,endpoint,'POST');await confirmarBorrador(page,form(page).getByRole('button',{name:'Guardar',exact:true}),endpoint,'POST',form(page).getByLabel('Observaciones'));
  const created=await data<Quote>(await saved,'alta UI');
  await expect(detail(page).getByRole('heading',{name:'Cotización COT-'+created.id,exact:true})).toBeVisible();
  const persisted=await get(admin,created.id);expect(persisted.observaciones).toBe(note);
  expect(persisted.clienteId).toBe(q.clienteId);expect(persisted.detalles[0].productoId).toBe(q.detalles[0].productoId);
  expect(isState(persisted,1,'Borrador')).toBe(true);
 }finally{await admin.dispose();}
});

test('cotizacion-lote57 edición real y aislamiento',async({page})=>{
 test.setTimeout(160000);const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin');
 const username='e2e_qa_sales_editar';
 try {
  const q=await newQuote(admin,await fixtureQuote(admin),tag('antes'));
  quitarCrearVenta();
  const ownEditor=await actor(1,username);
  try {
   await start(page,username);await page.goto(endpoint+'/'+q.id+'/editar');
   const text=form(page).getByLabel('Observaciones');await expect(text).toHaveValue(tag('antes'));
   await text.fill(tag('editado'));
   const saving=response(page,endpoint+'/'+q.id,'PUT');await confirmarBorrador(page,form(page).getByRole('button',{name:'Guardar',exact:true}),endpoint+'/'+q.id,'PUT',text);
   const edited=await data<Quote>(await saving,'editar UI');expect(edited.id).toBe(q.id);
   await expect(detail(page).getByRole('heading',{name:'Cotización COT-'+q.id,exact:true})).toBeVisible();
   const payload={id:q.id,clienteId:q.clienteId,observaciones:tag('denegado'),detalles:q.detalles};
   const deniedCreate=await ownEditor.post(endpoint,{maxRedirects:0,data:payload});expect(deniedCreate.status()).toBe(403);
   const deniedRead=await foreign.get(endpoint+'/'+q.id,{maxRedirects:0});expect(deniedRead.status()).toBe(404);
   const deniedEdit=await foreign.put(endpoint+'/'+q.id,{maxRedirects:0,data:payload});expect(deniedEdit.status()).toBe(404);
   const error=await deniedEdit.json();expect(JSON.stringify(error)).toContain('no encontrada');
   const after=await get(admin,q.id);expect(after.observaciones).toBe(tag('editado'));
   expect(after.detalles[0].productoVarianteId).toBe(q.detalles[0].productoVarianteId);
  }finally{await ownEditor.dispose();}
 }finally{await foreign.dispose();await admin.dispose();}
});

test('cotizacion-lote57 acciones del detalle y relectura',async({page})=>{
 test.setTimeout(160000);const admin=await actor(1,'e2e_admin');
 try {
  const seed=await fixtureQuote(admin),q=await newQuote(admin,seed,tag('acciones'));
  await start(page);await page.goto(endpoint+'/'+q.id);
  const action=async (label:string,route:string,id:number)=>{
   const save=response(page,endpoint+'/'+id+'/'+route,'POST');
   await detail(page).getByRole('button',{name:label,exact:true}).click();
   return data<Quote>(await save,route);
  };
  const copy=await action('Duplicar','duplicar',q.id);expect(copy.id).not.toBe(q.id);
  await expect(detail(page).getByRole('heading',{name:'Cotización COT-'+copy.id,exact:true})).toBeVisible();
  expect(isState(await get(admin,copy.id),1,'Borrador')).toBe(true);
  await action('Enviar','enviar',copy.id);
  expect(isState(await get(admin,copy.id),2,'Enviada')).toBe(true);
  await action('Aceptar','aceptar',copy.id);
  expect(isState(await get(admin,copy.id),3,'Aceptada')).toBe(true);
  await action('Convertir','convertir',copy.id);
  expect(isState(await get(admin,copy.id),5,'Convertida')).toBe(true);
  await page.goto(endpoint+'/'+q.id);
  await action('Enviar','enviar',q.id);
  await detail(page).getByRole('button',{name:'Rechazar',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByRole('textbox').fill(tag('motivo'));
  const rejected=response(page,endpoint+'/'+q.id+'/rechazar','POST');
  await dialog.getByRole('button',{name:'Rechazar',exact:true}).click();
  await data<Quote>(await rejected,'rechazar UI');
  const final=await get(admin,q.id);
  expect(isState(final,4,'Rechazada')).toBe(true);expect(final.motivoRechazo).toBe(tag('motivo'));
 }finally{await admin.dispose();}
});
