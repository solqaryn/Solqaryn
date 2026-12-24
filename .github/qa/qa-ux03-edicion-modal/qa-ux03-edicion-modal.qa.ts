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

type Registro=Doc & Record<string,unknown>;
async function leer(a:APIRequestContext,ruta:string){return data<Registro>(await a.get(ruta,{maxRedirects:0}),'leer '+ruta);}
async function confirmarApertura(page:Page,accion:Locator,editor:Locator,endpoint:string,id:number,writes:string[]){
 const al=page.locator('app-alert-dialog'),origen=page.url(),reads:string[]=[];
 page.on('request',r=>{if(r.method()==='GET'&&match(new URL(r.url()),endpoint+'/'+id))reads.push(r.url());});
 await expect(accion).toBeEnabled();const rechazar=al.getByRole('button',{name:'Volver',exact:true});
 for(const porEscape of [false,true]){
  await accion.click();await expect(al.getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
  await expect(rechazar).toBeFocused();await expect(editor).toHaveCount(0);expect(reads).toHaveLength(0);expect(writes).toEqual([]);
  if(porEscape)await page.keyboard.press('Escape');else await rechazar.click();
  await expect(al).toHaveCount(0);await expect(accion).toBeFocused();await expect(page).toHaveURL(origen);await expect(editor).toHaveCount(0);expect(reads).toHaveLength(0);
 }
 const lectura=response(page,endpoint+'/'+id,'GET');await accion.click();
 await al.getByRole('button',{name:'Editar',exact:true}).click();expect((await lectura).ok()).toBe(true);
 await expect(editor).toBeVisible();expect(reads.length).toBeGreaterThan(0);expect(writes).toEqual([]);
}
const listas=[
 ['/almacenes','/almacenes','nombre','app-almacen-form','Editar'],
 ['/clientes','/clientes','nombre','app-cliente-form','Editar'],
 ['/compras','/compras','numeroCompra','app-compra-form','Editar borrador'],
 ['/descuentos','/descuentos','nombre','app-descuento-form','Editar'],
 ['/impuestos','/impuestos','nombre','app-impuesto-form','Editar'],
 ['/inventario/conteos','/conteos-inventario','numero','app-conteo-inventario-form','Editar conteo'],
 ['/inventario/reservas','/reservas-inventario','numero','app-reserva-inventario-form','Editar reserva'],
 ['/inventario/transferencias','/transferencias-inventario','numero','app-transferencia-form','Editar transferencia'],
 ['/proveedores','/proveedores','nombre','app-proveedor-form','Editar'],
 ['/sucursales','/sucursales','nombre','app-sucursal-form','Editar'],
 ['/ubicaciones-almacen','/ubicaciones-almacen','nombre','app-ubicacion-almacen-form','Editar'],
 ['/ventas','/ventas','numeroVenta','app-venta-form','Editar borrador'],
 ['/usuarios','/usuarios','nombreUsuario','app-usuario-form','Editar usuario']
] as const;
for(const [i,[base,endpoint,campo,form,label]] of listas.entries())test('UX03E edición modal '+base,async({page})=>{
 test.setTimeout(120000);const a=await actor(1,'e2e_admin');try{
  let id=fixture(base+'/1/editar');
  if(base==='/usuarios'){
   const tag='QA-ED-'+process.env.GITHUB_RUN_ID+base.replace('/','');
   const rol=await post(a,'/roles',{nombre:tag,descripcion:'QA aislado',esAdministrador:false});
   id=(await post(a,'/usuarios',{nombreUsuario:('qaedicion'+process.env.GITHUB_RUN_ID),nombreCompleto:tag,password:'Qa!'+crypto.randomUUID()+'1a',rolId:rol.id})).id;
  }
  const r=await leer(a,endpoint+'/'+id);expect(typeof r[campo]).toBe('string');expect(r[campo]).toBeTruthy();
  await start(page);await ancho(page,[320,390,1280][i%3]);await page.goto(base);
  const fila=page.getByRole('row').filter({has:page.getByText(String(r[campo]),{exact:true})});
  await expect(fila).toHaveCount(1);const accion=base.includes('/inventario/')?fila.getByRole('button',{name:label,exact:true}):fila.getByTitle(label,{exact:true});
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar'&&!(r.method()==='POST'&&u.pathname==='/ventas/'+id+'/calcular'&&base==='/ventas')&&!(r.method()==='POST'&&u.pathname==='/compras/calcular'&&base==='/compras'))writes.push(r.method()+' '+u.pathname);});
  await confirmarApertura(page,accion,page.locator(form),endpoint,id,writes);
  expect(await leer(a,endpoint+'/'+id)).toEqual(r);
 }finally{await a.dispose();}
});
for(const [base,endpoint,detail,form,label] of [
 ['/compras','/compras','app-compra-detail','app-compra-form','Editar'],
 ['/ventas','/ventas','app-venta-detail','app-venta-form','Editar'],
 ['/productos','/productos','app-producto-detail','app-producto-form','Editar'],
 ['/inventario/conteos','/conteos-inventario','app-conteo-inventario-detail','app-conteo-inventario-form','Editar'],
 ['/inventario/reservas','/reservas-inventario','app-reserva-inventario-detail','app-reserva-inventario-form','Editar'],
 ['/inventario/transferencias','/transferencias-inventario','app-transferencia-detail','app-transferencia-form','Editar']
] as const)test('UX03E edición desde detalle '+base,async({page})=>{
 test.setTimeout(120000);const a=await actor(1,'e2e_admin');try{
 const id=fixture(base+'/1/editar'),r=await leer(a,endpoint+'/'+id);await start(page);await page.goto(base+'/'+id);
 const d=page.locator(detail),accion=d.getByRole('button',{name:label,exact:true});await expect(accion).toBeVisible();const writes:string[]=[];
 page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar'&&!(r.method()==='POST'&&u.pathname==='/ventas/'+id+'/calcular'&&base==='/ventas')&&!(r.method()==='POST'&&u.pathname==='/compras/calcular'&&base==='/compras'))writes.push(r.method()+' '+u.pathname);});
 await confirmarApertura(page,accion,page.locator(form),endpoint,id,writes);expect(await leer(a,endpoint+'/'+id)).toEqual(r);
 }finally{await a.dispose();}
});
