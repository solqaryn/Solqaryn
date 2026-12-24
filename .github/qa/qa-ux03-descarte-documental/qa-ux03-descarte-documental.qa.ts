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
 ['cotizaciones','nueva','app-cotizacion-form','observaciones',true],
 ['pedidos-venta','nuevo','app-pedido-venta-form','observaciones',true],
 ['facturas-proveedor','nueva','app-factura-proveedor-form','observaciones',true],
 ['devoluciones-proveedor','nueva','app-devolucion-proveedor-form','motivo',true],
 ['notas-credito-proveedor','nueva','app-nota-credito-proveedor-form','motivo',true],
 ['devoluciones-clientes','nueva','app-devolucion-cliente-form','observaciones',false],
 ['notas-credito-cliente','nueva','app-nota-credito-cliente-form','motivo',false],
 ['solicitudes-compra','?modo=nueva','app-solicitudes-compra-shell','notas',false]
] as const;
for(const [index,[nombre,alta,selector,campo,edita]] of casos.entries()){
 test('UX03D2B '+nombre+' descarte directo',async({page})=>{
  test.setTimeout(180000);const a=await actor(1,'e2e_admin');
  try{
   await start(page);
   const rutas=['/'+nombre+(alta.startsWith('?')?'':'/')+alta];if(edita)rutas.push('/'+nombre+'/'+fixture('/'+nombre+'/1/editar')+'/editar');
   let solicitud:Doc|undefined;
   if(nombre==='solicitudes-compra'){
     solicitud=await post(a,'/solicitudes-compra',{notas:'QA descarte documental',detalles:[{productoId:fixture('/productos/1/editar'),cantidadSolicitada:1}]});
     expect(solicitud.id).toBeGreaterThan(0);rutas.push('/solicitudes-compra?detalle='+solicitud.id+'&modo=editar');
   }
   const local=page.locator(selector),alerta=page.locator('app-alert-dialog');
   const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='5005'&&['POST','PATCH','PUT','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
   for(const [idx,ruta] of rutas.entries()){
    const width=[320,390,1280][(idx+index)%3];await page.setViewportSize({width,height:900});
    await page.goto(ruta);await expect(local).toBeVisible();
    const cancel=local.getByRole('button',{name:'Cancelar',exact:true});await expect(cancel).toBeEnabled();
    const valor=local.locator('input[formcontrolname="'+campo+'"],textarea[formcontrolname="'+campo+'"],input[name="'+campo+'"],textarea[name="'+campo+'"]').first();
    await expect(valor).toBeVisible();await expect(valor).toBeEditable();const editable=true;
    const previo=await valor.inputValue();const cambio=campo==='stockMinimo'?(previo==='7'?'8':'7'):'QA descarte directo';
    await valor.fill(cambio);
    expect(writes).toEqual([]);const previoWrites=writes.length;
    await cancel.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(alerta).toHaveCount(0);
    await expect(page).toHaveURL(u=>u.pathname+u.search===ruta);if(editable)await expect(valor).toHaveValue(cambio);
    await expect(cancel).toBeFocused();expect(writes.length).toBe(previoWrites);
    const cabecera=local.locator('button').filter({has:page.locator('mat-icon').filter({hasText:/^arrow_back$/})}).first();
    const volver=await cabecera.count()?cabecera:cancel;
    await expect(volver).toBeEnabled();await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await expect(alerta.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');await expect(alerta).toHaveCount(0);
    await expect(volver).toBeFocused();await expect(page).toHaveURL(u=>u.pathname+u.search===ruta);
    if(editable)await expect(valor).toHaveValue(cambio);expect(writes.length).toBe(previoWrites);
    await volver.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await page.waitForURL(u=>u.pathname==='/'+nombre&&!u.searchParams.has('modo'));
    expect(writes.length).toBe(previoWrites);
    if(editable&&(ruta.endsWith('/editar')||ruta.includes('modo=editar'))){
      await page.goto(ruta);await expect(valor).toHaveValue(previo!);await cancel.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();await page.waitForURL(u=>u.pathname==='/'+nombre&&!u.searchParams.has('modo'));
    }
    console.log('QA_UX03D2B_DESCARTE=PASS ruta='+ruta+' ancho='+width+' borrador='+editable);
   }
   if(solicitud){
     await page.goto('/solicitudes-compra?detalle='+solicitud.id);
     const volver=local.getByRole('button',{name:'Volver a solicitudes',exact:true});
     await expect(volver).toBeVisible();await volver.click();await page.waitForURL(u=>u.pathname==='/solicitudes-compra'&&!u.search);
     await expect(alerta).toHaveCount(0);expect(writes).toEqual([]);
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

type RegistroIdentidad=Doc & Record<string,unknown>;
async function leerIdentidad(a:APIRequestContext,ruta:string){return data<RegistroIdentidad>(await a.get(ruta,{maxRedirects:0}),'leer '+ruta);}
async function productoIdentidad(a:APIRequestContext,tag:string){
 const almacenId=fixture('/almacenes/1/editar'),color=await post(a,'/colores',{nombre:tag,codigoVisual:'#355C7D'}),sku=tag.toUpperCase()+'-SKU';
 const p=await data<Doc>(await a.post('/productos',{multipart:{Nombre:tag,Descripcion:'QA aislado',AlmacenInicialId:String(almacenId),Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1','Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100','Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'},maxRedirects:0}),'producto B');
 const variantes=await data<{id:number;sku:string;productoId:number;activo:boolean}[]>(await a.get('/productos/'+p.id+'/variantes'),'variantes B');
 const propia=variantes.filter(v=>v.sku===sku&&v.productoId===p.id&&v.activo);expect(propia).toHaveLength(1);
 return {productoId:p.id,productoVarianteId:propia[0].id,almacenId};
}
async function crearDocumentoProveedorB(a:APIRequestContext,nombre:string,tag:string){
 const p=await productoIdentidad(a,tag),proveedorId=fixture('/proveedores/1/editar');
 const orden=await post(a,'/ordenes-compra',{proveedorId,moneda:'HNL',observaciones:tag,fechaEsperadaUtc:new Date(Date.now()+7*86400000).toISOString(),detalles:[{productoId:p.productoId,productoVarianteId:p.productoVarianteId,cantidadOrdenada:4,precioUnitario:100,descuento:0,impuesto:0}]},tag+'-OC');
 await post(a,'/ordenes-compra/'+orden.id+'/enviar-aprobacion');await post(a,'/ordenes-compra/'+orden.id+'/aprobar');
 const oc=await data<{estado:number|string;detalles:{id:number}[]}>(await a.get('/ordenes-compra/'+orden.id),'orden B aprobada');
 expect([3,'Aprobada']).toContain(oc.estado);expect(oc.detalles).toHaveLength(1);const ordenCompraDetalleId=oc.detalles[0].id;
 const recepcion=await post(a,'/recepciones-compra',{ordenCompraId:orden.id,observaciones:tag,detalles:[{ordenCompraDetalleId,almacenId:p.almacenId,cantidadRecibida:4,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]},tag+'-RC');
 await post(a,'/recepciones-compra/'+recepcion.id+'/confirmar');
 const rc=await data<{estado:number|string;detalles:{id:number}[]}>(await a.get('/recepciones-compra/'+recepcion.id),'recepción B');
 expect([2,'Recibida']).toContain(rc.estado);expect(rc.detalles).toHaveLength(1);
 const factura=await post(a,'/facturas-proveedor',{proveedorId,ordenCompraId:orden.id,numeroFactura:tag,fechaEmisionUtc:new Date().toISOString(),moneda:'HNL',observaciones:tag,detalles:[{ordenCompraDetalleId,cantidadFacturada:4,precioUnitario:100,descuento:0,impuesto:0}]});
 if(nombre==='facturas-proveedor')return factura;
 expect([2,'Registrada']).toContain((await post(a,'/facturas-proveedor/'+factura.id+'/registrar')).estado);
 const devolucion=await post(a,'/devoluciones-proveedor',{recepcionCompraId:recepcion.id,facturaProveedorId:factura.id,motivo:tag,detalles:[{recepcionCompraDetalleId:rc.detalles[0].id,cantidad:1}]},tag+'-DEV');
 if(nombre==='devoluciones-proveedor')return devolucion;
 expect([2,'Confirmada']).toContain((await post(a,'/devoluciones-proveedor/'+devolucion.id+'/confirmar')).estado);
 return post(a,'/notas-credito-proveedor',{numeroNotaCredito:tag+'-NC',facturaProveedorId:factura.id,devolucionProveedorId:devolucion.id,fechaEmisionUtc:new Date().toISOString(),moneda:'HNL',motivo:tag,subtotalCredito:100,impuestoCredito:0,observaciones:tag});
}
for(const [index,[nombre,_alta,host,campo,edita]] of casos.entries()){
 if(!edita&&nombre!=='solicitudes-compra')continue;
 test('UX03D2B '+nombre+' identidad A B sin escritura',async({page})=>{
  test.setTimeout(180000);const a=await actor(1,'e2e_admin');
  try{
   const base='/'+nombre,tag='QA-ID-'+nombre.slice(0,8)+'-'+process.env.GITHUB_RUN_ID;
   let idA:number,idB:number;
   if(nombre==='solicitudes-compra'){
    const detalle=[{productoId:fixture('/productos/1/editar'),cantidadSolicitada:1}];
    idA=(await post(a,base,{notas:tag+' A',detalles:detalle})).id;
    idB=(await post(a,base,{notas:tag+' B',detalles:detalle})).id;
   }else{
    idA=fixture(base+'/1/editar');
    if(nombre==='cotizaciones'||nombre==='pedidos-venta'){
     const inicial=await leerIdentidad(a,base+'/'+idA);expect(inicial.detalles?.length).toBeGreaterThan(0);
     const q=await post(a,'/cotizaciones',{clienteId:inicial.clienteId,observaciones:tag,detalles:inicial.detalles!.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,cantidad:d.cantidad,precioUnitario:d.precioUnitario}))});
     if(nombre==='cotizaciones')idB=q.id;else{await post(a,'/cotizaciones/'+q.id+'/enviar');await post(a,'/cotizaciones/'+q.id+'/aceptar');idB=(await post(a,base,{cotizacionId:q.id,observaciones:tag},tag+'-PED')).id;}
    }else{idB=(await crearDocumentoProveedorB(a,nombre,tag)).id;}
   }
   expect(idA).not.toBe(idB);
   const registroA=await leerIdentidad(a,base+'/'+idA),registroB=await leerIdentidad(a,base+'/'+idB);
   const valorA=String(registroA[campo]??''),valorB=String(registroB[campo]??'');
   expect(valorA).not.toBe(valorB);
   const ruta=(id:number)=>nombre==='solicitudes-compra'?base+'?detalle='+id+'&modo=editar':base+'/'+id+'/editar';
   await start(page);await ancho(page,[320,390,1280][index%3]);await page.goto(ruta(idA));
   const local=page.locator(host),al=page.locator('app-alert-dialog'),valor=local.locator('[formcontrolname="'+campo+'"],[name="'+campo+'"]').first();
   await expect(valor).toBeEditable();await expect(valor).toHaveValue(valorA);
   const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&u.pathname.startsWith(base)&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+u.pathname);});
   await valor.fill('A sin guardar');await iniciarCambio(page,host,ruta(idB));
   await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
   await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);
   await expect(page).toHaveURL(u=>u.pathname+u.search===ruta(idA));await expect(valor).toHaveValue('A sin guardar');expect(writes).toEqual([]);
   await iniciarCambio(page,host,ruta(idB));await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
   await expect(page).toHaveURL(u=>u.pathname+u.search===ruta(idB));await expect(valor).toHaveValue(valorB);expect(writes).toEqual([]);
   expect(await leerIdentidad(a,base+'/'+idA)).toEqual(registroA);expect(await leerIdentidad(a,base+'/'+idB)).toEqual(registroB);
  }finally{await a.dispose();}
 });
}
