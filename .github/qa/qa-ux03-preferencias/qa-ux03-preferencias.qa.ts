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
type Preferencia={metricKey:string;orden:number;habilitado:boolean;etiquetaVisible?:string|null};
async function lectura<T>(a:APIRequestContext,path:string):Promise<T>{
 const r=await a.get(path,{maxRedirects:0});expect(r.ok()).toBe(true);return r.json() as Promise<T>;
}
test('UX03C5A configuración personal indicadores con confirmación',async({page})=>{
 test.setTimeout(150000);const a=await actor(1,'e2e_admin');
 try{
  const path='/dashboard/kpis/configuracion',original=(await lectura<Preferencia[]>(a,path)).sort((x,y)=>x.orden-y.orden);
  expect(original.length).toBeGreaterThan(1);
  await start(page);const settings=page.locator('details.dashboard-settings');
  await settings.locator('summary').click();
  const primero=settings.locator('.setting-item').first(),checkbox=primero.getByRole('checkbox');
  await expect(checkbox).toBeEnabled();let writes=0;page.on('request',r=>{if(match(new URL(r.url()),path)&&r.method()==='PUT')writes++;});
  const alerta=page.locator('app-alert-dialog');
  for(const width of [320,390,1280]){
   await ancho(page,width);
   await checkbox.click();await expect(alerta.getByRole('heading',{name:'Confirmar cambios',exact:true})).toBeVisible();
   expect(writes).toBe(0);await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
   await expect(alerta).toHaveCount(0);await expect(checkbox).toBeEnabled();
   expect(await checkbox.isChecked()).toBe(original[0].habilitado);
   await primero.getByRole('button',{name:'Bajar indicador',exact:true}).click();
   await expect(alerta.getByRole('heading',{name:'Confirmar cambios',exact:true})).toBeVisible();
   await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();expect(writes).toBe(0);
  }
  await checkbox.click();const guardar=response(page,path,'PUT');
  await alerta.getByRole('button',{name:'Guardar cambios',exact:true}).click();expect((await guardar).ok()).toBe(true);
  await expect(settings.getByText('Configuración guardada y verificada.',{exact:true})).toBeVisible();expect(writes).toBe(1);
  const actual=(await lectura<Preferencia[]>(a,path)).sort((x,y)=>x.orden-y.orden);
  expect(actual[0]).toMatchObject({metricKey:original[0].metricKey,habilitado:!original[0].habilitado});
  await expect(checkbox).toBeEnabled();
  await primero.getByRole('button',{name:'Bajar indicador',exact:true}).click();const orden=response(page,path,'PUT');
  await alerta.getByRole('button',{name:'Guardar cambios',exact:true}).click();expect((await orden).ok()).toBe(true);
  await expect(settings.getByText('Configuración guardada y verificada.',{exact:true})).toBeVisible();expect(writes).toBe(2);
  const reordenada=(await lectura<Preferencia[]>(a,path)).sort((x,y)=>x.orden-y.orden);
  expect(reordenada.slice(0,2).map(x=>x.metricKey)).toEqual([original[1].metricKey,original[0].metricKey]);
  await page.reload();await settings.locator('summary').click();await expect(settings.locator('.setting-item')).toHaveCount(original.length);
 }finally{await a.dispose();}
});
type Tarifa={id:number;nombre:string;monto:number;activo:boolean;esPredeterminado:boolean};
test('UX03C5A tarifa alta edición descarte y persistencia',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const path='/costos-envio',tag='QA-C5A-'+process.env.GITHUB_RUN_ID;
  await start(page);await page.goto('/costos-envio');
  const host=page.locator('app-costos-envio'),nuevo=host.getByRole('button',{name:'Nueva tarifa',exact:true});
  const alerta=page.locator('app-alert-dialog'),form=page.locator('form.app-dialog-layout').filter({has:page.getByRole('heading',{name:/costo de envío/})});
  const nombre=form.locator('input[name="nombre"]'),monto=form.locator('input[name="monto"]');
  let writes=0;page.on('request',r=>{const u=new URL(r.url());if(u.port==='5005'&&u.pathname.startsWith(path)&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes++;});
  await expect(nuevo).toBeEnabled();await ancho(page,320);await nuevo.click();
  await expect(alerta.getByRole('heading',{name:'Abrir formulario de alta',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Volver',exact:true}).click();await expect(form).toHaveCount(0);
  await nuevo.click();await alerta.getByRole('button',{name:'Abrir formulario',exact:true}).click();
  await expect(form).toBeVisible();await nombre.fill(tag);await monto.fill('12.50');
  await form.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Continuar editando',exact:true}).click();
  await expect(nombre).toHaveValue(tag);expect(writes).toBe(0);
  await form.getByRole('button',{name:'Crear',exact:true}).click();
  await expect(alerta.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(nombre).toHaveValue(tag);expect(writes).toBe(0);
  await form.getByRole('button',{name:'Crear',exact:true}).click();const saved=response(page,path,'POST');
  await alerta.getByRole('button',{name:'Crear',exact:true}).click();const tarifa=await data<Tarifa>(await saved,'alta tarifa');
  expect(tarifa).toMatchObject({nombre:tag,monto:12.5,esPredeterminado:false});
  await expect(form).toHaveCount(0);await ancho(page,390);
  const row=host.getByRole('row').filter({hasText:tag});const editar=row.getByRole('button',{name:'Editar costo de envío',exact:true});
  await expect(editar).toBeEnabled();await editar.click();
  await expect(alerta.getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Volver',exact:true}).click();await expect(form).toHaveCount(0);
  await editar.click();await alerta.getByRole('button',{name:'Editar',exact:true}).click();await expect(nombre).toHaveValue(tag);
  await monto.fill('14.25');await form.getByRole('button',{name:'Actualizar',exact:true}).click();
  await expect(alerta.getByRole('heading',{name:'Confirmar cambios',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(monto).toHaveValue('14.25');expect(writes).toBe(1);
  await form.getByRole('button',{name:'Actualizar',exact:true}).click();const changed=response(page,path+'/'+tarifa.id,'PUT');
  await alerta.getByRole('button',{name:'Guardar cambios',exact:true}).click();expect((await changed).ok()).toBe(true);
  await expect(form).toHaveCount(0);expect(writes).toBe(2);
  expect(await data<Tarifa>(await a.get(path+'/'+tarifa.id),'tarifa persistida')).toMatchObject({id:tarifa.id,nombre:tag,monto:14.25});
  await ancho(page,1280);await editar.click();await alerta.getByRole('button',{name:'Editar',exact:true}).click();await monto.fill('15');
  await form.getByRole('button',{name:'Cancelar',exact:true}).click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await expect(form).toHaveCount(0);expect(writes).toBe(2);
  expect(await data<Tarifa>(await a.get(path+'/'+tarifa.id),'sin modificación por descarte')).toMatchObject({monto:14.25});
 }finally{await a.dispose();}
});
