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

test('UX04C bancos: confirmar estados, conciliación, importación y coincidencia',async({page})=>{
 test.setTimeout(180000);
 const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin');
 const root='/conciliaciones-bancarias',tag='UX04C-'+process.env.GITHUB_RUN_ID;
 const bankId=Number(process.env.QA_UX04_BANK_ID),moneda=process.env.QA_UX04_CURRENCY!;
 const day=new Date().toISOString().slice(0,10),month=day.slice(0,7);
 type Period={id:number;cuentaBancariaId:number;estado:string;diferencia:number};
 async function raw<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
   const j=await r.json() as T & {detail?:string;message?:string;title?:string};
   expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.detail??j.message??j.title??'sin detalle').slice(0,160)).toBe(true);
   return j;
 }
 try{
  const bank=await raw<{id:number}>(await a.post('/cuentas-bancarias',{data:{bancoId:bankId,nombre:tag,numeroCuenta:tag,moneda,saldoInicial:100}}),'crear cuenta sintética');
  expect(bank.id).toBeGreaterThan(0);
  const cp='/cuentas-bancarias/'+bank.id;
  const history=async(ctx:APIRequestContext)=>raw<{items:Period[];totalRecords:number}>(await ctx.get(root+'?cuentaBancariaId='+bank.id),'historial');
  await start(page);await page.goto('/cuentas-bancarias');
  const alert=page.locator('app-alert-dialog');const writes:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.port==='5005'&&(u.pathname.startsWith('/cuentas-bancarias')||u.pathname.startsWith(root)))writes.push(u.pathname);});
  async function decide(trigger:Locator,title:string,acceptLabel:string,accept:boolean){
    await expect(trigger).toBeEnabled();const n=writes.length;await trigger.click();
    await expect(alert.getByRole('heading',{name:title,exact:true})).toBeVisible();
    expect(writes).toHaveLength(n);await alert.getByRole('button',{name:accept?acceptLabel:'Volver',exact:true}).click();
    await expect(alert).toHaveCount(0);if(!accept)expect(writes).toHaveLength(n);
  }
  await ancho(page,320);
  const off=page.getByRole('button',{name:'Desactivar cuenta '+tag,exact:true});
  await decide(off,'Confirmar desactivación','Desactivar',false);
  await expect(off).toBeVisible();
  await decide(off,'Confirmar desactivación','Desactivar',true);
  const on=page.getByRole('button',{name:'Activar cuenta '+tag,exact:true});
  await expect(on).toBeVisible();
  await decide(on,'Confirmar activación','Activar',false);await expect(on).toBeVisible();
  await decide(on,'Confirmar activación','Activar',true);await expect(off).toBeVisible();
  await page.getByRole('button',{name:'Conciliar cuenta '+tag,exact:true}).click();
  const open=page.getByRole('form',{name:'Abrir período de conciliación'});
  await open.getByLabel('Período',{exact:true}).fill(month);
  await open.getByLabel('Saldo inicial del extracto').fill('100');
  await open.getByLabel('Saldo final del extracto').fill('140');
  const openBtn=open.getByRole('button',{name:'Abrir período',exact:true});
  await decide(openBtn,'Confirmar apertura','Abrir período',false);expect((await history(a)).items).toHaveLength(0);
  const op=response(page,root+'/apertura-periodo','POST');await decide(openBtn,'Confirmar apertura','Abrir período',true);
  const opened=await raw<Period>(await op,'apertura');expect(opened.cuentaBancariaId).toBe(bank.id);
  expect((await history(b)).items).toHaveLength(0);
  await ancho(page,390);
  const key=tag+'dep',dep=await a.post('/operaciones-bancarias/deposito',{data:{cuentaId:bank.id,monto:40,referencia:tag+' DEP',idempotencyKey:key}});
  expect(dep.ok(),'depósito de fixture HTTP '+dep.status()).toBe(true);
  const movimientos=await data<{id:number;descripcion:string;monto:number;moduloOrigen:string}[]>(await a.get('/finanzas/movimientos'),'movimientos');
  const mov=movimientos.filter(m=>m.descripcion==='IdempotencyKey: '+key&&m.monto===40&&m.moduloOrigen==='Bancos');expect(mov).toHaveLength(1);
  const imp=page.getByRole('form',{name:'Importar estado de cuenta'});
  await imp.getByLabel('Clave de idempotencia de importación').fill(tag+'imp');
  await imp.getByLabel('Fecha del movimiento importado').fill(day);
  await imp.getByLabel('Monto del movimiento importado').fill('40');
  await imp.getByLabel('Referencia externa del movimiento').fill(tag+' REF');
  await imp.getByLabel('Descripción del movimiento').fill('Extracto sintético QA');
  await imp.getByLabel('Identificador externo de transacción').fill(tag+'x');
  const impBtn=imp.getByRole('button',{name:'Importar estado de cuenta',exact:true});
  await decide(impBtn,'Confirmar importación','Importar',false);
  const ir=response(page,root+'/importaciones-estado-cuenta','POST');await decide(impBtn,'Confirmar importación','Importar',true);
  const importResult=await raw<{movimientosImportados:number;errores:string[]}>(await ir,'importación');expect(importResult.errores).toEqual([]);expect(importResult.movimientosImportados).toBe(1);
  const mr=page.getByRole('form',{name:'Registrar coincidencia bancaria'});
  await mr.getByLabel('Clave de idempotencia de coincidencia').fill(tag+'match');
  await mr.getByLabel('ID de movimiento interno').fill(String(mov[0].id));
  await mr.getByLabel('Identificador externo para coincidencia').fill(tag+'x');
  const mt=mr.getByRole('button',{name:'Registrar coincidencia',exact:true});
  await decide(mt,'Confirmar coincidencias','Registrar',false);
  const matchR=response(page,root+'/matches','POST');await decide(mt,'Confirmar coincidencias','Registrar',true);
  const matchResult=await raw<{matchesExitosos:number;errores:string[]}>(await matchR,'coincidencia');expect(matchResult.errores).toEqual([]);expect(matchResult.matchesExitosos).toBe(1);
  await ancho(page,1280);await page.getByRole('button',{name:'Ver historial de períodos',exact:true}).click();
  const close=page.getByRole('button',{name:'Cerrar período '+month,exact:true});
  await decide(close,'Confirmar cierre','Cerrar período',false);
  expect((await history(a)).items.find(p=>p.id===opened.id)?.estado).toBe('EnProceso');
  const closed=response(page,root+'/cierre-periodo','POST');await decide(close,'Confirmar cierre','Cerrar período',true);
  expect((await raw<{exitoso:boolean}>(await closed,'cierre')).exitoso).toBe(true);
  const reopen=page.getByRole('button',{name:'Reabrir período '+month,exact:true});
  await expect(reopen).toBeVisible();await page.getByLabel('Motivo de reapertura').fill('Revisión de ensayo QA');
  await decide(reopen,'Confirmar reapertura','Reabrir',false);
  expect((await history(a)).items.find(p=>p.id===opened.id)?.estado).toBe('Completada');
  const re=response(page,root+'/reapertura-periodo','POST');await decide(reopen,'Confirmar reapertura','Reabrir',true);
  expect((await raw<{exitoso:boolean}>(await re,'reapertura')).exitoso).toBe(true);
  const final=await history(a);expect(final.items.map(p=>p.estado).sort()).toEqual(['Anulada','Borrador']);
  expect((await history(b)).items).toHaveLength(0);
 }finally{await Promise.all([a.dispose(),b.dispose()]);}
});
