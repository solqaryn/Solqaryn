import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);const j=await r.json() as Envelope<T>;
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

const path='/cuentas-por-cobrar';
type Invoice={id:number;ventaId:number;numeroFactura:string;moneda:string;estado:string;total:number;totalPagado:number;saldoPendiente:number;cobroIdempotente:boolean;pagos:{id:number;monto:number;anulado:boolean;motivoAnulacion?:string}[]};
async function read<T>(ctx:APIRequestContext,endpoint:string){return data<T>(await ctx.get(endpoint,{maxRedirects:0}),'GET '+endpoint);}
function pending(page:Page,endpoint=path){
 return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),endpoint),{timeout:45000});
}
async function login(page:Page,user:string,protectedInvoicePath:string){
 const profile=user==='e2e_admin'?'admin':'reader';
 // The inherited storageState seeds tenant intent. Only a real protected
 // navigation invokes authGuard and clears it before the company gate.
 const requests:string[]=[];
 const track=(r:import('@playwright/test').Request)=>{
  const u=new URL(r.url());
  if(match(u,protectedInvoicePath)||match(u,protectedInvoicePath+'/pdf')||match(u,protectedInvoicePath+'/pagos')||match(u,'/pagos-online'))requests.push(r.method());
 };
 page.on('request',track);
 try{
  await page.goto(protectedInvoicePath,{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.origin===front&&u.pathname==='/login',{timeout:30000});
  await page.goto('/login',{waitUntil:'domcontentloaded'});
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
  await expect(page.locator('app-factura-view')).toHaveCount(0);
  expect(requests).toEqual([]);
  console.log('QA_INVOICE_READ_ANONYMOUS_GUARD=PASS profile='+profile+' tenant_intent=ABSENT business_requests=0');
 }finally{page.off('request',track);}
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login '+profile);
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 console.log('QA_INVOICE_READ_LOGIN=PASS profile='+profile);
 const selector=page.locator('app-tenant-selector');
 await expect(selector).toBeVisible();
 await expect(selector.getByRole('heading',{name:'Selecciona tu empresa',exact:true})).toBeVisible();
 await expect(page.locator('app-factura-view')).toHaveCount(0);
 await expect(page).toHaveURL(/\/login$/);
 await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
 const tenantReply=pending(page,'/tenant-context/1');
 const permissionReply=pending(page,'/permisos/mis-permisos/empresa/1');
 await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 const tenantResponse=await tenantReply;
 const tenantHeaders=await tenantResponse.request().allHeaders();
 expect(tenantHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant '+profile);
 expect(tenant.empresaId).toBe(1);
 expect(Number.isSafeInteger(tenant.usuarioId)&&tenant.usuarioId>0).toBe(true);
 expect(Number.isSafeInteger(tenant.rolId)&&tenant.rolId>0).toBe(true);
 expect(tenant.esAdministrador).toBe(user==='e2e_admin');
 const permsResponse=await permissionReply;
 const permsHeaders=await permsResponse.request().allHeaders();
 expect(permsHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 expect(permsHeaders['x-empresa-id']).toBe('1');
 const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants '+profile);
 expect(perms.esAdministrador).toBe(user==='e2e_admin');
 expect(Array.isArray(perms.permisos)).toBe(true);
 if(profile==='reader'){
  expect(perms.permisos).toContain('Facturacion:Ver');
  expect(perms.permisos).not.toContain('Facturacion:Aplicar');
 }
 await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:30000,waitUntil:'domcontentloaded'});
 await expect(selector).toHaveCount(0);
 console.log('QA_INVOICE_READ_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

type Detail=Invoice&{detalles:unknown[];empresaNombre:string;clienteNombre:string};
test('invoice read recovery and fail closed invalid documents',async({page})=>{
  test.setTimeout(360000);
  const id=fixture('/facturas/1'), detailPath='/facturas/'+id;
  const missing='/facturas/2147483647';
  const admin=await actor(1,'e2e_admin');
  try{
    const invoice=await read<Detail>(admin,detailPath);
    expect(invoice.id).toBe(id);expect(invoice.detalles.length).toBeGreaterThan(0);
    expect((await admin.get(missing,{maxRedirects:0})).status()).toBe(404);
    await page.setViewportSize({width:1280,height:900});
    await login(page,'e2e_admin',detailPath);
    const view=page.locator('app-factura-view'), sheet=view.locator('.factura-sheet');
    const panel=view.locator('.factura-read-error'), toolbar=view.locator('.toolbar');
    const retry=panel.getByRole('button',{name:'Reintentar',exact:true});
    const businessWrites:string[]=[];
    const track=(r:import('@playwright/test').Request)=>{
      const u=new URL(r.url());
      if(u.port==='5005'&&(/^\/facturas(?:\/|$)/.test(u.pathname)||/^\/pagos-online(?:\/|$)/.test(u.pathname))
        && !['GET','HEAD','OPTIONS'].includes(r.method()))businessWrites.push(r.method());
    };
    page.on('request',track);
    async function hiddenActions(){
      await expect(sheet).toHaveCount(0);
      await expect(view.locator('.print-profile')).toHaveCount(0);
      await expect(view.locator('app-factura-fiscal-emision')).toHaveCount(0);
      await expect(toolbar.getByRole('button')).toHaveCount(0);
      await expect(toolbar.getByRole('link',{name:'Pagos y saldo',exact:true})).toHaveCount(0);
    }
    async function error(message:string){
      await expect(view.locator('.loading')).toHaveCount(0);
      await expect(panel.getByRole('alert')).toContainText(message);
      await expect(retry).toBeEnabled();await hiddenActions();
    }
    async function loaded(){
      await expect(sheet.locator('.factura-meta .numero')).toHaveText(invoice.numeroFactura);
      await expect(sheet.locator('.tabla-productos tbody tr')).toHaveCount(invoice.detalles.length);
      await expect(panel).toHaveCount(0);
      await expect(view.locator('.loading')).toHaveCount(0);
      await expect(toolbar.getByRole('button',{name:'Descargar A4',exact:true})).toBeEnabled();
    }
    const q404=pending(page,missing);await page.goto(missing,{waitUntil:'domcontentloaded'});
    expect((await q404).status()).toBe(404);
    await error('La factura no está disponible o no tienes acceso a ella.');
    console.log('QA_INVOICE_READ_NOT_FOUND=PASS real_404=PASS hidden_actions=PASS');
    const routeMatch=(u:URL)=>match(u,detailPath);
    const header={'access-control-allow-origin':front,'access-control-allow-credentials':'true'};
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const fail=async(route:Route)=>{
      if(route.request().method()!=='GET')return route.fallback();
      await gate;
      await route.fulfill({status:503,contentType:'application/json',headers:header,json:{success:false,data:null,message:'QA transporte'}});};
    await page.route(routeMatch,fail);
    try{
      const q=pending(page,detailPath);await page.goto(detailPath,{waitUntil:'domcontentloaded'});
      await expect(view.getByRole('status',{name:'Cargando factura'})).toBeVisible();
      await hiddenActions();await expect(panel).toHaveCount(0);
      release();expect((await q).status()).toBe(503);
      await error('No se pudo consultar la factura. Comprueba la conexión y vuelve a intentarlo.');
      for(const v of RESPONSIVE_VIEWPORTS){
        await page.setViewportSize({width:v.width,height:v.height});
        await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
        await expect(panel).toBeVisible();await expect(retry).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        console.log('QA_INVOICE_READ_VIEWPORT=PASS width='+v.width);
      }
    }finally{release();await page.unroute(routeMatch,fail);}
    await page.setViewportSize({width:1280,height:900});
    const recovered=pending(page,detailPath);await retry.focus();await page.keyboard.press('Enter');
    expect((await data<Detail>(await recovered,'retry after 503')).id).toBe(id);await loaded();
    console.log('QA_INVOICE_READ_TRANSPORT=PASS loading=PASS keyboard_retry=PASS real_recovery=PASS');
    const bad=[
      {success:false,data:invoice},
      {success:true,data:null},
      {success:true,data:{...invoice,id:id+1}},
      {success:true,data:{...invoice,detalles:[null]}},
      {success:true,data:{...invoice,total:'invalid'}},
      {success:true,data:{...invoice,impuestosAplicados:null}}
    ];
    for(const envelope of bad){
      const corrupt=async(route:Route)=>{
        if(route.request().method()!=='GET')return route.fallback();
        const upstream=await route.fetch({maxRedirects:0});
        expect(upstream.ok()).toBe(true);
        await route.fulfill({response:upstream,json:envelope});
      };
      await page.route(routeMatch,corrupt);
      try{
        const response=pending(page,detailPath);await page.reload({waitUntil:'domcontentloaded'});
        expect((await response).status()).toBe(200);
        await error('Los datos recibidos no son válidos para esta factura.');
      }finally{await page.unroute(routeMatch,corrupt);}
      const response=pending(page,detailPath);await retry.click();
      expect((await data<Detail>(await response,'real valid retry')).id).toBe(id);await loaded();
    }
    console.log('QA_INVOICE_READ_CORRUPTION=PASS invalid_envelopes=6 real_recoveries=6');
    const forbid=async(route:Route)=>{
      if(route.request().method()!=='GET')return route.fallback();
      await route.fulfill({status:403,contentType:'application/json',headers:header,json:{success:false,data:null,message:'QA denegado'}});
    };
    await page.route(routeMatch,forbid);
    try{
      const q=pending(page,detailPath);await page.reload({waitUntil:'domcontentloaded'});
      expect((await q).status()).toBe(403);await error('La factura no está disponible o no tienes acceso a ella.');
    }finally{await page.unroute(routeMatch,forbid);}
    const restored=pending(page,detailPath);await retry.click();
    expect((await data<Detail>(await restored,'real recovery after denial')).id).toBe(id);await loaded();
    const final=await read<Detail>(admin,detailPath);
    expect(final.total).toBe(invoice.total);expect(final.saldoPendiente).toBe(invoice.saldoPendiente);
    expect(final.detalles).toEqual(invoice.detalles);expect(final.pagos).toEqual(invoice.pagos);
    expect(businessWrites).toEqual([]);page.off('request',track);
    console.log('QA_INVOICE_READ_SECURITY=PASS forbidden=PASS hidden_actions=PASS invoice_unchanged=PASS writes=0');
    console.log('QA_INVOICE_READ=PASS real_404=PASS transport=PASS corrupt=6 widths=16 recovery=PASS');
  }finally{await admin.dispose();}
});
