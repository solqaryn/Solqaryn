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
type Producto={id:number;nombre:string};
type Variante={id:number;productoId:number;sku:string};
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
test('UX03C4B variante edición descarte guardado y cierre',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const {producto,variante}=await crearProducto(a,'QA-C4B-'+process.env.GITHUB_RUN_ID);
  await start(page);await page.goto('/productos');
  const filtrada=page.waitForResponse(r=>match(new URL(r.url()),'/productos')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('search')===producto.nombre);
  await page.getByLabel('Buscar productos',{exact:true}).fill(producto.nombre);
  const resultados=await data<{items:Producto[]}>(await filtrada,'búsqueda verificada');
  expect(resultados.items.map(x=>x.id)).toEqual([producto.id]);
  const abrir=page.getByRole('button',{name:'Administrar variantes de '+producto.nombre,exact:true});
  await expect(abrir).toBeEnabled();await abrir.click();
  const alerta=page.locator('app-alert-dialog');
  await expect(alerta.getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Editar',exact:true}).click();
  const host=page.locator('app-producto-variantes'),editor=host.locator('#editor-variante');
  await expect(host).toBeVisible();
  const editar=host.getByRole('row').filter({has:page.getByText(variante.sku,{exact:true})}).getByTitle('Editar metadatos',{exact:true});
  const precio=editor.locator('input[formcontrolname="precio"]'),cancelar=editor.getByRole('button',{name:'Cancelar',exact:true});
  const endpoint='/productos/'+producto.id+'/variantes/'+variante.id;
  const writes:string[]=[];page.on('request',r=>{if(match(new URL(r.url()),endpoint)&&['PUT','POST','DELETE','PATCH'].includes(r.method()))writes.push(r.method());});
  async function entrar(aceptar:boolean){
   await expect(editar).toBeEnabled();await editar.click();
   await expect(alerta.getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
   await alerta.getByRole('button',{name:aceptar?'Editar':'Volver',exact:true}).click();
   await expect(alerta).toHaveCount(0);
  }
  for(const width of [320,390,1280]){
   await ancho(page,width);
   await entrar(false);
   await expect(editor.getByRole('heading',{name:'Nueva variante',exact:true})).toBeVisible();
   await entrar(true);await expect(precio).toHaveValue('20');await precio.fill('29');
   await cancelar.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
   await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();
   await expect(precio).toHaveValue('29');expect(writes).toEqual([]);
   await cancelar.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
   await expect(editor.getByRole('heading',{name:'Nueva variante',exact:true})).toBeVisible();
   expect(writes).toEqual([]);
  }
  await entrar(true);await precio.fill('31');
  const guardar=editor.getByRole('button',{name:'Guardar variante',exact:true});
  await guardar.click();await expect(alerta.getByRole('heading',{name:'Guardar cambios de variante',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();expect(writes).toEqual([]);await expect(precio).toHaveValue('31');
  await guardar.click();const saved=response(page,endpoint,'PUT');
  await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
  expect(await data(await saved,'actualización')).toEqual(expect.objectContaining({id:variante.id,productoId:producto.id,precio:31,cantidad:0}));
  await expect(editor.getByRole('heading',{name:'Nueva variante',exact:true})).toBeVisible();
  await entrar(true);await expect(precio).toHaveValue('31');await precio.fill('37');
  const cerrar=host.getByRole('button',{name:'Cerrar',exact:true});
  await cerrar.click();await expect(alerta.getByRole('heading',{name:'Cerrar edición',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(precio).toHaveValue('37');
  await cerrar.click();await alerta.getByRole('button',{name:'Cerrar edición',exact:true}).click();
  await expect(host).toHaveCount(0);expect(writes).toEqual(['PUT']);
  expect(await data(await a.get('/productos/'+producto.id+'/variantes'),'relectura')).toEqual([expect.objectContaining({id:variante.id,precio:31,cantidad:0})]);
 }finally{await a.dispose();}
});
