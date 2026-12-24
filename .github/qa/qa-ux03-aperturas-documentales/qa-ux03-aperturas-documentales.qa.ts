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
function observar(page:Page){
 const writes:string[]=[];
 page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
 return writes;
}
async function probar(page:Page,origen:string,boton:Locator,destino:string,tipo:'alta'|'editar'|'descarte',writes:string[],leerCampo?:Locator,valor?:string){
 const alerta=page.locator('app-alert-dialog'),titulo=tipo==='alta'?'Abrir formulario de alta':tipo==='editar'?'Abrir edición':'Descartar cambios';
 const rechazar=tipo==='descarte'?'Continuar editando':'Volver',aceptar=tipo==='alta'?'Abrir formulario':tipo==='editar'?'Editar':'Descartar cambios';
 await expect(boton).toBeVisible();await expect(boton).toBeEnabled();await boton.click();
 await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
 await alerta.getByRole('button',{name:rechazar,exact:true}).click();await expect(alerta).toHaveCount(0);
 await expect(page).toHaveURL(u=>u.pathname+u.search===origen);await expect(boton).toBeFocused();expect(writes).toEqual([]);
 if(leerCampo)await expect(leerCampo).toHaveValue(valor!);
 await boton.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
 await expect(alerta.getByRole('button',{name:rechazar,exact:true})).toBeFocused();await page.keyboard.press('Escape');
 await expect(alerta).toHaveCount(0);await expect(boton).toBeFocused();await expect(page).toHaveURL(u=>u.pathname+u.search===origen);
 if(leerCampo)await expect(leerCampo).toHaveValue(valor!);
 expect(writes).toEqual([]);await boton.click();await alerta.getByRole('button',{name:aceptar,exact:true}).click();
 await expect(page).toHaveURL(u=>u.pathname+u.search===destino);await expect(alerta).toHaveCount(0);expect(writes).toEqual([]);
 console.log('QA_UX03D3_APERTURA=PASS origen='+origen+' destino='+destino);
}
const altas=[
 ['/cotizaciones','app-cotizaciones-list','Nueva','/cotizaciones/nueva','app-cotizacion-form'],
 ['/pedidos-venta','app-pedidos-venta-list','Nuevo pedido','/pedidos-venta/nuevo','app-pedido-venta-form'],
 ['/facturas-proveedor','app-facturas-proveedor-list','Nueva factura','/facturas-proveedor/nueva','app-factura-proveedor-form'],
 ['/devoluciones-proveedor','app-devoluciones-proveedor-list','Nueva devolución','/devoluciones-proveedor/nueva','app-devolucion-proveedor-form'],
 ['/notas-credito-proveedor','app-notas-credito-proveedor-list','Nueva nota','/notas-credito-proveedor/nueva','app-nota-credito-proveedor-form'],
 ['/devoluciones-clientes','app-devoluciones-cliente-list','Nueva devolución','/devoluciones-clientes/nueva','app-devolucion-cliente-form'],
 ['/notas-credito-cliente','app-notas-credito-cliente-home','Nueva nota','/notas-credito-cliente/nueva','app-nota-credito-cliente-form'],
 ['/inventario/ajustes','app-ajustes-list','Nuevo ajuste','/inventario/ajustes/nuevo','app-ajuste-form'],
 ['/inventario/existencias','app-existencias-variante-list','Nueva existencia','/inventario/existencias/nueva','app-existencia-variante-form'],
 ['/ordenes-compra','app-ordenes-compra-shell','Nueva orden','/ordenes-compra/nueva','app-orden-compra-form'],
 ['/recepciones-compra','app-recepciones-compra-shell','Nueva recepción','/recepciones-compra/nueva','app-recepcion-compra-form'],
 ['/solicitudes-compra','app-solicitudes-compra-shell','Nueva solicitud','/solicitudes-compra?modo=nueva','app-solicitudes-compra-shell']
] as const;
for(const [i,[origen,host,label,destino,editor]] of altas.entries())test('UX03D3 alta '+origen,async({page})=>{
 test.setTimeout(120000);await start(page);await ancho(page,[320,390,1280][i%3]);const writes=observar(page);
 await page.goto(origen);await probar(page,origen,page.locator(host).getByRole('button',{name:label,exact:true}),destino,'alta',writes);await expect(page.locator(editor)).toBeVisible();
});
const detalles=[
 ['/cotizaciones','app-cotizacion-detail','Editar','app-cotizacion-form'],
 ['/pedidos-venta','app-pedido-venta-detail','Editar','app-pedido-venta-form'],
 ['/facturas-proveedor','app-factura-proveedor-detail','Editar','app-factura-proveedor-form'],
 ['/devoluciones-proveedor','app-devolucion-proveedor-detail','Editar','app-devolucion-proveedor-form'],
 ['/notas-credito-proveedor','app-nota-credito-proveedor-detail','Editar','app-nota-credito-proveedor-form'],
 ['/inventario/ajustes','app-ajuste-detail','Editar borrador','app-ajuste-form']
] as const;
for(const [i,[base,host,label,editor]] of detalles.entries())test('UX03D3 edición detalle '+base,async({page})=>{
 test.setTimeout(120000);const id=fixture(base+'/1/editar'),origen=base+'/'+id;await start(page);await ancho(page,[320,390,1280][i%3]);const writes=observar(page);
 await page.goto(origen);await probar(page,origen,page.locator(host).getByRole('button',{name:label,exact:true}),origen+'/editar','editar',writes);await expect(page.locator(editor)).toBeVisible();
});
for(const [i,[base,host,prefix,label,editor]] of [
 ['/cotizaciones','app-cotizaciones-list','COT-','Editar cotización','app-cotizacion-form'],
 ['/pedidos-venta','app-pedidos-venta-list','PED-','Editar pedido','app-pedido-venta-form']
].entries())test('UX03D3 edición lista '+base,async({page})=>{
 const id=fixture(base+'/1/editar');await start(page);await ancho(page,[320,390][i]);const writes=observar(page);await page.goto(base);
 const fila=page.locator(host).getByRole('row').filter({has:page.getByRole('cell',{name:prefix+id,exact:true})});
 await probar(page,base,fila.getByRole('button',{name:label,exact:true}),base+'/'+id+'/editar','editar',writes);
 await expect(page.locator(editor)).toBeVisible();
});
for(const [base,host,registro,campo,label,editor] of [
 ['/ordenes-compra','app-ordenes-compra-shell','/ordenes-compra','numeroOrden','Editar','app-orden-compra-form'],
 ['/inventario/ajustes','app-ajustes-list','/inventario/ajustes','numeroAjuste','Editar','app-ajuste-form']
] as const)test('UX03D3 edición lista '+base,async({page})=>{
 test.setTimeout(120000);const a=await actor(1,'e2e_admin');try{
 const id=fixture(base+'/1/editar'),r=await leer(a,registro+'/'+id);expect(typeof r[campo]).toBe('string');await start(page);await ancho(page,1280);const writes=observar(page);await page.goto(base);
 const fila=page.locator(host).getByRole('row').filter({has:page.getByRole('cell',{name:String(r[campo]),exact:true})});
 await probar(page,base,fila.getByRole('button',{name:label,exact:true}),base+'/'+id+'/editar','editar',writes);
 await expect(page.locator(editor)).toBeVisible();expect(await leer(a,registro+'/'+id)).toEqual(r);
 }finally{await a.dispose();}
});
test('UX03D3 edición detalle orden de compra',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const base='/ordenes-compra',id=fixture(base+'/1/editar'),r=await leer(a,base+'/'+id);await start(page);const writes=observar(page);await page.goto(base);
 const fila=page.locator('app-ordenes-compra-shell').getByRole('row').filter({has:page.getByRole('cell',{name:String(r.numeroOrden),exact:true})});
 await fila.getByRole('button',{name:'Ver',exact:true}).click();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
 const editar=page.locator('app-ordenes-compra-shell').getByRole('button',{name:'Editar',exact:true}).last();
 await probar(page,base,editar,base+'/'+id+'/editar','editar',writes);expect(await leer(a,base+'/'+id)).toEqual(r);
 }finally{await a.dispose();}
});
test('UX03D3 configuración de existencia',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const base='/inventario/existencias',id=fixture(base+'/1/editar'),r=await leer(a,'/existencias-variante/'+id);
 await start(page);const writes=observar(page);await page.goto(base);
 const fila=page.locator('app-existencias-variante-list').getByRole('row').filter({has:page.getByRole('button',{name:'Ver existencia '+id,exact:true})});
 await probar(page,base,fila.getByRole('button',{name:'Configurar',exact:true}),base+'/'+id+'/editar','editar',writes);expect(await leer(a,'/existencias-variante/'+id)).toEqual(r);
 }finally{await a.dispose();}
});
test('UX03D3 edición de solicitud lista y detalle',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const base='/solicitudes-compra',alta=await post(a,base,{notas:'QA apertura de solicitud',detalles:[{productoId:fixture('/productos/1/editar'),cantidadSolicitada:1}]});
 const r=await leer(a,base+'/'+alta.id),destino=base+'?detalle='+alta.id+'&modo=editar';
 await start(page);const writes=observar(page);await page.goto(base);
 await probar(page,base,page.getByRole('button',{name:'Editar '+r.numeroSolicitud,exact:true}),destino,'editar',writes);
 const detalle=base+'?detalle='+alta.id;await page.goto(detalle);
 await probar(page,detalle,page.getByRole('button',{name:'Editar borrador',exact:true}),destino,'editar',writes);
 expect(await leer(a,base+'/'+alta.id)).toEqual(r);
 }finally{await a.dispose();}
});
test('UX03D3 producto abre variantes con descarte explícito',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const id=fixture('/productos/1/editar'),base='/productos/'+id,r=await leer(a,base);await start(page);const writes=observar(page);await page.goto(base+'/editar');
 const nombre=page.locator('app-producto-form [formcontrolname="nombre"]');await expect(nombre).toBeEditable();await nombre.fill('QA sin guardar');
 await probar(page,base+'/editar',page.getByRole('button',{name:'Administrar variantes',exact:true}),base+'/variantes','editar',writes,nombre,'QA sin guardar');expect(await leer(a,base)).toEqual(r);
 }finally{await a.dispose();}
});
test('UX03D3 variantes abre existencias y ajuste y vuelve al producto',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const id=fixture('/productos/1/editar'),base='/productos/'+id;
 const variantes=await data<{id:number;sku:string;activo:boolean}[]>(await a.get(base+'/variantes'),'variantes');const v=variantes.find(x=>x.activo);expect(v).toBeTruthy();
 await start(page);const writes=observar(page);
 for(const [nombre,ruta] of [['Configurar existencia física','/inventario/existencias/nueva'],['Nuevo ajuste físico','/inventario/ajustes/nuevo']]){
   await page.goto(base+'/variantes');const fila=page.getByRole('row').filter({has:page.getByRole('cell',{name:v!.sku,exact:true})});
   const boton=fila.getByTitle(nombre,{exact:true});await probar(page,base+'/variantes',boton,ruta+'?productoId='+id+'&productoVarianteId='+v!.id,'alta',writes);
 }
 await page.goto(base+'/variantes');await probar(page,base+'/variantes',page.getByRole('button',{name:'Volver al producto',exact:true}),base,'descarte',writes);
 expect(await data<unknown[]>(await a.get(base+'/variantes'),'relectura variantes')).toEqual(variantes);
 }finally{await a.dispose();}
});
