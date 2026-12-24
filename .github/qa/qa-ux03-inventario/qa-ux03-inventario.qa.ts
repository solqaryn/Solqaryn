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
async function decidir(p:Page,accion:Locator,path:string,method:'POST'|'PUT',campo?:Locator){
 let escrituras=0;const anterior=campo?await campo.inputValue():null;
 const observar=(r:import('@playwright/test').Request)=>{if(r.method()===method&&match(new URL(r.url()),path))escrituras++;};
 p.on('request',observar);
 const alerta=p.locator('app-alert-dialog'),titulo=method==='PUT'?'Confirmar cambios':'Confirmar creación';
 try {
  await expect(accion).toBeEnabled();await accion.click();
  await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(alerta).toHaveCount(0);await expect(accion).toBeEnabled();
  if(campo)await expect(campo).toHaveValue(anterior!);
  expect(escrituras).toBe(0);
  await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);const saved=response(p,path,method);
  await alerta.getByRole('button',{name:method==='PUT'?'Guardar cambios':'Crear',exact:true}).click();
  const res=await saved;expect(escrituras).toBe(1);return res;
 }finally{p.off('request',observar);}
}
type Producto={id:number;nombre:string};
type Variante={id:number;productoId:number;sku:string};
type Stock={id:number;productoVarianteId:number;almacenId:number;almacenCodigo:string;stockFisico:number;stockReservado:number;stockTransito:number;stockMinimo:number;stockMaximo:number|null;ubicacionAlmacenId:number|null};
type Almacen={id:number;codigo:string;nombre:string;activo:boolean};
type Ajuste={id:number;motivo:string;estado:string;detalles:{cantidadObjetivo:number;productoVarianteId:number;almacenId:number}[]};
async function crearProducto(a:APIRequestContext,tag:string){
 const color=await post(a,'/colores',{nombre:tag,codigoVisual:'#355C7D'});
 const sku=(tag+'-SKU').toUpperCase();
 const producto=await data<Producto>(await a.post('/productos',{multipart:{
  Nombre:tag,Descripcion:'Producto de prueba desechable',Cantidad:'0',Costo:'10',Precio:'20',UmbralStockBajo:'1',
  'Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'0',
  'Variantes[0].Costo':'10','Variantes[0].Precio':'20','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
 }}),'producto');
 const variantes=await data<Variante[]>(await a.get('/productos/'+producto.id+'/variantes'),'variantes');
 const v=variantes.filter(v=>v.productoId===producto.id&&v.sku===sku);expect(v).toHaveLength(1);return{producto,variante:v[0]};
}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}
test('UX03C4 existencia alta configuración y ajuste borrador',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const tag='QA-C4-ST-'+process.env.GITHUB_RUN_ID;
  const {producto,variante}=await crearProducto(a,tag);
  const almacenes=await data<Almacen[]>(await a.get('/almacenes/activos'),'almacenes');
  const prev=await data<{items:Stock[]}>(await a.get('/existencias-variante',{params:{page:1,pageSize:200,productoVarianteId:variante.id}}),'existencias');
  const almacen=almacenes.find(x=>x.activo&&!prev.items.some(e=>e.almacenId===x.id&&e.ubicacionAlmacenId==null));
  expect(almacen,'almacén con clave física libre').toBeTruthy();
  await start(page);
  await page.goto('/inventario/existencias/nueva?productoId='+producto.id+'&productoVarianteId='+variante.id);
  const host=page.locator('app-existencia-variante-form');
  await host.getByRole('combobox',{name:'Almacén',exact:true}).click();
  await page.getByRole('option',{name:almacen!.codigo+' · '+almacen!.nombre,exact:true}).click();
  const minimo=host.locator('input[name="stockMinimo"]');await minimo.fill('2');
  await host.locator('input[name="stockFisico"]').fill('2');
  await ancho(page,320);
  const creada=await data<Stock>(await decidir(page,host.getByRole('button',{name:'Crear existencia',exact:true}),'/existencias-variante','POST',minimo),'alta existencia');
  expect(creada).toEqual(expect.objectContaining({productoVarianteId:variante.id,almacenId:almacen!.id,stockMinimo:2,stockFisico:2}));
  const stockPath='/existencias-variante/'+creada.id;
  await page.waitForURL(u=>u.pathname==='/inventario/existencias');
  await page.goto('/inventario/existencias/'+creada.id+'/editar');
  await expect(minimo).toHaveValue('2');await minimo.fill('3');
  await ancho(page,390);
  await data<Stock>(await decidir(page,host.getByRole('button',{name:'Guardar configuración',exact:true}),stockPath+'/configuracion','PUT',minimo),'configuración existencia');
  await page.waitForURL(u=>u.pathname==='/inventario/existencias');
  expect(await data<Stock>(await a.get(stockPath),'lectura')).toEqual(expect.objectContaining({id:creada.id,stockMinimo:3,stockFisico:2,stockReservado:0,stockTransito:0}));
  await page.goto('/inventario/ajustes/nuevo?productoId='+producto.id+'&productoVarianteId='+variante.id);
  const ajuste=page.locator('app-ajuste-form'),motivo=ajuste.locator('input[formcontrolname="motivo"]');
  await motivo.fill(tag);
  await ajuste.locator('mat-select[formcontrolname="existenciaId"]').click();
  await page.getByRole('option').filter({hasText:almacen!.codigo}).filter({hasText:'Raíz / sin ubicación'}).click();
  await ajuste.locator('input[formcontrolname="cantidadObjetivo"]').fill('4');
  await ancho(page,1280);
  const guardado=await data<Ajuste>(await decidir(page,ajuste.getByRole('button',{name:'Guardar borrador',exact:true}),'/inventario/ajustes','POST',motivo),'borrador');
  await page.waitForURL(u=>u.pathname==='/inventario/ajustes');
  await page.goto('/inventario/ajustes/'+guardado.id+'/editar');await expect(motivo).toHaveValue(tag);
  await motivo.fill(tag+'-EDIT');await ajuste.locator('input[formcontrolname="cantidadObjetivo"]').fill('3');
  await data<Ajuste>(await decidir(page,ajuste.getByRole('button',{name:'Guardar borrador',exact:true}),'/inventario/ajustes/'+guardado.id,'PUT',motivo),'edición');
  const persistido=await data<Ajuste>(await a.get('/inventario/ajustes/'+guardado.id),'relectura ajuste');
  expect(persistido).toEqual(expect.objectContaining({id:guardado.id,motivo:tag+'-EDIT',estado:'Borrador'}));
  expect(persistido.detalles).toEqual([expect.objectContaining({cantidadObjetivo:3,productoVarianteId:variante.id,almacenId:almacen!.id})]);
  expect((await data<Stock>(await a.get(stockPath),'stock')).stockFisico).toBe(2);
  // La aceptación de una alerta no sustituye las reglas de negocio del servidor.
  const config='/trazabilidad-inventario/variantes/'+variante.id+'/configuracion';
  const anterior=await data(await a.get(config),'política anterior');
  expect(anterior).toEqual(expect.objectContaining({controlaLote:false,controlaNumeroSerie:false}));
  await page.goto('/inventario/trazabilidad/'+variante.id);
  const traza=page.locator('app-trazabilidad-variante-panel');
  await traza.getByRole('checkbox',{name:'Controlar lote',exact:true}).check();
  const rechazada=await decidir(page,traza.getByRole('button',{name:'Guardar política',exact:true}),config,'PUT');
  expect([400,409,422]).toContain(rechazada.status());
  expect(await data(await a.get(config),'política intacta')).toEqual(anterior);
  expect((await data<Stock>(await a.get(stockPath),'stock intacto')).stockFisico).toBe(2);
 }finally{await a.dispose();}
});
test('UX03C4 política lote serie y relectura independiente',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const tag='QA-C4-TR-'+process.env.GITHUB_RUN_ID;
  const {variante}=await crearProducto(a,tag);
  const base='/trazabilidad-inventario',config=base+'/variantes/'+variante.id+'/configuracion';
  await start(page);await page.goto('/inventario/trazabilidad/'+variante.id);
  const host=page.locator('app-trazabilidad-variante-panel');
  await host.getByRole('checkbox',{name:'Controlar lote',exact:true}).check();
  await host.getByRole('checkbox',{name:'Controlar número de serie',exact:true}).check();
  await ancho(page,320);
  await data(await decidir(page,host.getByRole('button',{name:'Guardar política',exact:true}),config,'PUT'),'política');
  expect(await data(await a.get(config),'relectura política')).toEqual(expect.objectContaining({productoVarianteId:variante.id,controlaLote:true,controlaNumeroSerie:true}));
  const codigo=host.locator('input[name="nuevoLoteCodigo"]');
  await codigo.fill(tag);await ancho(page,390);
  const lote=await data<{id:number;codigo:string;productoVarianteId:number}>(await decidir(page,host.getByRole('button',{name:'Registrar lote',exact:true}),base+'/lotes','POST',codigo),'lote');
  expect(lote).toEqual(expect.objectContaining({codigo:tag.toUpperCase(),productoVarianteId:variante.id}));
  const serie=host.locator('input[name="nuevaSerieNumero"]');await serie.fill(tag+'-S');
  await host.locator('mat-select[name="nuevaSerieLoteId"]').click();await page.getByRole('option',{name:lote.codigo,exact:true}).click();
  await ancho(page,1280);
  const unidad=await data<{id:number;numeroSerie:string;productoVarianteId:number;loteInventarioId:number}>(await decidir(page,host.getByRole('button',{name:'Registrar serie',exact:true}),base+'/series','POST',serie),'serie');
  expect(unidad).toEqual(expect.objectContaining({numeroSerie:(tag+'-S').toUpperCase(),productoVarianteId:variante.id,loteInventarioId:lote.id}));
  const params={page:1,pageSize:100,productoVarianteId:variante.id};
  const lotes=await data<{items:unknown[]}>(await a.get(base+'/lotes',{params}),'lotes persistidos');
  const series=await data<{items:unknown[]}>(await a.get(base+'/series',{params}),'series persistidas');
  expect(lotes.items).toEqual([expect.objectContaining({id:lote.id})]);expect(series.items).toEqual([expect.objectContaining({id:unidad.id,loteInventarioId:lote.id})]);
 }finally{await a.dispose();}
});
