import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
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




const route='/notas-credito-cliente';
type Factura={id:number;ventaId:number;estado:string;total:number;moneda:string};
type Nota={id:number;facturaId:number;ventaId:number;moneda:string;montoCredito:number;motivo:string;observaciones:string|null;fechaCreacion:string;fechaActualizacion:string};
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
const readFactura=async(c:APIRequestContext,id:number)=>data<Factura>(await c.get('/facturas/'+id,{maxRedirects:0}),'factura sintética');
const readNota=async(c:APIRequestContext,id:number)=>data<Nota>(await c.get(route+'/'+id,{maxRedirects:0}),'nota sintética');
function mysqlTimestampUtc(value:string){
 const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,7}))?(?:Z)?$/.exec(value);
 if(!m) throw Error('Formato de fecha no esperado');
 return m[1]+'.'+(m[2]||'').padEnd(6,'0').slice(0,6)+'Z';
}
function persisted(note:Nota & {fechaCreacion:string;fechaActualizacion:string}){
 return {...note,fechaCreacion:mysqlTimestampUtc(note.fechaCreacion),fechaActualizacion:mysqlTimestampUtc(note.fechaActualizacion)};
}
const tag=(s:string)=>'QA61-'+s+'-'+process.env.GITHUB_RUN_ID;
function received(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function fill(p:Page,facturaId:number,monto:number,motivo:string){
 const form=p.locator('app-nota-credito-cliente-form');
 await form.getByLabel('Factura',{exact:true}).fill(String(facturaId));
 await form.getByLabel('Monto de crédito',{exact:true}).fill(String(monto));
 await form.getByLabel('Motivo',{exact:true}).fill(motivo);
 return form;
}
test('nota-lote61 consulta alta y detalle con persistencia',async({page})=>{
 test.setTimeout(150000);const c=await actor(1,'e2e_admin');
 try{
   const f=await readFactura(c,fixture('/facturas/1'));
   expect(f.total).toBeGreaterThanOrEqual(1);expect(f.ventaId).toBe(fixture('/ventas/1'));
   await start(page);await page.goto(route);
   const home=page.locator('app-notas-credito-cliente-home');
   await expect(home.getByRole('heading',{name:'Notas de crédito de cliente'})).toBeVisible();
   await home.getByRole('button',{name:'Nueva nota',exact:true}).click();
   await page.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
   const mot=tag('alta'),form=await fill(page,f.id,1,mot);
   await form.getByLabel('Observaciones (opcional)',{exact:true}).fill('Dato sintético');
   const post=received(page,route,'POST');
   await confirmarBorrador(page,form.getByRole('button',{name:'Crear nota'}),route,'POST',form.getByLabel('Motivo',{exact:true}));
   const n=await data<Nota>(await post,'alta del formulario');
   expect(n).toMatchObject({facturaId:f.id,ventaId:f.ventaId,moneda:f.moneda,montoCredito:1,motivo:mot,observaciones:'Dato sintético'});
   await expect(page).toHaveURL(new RegExp(route+'/'+n.id+'$'));
   await expect(page.locator('app-nota-credito-cliente-detail').getByRole('article')).toContainText(mot);
   expect(persisted(await readNota(c,n.id))).toEqual(persisted(n));
   expect(await readFactura(c,f.id)).toEqual(f);
   await page.goto(route);
   await home.getByLabel('Identificador de la nota').fill(String(n.id));
   await home.getByRole('button',{name:'Consultar'}).click();
   await expect(page.locator('app-nota-credito-cliente-detail').getByRole('article')).toContainText(mot);
 }finally{await c.dispose();}
});
test('nota-lote61 rechazo de monto mantiene formulario e integridad',async({page})=>{
 test.setTimeout(120000);const c=await actor(1,'e2e_admin');
 try{
   const f=await readFactura(c,fixture('/facturas/1'));
   await start(page);await page.goto(route+'/nueva');
   const mot=tag('exceso'),form=await fill(page,f.id,Math.ceil(f.total)+1,mot);
   const post=received(page,route,'POST');
   await confirmarBorrador(page,form.getByRole('button',{name:'Crear nota'}),route,'POST',form.getByLabel('Motivo',{exact:true}));
   const rejected=await post;expect(rejected.status()).toBe(400);
   expect(JSON.stringify(await rejected.json())).toMatch(/no puede superar el total de la factura/i);
   await expect(form.getByRole('alert')).toHaveText('No fue posible crear la nota de crédito. Revisa la factura y los datos ingresados.');
   await expect(form.getByLabel('Motivo',{exact:true})).toHaveValue(mot);
   await expect(form.getByRole('button',{name:'Crear nota'})).toBeEnabled();
   await expect(page).toHaveURL(new RegExp(route+'/nueva$'));expect(await readFactura(c,f.id)).toEqual(f);
 }finally{await c.dispose();}
});
test('nota-lote61 visibilidad limitada a la empresa de la factura',async()=>{
 test.setTimeout(120000);const owner=await actor(1,'e2e_admin'),other=await actor(2,'e2e_admin');
 try{
   const f=await readFactura(owner,fixture('/facturas/1'));
   const create={facturaId:f.id,montoCredito:1,motivo:tag('empresa')};
   const note=await data<Nota>(await owner.post(route,{data:create,maxRedirects:0}),'nota de empresa de prueba');
   const denied=await other.get(route+'/'+note.id,{maxRedirects:0});expect(denied.status()).toBe(404);
   expect(JSON.stringify(await denied.json())).toMatch(/nota de cr[eé]dito de cliente no encontrada/i);
   expect(persisted(await readNota(owner,note.id))).toEqual(persisted(note));
   expect(await readFactura(owner,f.id)).toEqual(f);
 }finally{await Promise.all([owner.dispose(),other.dispose()]);}
});
