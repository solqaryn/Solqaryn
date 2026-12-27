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
test('UX04J exportación CSV autorizada y sin fórmulas ni datos ajenos',async({page,browser})=>{
 test.setTimeout(150000);const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin'),lector=await actor(1,QA_CLOSURE_READER);
 const readerContext=await browser.newContext({baseURL:front});const tag='UX04J-'+process.env.GITHUB_RUN_ID;
 try{
  const perms=async(c:APIRequestContext,id:number)=>data<{permisos:string[]}>(await c.get('/permisos/mis-permisos/empresa/'+id,{maxRedirects:0}),'permisos efectivos');
  expect((await perms(a,1)).permisos).toContain('Clientes:Exportar');
  expect((await perms(lector,1)).permisos).toContain('Clientes:Ver');
  expect((await perms(lector,1)).permisos).not.toContain('Clientes:Exportar');
  const ownName='=1+1 '+tag,foreignName='@OTRA '+tag;
  const catalogo=await data<{items:{id:number;isoAlfa2:string;prefijo:string;revision:number}[]}>(await a.get('/geografia/telefonia/vigentes?pagina=1&tamano=50&buscar=Honduras',{maxRedirects:0}),'catálogo telefónico vigente');
  const regla=catalogo.items.filter(r=>r.isoAlfa2==='HN'&&r.prefijo==='504');expect(regla).toHaveLength(1);
  const own=await data<{id:number;nombre:string;telefonoE164:string}>(await a.post('/clientes',{data:{nombre:ownName,telefono:'+50499999999',telefonoEntrada:{reglaId:regla[0].id,revision:regla[0].revision,valor:'+50499999999'},correo:'qa@example.invalid'},maxRedirects:0}),'cliente propio');
  expect(own.telefonoE164).toBe('+50499999999');
  // La empresa descartable B debe tener su propia clasificación válida; no
  // tomar la de la empresa A ni relajar el contrato de clientes.
  const tipoB=await data<{id:number;activo:boolean;esPredeterminado:boolean}>(await b.post('/tipo-clientes',{data:{nombre:'Clasificacion '+tag,colorHex:'#336699',activo:true,orden:99,esPredeterminado:true},maxRedirects:0}),'clasificación B');
  expect(tipoB.id).toBeGreaterThan(0);expect(tipoB.activo).toBe(true);expect(tipoB.esPredeterminado).toBe(true);
  expect([403,404]).toContain((await a.get('/tipo-clientes/'+tipoB.id,{maxRedirects:0})).status());
  const foreign=await data<{id:number;nombre:string;tipoClienteId:number}>(await b.post('/clientes',{data:{nombre:foreignName,correo:'otro@example.invalid',tipoClienteId:tipoB.id},maxRedirects:0}),'cliente ajeno');expect(foreign.tipoClienteId).toBe(tipoB.id);
  expect(own.nombre).toBe(ownName);expect(foreign.nombre).toBe(foreignName);expect(own.id).not.toBe(foreign.id);
  const downloads:string[]=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
  await start(page);await page.goto('/clientes');await ancho(page,390);
  const host=page.locator('app-clientes-list');await expect(host.getByRole('row').filter({hasText:ownName})).toHaveCount(1);
  const filter=host.getByRole('textbox').first();await filter.fill(tag);await expect.poll(()=>host.getByText(ownName,{exact:true}).count()).toBe(1);
  const exportar=host.getByRole('button',{name:'Exportar CSV',exact:true});
  await expect(exportar).toBeEnabled();await exportar.click();
  const dialog=page.locator('app-alert-dialog');await expect(dialog.getByRole('heading',{name:'Confirmar exportación de clientes',exact:true})).toBeVisible();
  expect(downloads).toEqual([]);await dialog.getByRole('button',{name:'Volver',exact:true}).click();await expect(dialog).toHaveCount(0);expect(downloads).toEqual([]);
  await exportar.click();await expect(dialog.getByRole('heading',{name:'Confirmar exportación de clientes',exact:true})).toBeVisible();
  const download=page.waitForEvent('download'), permisoVigente=response(page,'/permisos/mis-permisos/empresa/1','GET');await dialog.getByRole('button',{name:'Exportar CSV',exact:true}).click();
  expect((await data<{permisos:string[]}>(await permisoVigente,'permiso explícito posterior a confirmación')).permisos).toContain('Clientes:Exportar');
  const csv=await textoDescarga(await download);
  expect(csv).toContain('"\''+ownName+'"');expect(csv).not.toContain(foreignName);expect(csv).not.toContain('otro@example.invalid');expect(downloads).toHaveLength(1);
  // Una persona habilitada para leer pero no exportar no puede descargar el CSV.
  const rp=await readerContext.newPage();const ajenos:string[]=[];rp.on('download',d=>ajenos.push(d.suggestedFilename()));
  await start(rp,QA_CLOSURE_READER);await rp.goto('/clientes');await expect(rp.getByRole('button',{name:'Exportar CSV',exact:true})).toBeDisabled();expect(ajenos).toEqual([]);
 }finally{await Promise.all([a.dispose(),b.dispose(),lector.dispose(),readerContext.close()]);}
});
