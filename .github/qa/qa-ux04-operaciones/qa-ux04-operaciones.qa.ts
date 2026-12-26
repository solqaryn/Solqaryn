import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ensureSeedAdminTenantMembershipForCi } from './tenant-bootstrap';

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
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD,accesoDirecto:false},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}


function pending(page:Page,path:string){return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),path),{timeout:45000});}
async function login(page:Page,user:string,empresa?:number){
 await page.goto('/login',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 const tenantReply=empresa ? pending(page,'/tenant-context/'+empresa) : null;
 const permissionReply=empresa ? pending(page,'/permisos/mis-permisos/empresa/'+empresa) : null;
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login');
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 if(empresa && tenantReply && permissionReply){
   const tenantResponse=await tenantReply;
   expect((await tenantResponse.request().allHeaders()).authorization?.startsWith('Bearer ')).toBe(true);
   const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant');
   expect(tenant.empresaId).toBe(empresa);expect(tenant.usuarioId).toBeGreaterThan(0);expect(tenant.rolId).toBeGreaterThan(0);expect(tenant.esAdministrador).toBe(true);
   const permsResponse=await permissionReply;
   const headers=await permsResponse.request().allHeaders();expect(headers.authorization?.startsWith('Bearer ')).toBe(true);expect(headers['x-empresa-id']).toBe(String(empresa));
   const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants');
   expect(perms.esAdministrador).toBe(true);expect(Array.isArray(perms.permisos)&&perms.permisos.length>0).toBe(true);
   await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:45000,waitUntil:'domcontentloaded'});
 }else{
   await page.waitForURL(u=>u.origin===front&&u.pathname==='/plataforma',{timeout:45000,waitUntil:'domcontentloaded'});
 }
 await expect(page.locator('app-tenant-selector')).toHaveCount(0);
 console.log('QA_UX04G_DIRECT_LOGIN=PASS scope='+ (empresa?'empresa':'plataforma'));
}

function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}


async function read<T>(c:APIRequestContext,endpoint:string,params:Record<string,string|number>={}){return data<T>(await c.get(endpoint,{params,maxRedirects:0}),endpoint);}
async function decision(p:Page,b:Locator,title:string,yes:string,no:string,accept:boolean,writes:string[]){
 const n=writes.length;await expect(b).toBeEnabled();await b.click();
 const modal=p.locator('app-alert-dialog');await expect(modal.getByRole('heading',{name:title,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await modal.getByRole('button',{name:accept?yes:no,exact:true}).click();await expect(modal).toHaveCount(0);
 if(!accept)expect(writes).toHaveLength(n);
}
type Policy={id:number;empresaId:number;metodo:number;estaVigente:boolean;vigenteDesdeUtc:string;vigenteHastaUtc?:string|null;motivo:string;fechaCreacion:string;fechaActualizacion:string};
function mysqlUtc(value:string):string{
 const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,7}))?Z?$/.exec(value);
 expect(m,'timestamp UTC del contrato').not.toBeNull();
 return m![1]+'.'+(m![2]??'').padEnd(6,'0').slice(0,6)+'Z';
}
function politicaCanonica(p:Policy|null){
 return p===null?null:{...p,vigenteDesdeUtc:mysqlUtc(p.vigenteDesdeUtc),vigenteHastaUtc:p.vigenteHastaUtc?mysqlUtc(p.vigenteHastaUtc):null,fechaCreacion:mysqlUtc(p.fechaCreacion),fechaActualizacion:mysqlUtc(p.fechaActualizacion)};
}
type Centro={id:number;codigo:string;nombre:string;activo:boolean};
type Carga={id:number;estado:string;filasValidas:number;puedeConfirmarse:boolean};
test('UX04G confirmar costeo, centro de costo y expediente de carga',async({page})=>{
 test.setTimeout(240000);
 ensureSeedAdminTenantMembershipForCi('1');ensureSeedAdminTenantMembershipForCi('2');
 const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin'),label='UX04G-'+process.env.GITHUB_RUN_ID;
 const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.port==='5005'&&['/costeo-inventario','/centros-costo','/cargas-masivas'].some(p=>u.pathname.startsWith(p)))writes.push(r.method()+' '+u.pathname);});
 try{
  await page.route('**/*',r=>{const u=new URL(r.request().url());return [front,api,'http://localhost:5005'].includes(u.origin)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort();});
  await login(page,process.env.PHASE7_BROWSER_ADMIN_USERNAME!,1);
  const pol='/costeo-inventario/politica-vigente';
  const politica=async(c:APIRequestContext)=>{const r=await c.get(pol,{maxRedirects:0});expect(r.ok()).toBe(true);const j=await r.json() as Envelope<Policy|null>;expect(j.success).toBe(true);return j.data;};
  const before=await politica(a),foreign=await politica(b);
  const metodos=await read<{id:number;nombre:string}[]>(a,'/costeo-inventario/metodos');
  const next=metodos.find(x=>x.id!==before?.metodo);expect(next).toBeTruthy();
  await page.goto('/inventario/costeo');await ancho(page,320);
  const form=page.locator('.change-form');await form.locator('mat-select').click();await page.getByRole('option',{name:next!.nombre,exact:true}).click();
  await form.locator('textarea[name="motivo"]').fill(label);
  const change=form.getByRole('button',{name:'Aplicar política',exact:true});
  await decision(page,change,'Confirmar política de costeo','Aplicar política','Volver',false,writes);
  expect(await politica(a)).toEqual(before);expect(await politica(b)).toEqual(foreign);
  const pr=response(page,pol,'PUT');await decision(page,change,'Confirmar política de costeo','Aplicar política','Volver',true,writes);
  const nueva=await data<Policy>(await pr,'política real');expect(nueva.empresaId).toBe(1);expect(nueva.metodo).toBe(next!.id);
  await expect(page.getByText('Política actualizada y vigencia verificada.',{exact:true})).toBeVisible();
  expect(politicaCanonica(await politica(a))).toEqual(politicaCanonica(nueva));expect(await politica(b)).toEqual(foreign);
  const historia=await read<{items:Policy[]}>(a,'/costeo-inventario/politicas',{page:1,pageSize:20});
  if(before)expect(historia.items.find(x=>x.id===before.id)?.estaVigente).toBe(false);
  const centros='/centros-costo',centro=await data<Centro>(await a.post(centros,{data:{codigo:label,nombre:label,tipo:2},maxRedirects:0}),'centro sintético');
  const otro=await data<Centro>(await b.post(centros,{data:{codigo:label,nombre:label,tipo:2},maxRedirects:0}),'centro segunda empresa');
  const otroPersistido=await read<Centro>(b,centros+'/'+otro.id);expect(otroPersistido).toMatchObject({id:otro.id,codigo:label,activo:true});
  await page.goto(centros);await ancho(page,390);
  await page.getByLabel('Buscar centros de costo',{exact:true}).fill(label);await page.getByRole('button',{name:'Buscar',exact:true}).click();
  const row=page.getByRole('row').filter({has:page.getByText(label,{exact:true}).first()});
  const toggle=row.getByRole('switch',{name:'Desactivar '+label,exact:true});
  await decision(page,toggle,'Desactivar centro de costo','Desactivar','Volver',false,writes);
  expect((await read<Centro>(a,centros+'/'+centro.id)).activo).toBe(true);await expect(toggle).toBeChecked();
  const de=response(page,centros+'/'+centro.id+'/desactivar','PATCH');await decision(page,toggle,'Desactivar centro de costo','Desactivar','Volver',true,writes);
  expect((await data<Centro>(await de,'desactivación')).activo).toBe(false);
  const activate=row.getByRole('switch',{name:'Activar '+label,exact:true});
  await decision(page,activate,'Activar centro de costo','Activar','Volver',false,writes);expect((await read<Centro>(a,centros+'/'+centro.id)).activo).toBe(false);
  const ac=response(page,centros+'/'+centro.id+'/activar','PATCH');await decision(page,activate,'Activar centro de costo','Activar','Volver',true,writes);expect((await data<Centro>(await ac,'activación')).activo).toBe(true);
  expect(await read<Centro>(b,centros+'/'+otro.id)).toEqual(otroPersistido);
  expect([403,404]).toContain((await b.get(centros+'/'+centro.id,{maxRedirects:0})).status());
  const cargas='/cargas-masivas';
  const history=async(c:APIRequestContext)=>read<{items:Carga[];totalCount:number}>(c,cargas,{page:1,pageSize:20});
  const h0=await history(a),hB=await history(b);
  await page.goto(cargas);await ancho(page,1280);
  await page.locator('mat-select').first().click();await page.getByRole('option',{name:'Colores',exact:true}).click();
  const csv=['Nombre,CodigoVisual,Descripcion,Orden,Activo',label+',#0EA5E9,Fixture QA,50,Si'].join('\n');
  await page.locator('input[type="file"]').setInputFiles({name:label+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv,'utf8')});
  const validar=page.getByRole('button',{name:'Validar y generar vista previa',exact:true});
  await decision(page,validar,'Confirmar validación de archivo','Validar archivo','Volver',false,writes);
  expect(await history(a)).toEqual(h0);
  const va=response(page,cargas+'/validar','POST');await decision(page,validar,'Confirmar validación de archivo','Validar archivo','Volver',true,writes);
  const carga=await data<Carga>(await va,'expediente real');expect(carga.estado).toBe('Validada');expect(carga.filasValidas).toBe(1);
  expect((await history(a)).totalCount).toBe(h0.totalCount+1);expect(await history(b)).toEqual(hB);
  const cb=page.getByRole('button',{name:'Confirmar importación',exact:true});
  await decision(page,cb,'Confirmar carga masiva','Confirmar carga','Cancelar',false,writes);
  expect((await read<Carga>(a,cargas+'/'+carga.id)).estado).toBe('Validada');
  const co=response(page,cargas+'/'+carga.id+'/confirmar','POST');await decision(page,cb,'Confirmar carga masiva','Confirmar carga','Cancelar',true,writes);
  expect((await data<Carga>(await co,'importación confirmada')).estado).toBe('Confirmada');
  expect((await read<Carga>(a,cargas+'/'+carga.id)).estado).toBe('Confirmada');expect([403,404]).toContain((await b.get(cargas+'/'+carga.id,{maxRedirects:0})).status());
 }finally{await Promise.all([a.dispose(),b.dispose()]);}
});
