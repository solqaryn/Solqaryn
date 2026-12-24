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

type CompraBorrador={id:number;estado:string;proveedorId?:number;proveedorNombre:string;proveedorTelefono?:string;proveedorDocumento?:string;metodoPago:string;estadoPago:string;notas?:string;detalles:{productoId:number;productoVarianteId?:number;almacenId?:number;ubicacionAlmacenId?:number;cantidad:number;costoUnitario:number}[]};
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
test('UX03D identidad compra A B y escritura exclusiva B',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const idA=fixture('/compras/1/editar'),a=await data<CompraBorrador>(await apiCtx.get('/compras/'+idA),'borrador A');
  expect(a.estado).toBe('Borrador');expect(a.detalles.length).toBeGreaterThan(0);
  const notasB='QA identidad B '+process.env.GITHUB_RUN_ID;
  const creado=await data<{id:number}>(await apiCtx.post('/compras',{data:{proveedorId:a.proveedorId,proveedorNombre:a.proveedorNombre,proveedorTelefono:a.proveedorTelefono,proveedorDocumento:a.proveedorDocumento,
      metodoPago:a.metodoPago,estadoPago:'Pendiente',documentoReferencia:'QA-ID-'+process.env.GITHUB_RUN_ID,notas:notasB,detalles:a.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,almacenId:d.almacenId,ubicacionAlmacenId:d.ubicacionAlmacenId,cantidad:d.cantidad,costoUnitario:d.costoUnitario}))}}),'crear borrador B');
  const b=await data<CompraBorrador>(await apiCtx.get('/compras/'+creado.id),'leer borrador B');expect(b.id).not.toBe(idA);expect(b.estado).toBe('Borrador');
  await start(page);const al=page.locator('app-alert-dialog'),host='app-compra-form';
  const rutaA='/compras/'+idA+'/editar',rutaB='/compras/'+b.id+'/editar';
  await page.goto(rutaA);
  const notas=page.locator(host).locator('[formcontrolname="notas"]');
  await expect(notas).toHaveValue(a.notas??'');
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&u.pathname.startsWith('/compras')&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/compras/calcular')writes.push(r.method()+' '+u.pathname);});
  await notas.fill('A sin guardar');
  await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
  await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);
  await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(notas).toHaveValue('A sin guardar');expect(writes).toEqual([]);
  await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  expect(await resultadoCambio(page)).toBe(true);await expect(page).toHaveURL(u=>u.pathname===rutaB);
  await expect(notas).toHaveValue(notasB);expect(writes).toEqual([]);
  expect((await data<CompraBorrador>(await apiCtx.get('/compras/'+idA),'A sin escritura')).notas).toBe(a.notas);
  await notas.fill(notasB+' actualizado');
  const guardar=page.locator(host).getByRole('button',{name:'Guardar borrador',exact:true});await expect(guardar).toBeEnabled({timeout:20000});await guardar.click();
  const escritura=response(page,'/compras/'+b.id,'PUT');await al.getByRole('button',{name:'Guardar',exact:true}).click();expect((await escritura).ok()).toBe(true);
  await page.waitForURL(u=>u.pathname==='/compras/'+b.id);
  expect(writes).toEqual(['PUT /compras/'+b.id]);
  expect((await data<CompraBorrador>(await apiCtx.get('/compras/'+idA),'A final')).notas).toBe(a.notas);
  const cons=await data<CompraBorrador>(await apiCtx.get('/compras/'+b.id),'B final');expect(cons.notas).toBe(notasB+' actualizado');expect(cons.estado).toBe('Borrador');
 }finally{await apiCtx.dispose();}
});

type RegistroNombre={id:number;nombre:string};
const familias=[
 ['productos','app-producto-form'],['categorias','app-categoria-form'],['clientes','app-cliente-form'],
 ['sucursales','app-sucursal-form'],['tipo-clientes','app-tipo-cliente-form'],
 ['almacenes','app-almacen-form'],['ubicaciones-almacen','app-ubicacion-almacen-form'],['proveedores','app-proveedor-form']
] as const;
for(const [i,[familia,host]] of familias.entries())test('UX03D identidad '+familia+' cambio A B sin escritura',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const base='/'+familia,idA=fixture(base+'/1/editar'),a=await data<RegistroNombre>(await apiCtx.get(base+'/'+idA),'registro A');
  const tag='QA-ID-'+familia+'-'+process.env.GITHUB_RUN_ID;let creado:{id:number};
  if(familia==='productos'){
    const color=await data<{id:number}>(await apiCtx.post('/colores',{data:{nombre:tag,descripcion:'Fixture QA aislada',codigoVisual:'#355C7D',orden:92}}),'color sintético');
    creado=await data<{id:number}>(await apiCtx.post(base,{multipart:{
      Nombre:tag,Descripcion:'QA identidad',AlmacenInicialId:String(fixture('/almacenes/1/editar')),Cantidad:'0',Costo:'10',Precio:'18',UmbralStockBajo:'0',
      'Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':'ID-'+process.env.GITHUB_RUN_ID,'Variantes[0].Cantidad':'0','Variantes[0].Costo':'10','Variantes[0].Precio':'18','Variantes[0].UmbralStockBajo':'0','Variantes[0].Activo':'true'
    }}),'producto B sin stock');
  }else{
    const body=familia==='sucursales'?{nombre:tag,codigo:'ID-'+process.env.GITHUB_RUN_ID,direccion:'QA',zonaHoraria:'America/Tegucigalpa'}:
      familia==='tipo-clientes'?{nombre:tag,descripcion:'QA',colorHex:'#355C7D',activo:true,orden:92,esPredeterminado:false}:
      familia==='clientes'||familia==='proveedores'?{nombre:tag,correo:'qa-'+familia+'-'+process.env.GITHUB_RUN_ID+'@example.invalid'}:
      familia==='almacenes'?{nombre:tag,codigo:'ID-'+process.env.GITHUB_RUN_ID,sucursalId:fixture('/sucursales/1/editar'),tipo:'Bodega'}:
      familia==='ubicaciones-almacen'?{nombre:tag,codigo:'ID-'+process.env.GITHUB_RUN_ID,almacenId:fixture('/almacenes/1/editar'),tipo:'Estante'}:
      {nombre:tag,descripcion:'QA'};
    creado=await data<{id:number}>(await apiCtx.post(base,{data:body}),'registro B');
  }
  const b=await data<RegistroNombre>(await apiCtx.get(base+'/'+creado.id),'lectura B');expect(b.id).not.toBe(a.id);expect(b.nombre).toBe(tag);
  await start(page);await ancho(page,[320,390,1280][i%3]);
  const rutaA=base+'/'+a.id+'/editar',rutaB=base+'/'+b.id+'/editar',nombre=page.locator(host).locator('[formcontrolname="nombre"]'),al=page.locator('app-alert-dialog');
  await page.goto(rutaA);await expect(nombre).toHaveValue(a.nombre);
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname.startsWith(base))writes.push(r.method()+' '+u.pathname);});
  await nombre.fill('A sin guardar');
  await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
  await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);
  await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(nombre).toHaveValue('A sin guardar');expect(writes).toEqual([]);
  await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
  await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(nombre).toHaveValue(b.nombre);expect(writes).toEqual([]);
  expect((await data<RegistroNombre>(await apiCtx.get(base+'/'+a.id),'A final')).nombre).toBe(a.nombre);
  expect((await data<RegistroNombre>(await apiCtx.get(base+'/'+b.id),'B final')).nombre).toBe(b.nombre);
 }finally{await apiCtx.dispose();}
});

type VentaBorrador={id:number;estado:string;clienteId?:number;clienteNombre:string;metodoPago:string;notas?:string;envioExonerado?:boolean;motivoExoneracionEnvio?:string;detalles:{productoId:number;productoVarianteId?:number;almacenId?:number;ubicacionAlmacenId?:number;cantidad:number;precioUnitario:number}[]};
test('UX03D identidad ventas cambio A B sin escritura',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const idA=fixture('/ventas/1/editar'),a=await data<VentaBorrador>(await apiCtx.get('/ventas/'+idA),'venta A');expect(a.estado).toBe('Borrador');
  const tag='QA identidad venta '+process.env.GITHUB_RUN_ID;
  const creado=await data<{id:number}>(await apiCtx.post('/ventas',{data:{clienteId:a.clienteId,clienteNombre:a.clienteNombre,metodoPago:a.metodoPago,estadoPago:'Pendiente',notas:tag,
    envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',detalles:a.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId,almacenId:d.almacenId,ubicacionAlmacenId:d.ubicacionAlmacenId,cantidad:d.cantidad,precioUnitario:d.precioUnitario}))}}),'venta B');
  const b=await data<VentaBorrador>(await apiCtx.get('/ventas/'+creado.id),'leer B');expect(b.estado).toBe('Borrador');expect(b.id).not.toBe(a.id);
  await start(page);
  await probarCambioRegistro(page,'/ventas','app-venta-form','notas',a.id,b.id,a.notas??'',tag);
  expect(await data<VentaBorrador>(await apiCtx.get('/ventas/'+a.id),'A final')).toEqual(a);
  expect(await data<VentaBorrador>(await apiCtx.get('/ventas/'+b.id),'B final')).toEqual(b);
 }finally{await apiCtx.dispose();}
});

async function probarCambioRegistro(page:Page,base:string,host:string,campo:string,idA:number,idB:number,valorA:string,valorB:string){
 const rutaA=base+'/'+idA+'/editar',rutaB=base+'/'+idB+'/editar',valor=page.locator(host).locator('[formcontrolname="'+campo+'"]'),al=page.locator('app-alert-dialog');
 await page.goto(rutaA);await expect(valor).toBeEditable();await expect(valor).toHaveValue(valorA);
 const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&u.pathname.startsWith(base)&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&!(r.method()==='POST'&&(u.pathname===base+'/calcular'||(base==='/ventas'&&[base+'/'+idA+'/calcular',base+'/'+idB+'/calcular'].includes(u.pathname)))))writes.push(r.method()+' '+u.pathname);});
 await valor.fill('A sin guardar');
 await iniciarCambio(page,host,rutaB);await expect(al.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
 await al.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(await resultadoCambio(page)).toBe(false);
 await expect(page).toHaveURL(u=>u.pathname===rutaA);await expect(valor).toHaveValue('A sin guardar');expect(writes).toEqual([]);
 await iniciarCambio(page,host,rutaB);await al.getByRole('button',{name:'Descartar cambios',exact:true}).click();expect(await resultadoCambio(page)).toBe(true);
 await expect(page).toHaveURL(u=>u.pathname===rutaB);await expect(valor).toHaveValue(valorB);expect(writes).toEqual([]);
}
for(const [i,[familia,host,campo]] of [
 ['roles','app-rol-form','nombre'],['usuarios','app-usuario-form','nombreCompleto'],['impuestos','app-impuesto-form','nombre']
] .entries())test('UX03D identidad '+familia+' cambio A B sin escritura',async({page})=>{
 test.setTimeout(150000);const apiCtx=await actor(1,'e2e_admin');
 try{
  const base='/'+familia,tag='QA-ID-'+familia+'-'+process.env.GITHUB_RUN_ID;
  const rolId=familia==='usuarios'?(await data<{id:number}>(await apiCtx.post('/roles',{data:{nombre:tag+' perfil',descripcion:'QA aislado',esAdministrador:false}}),'rol sintético sin permisos')).id:undefined;
  async function crear(sufijo:string){
    const nombre=tag+' '+sufijo;
    const body=familia==='roles'?{nombre,descripcion:'QA aislado',esAdministrador:false}:
      familia==='usuarios'?{nombreUsuario:'qaidentidad'+sufijo.toLowerCase()+process.env.GITHUB_RUN_ID,nombreCompleto:nombre,password:'Qa!'+crypto.randomUUID()+'1a',rolId}:
      {nombre,codigo:'ID'+sufijo+process.env.GITHUB_RUN_ID,descripcion:'QA aislado',tipo:'Porcentaje',tasa:1,incluidoEnPrecio:false,seCalculaAntesDescuento:false,acumulativo:false,prioridad:91,requiereRetencion:false,
        productoIds:[fixture('/productos/1/editar')],categoriaIds:[],operaciones:['Compra'],clienteExentoIds:[],proveedorExentoIds:[]};
    return data<{id:number}>(await apiCtx.post(base,{data:body}), 'crear registro sintético '+sufijo);
  }
  const idA=(await crear('A')).id,idB=(await crear('B')).id;expect(idB).not.toBe(idA);
  const a=await data<Record<string,unknown>>(await apiCtx.get(base+'/'+idA),'lectura A'),b=await data<Record<string,unknown>>(await apiCtx.get(base+'/'+idB),'lectura B');
  expect(a[campo]).toBe(tag+' A');expect(b[campo]).toBe(tag+' B');
  await start(page);await ancho(page,[320,390,1280][i]);await probarCambioRegistro(page,base,host,campo,idA,idB,String(a[campo]),String(b[campo]));
  expect((await data<Record<string,unknown>>(await apiCtx.get(base+'/'+idA),'A final'))[campo]).toBe(tag+' A');
  expect((await data<Record<string,unknown>>(await apiCtx.get(base+'/'+idB),'B final'))[campo]).toBe(tag+' B');
 }finally{await apiCtx.dispose();}
});
