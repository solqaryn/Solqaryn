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

test('UX04A cobro: rechazo sin marcador y recuperación única tras respuesta perdida',async({page})=>{
 test.setTimeout(180000);
 const a=await actor(1,'e2e_admin'), b=await actor(2,'e2e_admin');
 try{
  const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=manifest['/facturas/1/pagos'];
  if(!item||!('url' in item)||!item.paymentMethod)throw Error('Factura/método de fixture ausente');
  const id=fixture('/facturas/1/pagos'),path='/facturas/'+id,endpoint=path+'/pagos',key='solqaryn.cobro-pendiente.v1:1:'+id;
  type Invoice={id:number;numeroFactura:string;moneda:string;cobroIdempotente:boolean;saldoPendiente:number;totalPagado:number;pagos:{id:number;monto:number;anulado:boolean}[]};
  const original=await data<Invoice>(await a.get(path),'factura inicial');
  expect(original.id).toBe(id);expect(original.cobroIdempotente).toBe(true);expect(original.saldoPendiente).toBeGreaterThan(0);
  expect([403,404]).toContain((await b.get(path,{maxRedirects:0})).status());
  await start(page);await page.goto(item.url);
  const host=page.locator('app-factura-pagos'),form=host.locator('mat-card.formulario').filter({has:page.getByRole('heading',{name:'Registrar pago',exact:true})});
  const monto=form.getByLabel('Monto recibido',{exact:true}),metodo=form.getByRole('combobox',{name:'Método de pago',exact:true});
  const trigger=form.getByRole('button',{name:'Registrar pago',exact:true}),modal=page.locator('app-alert-dialog');
  const marcador=()=>page.evaluate(k=>sessionStorage.getItem(k),key);
  const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(r.method()==='POST'&&(match(u,endpoint)||match(u,endpoint+'/recuperar')))writes.push(u.pathname);});
  async function elegir(){await expect(monto).toBeEditable();await monto.fill(String(original.saldoPendiente));await metodo.click();await page.getByRole('option',{name:item.paymentMethod!.nombre,exact:true}).click();await expect(trigger).toBeEnabled();}
  await ancho(page,320);await elegir();await trigger.click();
  await expect(modal.getByRole('heading',{name:'Confirmar cobro',exact:true})).toBeVisible();
  expect(await marcador()).toBeNull();expect(writes).toEqual([]);
  await modal.getByRole('button',{name:'Volver',exact:true}).click();await expect(modal).toHaveCount(0);
  expect(await marcador()).toBeNull();expect(writes).toEqual([]);
  expect((await data<Invoice>(await a.get(path),'tras rechazo')).pagos).toEqual(original.pagos);
  await page.reload();await expect(host.getByRole('heading',{name:'Registrar pago',exact:true})).toBeVisible();
  expect(await marcador()).toBeNull();expect(writes).toEqual([]);
  await expect(host.getByRole('button',{name:'Recuperar cobro pendiente',exact:true})).toHaveCount(0);
  await ancho(page,390);await elegir();await trigger.click();
  await expect(modal.getByRole('heading',{name:'Confirmar cobro',exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'Volver',exact:true}).click();await expect(modal).toHaveCount(0);
  expect(await marcador()).toBeNull();expect(writes).toEqual([]);
  await ancho(page,1280);
  let committed=false;
  const local=(u:URL)=>match(u,endpoint);
  await page.route(local,async route=>{
    if(route.request().method()!=='POST'){await route.continue();return;}
    const sent=route.request().postDataJSON() as {monto:number;metodoPago:string;claveIdempotencia:string;saldoEsperado:number};
    expect(sent.monto).toBe(original.saldoPendiente);expect(sent.saldoEsperado).toBe(original.saldoPendiente);
    expect(sent.metodoPago).toBe(item.paymentMethod!.codigo);expect(sent.claveIdempotencia).toMatch(/^[0-9a-f-]{36}$/i);
    const real=await route.fetch({maxRedirects:0});await data<Invoice>(real,'cobro confirmado en API');
    committed=true;await route.abort('failed');
  });
  await trigger.click();await expect(modal.getByRole('heading',{name:'Confirmar cobro',exact:true})).toBeVisible();
  expect(await marcador()).toBeNull();expect(writes).toEqual([]);
  await modal.getByRole('button',{name:'Registrar cobro',exact:true}).click();
  await expect.poll(()=>committed).toBe(true);await expect(host.getByRole('button',{name:'Reintentar cobro',exact:true})).toBeEnabled();
  const ref=await marcador();expect(ref).toMatch(/^[0-9a-f-]{36}$/i);expect(writes).toEqual([endpoint]);
  const paid=await data<Invoice>(await a.get(path),'lectura después de respuesta perdida');
  expect(paid.pagos).toHaveLength(original.pagos.length+1);expect(paid.saldoPendiente).toBe(0);
  expect(paid.totalPagado-original.totalPagado).toBeCloseTo(original.saldoPendiente,2);
  await page.unroute(local);
  const recovered=response(page,endpoint+'/recuperar','POST');
  await page.reload();expect((await recovered).ok()).toBe(true);
  await expect.poll(marcador).toBeNull();expect(writes).toEqual([endpoint,endpoint+'/recuperar']);
  const final=await data<Invoice>(await a.get(path),'lectura final');
  expect(final.pagos).toEqual(paid.pagos);expect(final.saldoPendiente).toBe(0);
  await page.reload();await expect(host.getByRole('button',{name:'Recuperar cobro pendiente',exact:true})).toHaveCount(0);
  expect(await marcador()).toBeNull();expect(writes).toEqual([endpoint,endpoint+'/recuperar']);
 }finally{await Promise.all([a.dispose(),b.dispose()]);}
});
