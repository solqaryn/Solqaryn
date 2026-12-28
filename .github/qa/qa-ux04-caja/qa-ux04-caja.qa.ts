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


async function start(p:Page){
 const user=process.env.PHASE7_BROWSER_ADMIN_USERNAME;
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
 return login.token;
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}

test('UX04B caja: confirmar ciclo, movimiento recuperable y traslado sin duplicar',async({page})=>{
 test.setTimeout(180000);
 const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin');
 let operador:APIRequestContext|undefined;
 try{
  const cajaName='UX04 Caja '+process.env.GITHUB_RUN_ID,bankName='UX04 Cuenta '+process.env.GITHUB_RUN_ID;
  const bankId=Number(process.env.QA_UX04_BANK_ID), moneda=process.env.QA_UX04_CURRENCY!;
  expect(Number.isSafeInteger(bankId)&&bankId>0).toBe(true);expect(moneda).toMatch(/^[A-Z]{3}$/);
  const bankResponse=await a.post('/cuentas-bancarias',{data:{bancoId:bankId,nombre:bankName,numeroCuenta:'QA-'+process.env.GITHUB_RUN_ID,moneda,saldoInicial:300}});
  expect(bankResponse.ok()).toBe(true);const bank=await bankResponse.json() as {id:number};expect(bank.id).toBeGreaterThan(0);
  type Caja={id:number;nombre:string;estado:number;codigo:string;sucursalId:number;ubicacionAlmacenId:number;responsableUsuarioId:number;identidadFisicaCompleta:boolean};
  type Sesion={id:number;cajaId:number;estado:number;codigoCajaApertura:string;sucursalAperturaId:number;ubicacionAperturaId:number;responsableAperturaUsuarioId:number;totalIngresos:number;totalDepositos:number;saldoEsperado:number|null;saldoContado:number|null;movimientos:{id:number;monto:number;referencia:string}[]};
  const tokenOperador=await start(page);
  operador=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+tokenOperador,'X-Empresa-Id':'1'}});
  const contextoOperador=await data<{empresaId:number;usuarioId:number}>(await operador.get('/tenant-context/1'),'operador real');
  const contextoApi=await data<{empresaId:number;usuarioId:number}>(await a.get('/tenant-context/1'),'actor API');
  expect(contextoOperador.empresaId).toBe(1);expect(contextoOperador.usuarioId).not.toBe(contextoApi.usuarioId);
  await page.goto('/finanzas');await page.getByRole('button',{name:'Caja y turnos',exact:true}).click();
  const host=page.locator('app-tesoreria-caja'),alert=page.locator('app-alert-dialog');
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(r.method()==='POST'&&(match(u,'/cajas')||u.port==='5005'&&(u.pathname.startsWith('/cajas/')||u.pathname==='/operaciones-bancarias/traslados-caja')))writes.push(u.pathname);});
  async function dialog(trigger:Locator,title:string,accept:boolean){
   await expect(trigger).toBeEnabled();const count=writes.length;await trigger.click();
   await expect(alert.getByRole('heading',{name:title,exact:true})).toBeVisible();expect(writes).toHaveLength(count);
   await alert.getByRole('button',{name:accept?'Confirmar':'Volver',exact:true}).click();await expect(alert).toHaveCount(0);
   if(!accept)expect(writes).toHaveLength(count);
  }
  type Opciones={sucursales:{id:number;codigo:string;nombre:string}[];ubicaciones:{id:number;sucursalId:number;codigo:string;nombre:string;almacenNombre:string}[];responsables:{id:number;nombre:string}[]};
  const opciones=await data<Opciones>(await operador.get('/cajas/opciones-fisicas'),'opciones físicas A');
  const codigo='PHY-'+process.env.GITHUB_RUN_ID;
  const branch=opciones.sucursales.find(x=>x.codigo===codigo+'A');
  expect(branch).toBeDefined();
  const loc=opciones.ubicaciones.find(x=>x.sucursalId===branch!.id&&x.codigo===codigo+'A');
  expect(loc).toBeDefined();
  const responsable=opciones.responsables.find(x=>x.id===contextoOperador.usuarioId);
  expect(responsable).toBeDefined();
  expect(opciones.sucursales.some(x=>x.codigo===codigo+'B')).toBe(false);
  expect(opciones.ubicaciones.some(x=>x.codigo===codigo+'B')).toBe(false);
  await ancho(page,320);
  await host.getByRole('button',{name:'Nueva caja',exact:true}).click();
  expect(writes).toHaveLength(0);
  await host.getByLabel('Nombre',{exact:true}).fill(cajaName);
  await host.getByLabel('Código',{exact:true}).fill(codigo);
  await host.getByLabel('Sucursal de caja',{exact:true}).selectOption({label:branch!.codigo+' · '+branch!.nombre});
  await host.getByLabel('Ubicación de caja',{exact:true}).selectOption({label:loc!.almacenNombre+' · '+loc!.codigo+' · '+loc!.nombre});
  await host.getByLabel('Responsable operativo de caja',{exact:true}).selectOption({label:responsable!.nombre});
  await ancho(page,320);
  const crear=host.getByRole('button',{name:'Crear caja',exact:true});await dialog(crear,'Confirmar creación de caja',false);
  const created=response(page,'/cajas','POST');await dialog(crear,'Confirmar creación de caja',true);
  const caja=await data<Caja>(await created,'caja creada');expect(caja.nombre).toBe(cajaName);expect(caja.codigo).toBe(codigo);expect(caja.identidadFisicaCompleta).toBe(true);expect(caja.sucursalId).toBe(branch!.id);expect(caja.ubicacionAlmacenId).toBe(loc!.id);expect(caja.responsableUsuarioId).toBe(responsable!.id);
  expect([403,404]).toContain((await b.get('/cajas/'+caja.id)).status());
  const cp='/cajas/'+caja.id,activar=host.getByRole('switch',{name:'Activar caja',exact:true});
  await dialog(activar,'Confirmar activación de caja',false);expect((await data<Caja>(await a.get(cp),'rechazo estado')).estado).toBe(1);
  const act=response(page,cp+'/activar','POST');await dialog(activar,'Confirmar activación de caja',true);expect((await data<Caja>(await act,'activa')).estado).toBe(2);
  await host.getByLabel('Fondo inicial',{exact:true}).fill('100');
  const abrir=host.getByRole('button',{name:'Abrir sesión',exact:true});await dialog(abrir,'Confirmar apertura de sesión',false);
  const opened=response(page,cp+'/sesiones','POST');await dialog(abrir,'Confirmar apertura de sesión',true);
  const sesion=await data<Sesion>(await opened,'sesión');
  expect(sesion.codigoCajaApertura).toBe(codigo);expect(sesion.sucursalAperturaId).toBe(branch!.id);expect(sesion.ubicacionAperturaId).toBe(loc!.id);expect(sesion.responsableAperturaUsuarioId).toBe(responsable!.id);
  await expect(host.getByRole('button',{name:'Editar identidad física de caja',exact:true})).toBeDisabled();
  const sp='/cajas/sesiones/'+sesion.id;
  await ancho(page,390);
  const operaciones=host.getByRole('button',{name:'Iniciar operaciones',exact:true});await dialog(operaciones,'Confirmar inicio de operaciones',false);
  const started=response(page,sp+'/operaciones','POST');await dialog(operaciones,'Confirmar inicio de operaciones',true);expect((await data<Sesion>(await started,'operaciones')).estado).toBe(2);
  await host.getByRole('combobox',{name:'Tipo de movimiento',exact:true}).click();await page.getByRole('option',{name:'Ingreso',exact:true}).click();
  await host.locator('input[name="montoMovimiento"]').fill('20');await host.locator('input[name="referenciaMovimiento"]').fill('UX04 ingreso');
  const registrar=host.getByRole('button',{name:'Registrar movimiento',exact:true}),marker='solqaryn.caja-movimiento.v1:1:'+sesion.id;
  const markerValue=()=>page.evaluate(k=>sessionStorage.getItem(k),marker);
  await dialog(registrar,'Confirmar movimiento de caja',false);expect(await markerValue()).toBeNull();expect((await data<Sesion>(await a.get(sp),'sin movimiento')).movimientos).toHaveLength(0);
  let applied=false,clave='';const path=sp+'/movimientos',matchMovimiento=(u:URL)=>match(u,path);
  await page.route(matchMovimiento,async route=>{
   const body=route.request().postDataJSON() as {claveIdempotencia:string;tipo:number;monto:number;referencia:string};
   clave=body.claveIdempotencia;expect(clave).toMatch(/^[0-9a-f-]{36}$/i);
   const real=await route.fetch({maxRedirects:0});await data<Sesion>(real,'movimiento confirmado');applied=true;await route.abort('failed');
  });
  await dialog(registrar,'Confirmar movimiento de caja',true);await expect.poll(()=>applied).toBe(true);
  await expect(host.getByRole('button',{name:'Reintentar movimiento pendiente',exact:true})).toBeEnabled();
  const saved=await markerValue();expect(saved).toContain(clave);
  expect((await data<Sesion>(await a.get(sp),'movimiento persistido')).movimientos).toHaveLength(1);
  await page.unroute(matchMovimiento);
  await page.reload();await page.getByRole('button',{name:'Caja y turnos',exact:true}).click();
  const select=host.getByLabel('Seleccionar caja',{exact:true});await expect(select.getByRole('option',{name:codigo+' · '+cajaName,exact:true})).toHaveCount(1);
  await select.selectOption({label:codigo+' · '+cajaName});
  const retry=host.getByRole('button',{name:'Reintentar movimiento pendiente',exact:true});await expect(retry).toBeEnabled();
  await dialog(retry,'Confirmar recuperación de movimiento',false);expect(await markerValue()).toBe(saved);
  const recovered=response(page,path,'POST');await dialog(retry,'Confirmar recuperación de movimiento',true);
  const same=await data<Sesion>(await recovered,'replay exacto');expect(same.movimientos).toHaveLength(1);expect(same.totalIngresos).toBe(20);await expect.poll(markerValue).toBeNull();
  const exact={tipo:1,monto:20,referencia:'UX04 ingreso',claveIdempotencia:clave};
  const replays=await Promise.all([a.post(path,{data:exact}),a.post(path,{data:exact})]);
  for(const replay of replays){const result=await data<Sesion>(replay,'replay concurrente');expect(result.movimientos.map(m=>m.id)).toEqual(same.movimientos.map(m=>m.id));}
  expect((await data<Sesion>(await a.get(sp),'saldo tras replay concurrente')).totalIngresos).toBe(20);
  expect((await a.post(path,{data:{tipo:1,monto:21,referencia:'UX04 ingreso',claveIdempotencia:clave}})).ok()).toBe(false);
  expect([403,404]).toContain((await b.post(path,{data:{tipo:1,monto:20,referencia:'UX04 ingreso',claveIdempotencia:clave}})).status());
  await ancho(page,1280);
  const transfer=host.locator('details').filter({has:page.getByText('Traslado entre caja y banco',{exact:true})});await transfer.locator('summary').click();
  const bankSelect=host.getByLabel('Cuenta para traslado',{exact:true});
  await expect(bankSelect.getByRole('option',{name:bankName+' ('+moneda+')',exact:true})).toHaveCount(1);
  await bankSelect.selectOption({label:bankName+' ('+moneda+')'});
  await transfer.getByLabel('Importe',{exact:true}).fill('10');await transfer.getByLabel('Referencia',{exact:true}).fill('UX04 traslado');
  const t=transfer.getByRole('button',{name:'Registrar traslado',exact:true}),tk='qa-tesoreria-traslado:1:'+sesion.id;
  await dialog(t,'Confirmar traslado entre caja y banco',false);expect(await page.evaluate(k=>sessionStorage.getItem(k),tk)).toBeNull();
  const tr=response(page,'/operaciones-bancarias/traslados-caja','POST');await dialog(t,'Confirmar traslado entre caja y banco',true);
  const transferResponse=await tr;const transferBody=await transferResponse.json() as {movimientoBancarioId?:number;message?:string;title?:string;detail?:string};
  expect(transferResponse.ok(),'traslado HTTP '+transferResponse.status()+': '+String(transferBody.detail??transferBody.message??transferBody.title??'sin detalle').slice(0,160)).toBe(true);
  expect(transferBody.movimientoBancarioId).toBeGreaterThan(0);
  const transferPayload=transferResponse.request().postDataJSON();
  const sameTransfer=await operador.post('/operaciones-bancarias/traslados-caja',{data:transferPayload,maxRedirects:0});
  expect(sameTransfer.ok(),'replay mismo operador HTTP '+sameTransfer.status()).toBe(true);
  expect((await sameTransfer.json() as {movimientoBancarioId:number}).movimientoBancarioId).toBe(transferBody.movimientoBancarioId);
  expect([400,403]).toContain((await a.post('/operaciones-bancarias/traslados-caja',{data:transferPayload,maxRedirects:0})).status());
  expect([400,403,404]).toContain((await b.post('/operaciones-bancarias/traslados-caja',{data:transferPayload,maxRedirects:0})).status());
  await expect.poll(async()=>(await data<Sesion>(await a.get(sp),'traslado')).totalDepositos).toBe(10);
  const arqueo=host.getByRole('button',{name:'Iniciar arqueo',exact:true});await dialog(arqueo,'Confirmar inicio de arqueo',false);
  const ar=response(page,sp+'/arqueo','POST');await dialog(arqueo,'Confirmar inicio de arqueo',true);const av=await data<Sesion>(await ar,'arqueo');expect(av.saldoEsperado).toBe(110);
  await host.locator('input[name="saldoContado"]').fill(String(av.saldoEsperado));
  const cierre=host.getByRole('button',{name:'Confirmar cierre de sesión',exact:true});await dialog(cierre,'Confirmar cierre de sesión',false);
  const closed=response(page,sp+'/cierre','POST');await dialog(cierre,'Confirmar cierre de sesión',true);const fin=await data<Sesion>(await closed,'cierre');expect(fin.estado).toBe(4);expect(fin.saldoContado).toBe(110);
  const desactivar=host.getByRole('switch',{name:'Desactivar caja',exact:true});await dialog(desactivar,'Confirmar desactivación de caja',false);
  const des=response(page,cp+'/desactivar','POST');await dialog(desactivar,'Confirmar desactivación de caja',true);expect((await data<Caja>(await des,'desactiva')).estado).toBe(1);
  const final=await data<Sesion>(await a.get(sp),'final');expect(final.movimientos).toHaveLength(2);expect(final.totalIngresos).toBe(20);expect(final.totalDepositos).toBe(10);
 }finally{await Promise.all([a.dispose(),b.dispose(),operador?.dispose()]);}
});
