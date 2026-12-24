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
 ['almacenes','nuevo','app-almacen-form','nombre'],
 ['ubicaciones-almacen','nueva','app-ubicacion-almacen-form','nombre'],
 ['sucursales','nueva','app-sucursal-form','nombre'],
 ['proveedores','nuevo','app-proveedor-form','nombre'],
 ['clientes','nuevo','app-cliente-form','nombre'],
 ['tipo-clientes','nuevo','app-tipo-cliente-form','nombre'],
 ['impuestos','nuevo','app-impuesto-form','nombre'],
 ['categorias','nueva','app-categoria-form','nombre'],
 ['productos','nuevo','app-producto-form','nombre'],
 ['roles','nuevo','app-rol-form','nombre'],
 ['compras','nueva','app-compra-form','notas'],
 ['ventas','nueva','app-venta-form','notas'],
 ['usuarios',null,'app-usuario-form','nombreCompleto']
] as const;
for(const [index,[nombre,alta,selector,campo]] of casos.entries()){
 test('UX03D1 '+nombre+' descarte directo',async({page})=>{
  test.setTimeout(180000);const a=await actor(1,'e2e_admin');
  try{
   await start(page);
   const rutas=alta?['/'+nombre+'/'+alta,'/'+nombre+'/'+fixture('/'+nombre+'/1/editar')+'/editar']:['/'+nombre+'/'+fixture('/'+nombre+'/1/editar')+'/editar'];
   const local=page.locator(selector),alerta=page.locator('app-alert-dialog');
   const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='5005'&&['POST','PATCH','PUT','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar'&&!u.pathname.endsWith('/calcular'))writes.push(r.method()+' '+u.pathname);});
   for(const [idx,ruta] of rutas.entries()){
    const width=[320,390,1280][(idx+index)%3];await page.setViewportSize({width,height:900});
    await page.goto(ruta);await expect(local).toBeVisible();
    const cancel=local.getByRole('button',{name:'Cancelar',exact:true});await expect(cancel).toBeEnabled();
    let valor=local.locator('input[formcontrolname="'+campo+'"],textarea[formcontrolname="'+campo+'"]').first();
    await expect(valor).toBeVisible();let editable=await valor.isEditable();
    if(!editable&&nombre==='roles'){
      valor=local.locator('textarea[formcontrolname="descripcion"]').first();editable=await valor.isVisible()&&await valor.isEditable();
    }
    const previo=editable?await valor.inputValue():null;
    if(editable)await valor.fill('QA descarte directo');
    expect(writes).toEqual([]);const previoWrites=writes.length;
    await cancel.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(alerta).toHaveCount(0);
    await expect(page).toHaveURL(u=>u.pathname===ruta);if(editable)await expect(valor).toHaveValue('QA descarte directo');
    await expect(cancel).toBeFocused();expect(writes.length).toBe(previoWrites);
    const volver=local.locator('button').filter({has:page.locator('mat-icon').filter({hasText:/^arrow_back$/})}).first();
    await expect(volver).toBeEnabled();await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await expect(alerta.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');await expect(alerta).toHaveCount(0);await expect(page).toHaveURL(u=>u.pathname===ruta);
    await expect(volver).toBeFocused();
    if(editable)await expect(valor).toHaveValue('QA descarte directo');expect(writes.length).toBe(previoWrites);
    await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await page.waitForURL(u=>u.pathname==='/'+nombre);
    expect(writes.length).toBe(previoWrites);
    if(editable&&ruta.endsWith('/editar')){
      await page.goto(ruta);await expect(valor).toHaveValue(previo!);await cancel.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();await page.waitForURL(u=>u.pathname==='/'+nombre);
    }
    console.log('QA_UX03D1_DESCARTE=PASS ruta='+ruta+' ancho='+width+' borrador='+editable);
   }
  }finally{await a.dispose();}
 });
}
