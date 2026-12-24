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

type RegistroFisico=Doc & {tipo?:number;almacenId?:number;almacenOrigenId?:number;almacenDestinoId?:number;ubicacionAlmacenId?:number;categoriaId?:number;esCiego?:boolean;observaciones?:string;detalles:{productoVarianteId:number;almacenId?:number;ubicacionAlmacenId?:number;cantidad?:number;cantidadReservada?:number;cantidadSolicitada?:number;ubicacionOrigenId?:number;ubicacionDestinoId?:number}[]};
const familias=[
 ['conteos','nuevo','/conteos-inventario','app-conteo-inventario-form','[name="observaciones"]'],
 ['reservas','nueva','/reservas-inventario','app-reserva-inventario-form','input[formcontrolname="cantidad"]'],
 ['transferencias','nueva','/transferencias-inventario','app-transferencia-form','[name="observaciones"]']
] as const;
for(const [i,[nombre,alta,endpoint,host,selector]] of familias.entries())test('UX03E identidad y descarte '+nombre,async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const base='/inventario/'+nombre,idA=fixture(base+'/1/editar'),rA=await data<RegistroFisico>(await a.get(endpoint+'/'+idA),'A');
  const tag='QA identidad '+nombre+' '+process.env.GITHUB_RUN_ID;
  let cuerpo:Record<string,unknown>;
  if(nombre==='conteos')cuerpo={tipo:rA.tipo,almacenId:rA.almacenId,ubicacionAlmacenId:rA.ubicacionAlmacenId,categoriaId:rA.categoriaId,esCiego:rA.esCiego,observaciones:tag,productoVarianteIds:rA.detalles.map(d=>d.productoVarianteId)};
  else if(nombre==='reservas')cuerpo={detalles:rA.detalles.map(d=>({productoVarianteId:d.productoVarianteId,almacenId:d.almacenId,ubicacionAlmacenId:d.ubicacionAlmacenId,cantidad:Number(d.cantidadReservada)+1}))};
  else cuerpo={almacenOrigenId:rA.almacenOrigenId,almacenDestinoId:rA.almacenDestinoId,observaciones:tag,detalles:rA.detalles.map(d=>({productoVarianteId:d.productoVarianteId,cantidadSolicitada:d.cantidadSolicitada,ubicacionOrigenId:d.ubicacionOrigenId,ubicacionDestinoId:d.ubicacionDestinoId}))};
  const b=await post(a,endpoint,cuerpo,'QA-ID-'+nombre+'-'+process.env.GITHUB_RUN_ID);expect(b.id).not.toBe(idA);
  const rB=await data<RegistroFisico>(await a.get(endpoint+'/'+b.id),'B');
  const valor=(r:RegistroFisico)=>nombre==='reservas'?String(r.detalles[0].cantidadReservada):r.observaciones??'';
  expect(valor(rA)).not.toBe(valor(rB));
  await start(page);await ancho(page,[320,390,1280][i]);const writes:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
  const local=page.locator(host),campo=local.locator(selector).first(),al=page.locator('app-alert-dialog');
  const modificar=nombre==='reservas'?'3':'QA sin guardar';
  const rutaA=base+'/'+idA+'/editar',rutaB=base+'/'+b.id+'/editar';
  for(const ruta of [base+'/'+alta,rutaA]){
   await page.goto(ruta);await expect(campo).toBeEditable();await campo.fill(modificar);
   const cancelar=local.getByRole('button',{name:'Cancelar',exact:true});await cancelar.click();
   await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
   await al.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(cancelar).toBeFocused();await expect(campo).toHaveValue(modificar);await expect(page).toHaveURL(u=>u.pathname===ruta);
   await cancelar.click();await expect(al.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused();await page.keyboard.press('Escape');await expect(al).toHaveCount(0);await expect(campo).toHaveValue(modificar);await expect(cancelar).toBeFocused();
   await cancelar.click();await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();await expect(page).toHaveURL(u=>u.pathname===base);expect(writes).toEqual([]);
  }
  await page.goto(rutaA);await expect(campo).toHaveValue(valor(rA));await campo.fill(modificar);
  await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
  await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(campo).toHaveValue(modificar);
  await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(campo).toHaveValue(valor(rB));expect(writes).toEqual([]);
  expect(await data<RegistroFisico>(await a.get(endpoint+'/'+idA),'A final')).toEqual(rA);expect(await data<RegistroFisico>(await a.get(endpoint+'/'+b.id),'B final')).toEqual(rB);
 }finally{await a.dispose();}
});
test('UX03E mantenimiento de variantes identidad A B',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const idA=fixture('/productos/1/editar'),b=await productoIdentidad(a,'QA-ID-VAR-'+process.env.GITHUB_RUN_ID),idB=b.productoId;
  expect(idA).not.toBe(idB);
  const va=await data<{id:number;sku:string;activo:boolean}[]>(await a.get('/productos/'+idA+'/variantes'),'variantes A'),vb=await data<{id:number;sku:string;activo:boolean}[]>(await a.get('/productos/'+idB+'/variantes'),'variantes B');
  expect(vb).toHaveLength(1);
  const host='app-producto-variantes',rutaA='/productos/'+idA+'/variantes',rutaB='/productos/'+idB+'/variantes';
  await start(page);await page.goto(rutaA);
  const al=page.locator('app-alert-dialog'),local=page.locator(host),campo=local.locator('[formcontrolname="sku"]');
  await expect(campo).toBeEditable();const previo=await campo.inputValue();await campo.fill('QA-SKU-NO-GUARDADO');
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
  await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
  await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(campo).toHaveValue('QA-SKU-NO-GUARDADO');
  await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(local.getByRole('cell',{name:vb[0].sku,exact:true})).toBeVisible();await expect(campo).toHaveValue(previo);expect(writes).toEqual([]);
  expect(await data<unknown[]>(await a.get('/productos/'+idA+'/variantes'),'A final')).toEqual(va);expect(await data<unknown[]>(await a.get('/productos/'+idB+'/variantes'),'B final')).toEqual(vb);
 }finally{await a.dispose();}
});

async function decision(page:Page,boton:Locator,titulo:string,eleccion:string){
 await expect(boton).toBeEnabled();await boton.click();const al=page.locator('app-alert-dialog');await expect(al.getByRole('heading',{name:titulo,exact:true})).toBeVisible();await al.getByRole('button',{name:eleccion,exact:true}).click();await expect(al).toHaveCount(0);
}
function escrituras(page:Page,base:string){
 const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&u.pathname.startsWith(base)&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+u.pathname);});return writes;
}
test('UX03E KPI subir indicador',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const path='/dashboard/kpis/configuracion';
 async function leer(){const r=await a.get(path);expect(r.ok()).toBe(true);return ((await r.json()) as {metricKey:string;orden:number}[]).sort((a,b)=>a.orden-b.orden);}
 const original=await leer();expect(original.length).toBeGreaterThan(1);
 await start(page);const settings=page.locator('details.dashboard-settings');await settings.locator('summary').click();await expect(settings.locator('.setting-item')).toHaveCount(original.length);
 const subir=settings.locator('.setting-item').nth(1).getByRole('button',{name:'Subir indicador',exact:true}),writes=escrituras(page,path);
 await decision(page,subir,'Confirmar cambios','Cancelar');expect(writes).toEqual([]);expect(await leer()).toEqual(original);
 const guardar=response(page,path,'PUT');await decision(page,subir,'Confirmar cambios','Guardar cambios');expect((await guardar).ok()).toBe(true);
 await expect(settings.getByText('Configuración guardada y verificada.',{exact:true})).toBeVisible();
 expect((await leer()).slice(0,2).map(x=>x.metricKey)).toEqual([original[1].metricKey,original[0].metricKey]);expect(writes).toEqual(['PUT '+path]);
 }finally{await a.dispose();}
});
test('UX03E centro icono cerrar formulario',async({page})=>{
 await start(page);await page.goto('/centros-costo');const host=page.locator('app-centros-costo'),nuevo=host.getByRole('button',{name:'Nuevo centro',exact:true}),form=host.getByRole('form',{name:'Formulario de centro de costo'}),nombre=form.locator('[formcontrolname="nombre"]'),writes=escrituras(page,'/centros-costo');
 await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await nombre.fill('QA cancelar desde icono');
 const cerrar=form.getByRole('button',{name:'Cerrar formulario',exact:true});
 await decision(page,cerrar,'Descartar cambios','Continuar editando');await expect(nombre).toHaveValue('QA cancelar desde icono');await expect(cerrar).toBeFocused();
 await decision(page,cerrar,'Descartar cambios','Descartar cambios');await expect(form).toHaveCount(0);expect(writes).toEqual([]);
});
test('UX03E cuenta bancaria descartar alta',async({page})=>{
 await start(page);await page.goto('/cuentas-bancarias');const host=page.locator('app-cuentas-bancarias'),nuevo=host.getByRole('button',{name:'Nueva Cuenta',exact:true}),form=host.locator('#formulario-cuenta'),nombre=form.getByLabel('Nombre de la cuenta',{exact:true}),writes=escrituras(page,'/cuentas-bancarias');
 await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await nombre.fill('QA sin cuenta');await form.getByLabel('Número de la cuenta',{exact:true}).fill('919191');
 const cancelar=host.getByRole('button',{name:'Cancelar',exact:true});
 await decision(page,cancelar,'Descartar cambios','Continuar editando');await expect(nombre).toHaveValue('QA sin cuenta');expect(writes).toEqual([]);
 await decision(page,cancelar,'Descartar cambios','Descartar cambios');await expect(form).toHaveCount(0);expect(writes).toEqual([]);
});
test('UX03E variante alta real sin stock',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');try{
 const tag='QA-E-'+process.env.GITHUB_RUN_ID,p=await productoIdentidad(a,tag),color=await post(a,'/colores',{nombre:tag+' color B',codigoVisual:'#445566'});
 const base='/productos/'+p.productoId,endpoint=base+'/variantes';
 const before=await data<{id:number;sku:string}[]>(await a.get(endpoint),'antes');expect(before).toHaveLength(1);
 await start(page);await page.goto(base+'/variantes');const host=page.locator('app-producto-variantes'),editor=host.locator('#editor-variante'),writes=escrituras(page,endpoint),sku=tag.toUpperCase()+'-B';
 await editor.locator('mat-select[formcontrolname="colorId"]').click();await page.getByRole('option',{name:tag+' color B',exact:true}).click();
 await editor.locator('[formcontrolname="sku"]').fill(sku);await editor.locator('[formcontrolname="cantidad"]').fill('0');await editor.locator('[formcontrolname="costo"]').fill('12');await editor.locator('[formcontrolname="precio"]').fill('22');
 const guardar=editor.getByRole('button',{name:'Guardar variante',exact:true});
 await decision(page,guardar,'Crear variante','Cancelar');expect(writes).toEqual([]);await expect(editor.locator('[formcontrolname="sku"]')).toHaveValue(sku);
 const postR=response(page,endpoint,'POST');await decision(page,guardar,'Crear variante','Guardar');const nueva=await data<{id:number;productoId:number;sku:string;cantidad:number;precio:number;colorId:number}>(await postR,'alta variante');
 expect(nueva).toMatchObject({productoId:p.productoId,sku,cantidad:0,precio:22,colorId:color.id});expect(nueva.id).not.toBe(before[0].id);
 await expect(host.getByRole('cell',{name:sku,exact:true})).toBeVisible();expect(writes).toEqual(['POST '+endpoint]);
 const after=await data<{id:number;sku:string}[]>(await a.get(endpoint),'relectura');expect(after.map(v=>v.id).sort()).toEqual([before[0].id,nueva.id].sort());expect(after.find(v=>v.id===nueva.id)).toMatchObject({sku});
 }finally{await a.dispose();}
});

test('UX03E descuento identidad A B sin escritura',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const base='/descuentos',idA=fixture(base+'/1/editar'),rA=await leerIdentidad(a,base+'/'+idA),tag='QA-ID-DES-'+process.env.GITHUB_RUN_ID;
 const alta=await post(a,base,{nombre:tag,codigoPromocional:tag,tipo:'Porcentaje',valor:1,acumulable:false});
 const idB=alta.id,rB=await leerIdentidad(a,base+'/'+idB);expect(idB).not.toBe(idA);
 await start(page);const host='app-descuento-form',rutaA=base+'/'+idA+'/editar',rutaB=base+'/'+idB+'/editar',campo=page.locator(host+' [formcontrolname="nombre"]'),al=page.locator('app-alert-dialog'),writes=escrituras(page,base);
 await page.goto(rutaA);await expect(campo).toHaveValue(String(rA.nombre));await campo.fill('QA sin guardar');
 await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
 await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);await expect(campo).toHaveValue('QA sin guardar');await expect(page).toHaveURL(u=>u.pathname===rutaA);
 await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
 await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(campo).toHaveValue(tag);expect(writes).toEqual([]);
 expect(await leerIdentidad(a,base+'/'+idA)).toEqual(rA);expect(await leerIdentidad(a,base+'/'+idB)).toEqual(rB);
 }finally{await a.dispose();}
});
test('UX03E trazabilidad apertura, identidad y descarte',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');try{
 const existenciaId=fixture('/inventario/existencias/1/editar'),e=await data<{productoVarianteId:number}>(await a.get('/existencias-variante/'+existenciaId),'existencia A');
 const b=await productoIdentidad(a,'QA-E-TRAZA-'+process.env.GITHUB_RUN_ID),idA=e.productoVarianteId,idB=b.productoVarianteId;
 const cfg=(id:number)=>'/trazabilidad-inventario/variantes/'+id+'/configuracion';
 type Config={productoVarianteId:number;controlaLote:boolean};
 const rA=await data<Config>(await a.get(cfg(idA)),'A'),rB=await data<Config>(await a.get(cfg(idB)),'B');
 await start(page);await page.goto('/inventario/existencias');
 const fila=page.getByRole('row').filter({has:page.getByRole('button',{name:'Ver existencia '+existenciaId,exact:true})}),abrir=fila.getByRole('button',{name:'Trazabilidad',exact:true}),writes=escrituras(page,'/trazabilidad-inventario');
 await decision(page,abrir,'Abrir edición','Volver');await expect(page).toHaveURL(u=>u.pathname==='/inventario/existencias');expect(writes).toEqual([]);
 await decision(page,abrir,'Abrir edición','Editar');const host='app-trazabilidad-variante-page',rutaA='/inventario/trazabilidad/'+idA,rutaB='/inventario/trazabilidad/'+idB,al=page.locator('app-alert-dialog'),lote=page.getByRole('checkbox',{name:'Controlar lote',exact:true});
 await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(lote).toBeEnabled();
 expect(await lote.isChecked()).toBe(rA.controlaLote);await lote.click();
 await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
 await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);expect(await lote.isChecked()).toBe(!rA.controlaLote);
 await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
 await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(lote).toBeEnabled();expect(await lote.isChecked()).toBe(rB.controlaLote);
 await lote.click();const actualizar=page.getByRole('button',{name:'Actualizar',exact:true});
 await decision(page,actualizar,'Descartar cambios','Continuar editando');expect(await lote.isChecked()).toBe(!rB.controlaLote);
 await decision(page,actualizar,'Descartar cambios','Descartar cambios');await expect(lote).toBeEnabled();expect(await lote.isChecked()).toBe(rB.controlaLote);
 await lote.click();const volver=page.getByRole('button',{name:'Existencias',exact:true});
 await decision(page,volver,'Descartar cambios','Continuar editando');expect(await lote.isChecked()).toBe(!rB.controlaLote);
 await decision(page,volver,'Descartar cambios','Descartar cambios');await expect(page).toHaveURL(u=>u.pathname==='/inventario/existencias');
 expect(writes).toEqual([]);expect(await data<Config>(await a.get(cfg(idA)),'A final')).toEqual(rA);expect(await data<Config>(await a.get(cfg(idB)),'B final')).toEqual(rB);
 }finally{await a.dispose();}
});

test('UX03E existencia alta desde estado vacío',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const tag='QA-EMPTY-'+process.env.GITHUB_RUN_ID,color=await post(a,'/colores',{nombre:tag,codigoVisual:'#445566'});
 const producto=await data<Doc>(await a.post('/productos',{multipart:{Nombre:tag,Descripcion:'QA sin existencias',Cantidad:'0',Costo:'10',Precio:'20',UmbralStockBajo:'1','Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':tag,'Variantes[0].Cantidad':'0','Variantes[0].Costo':'10','Variantes[0].Precio':'20','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'}}),'producto sin existencia');
 const variantes=await data<{id:number}[]>(await a.get('/productos/'+producto.id+'/variantes'),'variante');expect(variantes).toHaveLength(1);
 const listado=await data<{items:unknown[];totalCount:number}>(await a.get('/existencias-variante',{params:{productoVarianteId:variantes[0].id,page:1,pageSize:20}}),'existencias vacías');expect(listado.totalCount).toBe(0);
 await start(page);await page.goto('/inventario/existencias');
 await page.locator('input[name="productoVarianteId"]').fill(String(variantes[0].id));await page.getByRole('button',{name:'Aplicar',exact:true}).click();
 await expect(page.getByRole('heading',{name:'No se encontraron existencias',exact:true})).toBeVisible();
 const crear=page.getByRole('button',{name:'Crear existencia',exact:true}),writes=escrituras(page,'/existencias-variante');
 await decision(page,crear,'Abrir formulario de alta','Volver');await expect(page).toHaveURL(u=>u.pathname==='/inventario/existencias');
 await decision(page,crear,'Abrir formulario de alta','Abrir formulario');await expect(page).toHaveURL(u=>u.pathname==='/inventario/existencias/nueva');expect(writes).toEqual([]);
 }finally{await a.dispose();}
});
test('UX03E producto simple inicia ajuste con confirmación',async({page})=>{
 const a=await actor(1,'e2e_admin');try{
 const tag='QA-SIMPLE-'+process.env.GITHUB_RUN_ID,almacenId=fixture('/almacenes/1/editar');
 const p=await data<Doc>(await a.post('/productos',{multipart:{Nombre:tag,TipoInventario:'1',Cantidad:'5',Costo:'12',Precio:'25',UmbralStockBajo:'2',AlmacenInicialId:String(almacenId)}}),'producto simple');
 const prod=await data<{id:number;variantes:{id:number;esTecnica:boolean;activo:boolean}[]}>(await a.get('/productos/'+p.id),'simple');const variante=prod.variantes.find(v=>v.esTecnica&&v.activo);expect(variante).toBeTruthy();
 const origen='/productos/'+p.id;await start(page);await page.goto(origen);const boton=page.getByRole('button',{name:'Ajustar inventario',exact:true}),writes=escrituras(page,'/inventario/ajustes');
 await decision(page,boton,'Abrir formulario de alta','Volver');await expect(page).toHaveURL(u=>u.pathname===origen);expect(writes).toEqual([]);
 await decision(page,boton,'Abrir formulario de alta','Abrir formulario');
 await expect(page).toHaveURL(u=>u.pathname==='/inventario/ajustes/nuevo'&&u.searchParams.get('productoId')===String(p.id)&&u.searchParams.get('productoVarianteId')===String(variante!.id));expect(writes).toEqual([]);
 }finally{await a.dispose();}
});
