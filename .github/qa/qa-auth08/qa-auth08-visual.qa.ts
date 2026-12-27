import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { QA_CLOSURE_READER } from './qa-closure-reader';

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


async function start(p:Page, requested?:string){
 const user=requested??process.env.PHASE7_BROWSER_ADMIN_USERNAME;
 if(!user || user===process.env.PHASE7_ADMIN_USERNAME || user===process.env.SeedAdmin__Username)throw Error('Identidad empresarial de navegador requerida');
 await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const signed=p.waitForResponse(r=>match(new URL(r.url()),'/auth/login')&&r.request().method()==='POST',{timeout:45000});
 await p.locator('button[type="submit"]').click();
 const login=await data<{empresaEntradaId:number;token:string}>(await signed,'acceso empresarial directo');
 expect(login.empresaEntradaId).toBe(1);
 expect(login.token).toBeTruthy();
 await p.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await expect(p.locator('app-tenant-selector')).toHaveCount(0);
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}


async function textoDescarga(d:{createReadStream():Promise<NodeJS.ReadableStream|null>}){
 const stream=await d.createReadStream();expect(stream).toBeTruthy();const chunks:Buffer[]=[];
 for await(const data of stream!)chunks.push(Buffer.isBuffer(data)?data:Buffer.from(data));
 return Buffer.concat(chunks).toString('utf8');
}

// UI exercise uses the actual compiled admin and authenticated fixture. Only
// the listed rows and the mutation response are isolated; security and actual
// MySQL writes are separately proven by AUTH08 directed backend tests.
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const label='Desbloquear intentos de acceso';
const synthetic={id:999999,nombreUsuario:'qa-auth08-visual',nombreCompleto:'QA AUTH08 visual',rol:'Operador',rolId:999999,activo:true,bloqueado:false,fechaCreacion:'2026-12-26T00:00:00Z'};
async function verificar(page:Page,scope:'empresa'|'cliente'|'plataforma',fila:Locator) {
 let writes=0;
 const path='/seguridad/desbloqueo/'+scope+'/'+synthetic.id;
 await page.route(u=>match(u,path),async r=>{
   expect(r.request().method()).toBe('POST');
   writes++;await r.fulfill({json:{success:true,data:true,message:'Bloqueo temporal retirado.'}});
 });
 const boton=fila.getByRole('button',{name:label,exact:true});
 for(const w of widths){await ancho(page,w);await expect(boton).toBeVisible();await expect(boton).toBeEnabled();}
 await page.setViewportSize({width:390,height:900});
 await boton.click();const dialog=page.locator('app-alert-dialog');
 await expect(dialog).toBeVisible();expect(writes).toBe(0);
 await dialog.getByRole('button',{name:/^(Cancelar|Volver|Continuar editando)$/}).click();await expect(dialog).toHaveCount(0);expect(writes).toBe(0);
 await boton.click();await expect(dialog).toBeVisible();
 const aceptar=dialog.getByRole('button',{name:scope==='plataforma'?'Guardar cambios':'Desbloquear intentos',exact:true});
 await aceptar.focus();await page.keyboard.press('Enter');await expect.poll(()=>writes).toBe(1);
}
test('AUTH08 interfaz empresa',async({page})=>{
 test.setTimeout(150000);
 await start(page);await page.route(u=>match(u,'/usuarios/paginado'),async r=>{
  const upstream=await r.fetch(),j=await upstream.json();
  if(upstream.ok()&&j.success){j.data.items=[synthetic];j.data.totalCount=1;j.data.totalPages=1;}
  await r.fulfill({response:upstream,json:j});
 });
 await page.goto('/usuarios');const fila=page.getByRole('row').filter({hasText:synthetic.nombreCompleto});
 await expect(fila).toHaveCount(1);await verificar(page,'empresa',fila);
});
test('AUTH08 interfaz cliente',async({page})=>{
 test.setTimeout(150000);
 await start(page);
 await page.route(u=>match(u,'/clientes'),async r=>{
  if(r.request().method()!=='GET'){await r.continue();return;}
  const upstream=await r.fetch(),j=await upstream.json();
  if(upstream.ok()&&j.success&&Array.isArray(j.data)){j.data=[{id:synthetic.id,nombre:synthetic.nombreCompleto,activo:true,totalVentas:0,totalVendido:0}];}
  await r.fulfill({response:upstream,json:j});
 });
 await page.goto('/clientes');const fila=page.getByRole('row').filter({hasText:synthetic.nombreCompleto});
 await expect(fila).toHaveCount(1);await verificar(page,'cliente',fila);
});
test('AUTH08 interfaz plataforma',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.SeedAdmin__Username!);
 await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.route(u=>match(u,'/usuarios/plataforma'),async r=>{
  const upstream=await r.fetch(),j=await upstream.json();if(upstream.ok()&&j.success&&Array.isArray(j.data))j.data=[synthetic];
  await r.fulfill({response:upstream,json:j});
 });
 await page.goto('/plataforma');await page.getByRole('button',{name:'Usuarios',exact:true}).click();
 const fila=page.getByRole('row').filter({hasText:synthetic.nombreCompleto});await expect(fila).toHaveCount(1);await verificar(page,'plataforma',fila);
});
